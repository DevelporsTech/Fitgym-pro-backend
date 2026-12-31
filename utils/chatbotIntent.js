// ========================================
// CHATBOT INTENT CONFIGURATION
// ========================================

const MIN_CONFIDENCE = 0.82

// ========================================
// COMMON SPELLING CORRECTIONS
// ========================================

const corrections = {

  hlep: 'help',
  halp: 'help',
  helo: 'hello',
  helloo: 'hello',
  hii: 'hi',
  heyy: 'hey',
  plz: 'please',
  pls: 'please',
  u: 'you',
  ur: 'your',
  r: 'are',
  thx: 'thanks',
  wht: 'what',
  wat: 'what',
  hw: 'how',
  cn: 'can',
  undrstand: 'understand',
  membrship: 'membership',
  memberhip: 'membership',
  memebership: 'membership',
  fitnes: 'fitness',
  excercise: 'exercise',
  excercises: 'exercises',
  exersice: 'exercise',
  workot: 'workout',
  workots: 'workouts',
  diat: 'diet',
  deit: 'diet',
  traner: 'trainer',
  trainner: 'trainer',
  paymnt: 'payment',
  attendence: 'attendance',
  eligibilty: 'eligibility',
  gaurdian: 'guardian',
  regestration: 'registration',
  registar: 'register',
  pasword: 'password',
  locaton: 'location',
  timmings: 'timings',
  complant: 'complaint'

}

// ========================================
// NORMALIZE TEXT
// ========================================

