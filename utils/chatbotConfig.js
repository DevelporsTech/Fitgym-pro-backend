// ========================================
// CHATBOT CONFIGURATION
// ========================================

export function getChatbotConfig() {

  const messageLength = Number(
    process.env.CHATBOT_MAX_MESSAGE_LENGTH || 500
  )

  return {

    enabled:
      process.env.CHATBOT_ENABLED === 'true',

    aiEnabled:
      process.env.CHATBOT_AI_ENABLED === 'true',

    maxMessageLength:
      Number.isSafeInteger(messageLength)
      && messageLength >= 1
      && messageLength <= 1000
        ? messageLength
        : 500,

    maxResponseLength: 2000,

    requestTimeout: 15000,

    supportedLanguages: [
      'English',
      'Roman Urdu'
    ]

  }

}

// ========================================
// VALIDATE CHATBOT MESSAGE
// ========================================

export function validateChatbotMessage(message) {

  const config = getChatbotConfig()

  if (typeof message !== 'string') {

    return {
      valid: false,
      error: 'Message must be a string'
    }

  }

  const cleanMessage = message.trim()

  if (!cleanMessage) {

    return {
      valid: false,
      error: 'Please enter a message'
    }

  }

  if (cleanMessage.length > config.maxMessageLength) {

    return {
      valid: false,
      error: `Message cannot exceed ${config.maxMessageLength} characters`
    }

  }

  return {
    valid: true,
    message: cleanMessage
  }

}