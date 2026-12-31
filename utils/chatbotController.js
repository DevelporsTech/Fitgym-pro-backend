import {
  getChatbotConfig,
  validateChatbotMessage
} from '../utils/chatbotConfig.js'

import {
  getChatbotContext
} from '../utils/chatbotContext.js'

import {
  generateChatbotResponse,
  isAIAvailable
} from '../utils/aiClient.js'

// ========================================
// ALLOWED NAVIGATION PAGES
// ========================================

const allowedPages = new Set([

  'home',
  'plans',
  'trainers',
  'exercises',
  'workouts',
  'diet-plans',
  'gallery',
  'contact',
  'register',
  'login'

])

// ========================================
// GET CHATBOT STATUS
// ========================================

export async function getChatbotStatus(req, res) {

  res.set('Cache-Control', 'no-store')

  try {

    const config = getChatbotConfig()

    return res.status(200).json({

      success: true,

      enabled: config.enabled,

      aiAvailable: isAIAvailable(),

      maxMessageLength: config.maxMessageLength,

      supportedLanguages: isAIAvailable()
        ? config.supportedLanguages
        : ['English']

    })

  } catch {

    console.error('Chatbot status request failed')

    return res.status(500).json({

      success: false,

      message: 'Unable to retrieve chatbot status'

    })

  }

}

// ========================================
// SEND CHATBOT MESSAGE
// ========================================

export async function sendChatbotMessage(req, res) {

  res.set('Cache-Control', 'no-store')

  try {

    const config = getChatbotConfig()

    // Check whether chatbot is enabled

    if (!config.enabled) {

      return res.status(503).json({

        success: false,

        message: 'Chatbot is currently unavailable'

      })

    }

    // Validate request body

    if (
      !req.body ||
      typeof req.body !== 'object' ||
      Array.isArray(req.body)
    ) {

      return res.status(400).json({

        success: false,

        message: 'Invalid request body'

      })

    }

    // Reject unsupported fields

    const allowedFields = ['message']

    const invalidFields = Object.keys(req.body)
      .filter(field => !allowedFields.includes(field))

    if (invalidFields.length > 0) {

      return res.status(400).json({

        success: false,

        message: 'Unsupported request fields'

      })

    }

    // Validate user message

    const validation = validateChatbotMessage(
      req.body.message
    )

    if (!validation.valid) {

      return res.status(400).json({

        success: false,

        message: validation.error

      })

    }

    const message = validation.message

    // ========================================
    // RETRIEVE PUBLIC GYM INFORMATION
    // ========================================

    const context = await getChatbotContext()

    // ========================================
    // GENERATE CHATBOT RESPONSE
    // ========================================

    const response = await generateChatbotResponse(
      message,
      context
    )

    // Validate generated response

    if (
      !response ||
      typeof response.reply !== 'string' ||
      !response.reply.trim()
    ) {

      return res.status(502).json({

        success: false,

        message: 'Unable to generate chatbot response'

      })

    }

    // Limit response length

    const reply = response.reply
      .trim()
      .slice(0, config.maxResponseLength)

    // Validate navigation page

    const page = allowedPages.has(response.page)
      ? response.page
      : null

    // Validate response source

    const source = response.source === 'ai'
      ? 'ai'
      : 'fallback'

    // ========================================
    // RETURN RESPONSE
    // ========================================

    return res.status(200).json({

      success: true,

      reply,

      page,

      source,

      timestamp: new Date().toISOString()

    })

  } catch (error) {

    // Never log user messages or API credentials

    console.error(
      'Chatbot request failed:',
      error?.name || 'UnknownError'
    )

    return res.status(500).json({

      success: false,

      message:
        'The chatbot is temporarily unavailable. Please try again later.'

    })

  }

}