export function normalizeIntentText(value) {

  return String(value || '')

    .toLowerCase()

    .replace(/['’]/g, '')

    .replace(/[^\p{L}\p{N}\s]/gu, ' ')

    .replace(/\s+/g, ' ')

    .trim()

    .split(' ')

    .map(word =>

      Object.hasOwn(corrections, word)
        ? corrections[word]
        : word

    )

    .join(' ')

}

// ========================================
// INTENT KNOWLEDGE DATABASE
// ========================================

const intents = [

  {
    name: 'greeting',
    canonical: 'hello',
    phrases: [
      'hello',
      'hi',
      'hey',
      'hi there',
      'hello there',
      'greetings',
      'hello chatbot'
    ]
  },

  {
    name: 'islamic_greeting',
    canonical: 'assalam o alaikum',
    phrases: [
      'salam',
      'aoa',
      'assalamualaikum',
      'assalam o alaikum',
      'assalamu alaikum',
      'asalamualaikum'
    ]
  },

  {
    name: 'wellbeing',
    canonical: 'how are you',
    phrases: [
      'how are you',
      'how are you doing',
      'how are you today',
      'how are you feeling',
      'how is everything',
      'how is it going',
      'how is your day',
      'kese ho',
      'kaise ho',
      'kya haal hai',
      'kia hal hai',
      'ap kese hain'
    ]
  },

  {
    name: 'assistance',
    canonical: 'how can you help me',
    phrases: [
      'help',
      'help me',
      'how can i',
      'how can you',
      'how can you help me',
      'how can i help',
      'how can i or you help me',
      'how can you assist me',
      'can you help me',
      'can you guide me',
      'could you help me',
      'i need help',
      'i need your help',
      'what can you do',
      'what can i ask',
      'what should i ask',
      'what are your capabilities',
      'what services do you provide',
      'can i ask something',
      'mujhe help chahiye',
      'meri madad karo',
      'ap meri madad kese kar sakte ho'
    ]
  },

  {
    name: 'identity',
    canonical: 'who are you',
    phrases: [
      'who are you',
      'what are you',
      'what is your name',
      'whats your name',
      'introduce yourself',
      'tell me about yourself',
      'tum kon ho',
      'ap kon ho'
    ]
  },

  {
    name: 'happy',
    canonical: 'i am happy',
    phrases: [
      'happy',
      'i am happy',
      'im happy',
      'i feel happy',
      'i am excited',
      'i feel great',
      'i am proud',
      'main khush hoon'
    ]
  },

  {
    name: 'sad',
    canonical: 'i am sad',
    phrases: [
      'sad',
      'upset',
      'unhappy',
      'lonely',
      'i am sad',
      'im sad',
      'i feel sad',
      'i feel lonely',
      'i am disappointed',
      'i am not happy',
      'main udas hoon'
    ]
  },

  {
    name: 'stress',
    canonical: 'i am stressed',
    phrases: [
      'stressed',
      'worried',
      'anxious',
      'nervous',
      'i am stressed',
      'i feel stressed',
      'i am worried',
      'i feel overwhelmed',
      'main pareshan hoon',
      'tension hai'
    ]
  },

  {
    name: 'anger',
    canonical: 'i am angry',
    phrases: [
      'angry',
      'frustrated',
      'annoyed',
      'i am angry',
      'i feel angry',
      'i am frustrated',
      'mujhe gussa aa raha hai'
    ]
  },

  {
    name: 'tired',
    canonical: 'i am tired',
    phrases: [
      'tired',
      'sleepy',
      'exhausted',
      'i am tired',
      'i feel tired',
      'i need rest',
      'i have no energy',
      'main thak gaya hoon'
    ]
  },

  {
    name: 'motivation',
    canonical: 'motivate me',
    phrases: [
      'motivate me',
      'motivation',
      'encourage me',
      'i need motivation',
      'i feel discouraged',
      'i lost motivation',
      'i need encouragement'
    ]
  },

  {
    name: 'gratitude',
    canonical: 'thank you',
    phrases: [
      'thanks',
      'thank you',
      'thankyou',
      'thanks a lot',
      'thank you so much',
      'many thanks',
      'shukriya',
      'bohat shukriya',
      'jazakallah'
    ]
  },

  {
    name: 'apology',
    canonical: 'sorry',
    phrases: [
      'sorry',
      'i am sorry',
      'my mistake',
      'my bad',
      'apologies',
      'maaf karna'
    ]
  },

  {
    name: 'compliment',
    canonical: 'good job',
    phrases: [
      'good job',
      'well done',
      'amazing',
      'awesome',
      'excellent',
      'you are helpful',
      'you are amazing',
      'nice chatbot',
      'zabardast'
    ]
  },

  {
    name: 'joke',
    canonical: 'tell me a joke',
    phrases: [
      'joke',
      'tell me a joke',
      'tell a joke',
      'make me laugh',
      'say something funny',
      'joke sunao'
    ]
  },

  {
    name: 'free_account',
    canonical: 'free fitness account',
    phrases: [
      'free fitness account',
      'free account',
      'fitness only account',
      'fitness account',
      'can i create a free account',
      'is registration free',
      'what is a free fitness account',
      'account without membership',
      'free fitness features',
      'muft account'
    ]
  },

  {
    name: 'membership',
    canonical: 'membership plans',
    phrases: [
      'membership',
      'membership plans',
      'gym membership',
      'membership fees',
      'membership prices',
      'gym packages',
      'gym charges',
      'monthly fee',
      'how much does membership cost',
      'kitni fees',
      'kitne paise'
    ]
  },

  {
    name: 'eligibility',
    canonical: 'age eligibility',
    phrases: [
      'age eligibility',
      'membership eligibility',
      'age limit',
      'minimum age',
      'age requirement',
      'is age eligibility required',
      'adult membership',
      'minor membership',
      'age verification'
    ]
  },

  {
    name: 'guardian',
    canonical: 'guardian approval',
    phrases: [
      'guardian approval',
      'parent approval',
      'parental consent',
      'guardian permission',
      'legal guardian',
      'how does guardian approval work',
      'guardian verification'
    ]
  },

  {
    name: 'diet',
    canonical: 'diet plans',
    phrases: [
      'diet',
      'diet plan',
      'diet plans',
      'diet library',
      'nutrition',
      'nutrition education',
      'meal ideas',
      'balanced meals',
      'healthy food',
      'breakfast ideas',
      'dinner ideas',
      'khana'
    ]
  },

  {
    name: 'exercise',
    canonical: 'exercise library',
    phrases: [
      'exercise',
      'exercises',
      'exercise library',
      'available exercises',
      'exercise information',
      'exercise categories',
      'show me exercises',
      'gym equipment'
    ]
  },

  {
    name: 'workout',
    canonical: 'workout library',
    phrases: [
      'workout',
      'workouts',
      'workout plans',
      'workout library',
      'training routines',
      'available workouts',
      'show me workouts',
      'fitness routines'
    ]
  },

  {
    name: 'trainers',
    canonical: 'trainers',
    phrases: [
      'trainer',
      'trainers',
      'coach',
      'coaches',
      'personal trainer',
      'available trainers',
      'trainer information',
      'trainer experience',
      'trainer availability',
      'who are your trainers'
    ]
  },

  {
    name: 'registration',
    canonical: 'registration',
    phrases: [
      'register',
      'registration',
      'sign up',
      'signup',
      'create account',
      'create an account',
      'how can i register',
      'how do i join',
      'account banana'
    ]
  },

  {
    name: 'login',
    canonical: 'login',
    phrases: [
      'login',
      'log in',
      'sign in',
      'signin',
      'access account',
      'login problem',
      'how can i login',
      'cannot login'
    ]
  },

  {
    name: 'password_recovery',
    canonical: 'forgot password',
    phrases: [
      'forgot password',
      'forgot my password',
      'reset password',
      'recover password',
      'password recovery',
      'password bhool gaya'
    ]
  },

  {
    name: 'otp',
    canonical: 'otp verification',
    phrases: [
      'otp',
      'otp verification',
      'verification code',
      'email verification',
      'verify email',
      'resend otp',
      'otp not received',
      'otp expired'
    ]
  },

  {
    name: 'payment',
    canonical: 'payment information',
    phrases: [
      'payment',
      'payments',
      'payment method',
      'membership payment',
      'how can i pay',
      'payment proof',
      'payment receipt',
      'bank transfer',
      'payment verification'
    ]
  },

  {
    name: 'attendance',
    canonical: 'attendance',
    phrases: [
      'attendance',
      'attendance record',
      'attendance history',
      'check attendance',
      'gym attendance',
      'hazri'
    ]
  },

  {
    name: 'complaints',
    canonical: 'complaints',
    phrases: [
      'complaint',
      'complaints',
      'submit complaint',
      'report issue',
      'report problem',
      'complaint status',
      'shikayat'
    ]
  },

  {
    name: 'renewal',
    canonical: 'membership renewal',
    phrases: [
      'renew membership',
      'membership renewal',
      'membership expiry',
      'expired membership',
      'extend membership',
      'renewal'
    ]
  },

  {
    name: 'activation',
    canonical: 'membership activation',
    phrases: [
      'membership activation',
      'activate membership',
      'pending membership',
      'membership status',
      'membership approval'
    ]
  },

  {
    name: 'dashboard',
    canonical: 'member dashboard',
    phrases: [
      'dashboard',
      'member dashboard',
      'member panel',
      'member features',
      'account features',
      'profile management'
    ]
  },

  {
    name: 'timings',
    canonical: 'gym timings',
    phrases: [
      'gym timings',
      'opening time',
      'closing time',
      'gym hours',
      'working days',
      'when does the gym open',
      'when does the gym close',
      'gym kab khulta hai',
      'gym kab band hota hai'
    ]
  },

  {
    name: 'location',
    canonical: 'gym location',
    phrases: [
      'location',
      'gym location',
      'address',
      'gym address',
      'where is the gym',
      'where are you located',
      'gym kahan hai'
    ]
  },

  {
    name: 'contact',
    canonical: 'contact information',
    phrases: [
      'contact',
      'contact information',
      'contact number',
      'phone number',
      'email address',
      'how can i contact you',
      'gym contact',
      'rabta'
    ]
  },

  {
    name: 'gallery',
    canonical: 'gym gallery',
    phrases: [
      'gallery',
      'gym gallery',
      'gym photos',
      'gym pictures',
      'gym images',
      'show gym photos'
    ]
  },

  {
    name: 'farewell',
    canonical: 'goodbye',
    phrases: [
      'bye',
      'goodbye',
      'bye bye',
      'see you later',
      'take care',
      'allah hafiz',
      'khuda hafiz'
    ]
  }

]

// ========================================
// LEVENSHTEIN DISTANCE
// ========================================

function levenshteinDistance(a, b) {

  let previous = Array.from(

    { length: b.length + 1 },

    (_, index) => index

  )

  for (let i = 1; i <= a.length; i++) {

    const current = [i]

    for (let j = 1; j <= b.length; j++) {

      const cost =
        a[i - 1] === b[j - 1] ? 0 : 1

      current[j] = Math.min(

        current[j - 1] + 1,

        previous[j] + 1,

        previous[j - 1] + cost

      )

    }

    previous = current

  }

  return previous[b.length]

}

// ========================================
// CALCULATE TEXT SIMILARITY
// ========================================

function calculateSimilarity(a, b) {

  if (a === b) return 1

  const maxLength = Math.max(
    a.length,
    b.length
  )

  if (!maxLength) return 0

  return 1 - (
    levenshteinDistance(a, b) / maxLength
  )

}

// ========================================
// WORD OVERLAP
// ========================================

function calculateWordOverlap(a, b) {

  const first = new Set(
    a.split(' ').filter(Boolean)
  )

  const second = new Set(
    b.split(' ').filter(Boolean)
  )

  const common = [...first].filter(

    word => second.has(word)

  ).length

  const total = new Set([

    ...first,
    ...second

  ]).size

  return total ? common / total : 0

}

// ========================================
// CALCULATE INTENT SCORE
// ========================================

function calculateScore(message, phrase) {

  if (message === phrase) {

    return 1

  }

  // Avoid fuzzy matching very short words

  if (message.length < 5 || phrase.length < 5) {

    return 0

  }

  const similarity = calculateSimilarity(
    message,
    phrase
  )

  const overlap = calculateWordOverlap(
    message,
    phrase
  )

  return (

    similarity * 0.75 +

    overlap * 0.25

  )

}

// ========================================
// PREPARE INTENT DATABASE
// ========================================

const preparedIntents = intents.map(intent => ({

  ...intent,

  phrases: intent.phrases.map(
    normalizeIntentText
  )

}))

// ========================================
// DETECT INTENT
// ========================================

export function detectIntent(message) {

  const text = normalizeIntentText(message)

  if (!text || text.length > 1000) {

    return {

      intent: 'unknown',

      confidence: 0,

      canonical: null,

      normalizedMessage: text

    }

  }

  let bestMatch = null

  let bestScore = 0

  let secondScore = 0

  for (const intent of preparedIntents) {

    let intentScore = 0

    for (const phrase of intent.phrases) {

      const score = calculateScore(
        text,
        phrase
      )

      intentScore = Math.max(
        intentScore,
        score
      )

    }

    if (intentScore > bestScore) {

      secondScore = bestScore

      bestScore = intentScore

      bestMatch = intent

    } else {

      secondScore = Math.max(
        secondScore,
        intentScore
      )

    }

  }

  // Reject weak or ambiguous matches

  if (

    !bestMatch ||

    bestScore < MIN_CONFIDENCE ||

    bestScore - secondScore < 0.05

  ) {

    return {

      intent: 'unknown',

      confidence: Number(
        bestScore.toFixed(3)
      ),

      canonical: null,

      normalizedMessage: text

    }

  }

  return {

    intent: bestMatch.name,

    confidence: Number(
      bestScore.toFixed(3)
    ),

    canonical: bestMatch.canonical,

    normalizedMessage: text

  }

}