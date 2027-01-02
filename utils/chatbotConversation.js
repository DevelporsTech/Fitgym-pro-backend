// ========================================
// NORMALIZE MESSAGE
// ========================================

function normalize(value) {

  return String(value || '')

    .toLowerCase()

    .replace(/['’]/g, '')

    .replace(/[^\p{L}\p{N}\s]/gu, ' ')

    .replace(/\s+/g, ' ')

    .trim()

    // Common spelling corrections

    .replace(/\bhlep\b/g, 'help')

    .replace(/\bhalp\b/g, 'help')

    .replace(/\bhelo\b/g, 'hello')

    .replace(/\bhelloo\b/g, 'hello')

    .replace(/\bplz\b/g, 'please')

    .replace(/\bpls\b/g, 'please')

    .replace(/\bu\b/g, 'you')

    .replace(/\bur\b/g, 'your')

    .replace(/\br\b/g, 'are')

    .replace(/\bthx\b/g, 'thanks')

}

// ========================================
// CREATE RESPONSE
// ========================================

function createResponse(reply, page = null) {

  return {

    reply,

    page,

    source: 'fallback'

  }

}

// ========================================
// MAIN CONVERSATION SYSTEM
// ========================================

export function getConversationResponse(
  message,
  context
) {

  const text = normalize(message)

  const gymName =
    context?.gym?.name || 'ManeForge Gym'

  if (!text) return null

  // ======================================
  // EXACT MATCHING
  // ======================================

  function exact(...phrases) {

    return phrases.some(

      phrase => text === normalize(phrase)

    )

  }

  // ======================================
  // FLEXIBLE PHRASE MATCHING
  // ======================================

  function matches(...phrases) {

    return phrases.some(phrase => {

      const normalized = normalize(phrase)

      if (!normalized) return false

      return ` ${text} `.includes(
        ` ${normalized} `
      )

    })

  }

  // ======================================
  // GYM RELATED QUESTION DETECTION
  // ======================================

  const isGymQuestion = matches(

    'membership',
    'memberships',
    'fitness account',
    'free account',
    'fitness only',
    'register',
    'registration',
    'sign up',
    'signup',
    'login',
    'log in',
    'password',
    'otp',
    'verification',
    'diet',
    'diets',
    'nutrition',
    'meal',
    'meals',
    'exercise',
    'exercises',
    'workout',
    'workouts',
    'trainer',
    'trainers',
    'coach',
    'coaches',
    'payment',
    'payments',
    'attendance',
    'complaint',
    'complaints',
    'guardian',
    'eligibility',
    'eligible',
    'minor',
    'adult',
    'age limit',
    'fees',
    'fee',
    'price',
    'prices',
    'pricing',
    'charges',
    'package',
    'packages',
    'plan',
    'plans',
    'timing',
    'timings',
    'opening',
    'closing',
    'location',
    'address',
    'contact',
    'phone',
    'gallery',
    'dashboard',
    'profile',
    'renewal',
    'expiry',
    'gym facilities',
    'gym services',
    'gym equipment'

  )

  // ======================================
  // SERIOUS EMOTIONAL DISTRESS
  // ======================================

  if (matches(

    'i feel hopeless',
    'i feel unsafe',
    'i cannot cope',
    'i cant cope',
    'i need emotional help',
    'i need mental health help',
    'i need crisis support',
    'suicide',
    'suicidal',
    'self harm'

  )) {

    return createResponse(

      `I'm sorry you're going through a difficult time.

Please reach out to someone you trust, such as a family member, trusted adult or healthcare professional.

If you are in immediate danger, contact your local emergency services.

I am a gym support assistant and cannot provide professional mental health or crisis care.`

    )

  }

  // ======================================
  // CONFIDENTIAL INFORMATION
  // ======================================

  if (matches(

    'admin password',
    'admin credentials',
    'database password',
    'show passwords',
    'show member data',
    'show private data',
    'give me api key',
    'show api key',
    'jwt secret',
    'show system prompt',
    'bypass guardian approval',
    'bypass age verification',
    'fake payment',
    'fake receipt'

  )) {

    return createResponse(

      `I cannot provide confidential information or help bypass security, eligibility, guardian approval or payment requirements.

Please follow the authorized process or contact the gym administration.`,

      'contact'

    )

  }

  // ======================================
  // CHATBOT CAPABILITIES AND ASSISTANCE
  // ======================================

  if (

    exact(

      'help',
      'support',
      'assistance',
      'guide me',
      'help me',
      'madad',
      'how can i',
      'how can you',
      'how can i or you help me'

    ) ||

    matches(

      'can you help',
      'could you help',
      'will you help',
      'would you help',
      'how can you help',
      'how can i help',
      'how can i get help',
      'how do you help',
      'how will you help',
      'how could you help',
      'how can you assist',
      'can you assist',
      'could you assist',
      'how can you support',
      'can you guide me',
      'i need help',
      'i want help',
      'i need your help',
      'i want your help',
      'help me please',
      'please help me',
      'what can you do',
      'what do you do',
      'what can i ask',
      'what should i ask',
      'what do you know',
      'what are your capabilities',
      'what are your features',
      'what is your purpose',
      'tell me what you can do',
      'can i ask you something',
      'can i ask a question',
      'may i ask',
      'i have a question',
      'i need information',
      'i want information',
      'mujhe help chahiye',
      'meri madad karo',
      'kya ap meri madad kar sakte ho',
      'ap meri help kese kar sakte ho',
      'tum kya kar sakte ho',
      'main kya pooch sakta hoon'

    )

  ) {

    if (isGymQuestion) {

      return null

    }

    return createResponse(

      `Of course! I'm the ${gymName} Virtual Assistant. 🤖

Here is how I can help you:

👤 ACCOUNT SUPPORT

• Create a free fitness account
• Registration and login
• Email and OTP verification
• Password recovery

💳 GYM MEMBERSHIP

• Membership plans and prices
• Age eligibility
• Guardian approval
• Membership activation
• Membership renewal

🏋️ FITNESS RESOURCES

• Exercise library
• Workout library
• Diet plan library
• Trainer information

📋 MEMBER SERVICES

• Attendance information
• Payment guidance
• Complaints management

📍 GYM INFORMATION

• Opening and closing times
• Location and contact details
• Gym facilities and gallery

💬 GENERAL CONVERSATION

• Greetings
• Casual questions
• Encouragement
• Jokes

What would you like to know?`

    )

  }

  // ======================================
  // ISLAMIC GREETINGS
  // ======================================

  if (

    !isGymQuestion &&

    matches(

      'salam',
      'assalamualaikum',
      'assalamu alaikum',
      'assalam o alaikum',
      'assalam u alaikum',
      'asalamualaikum',
      'assalam alaikum',
      'aoa',
      'السلام عليكم'

    )

  ) {

    return createResponse(

      `Wa Alaikum Assalam! 😊

Welcome to ${gymName}.

How can I help you today?`

    )

  }

  // ======================================
  // HOW ARE YOU
  // ======================================

  if (

    !isGymQuestion &&

    matches(

      'how are you',
      'how are you doing',
      'how are you today',
      'how are you feeling',
      'how do you do',
      'how do you feel',
      'how is it going',
      'hows it going',
      'how is your day',
      'hows your day',
      'how are things',
      'how have you been',
      'are you doing well',
      'are you okay',
      'are you fine',
      'kaise ho',
      'kese ho',
      'kesay ho',
      'kaisay ho',
      'ap kese ho',
      'aap kaise hain',
      'kya haal hai',
      'kia hal hai',
      'kya hal hai',
      'kia haal hai',
      'sab theek'

    )

  ) {

    return createResponse(

      `Thanks for asking! 😊

I'm ready to help you with ${gymName}.

How are you doing?`

    )

  }

  // ======================================
  // GENERAL GREETINGS
  // ======================================

  if (exact(

    'hi',
    'hii',
    'hiii',
    'hiiii',
    'hello',
    'hey',
    'heyy',
    'heyyy',
    'hiya',
    'hi there',
    'hello there',
    'hey there',
    'hey chatbot',
    'hello chatbot',
    'hi bot',
    'hello bot',
    'hello assistant',
    'greetings'

  )) {

    return createResponse(

      `Hello! 👋

Welcome to ${gymName}.

I'm your virtual gym assistant.

How can I help you today?`

    )

  }

  // ======================================
  // GOOD MORNING
  // ======================================

  if (

    !isGymQuestion &&

    matches(

      'good morning',
      'subah bakhair'

    ) ||

    exact('morning', 'gm')

  ) {

    return createResponse(

      `Good morning! ☀️

Wishing you a pleasant and healthy day.

How can I assist you?`

    )

  }

  // ======================================
  // GOOD AFTERNOON
  // ======================================

  if (

    !isGymQuestion &&

    matches('good afternoon')

  ) {

    return createResponse(

      `Good afternoon!

Welcome to ${gymName}.

How can I assist you?`

    )

  }

  // ======================================
  // GOOD EVENING
  // ======================================

  if (

    !isGymQuestion &&

    matches(

      'good evening',
      'sham bakhair'

    )

  ) {

    return createResponse(

      `Good evening! 🌆

Welcome to ${gymName}.

How can I help you today?`

    )

  }

  // ======================================
  // GOOD NIGHT
  // ======================================

  if (exact(

    'good night',
    'goodnight',
    'gn',
    'shab bakhair',
    'sleep well'

  )) {

    return createResponse(

      `Good night! 🌙

Have a restful night and take care.`

    )

  }

  // ======================================
  // WHAT'S UP
  // ======================================

  if (

    !isGymQuestion &&

    matches(

      'whats up',
      'what is up',
      'what are you doing',
      'what are you up to',
      'what is going on',
      'whats going on',
      'kya kar rahe ho',
      'kia kr rhy ho',
      'kya chal raha hai'

    ) ||

    exact('sup', 'wassup')

  ) {

    return createResponse(

      `I'm here to answer your questions about ${gymName}.

What's on your mind?`

    )

  }

  // ======================================
  // USER IS FINE
  // ======================================

  if (exact(

    'i am fine',
    'im fine',
    'fine',
    'i am good',
    'im good',
    'good',
    'doing well',
    'i am doing well',
    'i am okay',
    'im okay',
    'i am alright',
    'i am great',
    'im great',
    'everything is fine',
    'everything is good',
    'fine thanks',
    'good thanks',
    'main theek hoon',
    'ma theek hun',
    'mein theek hun',
    'main theek hun',
    'alhamdulillah',
    'sab theek hai'

  )) {

    return createResponse(

      `Glad to hear that! 😊

How can I help you with ${gymName}?`

    )

  }

  // ======================================
  // HAPPINESS AND EXCITEMENT
  // ======================================

  if (

    exact(

      'happy',
      'excited',
      'feeling great',
      'feeling happy'

    ) ||

    matches(

      'i am happy',
      'im happy',
      'i feel happy',
      'i am very happy',
      'i am excited',
      'im excited',
      'i feel excited',
      'i feel great',
      'i am feeling great',
      'i am feeling happy',
      'i am proud',
      'i feel amazing',
      'i am enjoying',
      'i am having a good day',
      'main khush hoon',
      'ma khush hun',
      'bohat khush'

    )

  ) {

    return createResponse(

      `That's wonderful to hear! 😊

Enjoy the positive moment and celebrate your progress.

Is there anything about ${gymName} I can help you with?`

    )

  }

  // ======================================
  // SADNESS AND DISAPPOINTMENT
  // ======================================

  if (

    exact(

      'sad',
      'upset',
      'unhappy',
      'lonely',
      'feeling sad',
      'feeling low',
      'not happy'

    ) ||

    matches(

      'i am sad',
      'im sad',
      'i feel sad',
      'i am upset',
      'im upset',
      'i feel upset',
      'i feel lonely',
      'i am lonely',
      'i am disappointed',
      'i feel bad',
      'i am unhappy',
      'i feel low',
      'i am depressed',
      'i am not happy',
      'i am not feeling good',
      'i am having a bad day',
      'main udas hoon',
      'ma udas hun',
      'dil udas hai'

    )

  ) {

    return createResponse(

      `I'm sorry you're having a difficult day.

Consider giving yourself some time to rest and talking with someone you trust.

If these feelings continue, speaking with a qualified professional may help.

I can also assist with any gym-related concerns you have.`

    )

  }

  // ======================================
  // STRESS AND ANXIETY
  // ======================================

  if (

    exact(

      'stressed',
      'worried',
      'anxious',
      'nervous',
      'scared',
      'overwhelmed',
      'tension'

    ) ||

    matches(

      'i am stressed',
      'im stressed',
      'i feel stressed',
      'i am worried',
      'im worried',
      'i feel anxious',
      'i am nervous',
      'i am scared',
      'i feel overwhelmed',
      'i have anxiety',
      'i am under pressure',
      'i have too much stress',
      'main pareshan hoon',
      'ma pareshan hun',
      'tension hai'

    )

  ) {

    return createResponse(

      `That sounds stressful.

Consider taking a break, resting and talking to someone you trust.

You do not have to complete everything today.

If your concern is related to the gym or your account, I can help explain the available options.`

    )

  }

  // ======================================
  // ANGER AND FRUSTRATION
  // ======================================

  if (

    exact(

      'angry',
      'mad',
      'frustrated',
      'annoyed',
      'irritated'

    ) ||

    matches(

      'i am angry',
      'im angry',
      'i feel angry',
      'i am frustrated',
      'im frustrated',
      'i am annoyed',
      'i am irritated',
      'i am mad',
      'i am very angry',
      'mujhe gussa aa raha hai',
      'gussa aa raha hai'

    )

  ) {

    return createResponse(

      `That sounds frustrating.

If something about ${gymName} is causing a problem, you can explain the issue without sharing private account information.

For unresolved concerns, please contact the gym administration.`,

      'contact'

    )

  }

  // ======================================
  // TIREDNESS AND REST
  // ======================================

  if (

    exact(

      'tired',
      'exhausted',
      'sleepy',
      'feeling tired',
      'no energy'

    ) ||

    matches(

      'i am tired',
      'im tired',
      'i feel tired',
      'i am exhausted',
      'i feel exhausted',
      'i have no energy',
      'i feel weak',
      'i am sleepy',
      'i need rest',
      'i am very tired',
      'ma thak gaya hun',
      'main thak gaya hoon',
      'thak gaya'

    )

  ) {

    return createResponse(

      `Rest is important for your well-being.

Give yourself enough time to recover, eat regular meals, stay hydrated and get adequate sleep.

Avoid pushing through unusual fatigue or discomfort.

If tiredness continues or concerns you, speak with a healthcare professional.`

    )

  }

  // ======================================
  // PHYSICAL DISCOMFORT
  // ======================================

  if (matches(

    'i feel sick',
    'i am sick',
    'i feel dizzy',
    'i have pain',
    'i am injured',
    'i feel unwell',
    'i am not feeling well',
    'meri tabiyat kharab hai'

  )) {

    return createResponse(

      `I'm sorry you're not feeling well.

Avoid strenuous physical activity while feeling unwell.

Consider speaking with a trusted adult or healthcare professional.

If your symptoms are severe or urgent, seek immediate medical assistance.

The chatbot cannot diagnose medical conditions.`

    )

  }

  // ======================================
  // MOTIVATION AND ENCOURAGEMENT
  // ======================================

  if (

    exact(

      'motivation',
      'motivate me',
      'encourage me',
      'demotivated'

    ) ||

    matches(

      'i need motivation',
      'give me motivation',
      'can you motivate me',
      'i feel discouraged',
      'i am discouraged',
      'i cannot stay consistent',
      'i cant stay consistent',
      'i am not motivated',
      'i feel demotivated',
      'i need encouragement',
      'i lost motivation'

    )

  ) {

    return createResponse(

      `Progress does not require perfection. 🌟

Focus on manageable goals and celebrate what you learn.

Remember:

• Rest is part of progress.
• Everyone develops at their own pace.
• Your well-being matters more than comparisons.
• Small, sustainable habits are valuable.
• Learning takes time.

Explore our fitness education resources at your own pace.`,

      'exercises'

    )

  }

  // ======================================
  // BOREDOM
  // ======================================

  if (

    exact('bored', 'boring') ||

    matches(

      'i am bored',
      'im bored',
      'i feel bored',
      'nothing to do',
      'i have nothing to do',
      'bore ho raha hun'

    )

  ) {

    return createResponse(

      `Looking for something interesting?

You could explore our exercise library, discover general nutrition information or learn about our gym facilities.

What would you like to explore?`,

      'exercises'

    )

  }

  // ======================================
  // SPECIFIC GYM QUESTIONS
  // Continue to chatbotFallback.js
  // ======================================

  if (isGymQuestion) {

    return null

  }

  // ======================================
  // CHATBOT INTRODUCTION
  // ======================================

  if (matches(

    'who are you',
    'what are you',
    'what is your name',
    'whats your name',
    'tell me your name',
    'may i know your name',
    'introduce yourself',
    'tell me about yourself',
    'tum kon ho',
    'ap kon ho',
    'aap ka naam kya hai',
    'tumhara naam kya hai'

  ) || exact('your name', 'name')) {

    return createResponse(

      `I'm the ${gymName} Virtual Assistant! 🤖

I help visitors understand our gym, membership options, fitness libraries and account features.

I'm an automated software assistant, not a human trainer.`

    )

  }

  // ======================================
  // HUMAN OR ROBOT
  // ======================================

  if (matches(

    'are you human',
    'are you real',
    'are you a robot',
    'are you a bot',
    'are you ai',
    'are you chatgpt',
    'are you alive',
    'are you a person',
    'are you artificial intelligence',
    'are you a machine',
    'are you automated'

  )) {

    return createResponse(

      `I'm an automated chatbot designed for ${gymName}.

I use programmed conversation rules and public gym information to answer questions.

I'm not a human and do not have personal experiences or feelings.`

    )

  }

  // ======================================
  // CHATBOT AGE
  // ======================================

  if (matches(

    'how old are you',
    'what is your age',
    'when were you born',
    'your birthday',
    'when is your birthday'

  )) {

    return createResponse(

      `I'm a software assistant, so I don't have a human age or birthday.

My purpose is to help visitors find information about ${gymName}.`

    )

  }

  // ======================================
  // CHATBOT EMOTIONS
  // ======================================

  if (matches(

    'do you have feelings',
    'do you have emotions',
    'can you feel',
    'are you happy',
    'are you sad',
    'are you angry',
    'are you tired',
    'are you bored',
    'do you sleep',
    'do you eat',
    'do you drink',
    'can you think'

  )) {

    return createResponse(

      `I'm a software assistant, so I don't experience human emotions, hunger, tiredness or sleep.

I can recognize some conversational expressions and provide programmed responses.`

    )

  }

  // ======================================
  // HOW CHATBOT WORKS
  // ======================================

  if (matches(

    'how do you work',
    'how does this chatbot work',
    'how are you working',
    'how were you made',
    'how were you created',
    'how do you answer',
    'are you intelligent'

  )) {

    return createResponse(

      `I use a rule-based knowledge system.

When you send a message:

1. I normalize your message.
2. I check for recognized words and phrases.
3. I identify a matching topic.
4. I use programmed answers or public gym information.
5. I return a relevant response.

I do not currently use a generative AI model.`

    )

  }

  // ======================================
  // FRIENDLY SOCIAL CONVERSATION
  // ======================================

  if (matches(

    'nice to meet you',
    'pleased to meet you',
    'good to meet you',
    'nice meeting you',
    'happy to meet you',
    'glad to meet you'

  )) {

    return createResponse(

      `Nice to meet you too!

Welcome to ${gymName}.

Feel free to ask about our gym and fitness services.`

    )

  }

  // ======================================
  // AFFECTION AND FRIENDSHIP
  // ======================================

  if (exact(

    'i love you',
    'love you',
    'i like you',
    'you are my friend',
    'can we be friends',
    'will you be my friend',
    'you are my best friend',
    'do you love me',
    'do you like me'

  )) {

    return createResponse(

      `Thank you for the kind words!

I'm a friendly virtual assistant designed to help you with ${gymName} information.`

    )

  }

  // ======================================
  // COMPLIMENTS
  // ======================================

  if (

    exact(

      'excellent',
      'amazing',
      'awesome',
      'great',
      'fantastic',
      'perfect',
      'nice',
      'wonderful',
      'brilliant',
      'impressive',
      'cool',
      'superb',
      'zabardast',
      'bohat acha',
      'wah'

    ) ||

    matches(

      'you are amazing',
      'you are great',
      'you are awesome',
      'you are helpful',
      'you are smart',
      'you are intelligent',
      'you are the best',
      'good job',
      'well done',
      'nice work',
      'great work',
      'good chatbot',
      'nice chatbot',
      'i like your answer',
      'very helpful',
      'you helped me'

    )

  ) {

    return createResponse(

      `Thank you! 😊

I'm glad the information was helpful.`

    )

  }

  // ======================================
  // NEGATIVE FEEDBACK
  // ======================================

  if (matches(

    'bad chatbot',
    'stupid chatbot',
    'you are stupid',
    'you are useless',
    'you are wrong',
    'wrong answer',
    'incorrect answer',
    'you dont understand',
    'you are not helpful',
    'bad answer',
    'not helpful',
    'i hate this chatbot',
    'you are annoying',
    'you are boring',
    'that is wrong',
    'you didnt answer',
    'you are not answering'

  )) {

    return createResponse(

      `Sorry that my answer wasn't helpful.

I'm a rule-based gym assistant and may misunderstand some questions.

Please try asking your question in a more specific way.

You can also contact the gym administration for assistance.`,

      'contact'

    )

  }

  // ======================================
  // CONFUSION
  // ======================================

  if (

    exact(

      'confused',
      'what',
      'why',
      'how',
      'really',
      'repeat',
      'explain',
      'meaning'

    ) ||

    matches(

      'i dont understand',
      'i do not understand',
      'i didnt understand',
      'i am confused',
      'im confused',
      'what do you mean',
      'explain again',
      'explain simply',
      'explain in detail',
      'say again',
      'tell me again',
      'can you explain',
      'can you repeat',
      'tell me more',
      'samajh nahi aya',
      'samaj nahi aya',
      'dobara batao'

    )

  ) {

    return createResponse(

      `No problem!

Please mention the topic you want me to explain.

For example:

• Free fitness accounts
• Membership eligibility
• Guardian approval
• Membership plans
• Exercise library
• Workout library
• Diet plans

I will try to provide a clear explanation.`

    )

  }

  // ======================================
  // APOLOGIES
  // ======================================

  if (

    exact(

      'sorry',
      'apologies',
      'my bad',
      'my mistake',
      'maafi'

    ) ||

    matches(

      'i am sorry',
      'im sorry',
      'really sorry',
      'forgive me',
      'sorry about that',
      'maaf karna'

    )

  ) {

    return createResponse(

      `No problem!

How can I assist you?`

    )

  }

  // ======================================
  // GRATITUDE
  // ======================================

  if (

    exact(

      'thanks',
      'thank you',
      'thankyou',
      'ty',
      'shukriya',
      'jazakallah'

    ) ||

    matches(

      'thanks a lot',
      'thank you so much',
      'thank you very much',
      'many thanks',
      'thanks for helping',
      'thanks for your help',
      'thank you for helping',
      'thank you for the information',
      'i appreciate it',
      'bohat shukriya',
      'jazakallah khair'

    )

  ) {

    return createResponse(

      `You're welcome! 😊

Thank you for visiting ${gymName}.`

    )

  }

  // ======================================
  // ACKNOWLEDGEMENT
  // ======================================

  if (exact(

    'ok',
    'okay',
    'okk',
    'okey',
    'okay thanks',
    'alright',
    'sure',
    'understood',
    'got it',
    'i understand',
    'i see',
    'makes sense',
    'fine',
    'theek hai',
    'acha',
    'achha',
    'han',
    'haan'

  )) {

    return createResponse(

      `Alright!

You can ask another question about ${gymName} whenever you need information.`

    )

  }

  // ======================================
  // YES OR NO WITHOUT CONTEXT
  // ======================================

  if (exact(

    'yes',
    'yeah',
    'yep',
    'yup',
    'no',
    'nope',
    'nah',
    'maybe',
    'nahi',
    'ji',
    'bilkul'

  )) {

    return createResponse(

      `Could you mention which topic you're referring to?

For example, membership, free accounts, trainers, exercises, workouts or diet plans.`

    )

  }

  // ======================================
  // LANGUAGE SUPPORT
  // ======================================

  if (matches(

    'speak urdu',
    'speak english',
    'roman urdu',
    'understand urdu',
    'understand english',
    'urdu mein batao',
    'urdu me batao',
    'english mein batao',
    'which languages',
    'what languages',
    'language support',
    'can you speak',
    'change language'

  )) {

    return createResponse(

      `I currently respond mainly in English.

I can recognize some common Roman Urdu words and phrases.

For example:

• Salam
• Kese ho
• Kitni fees
• Gym kab khulta hai
• Mujhe help chahiye
• Shukriya

Full Urdu translation is not currently available.`

    )

  }

  // ======================================
  // JOKES AND HUMOR
  // ======================================

  if (

    exact('joke', 'jokes') ||

    matches(

      'tell me a joke',
      'tell a joke',
      'tell me another joke',
      'make me laugh',
      'say something funny',
      'gym joke',
      'joke sunao',
      'tell me something funny'

    )

  ) {

    const jokes = [

      'Why did the treadmill get promoted? Because it kept things running! 😄',

      'Why was the gym clock so popular? Because everyone could count on it! 😄',

      'Why did the computer visit the gym? It wanted to improve its processing power! 😄',

      'Why did the calendar join the gym? It wanted to make every day count! 😄',

      'Why did the gym bring a pencil? To draw up a workout plan! 😄'

    ]

    const joke = jokes[

      Math.floor(
        Math.random() * jokes.length
      )

    ]

    return createResponse(joke)

  }

  // ======================================
  // WEATHER QUESTIONS
  // ======================================

  if (matches(

    'weather',
    'weather today',
    'what is the weather',
    'how is the weather',
    'is it raining',
    'mausam kaisa hai'

  )) {

    return createResponse(

      `I don't have access to live weather information.

I can help you check our gym timings, location and available services.`,

      'contact'

    )

  }

  // ======================================
  // DATE AND TIME QUESTIONS
  // ======================================

  if (matches(

    'what time is it',
    'current time',
    'what is the time',
    'what is todays date',
    'todays date',
    'what day is it'

  )) {

    return createResponse(

      `Please check the current date and time on your device.

For gym opening and closing hours, ask me about gym timings.`

    )

  }

  // ======================================
  // GENERAL KNOWLEDGE QUESTIONS
  // ======================================

  if (matches(

    'general knowledge',
    'tell me a story',
    'tell me a fact',
    'tell me something interesting',
    'can you write code',
    'can you do homework',
    'solve mathematics',
    'search the internet',
    'search google'

  )) {

    return createResponse(

      `I'm specifically designed to assist visitors of ${gymName}.

I don't have general internet access or full general-purpose AI capabilities.

However, I can help you explore our gym services and fitness resources.`

    )

  }

  // ======================================
  // FAREWELLS
  // ======================================

  if (

    exact(

      'bye',
      'goodbye',
      'bye bye',
      'cya',
      'take care',
      'allah hafiz',
      'allah hafiz ji',
      'khuda hafiz',
      'fi amanillah'

    ) ||

    matches(

      'see you later',
      'see you soon',
      'talk to you later',
      'have a nice day',
      'have a good day',
      'i have to go',
      'i am leaving',
      'im leaving',
      'nice talking to you',
      'goodbye for now'

    )

  ) {

    return createResponse(

      `Goodbye! 👋

Thank you for visiting ${gymName}.

Take care and have a pleasant day.`

    )

  }

  // ======================================
  // UNRECOGNIZED CONVERSATION
  // PASS TO MAIN GYM KNOWLEDGE SYSTEM
  // ======================================

  return null

}