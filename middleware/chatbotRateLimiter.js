import rateLimit from 'express-rate-limit'

// ========================================
// CHATBOT MESSAGE RATE LIMITER
// ========================================

export const chatbotMessageLimiter = rateLimit({

  windowMs: 60 * 1000,

  limit: 10,

  standardHeaders: true,

  legacyHeaders: false,

  skipSuccessfulRequests: false,

  skipFailedRequests: false,

  handler: (req, res) => {

    res.set('Cache-Control', 'no-store')

    return res.status(429).json({

      success: false,

      message:
        'Too many messages. Please wait a moment before sending another message.'

    })

  }

})

// ========================================
// CHATBOT LONG WINDOW RATE LIMITER
// ========================================

export const chatbotHourlyLimiter = rateLimit({

  windowMs: 60 * 60 * 1000,

  limit: 60,

  standardHeaders: true,

  legacyHeaders: false,

  skipSuccessfulRequests: false,

  skipFailedRequests: false,

  handler: (req, res) => {

    res.set('Cache-Control', 'no-store')

    return res.status(429).json({

      success: false,

      message:
        'Hourly chatbot message limit reached. Please try again later.'

    })

  }

})

// ========================================
// CHATBOT STATUS RATE LIMITER
// ========================================

export const chatbotStatusLimiter = rateLimit({

  windowMs: 60 * 1000,

  limit: 30,

  standardHeaders: true,

  legacyHeaders: false,

  handler: (req, res) => {

    res.set('Cache-Control', 'no-store')

    return res.status(429).json({

      success: false,

      message:
        'Too many status requests. Please try again later.'

    })

  }

})