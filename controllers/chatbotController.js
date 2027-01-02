import { brandDefaults } from '../utils/appearance.js'
import Settings from '../models/Settings.js'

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

import {
  createChatbotMemory,
  prepareChatbotMessage
} from '../utils/chatbotMemory.js'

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
// ALLOWED REQUEST FIELDS
// ========================================

const allowedFields = new Set([

  'message',
  'memory'

])

// ========================================
// CHATBOT SETTINGS PROJECTION
// ========================================

const chatbotSettingsFields = [

  'gymName',
  'primaryColor',
  'appearance',

  'chatbotEnabled',
  'chatbotName',
  'chatbotSubtitle',
  'chatbotWelcomeMessage',
  'chatbotPlaceholder',
  'chatbotPrimaryColor',

  'chatbotShowQuickQuestions',
  'chatbotQuickQuestions',

  'chatbotMemoryEnabled',
  'chatbotMemoryDuration',
  'chatbotShowMemoryIndicator',

  'chatbotPosition',
  'chatbotShowOnlineIndicator',
  'chatbotShowBranding'

]

// ========================================
// DEFAULT QUICK QUESTIONS
// ========================================

const defaultQuickQuestions = [

  'How can you help me?',
  'What is a free fitness account?',
  'What are your membership plans?',
  'Is age eligibility required?',
  'How does guardian approval work?',
  'Show me your trainers',
  'Show me exercises',
  'Show me workouts',
  'Show me diet plans',
  'What are your gym timings?'

]

// ========================================
// SAFE STRING
// ========================================

function safeString(value, fallback, maxLength) {

  if (typeof value !== 'string') {

    return fallback

  }

  const cleaned = value.trim()

  return cleaned

    ? cleaned.slice(0, maxLength)

    : fallback

}

// ========================================
// SAFE BOOLEAN
// ========================================

function safeBoolean(value, fallback = true) {

  return typeof value === 'boolean'

    ? value

    : fallback

}

// ========================================
// VALIDATE COLOR
// ========================================

function safeColor(value, fallback) {

  return (

    typeof value === 'string' &&

    /^#[0-9a-fA-F]{6}$/.test(value)

  )

    ? value

    : fallback

}

// ========================================
// VALIDATE QUICK QUESTIONS
// ========================================

function safeQuickQuestions(value) {

  if (!Array.isArray(value)) {

    return [...defaultQuickQuestions]

  }

  const questions = []

  const uniqueQuestions = new Set()

  for (const question of value) {

    if (typeof question !== 'string') {

      continue

    }

    const cleaned = question.trim()

    if (

      !cleaned ||

      cleaned.length > 150

    ) {

      continue

    }

    const normalized =
      cleaned.toLowerCase()

    if (uniqueQuestions.has(normalized)) {

      continue

    }

    uniqueQuestions.add(normalized)

    questions.push(cleaned)

    if (questions.length >= 15) {

      break

    }

  }

  return questions

}

// ========================================
// GET CHATBOT SETTINGS FROM MONGODB
// ========================================

async function getChatbotSettings() {

  const settings = await Settings.findOne({

    key: 'gym-settings'

  })

    .select(chatbotSettingsFields.join(' '))

    .lean()

  const defaults = new Settings().toObject()

  const data = brandDefaults({ ...defaults, ...settings })

  // ======================================
  // GYM BRANDING
  // ======================================

  const gymName = safeString(

    data.gymName,

    'ManeForge Gym',

    100

  )

  const gymPrimaryColor = safeColor(

    data.primaryColor,

    '#C6FF00'

  )

  // ======================================
  // CHATBOT NAME
  // ======================================

  const chatbotName = safeString(

    data.chatbotName,

    `${gymName} Assistant`,

    160

  )

  // ======================================
  // DEFAULT WELCOME MESSAGE
  // ======================================

  const defaultWelcomeMessage =

    `Hello! 👋 Welcome to ${gymName}.

I'm your virtual gym assistant.

I can help you with free fitness accounts, membership plans, age eligibility, guardian approval, trainers, exercises, workouts, diet plans and more.

How can I help you today?`

  // ======================================
  // MEMORY DURATION
  // ======================================

  const memoryDurationMinutes =

    Number.isInteger(data.chatbotMemoryDuration) &&

    data.chatbotMemoryDuration >= 5 &&

    data.chatbotMemoryDuration <= 30

      ? data.chatbotMemoryDuration

      : 15

  // ======================================
  // CHATBOT POSITION
  // ======================================

  const position =

    [

      'bottom-right',

      'bottom-left'

    ].includes(data.chatbotPosition)

      ? data.chatbotPosition

      : 'bottom-right'

  // ======================================
  // RETURN SAFE CHATBOT SETTINGS
  // ======================================

  return {

    gymName,

    enabled: safeBoolean(

      data.chatbotEnabled,

      true

    ),

    name: chatbotName,

    subtitle: safeString(

      data.chatbotSubtitle,

      'Gym Support',

      60

    ),

    welcomeMessage: safeString(

      data.chatbotWelcomeMessage,

      defaultWelcomeMessage,

      1000

    ),

    placeholder: safeString(

      data.chatbotPlaceholder,

      'Ask me anything about the gym...',

      100

    ),

    primaryColor: safeColor(

      data.chatbotPrimaryColor,

      gymPrimaryColor

    ),

    showQuickQuestions: safeBoolean(

      data.chatbotShowQuickQuestions,

      true

    ),

    quickQuestions: safeQuickQuestions(

      data.chatbotQuickQuestions

    ),

    memoryEnabled: safeBoolean(

      data.chatbotMemoryEnabled,

      true

    ),

    memoryDurationMinutes,

    memoryDuration:

      memoryDurationMinutes * 60 * 1000,

    showMemoryIndicator: safeBoolean(

      data.chatbotShowMemoryIndicator,

      true

    ),

    position,

    showOnlineIndicator: safeBoolean(

      data.chatbotShowOnlineIndicator,

      true

    ),

    showBranding: safeBoolean(

      data.chatbotShowBranding,

      true

    )

  }

}

