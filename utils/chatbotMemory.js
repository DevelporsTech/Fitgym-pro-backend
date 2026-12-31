import {
  detectIntent,
  normalizeIntentText
} from './chatbotIntent.js'

// ========================================
// MEMORY CONFIGURATION
// ========================================

const DEFAULT_MEMORY_DURATION = 15 * 60 * 1000

const MIN_MEMORY_DURATION = 5 * 60 * 1000

const MAX_MEMORY_DURATION = 30 * 60 * 1000

// ========================================
// SUPPORTED TOPICS
// ========================================

const topics = {

  free_account: 'free fitness account',
  membership: 'membership plans',
  eligibility: 'age eligibility',
  guardian: 'guardian approval',
  diet: 'diet plans',
  exercise: 'exercise library',
  workout: 'workout library',
  trainers: 'trainers',
  registration: 'registration',
  login: 'login',
  password_recovery: 'forgot password',
  otp: 'otp verification',
  payment: 'membership payment',
  attendance: 'attendance',
  complaints: 'complaints',
  renewal: 'membership renewal',
  activation: 'membership activation',
  dashboard: 'member dashboard',
  timings: 'gym timings',
  location: 'gym location',
  contact: 'contact information',
  gallery: 'gym gallery'

}

// ========================================
// FOLLOW-UP QUESTIONS
// ========================================

const followUpQuestions = {

  details: [

    'tell me more',
    'tell me more about it',
    'explain more',
    'more information',
    'give me details',
    'more details',
    'explain it',
    'explain that',
    'what is it',
    'how does it work',
    'how does that work',
    'tell me about it',
    'explain again',
    'can you explain it',
    'aur batao',
    'dobara batao',
    'iske bare mein batao'

  ],

  price: [

    'what is its price',
    'what is the price',
    'what is the cost',
    'how much is it',
    'how much does it cost',
    'is it free',
    'is that free',
    'do i need to pay',
    'do i have to pay',
    'is it paid',
    'how much',
    'what are its charges',
    'kitne paise',
    'kitni fees',
    'kya ye free hai',
    'kitna kharcha hai'

  ],

  process: [

    'how can i apply',
    'how do i apply',
    'how can i get it',
    'how can i create it',
    'how do i create it',
    'how can i use it',
    'how do i use it',
    'how can i access it',
    'how can i start',
    'how do i start',
    'how can i do that',
    'what should i do',
    'what is the process',
    'what are the steps',
    'how can i register for it',
    'kaise karun',
    'kaise milega',
    'kaise banaun'

  ],

  requirements: [

    'what are the requirements',
    'what do i need',
    'am i eligible',
    'can anyone apply',
    'who can apply',
    'is approval required',
    'do i need approval',
    'is age required',
    'is there an age limit',
    'what is the age limit',
    'do i need permission'

  ],

  availability: [

    'is it available',
    'can i access it',
    'where can i find it',
    'where is it',
    'show me',
    'show it',
    'open it',
    'take me there',
    'where can i see it',
    'kahan milega',
    'kahan hai'

  ],

  benefits: [

    'what are its benefits',
    'what are the benefits',
    'what does it include',
    'what will i get',
    'what are its features',
    'what are the advantages',
    'why should i use it',
    'what can i do with it'

  ],

  joinLater: [

    'can i join the gym later',
    'can i join later',
    'can i upgrade later',
    'can i buy membership later'

  ]

}

// ========================================
// VALIDATE MEMORY DURATION
// ========================================

export function normalizeMemoryDuration(
  duration
) {

  if (

    !Number.isSafeInteger(duration) ||

    duration < MIN_MEMORY_DURATION ||

    duration > MAX_MEMORY_DURATION ||

    duration % 60000 !== 0

  ) {

    return DEFAULT_MEMORY_DURATION

  }

  return duration

}

// ========================================
// CHECK SUPPORTED TOPIC
// ========================================

function isValidTopic(topic) {

  return (

    typeof topic === 'string' &&

    Object.hasOwn(topics, topic)

  )

}

// ========================================
// CREATE EMPTY MEMORY
// ========================================

export function createChatbotMemory() {

  return {

    lastTopic: null,

    updatedAt: null

  }

}

// ========================================
// VALIDATE CONVERSATION MEMORY
// ========================================

export function validateChatbotMemory(

  memory,

  duration = DEFAULT_MEMORY_DURATION

) {

  const memoryDuration =
    normalizeMemoryDuration(duration)

  if (

    !memory ||

    typeof memory !== 'object' ||

    Array.isArray(memory)

  ) {

    return createChatbotMemory()

  }

  const updatedAt = memory.updatedAt

  const now = Date.now()

  if (

    !isValidTopic(memory.lastTopic) ||

    !Number.isSafeInteger(updatedAt) ||

    updatedAt <= 0 ||

    updatedAt > now ||

    now - updatedAt >= memoryDuration

  ) {

    return createChatbotMemory()

  }

  return {

    lastTopic: memory.lastTopic,

    updatedAt

  }

}

