import express from 'express'

import {
  getChatbotStatus,
  sendChatbotMessage
} from '../controllers/chatbotController.js'

import {
  chatbotMessageLimiter,
  chatbotHourlyLimiter,
  chatbotStatusLimiter
} from '../middleware/chatbotRateLimiter.js'

// ========================================
// INITIALIZE ROUTER
// ========================================

const router = express.Router()

// ========================================
// DISABLE RESPONSE CACHING
// ========================================

router.use((req, res, next) => {

  res.set('Cache-Control', 'no-store')

  next()

})

// ========================================
// GET CHATBOT STATUS
// ========================================

router.get(

  '/status',

  chatbotStatusLimiter,

  getChatbotStatus

)

// ========================================
// SEND CHATBOT MESSAGE
// ========================================

router.post(

  '/message',

  chatbotMessageLimiter,

  chatbotHourlyLimiter,

  sendChatbotMessage

)

// ========================================
// EXPORT ROUTER
// ========================================

export default router