// ========================================
// CHECK CHATBOT AVAILABILITY
// ========================================

function isChatbotEnabled(config, settings) {

  return (

    config.enabled === true &&

    settings.enabled === true

  )

}

// ========================================
// GET CHATBOT STATUS
// GET /api/chatbot/status
// ========================================

export async function getChatbotStatus(req, res) {

  res.setHeader(

    'Cache-Control',

    'no-store'

  )

  try {

    // ====================================
    // GET ENVIRONMENT CONFIGURATION
    // ====================================

    const config = getChatbotConfig()

    // ====================================
    // GET DATABASE SETTINGS
    // ====================================

    const settings =
      await getChatbotSettings()

    // ====================================
    // CHECK FINAL AVAILABILITY
    // ====================================

    const enabled = isChatbotEnabled(

      config,

      settings

    )

    const aiAvailable =

      enabled && isAIAvailable()

    // ====================================
    // RETURN CHATBOT STATUS
    // ====================================

    return res.status(200).json({

      success: true,

      enabled,

      aiAvailable,

      memoryEnabled:

        enabled && settings.memoryEnabled,

      memoryDuration:

        settings.memoryDuration,

      memoryDurationMinutes:

        settings.memoryDurationMinutes,

      maxMessageLength:

        config.maxMessageLength,

      supportedLanguages: aiAvailable

        ? config.supportedLanguages

        : ['English', 'Basic Roman Urdu'],

      // ==================================
      // PUBLIC CHATBOT APPEARANCE
      // ==================================

      settings: {

        gymName: settings.gymName,

        name: settings.name,

        subtitle: settings.subtitle,

        welcomeMessage:

          settings.welcomeMessage,

        placeholder: settings.placeholder,

        primaryColor: settings.primaryColor,

        position: settings.position,

        showQuickQuestions:

          settings.showQuickQuestions,

        quickQuestions:

          settings.quickQuestions.filter(

            question =>

              question.length <=

              config.maxMessageLength

          ),

        showMemoryIndicator:

          settings.showMemoryIndicator,

        showOnlineIndicator:

          settings.showOnlineIndicator,

        showBranding:

          settings.showBranding

      }

    })

  } catch (error) {

    console.error(

      'Chatbot status error:',

      error.name

    )

    return res.status(500).json({

      success: false,

      enabled: false,

      message: 'Unable to get chatbot status'

    })

  }

}

// ========================================
// VALIDATE INCOMING CONVERSATION MEMORY
// ========================================

function getIncomingMemory(memory, settings) {

  // Memory disabled by administrator

  if (!settings.memoryEnabled) {

    return createChatbotMemory()

  }

  // Invalid memory structure

  if (

    !memory ||

    typeof memory !== 'object' ||

    Array.isArray(memory) ||

    typeof memory.lastTopic !== 'string' ||

    !Number.isSafeInteger(memory.updatedAt)

  ) {

    return createChatbotMemory()

  }

  const age = Date.now() - memory.updatedAt

  // Expired or invalid timestamp

  if (

    age < 0 ||

    age > settings.memoryDuration

  ) {

    return createChatbotMemory()

  }

  // Topic validation is also performed
  // inside chatbotMemory.js

  return {

    lastTopic: memory.lastTopic,

    updatedAt: memory.updatedAt

  }

}

// ========================================
// SEND CHATBOT MESSAGE
// POST /api/chatbot/message
// ========================================