// ========================================
// NORMALIZE FOLLOW-UP TEXT
// ========================================

function normalizeFollowUpText(message) {

  return normalizeIntentText(message)

    .replace(/^please\s+/, '')

    .replace(/\s+please$/, '')

    .trim()

}

// ========================================
// IDENTIFY FOLLOW-UP TYPE
// ========================================

export function detectFollowUp(message) {

  const text =
    normalizeFollowUpText(message)

  if (!text) return null

  for (

    const [type, phrases]

    of Object.entries(followUpQuestions)

  ) {

    const matched = phrases.some(phrase =>

      text === normalizeFollowUpText(phrase)

    )

    if (matched) {

      return type

    }

  }

  return null

}

// ========================================
// DETECT CURRENT TOPIC
// ========================================

export function detectMemoryTopic(message) {

  const text = normalizeIntentText(message)

  if (!text) return null

  function matches(...phrases) {

    return phrases.some(phrase =>

      ` ${text} `.includes(

        ` ${normalizeIntentText(phrase)} `

      )

    )

  }

  // Guardian approval

  if (matches(

    'guardian',
    'parent approval',
    'parental consent',
    'legal guardian',
    'guardian approval'

  )) return 'guardian'

  // Age eligibility

  if (matches(

    'eligibility',
    'eligible',
    'age',
    'age limit',
    'age verification',
    'age requirement',
    'minor',
    'adult',
    'under 18'

  )) return 'eligibility'

  // Password recovery

  if (matches(

    'forgot password',
    'forgot my password',
    'reset password',
    'password recovery',
    'change password'

  )) return 'password_recovery'

  // Email verification

  if (matches(

    'otp',
    'email verification',
    'verification code',
    'verify email'

  )) return 'otp'

  // Free fitness account

  if (matches(

    'free fitness account',
    'free account',
    'fitness account',
    'fitness only',
    'without membership',
    'free registration'

  )) return 'free_account'

  // Membership renewal

  if (matches(

    'renew',
    'renewal',
    'expired membership',
    'membership expiry',
    'extend membership'

  )) return 'renewal'

  // Membership activation

  if (matches(

    'membership activation',
    'activate membership',
    'pending membership',
    'membership status',
    'membership approval'

  )) return 'activation'

  // Payment

  if (matches(

    'payment',
    'payments',
    'payment proof',
    'receipt',
    'payment method'

  )) return 'payment'

  // Diet library

  if (matches(

    'diet',
    'diets',
    'nutrition',
    'meal',
    'meals',
    'diet plans'

  )) return 'diet'

  // Workout library

  if (matches(

    'workout',
    'workouts',
    'training routine',
    'workout library'

  )) return 'workout'

  // Exercise library

  if (matches(

    'exercise',
    'exercises',
    'exercise library'

  )) return 'exercise'

  // Trainers

  if (matches(

    'trainer',
    'trainers',
    'coach',
    'coaches',
    'instructor'

  )) return 'trainers'

  // Attendance

  if (matches(

    'attendance',
    'attendance record',
    'hazri'

  )) return 'attendance'

  // Complaints

  if (matches(

    'complaint',
    'complaints',
    'shikayat'

  )) return 'complaints'

  // Registration

  if (matches(

    'register',
    'registration',
    'sign up',
    'signup',
    'create account',
    'create an account'

  )) return 'registration'

  // Login

  if (matches(

    'login',
    'log in',
    'sign in',
    'signin'

  )) return 'login'

  // Dashboard

  if (matches(

    'dashboard',
    'profile',
    'member panel'

  )) return 'dashboard'

  // Gym timings

  if (matches(

    'timings',
    'gym hours',
    'opening time',
    'closing time',
    'working days',
    'when does the gym open'

  )) return 'timings'

  // Location

  if (matches(

    'location',
    'address',
    'where is the gym'

  )) return 'location'

  // Contact information

  if (matches(

    'contact',
    'phone number',
    'email address',
    'whatsapp'

  )) return 'contact'

  // Gallery

  if (matches(

    'gallery',
    'photos',
    'pictures'

  )) return 'gallery'

  // Membership plans

  if (matches(

    'membership',
    'membership plans',
    'fees',
    'packages',
    'pricing',
    'basic plan',
    'standard plan',
    'premium plan'

  )) return 'membership'

  // ======================================
  // FUZZY INTENT RECOGNITION
  // ======================================

  const detected = detectIntent(text)

  if (

    detected &&

    detected.confidence >= 0.82 &&

    isValidTopic(detected.intent)

  ) {

    return detected.intent

  }

  return null

}