export async function sendChatbotMessage(
  req,
  res
) {

  res.setHeader(

    'Cache-Control',

    'no-store'

  )

  try {

    const config = getChatbotConfig()

    // ====================================
    // SERVER-LEVEL CHATBOT PROTECTION
    // ====================================

    if (!config.enabled) {

      return res.status(503).json({

        success: false,

        message:

          'Chatbot is currently unavailable'

      })

    }

    // ====================================
    // VALIDATE REQUEST BODY
    // ====================================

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

    // ====================================
    // REJECT UNKNOWN REQUEST FIELDS
    // ====================================

    const invalidFields = Object.keys(

      req.body

    ).filter(

      field => !allowedFields.has(field)

    )

    if (invalidFields.length > 0) {

      return res.status(400).json({

        success: false,

        message: 'Unsupported request fields'

      })

    }

    // ====================================
    // EXTRACT MESSAGE AND MEMORY
    // ====================================

    const {

      message,

      memory = createChatbotMemory()

    } = req.body

    // ====================================
    // VALIDATE USER MESSAGE
    // ====================================

    const validation =

      validateChatbotMessage(message)

    if (!validation.valid) {

      return res.status(400).json({

        success: false,

        message: validation.error

      })

    }

    const cleanMessage = validation.message

    // ====================================
    // GET ADMIN CHATBOT SETTINGS
    // ====================================

    const settings =

      await getChatbotSettings()

    // ====================================
    // ADMIN-LEVEL CHATBOT PROTECTION
    // ====================================

    if (!isChatbotEnabled(config, settings)) {

      return res.status(503).json({

        success: false,

        message:

          'Chatbot has been disabled by the gym administration'

      })

    }

    // ====================================
    // VALIDATE CONVERSATION MEMORY
    // ====================================

    const incomingMemory = getIncomingMemory(

      memory,

      settings

    )

    // ====================================
    // PREPARE CHATBOT MESSAGE
    // ====================================

    const preparedMessage =

      settings.memoryEnabled

        ? prepareChatbotMessage(

            cleanMessage,

            incomingMemory,

            settings.memoryDuration

          )

        : {

            originalMessage: cleanMessage,

            resolvedMessage: cleanMessage,

            isFollowUp: false,

            needsClarification: false,

            memory: createChatbotMemory()

          }

    // ====================================
    // HANDLE UNCLEAR FOLLOW-UP QUESTIONS
    // ====================================

    if (preparedMessage.needsClarification) {

      return res.status(200).json({

        success: true,

        reply:

          `Could you tell me which topic you are referring to?

I can help you with:

• Free fitness accounts
• Gym membership plans
• Age eligibility
• Guardian approval
• Exercise library
• Workout library
• Diet plans
• Trainers
• Payments and attendance
• Registration and login

Please mention the topic so I can give you the relevant information about ${settings.gymName}.`,

        page: null,

        source: 'fallback',

        memory: preparedMessage.memory,

        memoryEnabled:

          settings.memoryEnabled,

        memoryDuration:

          settings.memoryDuration,

        isFollowUp: true,

        needsClarification: true,

        timestamp: new Date().toISOString()

      })

    }

    // ====================================
    // GET PUBLIC GYM INFORMATION
    // ====================================

    const context =

      await getChatbotContext()

    // ====================================
    // GENERATE CHATBOT RESPONSE
    // ====================================

    const result =

      await generateChatbotResponse(

        preparedMessage.resolvedMessage,

        context

      )

    // ====================================
    // VALIDATE GENERATED RESPONSE
    // ====================================

    if (

      !result ||

      typeof result.reply !== 'string' ||

      !result.reply.trim()

    ) {

      return res.status(502).json({

        success: false,

        message:

          'Unable to generate chatbot response'

      })

    }

    // ====================================
    // LIMIT RESPONSE LENGTH
    // ====================================

    const reply = result.reply

      .trim()

      .slice(0, config.maxResponseLength)

    // ====================================
    // VALIDATE NAVIGATION PAGE
    // ====================================

    const page =

      typeof result.page === 'string' &&

      allowedPages.has(result.page)

        ? result.page

        : null

    // ====================================
    // VALIDATE RESPONSE SOURCE
    // ====================================

    const source =

      result.source === 'ai'

        ? 'ai'

        : 'fallback'

    // ====================================
    // FINAL CONVERSATION MEMORY
    // ====================================

    const finalMemory =

      settings.memoryEnabled

        ? preparedMessage.memory

        : createChatbotMemory()

    // ====================================
    // RETURN FINAL CHATBOT RESPONSE
    // ====================================

    return res.status(200).json({

      success: true,

      reply,

      page,

      source,

      memory: finalMemory,

      memoryEnabled:

        settings.memoryEnabled,

      memoryDuration:

        settings.memoryDuration,

      isFollowUp:

        preparedMessage.isFollowUp,

      needsClarification: false,

      timestamp: new Date().toISOString()

    })

  } catch (error) {

    // Never log user messages,
    // passwords, OTPs or private information

    console.error(

      'Chatbot message error:',

      error.name

    )

    return res.status(500).json({

      success: false,

      message:

        'Something went wrong. Please try again later.'

    })

  }

}