// ========================================
// RESOLVE FOLLOW-UP QUESTIONS
// ========================================

function resolveFollowUp(topic, type) {

  if (!isValidTopic(topic)) {

    return null

  }

  const topicName = topics[topic]

  // ======================================
  // FREE FITNESS ACCOUNT
  // ======================================

  if (topic === 'free_account') {

    if (type === 'price') {

      return 'is a free fitness account free'

    }

    if (type === 'process') {

      return 'how to create a free fitness account'

    }

    if (type === 'joinLater') {

      return 'free fitness account membership later'

    }

    if (type === 'requirements') {

      return 'free fitness account registration'

    }

    if (type === 'benefits') {

      return 'free fitness account features'

    }

    return topicName

  }

  // ======================================
  // GYM MEMBERSHIP
  // ======================================

  if (topic === 'membership') {

    if (type === 'price') {

      return 'membership plans and prices'

    }

    if (type === 'process') {

      return 'how to register and join the gym'

    }

    if (type === 'requirements') {

      return 'membership age eligibility'

    }

    if (type === 'benefits') {

      return 'membership plans and features'

    }

    return topicName

  }

  // ======================================
  // AGE ELIGIBILITY
  // ======================================

  if (topic === 'eligibility') {

    return 'membership age eligibility requirements'

  }

  // ======================================
  // GUARDIAN APPROVAL
  // ======================================

  if (topic === 'guardian') {

    return 'guardian approval process'

  }

  // ======================================
  // FITNESS LIBRARIES
  // ======================================

  if (

    ['diet', 'exercise', 'workout'].includes(topic)

  ) {

    if (type === 'price') {

      return `free fitness account ${topicName}`

    }

    return topicName

  }

  // ======================================
  // TRAINERS
  // ======================================

  if (topic === 'trainers') {

    if (type === 'price') {

      // Trainer fees are not available
      // in the current public trainer model

      return 'gym contact information'

    }

    return 'trainers'

  }

  // ======================================
  // REGISTRATION
  // ======================================

  if (topic === 'registration') {

    return 'account registration process'

  }

  // ======================================
  // PASSWORD RECOVERY
  // ======================================

  if (topic === 'password_recovery') {

    return 'forgot password recovery'

  }

  // ======================================
  // EMAIL VERIFICATION
  // ======================================

  if (topic === 'otp') {

    return 'otp email verification'

  }

  // ======================================
  // PAYMENT
  // ======================================

  if (topic === 'payment') {

    return 'membership payment information'

  }

  // ======================================
  // MEMBERSHIP RENEWAL
  // ======================================

  if (topic === 'renewal') {

    return 'membership renewal'

  }

  // ======================================
  // MEMBERSHIP ACTIVATION
  // ======================================

  if (topic === 'activation') {

    return 'membership activation requirements'

  }

  // ======================================
  // GENERAL TOPIC RESOLUTION
  // ======================================

  return topicName

}

// ========================================
// PREPARE MESSAGE WITH MEMORY
// ========================================

export function prepareChatbotMessage(

  message,

  previousMemory,

  duration = DEFAULT_MEMORY_DURATION

) {

  const originalMessage =

    typeof message === 'string'

      ? message.trim()

      : ''

  // Validate administrator memory duration

  const memoryDuration =
    normalizeMemoryDuration(duration)

  // Validate previous memory

  const memory = validateChatbotMemory(

    previousMemory,

    memoryDuration

  )

  // Detect follow-up question

  const followUpType = detectFollowUp(

    originalMessage

  )

  // ======================================
  // FOLLOW-UP WITH VALID MEMORY
  // ======================================

  if (followUpType && memory.lastTopic) {

    const resolvedMessage = resolveFollowUp(

      memory.lastTopic,

      followUpType

    )

    if (resolvedMessage) {

      return {

        originalMessage,

        resolvedMessage,

        isFollowUp: true,

        needsClarification: false,

        memory: {

          lastTopic: memory.lastTopic,

          updatedAt: Date.now()

        }

      }

    }

  }

  // ======================================
  // FOLLOW-UP WITHOUT VALID MEMORY
  // ======================================

  if (followUpType && !memory.lastTopic) {

    return {

      originalMessage,

      resolvedMessage: originalMessage,

      isFollowUp: true,

      needsClarification: true,

      memory: createChatbotMemory()

    }

  }

  // ======================================
  // DETECT NEW CONVERSATION TOPIC
  // ======================================

  const currentTopic = detectMemoryTopic(

    originalMessage

  )

  // ======================================
  // RETURN PREPARED MESSAGE
  // ======================================

  return {

    originalMessage,

    resolvedMessage: originalMessage,

    isFollowUp: false,

    needsClarification: false,

    memory: currentTopic

      ? {

          lastTopic: currentTopic,

          updatedAt: Date.now()

        }

      : memory

  }

}