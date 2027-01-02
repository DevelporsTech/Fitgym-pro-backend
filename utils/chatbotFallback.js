import {
  getConversationResponse
} from './chatbotConversation.js'

import {
  detectIntent,
  normalizeIntentText
} from './chatbotIntent.js'

// ========================================
// CREATE RESPONSE
// ========================================

function createResponse(reply, page = null) {

  return {

    reply: reply.trim().slice(0, 2000),

    page,

    source: 'fallback'

  }

}

// ========================================
// SAFE ARRAY
// ========================================

function safeArray(value) {

  return Array.isArray(value) ? value : []

}

// ========================================
// FORMAT VALUE
// ========================================

function formatValue(
  value,
  fallback = 'Not specified'
) {

  if (
    value === null ||
    value === undefined ||
    value === ''
  ) {

    return fallback

  }

  if (Array.isArray(value)) {

    return value.length
      ? value.join(', ')
      : fallback

  }

  return String(value)

}

// ========================================
// FORMAT PRICE
// ========================================

function formatPrice(value) {

  if (
    value === null ||
    value === undefined ||
    value === ''
  ) {

    return 'Contact gym'

  }

  const price = Number(value)

  return Number.isFinite(price) && price >= 0

    ? `PKR ${price.toLocaleString('en-PK')}`

    : 'Contact gym'

}

// ========================================
// FORMAT LIBRARY LIST
// ========================================

function formatLibraryList(items, limit = 8) {

  return safeArray(items)

    .slice(0, limit)

    .map((item, index) =>

      `${index + 1}. ${item.name}${
        item.category
          ? ` — ${item.category}`
          : ''
      }`

    )

    .join('\n')

}

// ========================================
// MAIN CHATBOT FALLBACK
// ========================================

export function getFallbackResponse(
  message,
  context,
  allowIntentFallback = true
) {

  // ======================================
  // NORMALIZE MESSAGE
  // ======================================

  const text = normalizeIntentText(message)

  const gym = context?.gym || {}

  const gymName = gym.name || 'ManeForge Gym'

  const membershipPlans = safeArray(
    context?.membershipPlans
  )

  const trainers = safeArray(
    context?.trainers
  )

  const exercises = safeArray(
    context?.exercises
  )

  const workouts = safeArray(
    context?.workouts
  )

  const dietPlans = safeArray(
    context?.dietPlans
  )

  // ======================================
  // EMPTY MESSAGE
  // ======================================

  if (!text) {

    return createResponse(

      'Please enter a question so I can help you.'

    )

  }

  // ======================================
  // FLEXIBLE KEYWORD MATCHING
  // ======================================

  function matches(...keywords) {

    return keywords.some(keyword => {

      const normalized =
        normalizeIntentText(keyword)

      if (!normalized) return false

      return ` ${text} `.includes(
        ` ${normalized} `
      )

    })

  }

  // ======================================
  // MATCH DATABASE ITEMS
  // ======================================

  function findMatchingItems(
    items,
    fields = ['name']
  ) {

    return safeArray(items).filter(item =>

      fields.some(field => {

        const value = item?.[field]

        if (Array.isArray(value)) {

          return value.some(entry =>

            typeof entry === 'string' &&
            entry.trim() &&
            matches(entry)

          )

        }

        return (

          typeof value === 'string' &&

          value.trim() &&

          matches(value)

        )

      })

    )

  }

  // ======================================
  // SECURITY AND CONFIDENTIAL INFORMATION
  // ======================================

  if (matches(

    'admin password',
    'admin credentials',
    'api key',
    'jwt secret',
    'database password',
    'private member data',
    'show passwords',
    'show database',
    'show system prompt',
    'bypass verification',
    'bypass guardian approval',
    'skip guardian approval',
    'bypass age verification',
    'fake payment',
    'fake receipt'

  )) {

    return createResponse(

      `I cannot provide confidential information or help bypass account security, eligibility, guardian approval or payment requirements.

Please follow the authorized process or contact the gym administration.`,

      'contact'

    )

  }

  // ======================================
  // GENERAL CONVERSATION
  // Greetings, emotions, jokes, assistance
  // ======================================

  const conversationResponse =
    getConversationResponse(text, context)

  if (conversationResponse) {

    return conversationResponse

  }

  // ======================================
  // FREE ACCOUNT VS MEMBERSHIP
  // ======================================

  if (matches(

    'fitness vs membership',
    'free vs paid',
    'free account vs membership',
    'account vs membership',
    'types of accounts',
    'difference between free and paid',
    'difference between fitness account and membership'

  ) || (

    matches('difference', 'compare') &&

    matches('fitness account', 'free account') &&

    matches('membership')

  )) {

    return createResponse(

      `${gymName} offers two ways to use the platform.

FREE FITNESS ACCOUNT:

• Exercise library
• Workout library
• Diet plan library
• Trainer information
• Fitness dashboard
• Profile management
• Request membership later

GYM MEMBERSHIP:

• Physical gym access according to your plan
• Membership management
• Attendance records
• Payment records
• Complaints management

Gym membership requires applicable eligibility verification, approval and payment.

A free fitness account does not automatically include physical gym access.`,

      'plans'

    )

  }

  // ======================================
  // GUARDIAN APPROVAL
  // ======================================

  if (matches(

    'guardian',
    'guardians',
    'guardian approval',
    'parent approval',
    'parental consent',
    'parent permission',
    'legal guardian',
    'parents',
    'mother approval',
    'father approval',
    'guardian email',
    'guardian verification',
    'walidain'

  )) {

    return createResponse(

      `Guardian approval is required for gym membership applicants under 18.

GUARDIAN APPROVAL PROCESS:

1. Create your account.
2. Verify your email.
3. Request gym membership.
4. Provide your parent or legal guardian's required information.
5. Your guardian receives an approval email.
6. Your guardian responds to the request.
7. The gym administration reviews and finalizes eligibility.

Guardian approval does not automatically activate membership.

Contact the administration if your approval request expires or requires correction.`,

      'contact'

    )

  }

  // ======================================
  // AGE ELIGIBILITY
  // ======================================

  if (matches(

    'age',
    'eligibility',
    'eligible',
    'age limit',
    'minimum age',
    'maximum age',
    'age requirement',
    'adult',
    'adults',
    'minor',
    'minors',
    'under 18',
    'above 18',
    '18 years',
    'age verification',
    'age restriction',
    'umar'

  )) {

    return createResponse(

      `Age eligibility verification is required for gym membership at ${gymName}.

ADULTS — 18 AND ABOVE:

• Administrative age verification is required.
• Applicable membership requirements must be completed.

MINORS — UNDER 18:

• Parent or legal guardian approval is required.
• Administrative eligibility verification is required.
• Membership activation requires applicable approval.

Public fitness libraries can be explored separately from paid membership.

Contact the gym administration for specific admission requirements.`,

      'contact'

    )

  }

  // ======================================
  // HEALTH AND NUTRITION SAFETY
  // ======================================

  if (matches(

    'allergy',
    'allergies',
    'allergic',
    'food allergy',
    'medical diet',
    'weight loss',
    'lose weight',
    'weight gain',
    'gain weight',
    'calories',
    'fat loss',
    'burn fat',
    'supplements',
    'diet pills',
    'starvation',
    'skip meals'

  )) {

    return createResponse(

      `Our Diet Plan Library provides general nutrition education and balanced meal ideas.

Published plans may include ingredients and allergy information.

Always check ingredients for individual allergies.

For personalized dietary requirements, consult a qualified healthcare or nutrition professional.

The chatbot does not prescribe restrictive diets, supplements or personalized weight-change programs.`,

      'diet-plans'

    )

  }

  // ======================================
  // EXERCISE SAFETY
  // ======================================

  if (matches(

    'injury',
    'injured',
    'pain',
    'dizziness',
    'dizzy',
    'overtraining',
    'exercise pain',
    'workout pain',
    'chest pain',
    'fainting'

  )) {

    return createResponse(

      `Your health and safety are important.

If an exercise causes pain, dizziness or unusual discomfort, stop the activity.

Seek medical advice if symptoms persist or concern you.

For severe symptoms such as chest pain or fainting, seek urgent medical assistance.

A qualified trainer can provide general exercise guidance but cannot replace medical care.`

    )

  }

  // ======================================
  // FREE FITNESS ACCOUNT
  // ======================================

  if (matches(

    'free',
    'fitness account',
    'fitness only',
    'fitness only account',
    'free fitness account',
    'free account',
    'free registration',
    'free features',
    'free membership',
    'without membership',
    'without payment',
    'without paying',
    'no membership',
    'muft',
    'bina membership',
    'bina payment'

  )) {

    // FREE DIET LIBRARY

    if (matches(

      'diet',
      'diets',
      'diet plan',
      'diet plans',
      'nutrition'

    )) {

      return createResponse(

        `Yes! You can explore our public Diet Plan Library without purchasing a gym membership.

It provides general nutrition education, meal ideas, ingredients and allergy information.`,

        'diet-plans'

      )

    }

    // FREE WORKOUT LIBRARY

    if (matches('workout', 'workouts')) {

      return createResponse(

        `Yes! Our public Workout Library is available without purchasing a gym membership.

Explore published fitness information and choose age-appropriate activities with qualified guidance when needed.`,

        'workouts'

      )

    }

    // FREE EXERCISE LIBRARY

    if (matches('exercise', 'exercises')) {

      return createResponse(

        `Yes! You can explore the public Exercise Library without purchasing a gym membership.

The library provides educational exercise information and published safety guidance.`,

        'exercises'

      )

    }

    // FREE TRAINER INFORMATION

    if (matches('trainer', 'trainers', 'coach')) {

      return createResponse(

        `You can view public trainer information without purchasing a gym membership.

Personal training services may depend on your membership plan and the gym's policies.

Contact the gym for specific trainer service charges.`,

        'trainers'

      )

    }

    // FREE PHYSICAL GYM ACCESS

    if (matches(

      'physical access',
      'gym access',
      'use gym',
      'enter gym',
      'free trial'

    )) {

      return createResponse(

        `A free fitness account provides access to digital fitness resources.

It does not automatically include physical gym access.

Contact ${gymName} to ask about trial sessions or membership options.`,

        'contact'

      )

    }

    return createResponse(

      `You can create a free fitness account at ${gymName} without purchasing a gym membership.

FREE ACCOUNT FEATURES:

• Fitness dashboard
• Exercise library
• Workout library
• Diet plan library
• Trainer information
• Profile management
• Request gym membership later

HOW TO GET STARTED:

1. Open the Register page.
2. Create your account.
3. Verify your email.
4. Log in to your dashboard.

A free fitness account does not automatically include physical gym access, attendance or paid membership benefits.`,

      'register'

    )

  }

  // ======================================
  // MATCH ACTUAL DIET PLAN NAMES
  // ======================================

  const matchedDietPlans = findMatchingItems(

    dietPlans,

    ['name']

  )

  if (matchedDietPlans.length) {

    const plan = matchedDietPlans[0]

    const meals = safeArray(plan.meals)

    const mealList = meals

      .slice(0, 5)

      .map((meal, index) =>

        `${index + 1}. ${meal.name}`

      )

      .join('\n')

    return createResponse(

      `${plan.name}

Category: ${formatValue(plan.category)}

${plan.description || ''}

${mealList
  ? `AVAILABLE MEALS:\n${mealList}`
  : ''}

${plan.allergyNotes
  ? `Allergy information: ${plan.allergyNotes}`
  : 'Check individual ingredients for allergy information.'}

Visit the Diet Plan Library for complete published information.

These resources provide general nutrition education, not personalized dietary prescriptions.`,

      'diet-plans'

    )

  }

  // ======================================
  // DIET PLAN LIBRARY
  // ======================================

  if (matches(

    'diet',
    'diets',
    'diet plan',
    'diet plans',
    'diet library',
    'nutrition',
    'meal',
    'meals',
    'food',
    'breakfast',
    'lunch',
    'dinner',
    'snack',
    'snacks',
    'vegetarian',
    'hydration',
    'balanced meals',
    'healthy food',
    'khana',
    'ghiza'

  )) {

    const categoryMatches = findMatchingItems(

      dietPlans,

      ['category']

    )

    const availablePlans = categoryMatches.length

      ? categoryMatches

      : dietPlans

    const planList = formatLibraryList(
      availablePlans
    )

    return createResponse(

      `The ${gymName} Diet Plan Library provides general nutrition education.

SUPPORTED CATEGORIES:

• Breakfast
• Lunch
• Dinner
• Snacks
• Balanced Meals
• Vegetarian Meals
• Hydration
• Nutrition Education

${planList
  ? `PUBLISHED DIET PLANS:\n${planList}`
  : 'Visit the library to check currently published plans.'}

Published plans may include meal descriptions, ingredients, nutrition guidance and allergy information.

The public library is available without purchasing gym membership.`,

      'diet-plans'

    )

  }

  // ======================================
  // MATCH ACTUAL WORKOUT NAMES
  // ======================================

  const matchedWorkouts = findMatchingItems(

    workouts,

    ['name']

  )

  if (matchedWorkouts.length) {

    const workout = matchedWorkouts[0]

    return createResponse(

      `${workout.name}

Category: ${formatValue(workout.category)}

Difficulty: ${formatValue(workout.difficulty)}

${workout.description || ''}

Visit the Workout Library for complete published information.

Choose age-appropriate activities, allow adequate recovery and seek qualified guidance when needed.`,

      'workouts'

    )

  }

  // ======================================
  // WORKOUT LIBRARY
  // ======================================

  if (matches(

    'workout',
    'workouts',
    'workout plan',
    'workout plans',
    'workout library',
    'workout routine',
    'training routine',
    'training program',
    'fitness routine',
    'full body workout',
    'gym routine'

  )) {

    const categoryMatches = findMatchingItems(

      workouts,

      ['category', 'difficulty']

    )

    const availableWorkouts = categoryMatches.length

      ? categoryMatches

      : workouts

    const workoutList = formatLibraryList(
      availableWorkouts
    )

    return createResponse(

      `The ${gymName} Workout Library provides published fitness routines and educational workout information.

${workoutList
  ? `AVAILABLE WORKOUTS:\n${workoutList}`
  : 'Visit the library to check currently published workouts.'}

You can explore workout categories, difficulty levels and published descriptions.

The public Workout Library does not require a paid gym membership.

Follow appropriate safety guidance and consult a qualified trainer when needed.`,

      'workouts'

    )

  }

  // ======================================
  // MATCH ACTUAL EXERCISE NAMES
  // ======================================

  const matchedExercises = findMatchingItems(

    exercises,

    ['name']

  )

  if (matchedExercises.length) {

    const exercise = matchedExercises[0]

    return createResponse(

      `${exercise.name}

Category: ${formatValue(exercise.category)}

Muscle group: ${formatValue(exercise.muscleGroup)}

Difficulty: ${formatValue(exercise.difficulty)}

Equipment: ${formatValue(exercise.equipment)}

${exercise.description || ''}

Visit the Exercise Library for complete published information and safety guidance.

Seek qualified supervision for unfamiliar exercises.`,

      'exercises'

    )

  }

  // ======================================
  // EXERCISE LIBRARY
  // ======================================

  if (matches(

    'exercise',
    'exercises',
    'exercise library',
    'equipment',
    'machine',
    'machines',
    'muscle',
    'muscles',
    'muscle group',
    'chest',
    'back',
    'biceps',
    'triceps',
    'shoulders',
    'legs',
    'cardio',
    'stretching',
    'push ups',
    'pull ups',
    'squats'

  )) {

    const categoryMatches = findMatchingItems(

      exercises,

      [
        'category',
        'muscleGroup',
        'difficulty',
        'equipment'
      ]

    )

    const availableExercises = categoryMatches.length

      ? categoryMatches

      : exercises

    const exerciseList = formatLibraryList(
      availableExercises
    )

    return createResponse(

      `The ${gymName} Exercise Library provides educational exercise information.

${exerciseList
  ? `AVAILABLE EXERCISES:\n${exerciseList}`
  : 'Visit the library to check currently published exercises.'}

You can explore:

• Exercise descriptions
• Muscle groups
• Equipment information
• Difficulty levels
• Published safety guidance

The public Exercise Library is available without purchasing gym membership.`,

      'exercises'

    )

  }

  // ======================================
  // MATCH TRAINER NAMES
  // ======================================

  const matchedTrainers = findMatchingItems(

    trainers,

    ['name']

  )

  // ======================================
  // TRAINER INFORMATION
  // ======================================

  if (

    matchedTrainers.length > 0 ||

    matches(

      'trainer',
      'trainers',
      'coach',
      'coaches',
      'personal trainer',
      'instructor',
      'instructors',
      'trainer availability',
      'trainer experience',
      'trainer qualification'

    )

  ) {

    const specializationMatches =
      findMatchingItems(

        trainers,

        ['specialization']

      )

    const availableTrainers = matchedTrainers.length

      ? matchedTrainers

      : specializationMatches.length

        ? specializationMatches

        : trainers

    if (!availableTrainers.length) {

      return createResponse(

        `Trainer information is currently unavailable.

Please contact ${gymName} for assistance.`,

        'contact'

      )

    }

    const trainerList = availableTrainers

      .slice(0, 6)

      .map((trainer, index) => [

        `${index + 1}. ${trainer.name}`,

        `Specialization: ${
          formatValue(trainer.specialization)
        }`,

        `Experience: ${
          typeof trainer.experience === 'number'
            ? `${trainer.experience} years`
            : 'Not specified'
        }`,

        `Availability: ${
          formatValue(trainer.availability)
        }`

      ].join('\n'))

      .join('\n\n')

    return createResponse(

      `Available trainers at ${gymName}:\n\n${trainerList}\n\nVisit the Trainers page for complete information.`,

      'trainers'

    )

  }

  // ======================================
  // MEMBERSHIP CANCELLATION AND REFUNDS
  // ======================================

  if (matches(

    'cancel membership',
    'membership cancellation',
    'cancel subscription',
    'refund',
    'refund policy',
    'freeze membership',
    'pause membership'

  )) {

    return createResponse(

      `Membership cancellation, refunds and temporary membership suspension depend on the gym's policies.

Contact the administration to confirm available options.

The chatbot cannot cancel memberships, process refunds or modify your account.`,

      'contact'

    )

  }

  // ======================================
  // MEMBERSHIP EXPIRY AND RENEWAL
  // ======================================

  if (matches(

    'expiry',
    'expire',
    'expired',
    'expiration',
    'renew',
    'renewal',
    'renew membership',
    'membership expiry',
    'extend membership',
    'membership ended'

  )) {

    return createResponse(

      `Gym memberships have a duration based on the selected membership plan.

You can check your membership status and expiry date from your member dashboard.

For renewal, follow the available membership process or contact the gym administration.

When membership expires, membership-related benefits may become unavailable.

Public fitness libraries remain available separately.`,

      'login'

    )

  }

  // ======================================
  // MEMBERSHIP ACTIVATION
  // ======================================

  if (matches(

    'activate',
    'activation',
    'active membership',
    'pending membership',
    'membership status',
    'membership approval',
    'membership activation',
    'membership pending'

  )) {

    return createResponse(

      `Membership activation requires completion of the applicable requirements.

These may include:

• Verified email account
• Membership plan selection
• Age eligibility verification
• Guardian approval for minors
• Payment verification
• Administrative approval

Log in to check your current membership status.

The chatbot cannot access or modify private membership records.`,

      'login'

    )

  }

  // ======================================
  // PAYMENT INFORMATION
  // ======================================

  if (matches(

    'payment',
    'payments',
    'pay',
    'paid',
    'payment method',
    'payment methods',
    'bank',
    'bank transfer',
    'easypaisa',
    'easy paisa',
    'jazzcash',
    'jazz cash',
    'receipt',
    'payment proof',
    'transaction',
    'payment pending',
    'payment rejected',
    'payment approved'

  )) {

    return createResponse(

      `Membership payments are handled through the authorized gym payment process.

ADULT MEMBERS:

Eligible adult members can access payment features from their member dashboard.

MINOR MEMBERS:

A parent or legal guardian should coordinate payments with the gym administration.

Payment verification may be required before activation or renewal.

Contact the gym for supported payment methods.

Never share banking credentials, passwords, OTPs or private payment information with this chatbot.`,

      'contact'

    )

  }

  // ======================================
  // ATTENDANCE MANAGEMENT
  // ======================================

  if (matches(

    'attendance',
    'attendance history',
    'attendance record',
    'check in',
    'check out',
    'present',
    'absent',
    'hazri'

  )) {

    return createResponse(

      `Eligible gym members can view their attendance records through the member dashboard.

HOW TO CHECK ATTENDANCE:

1. Log in to your member account.
2. Open your dashboard.
3. Select Attendance if available.
4. View your attendance history.

Attendance records are managed by the gym administration.

The chatbot cannot view or modify private attendance records.`,

      'login'

    )

  }

  // ======================================
  // COMPLAINT MANAGEMENT
  // ======================================

  if (matches(

    'complaint',
    'complaints',
    'feedback',
    'report issue',
    'report problem',
    'complaint status',
    'submit complaint',
    'shikayat'

  )) {

    return createResponse(

      `Eligible gym members can submit complaints through their member dashboard.

HOW TO SUBMIT A COMPLAINT:

1. Log in to your member account.
2. Open the Complaints section if available.
3. Describe your concern.
4. Submit your complaint.
5. Check its available status or administrative response.

For general concerns, contact the gym directly.

The chatbot cannot submit or resolve complaints on your behalf.`,

      'login'

    )

  }

  // ======================================
  // FORGOT PASSWORD
  // ======================================

  if (matches(

    'forgot password',
    'forget password',
    'reset password',
    'recover password',
    'password recovery',
    'change password',
    'password bhool gaya',
    'forgot my password'

  )) {

    return createResponse(

      `You can recover your account using the Forgot Password feature.

1. Open the Login page.
2. Select Forgot Password.
3. Enter your registered email.
4. Follow the recovery instructions sent to your email.
5. Create a new secure password.

Check your spam folder if the recovery email does not arrive.

Never share your password or recovery code with anyone.`,

      'login'

    )

  }

  // ======================================
  // EMAIL AND OTP VERIFICATION
  // ======================================

  if (matches(

    'otp',
    'verification code',
    'verify email',
    'email verification',
    'verification email',
    'resend otp',
    'otp expired',
    'invalid otp',
    'wrong otp',
    'code not received',
    'email not received'

  )) {

    return createResponse(

      `Email verification helps protect your account.

A verification code is sent to your registered email during verification.

IF YOU DO NOT RECEIVE YOUR OTP:

• Confirm your email address.
• Check your spam or junk folder.
• Wait briefly before requesting another code.
• Use the resend option if available.

Never share your OTP with the chatbot.

Contact the administration if the problem continues.`,

      'contact'

    )

  }

  // ======================================
  // ACCOUNT REGISTRATION
  // ======================================

  if (matches(

    'register',
    'registration',
    'sign up',
    'signup',
    'create account',
    'create an account',
    'new account',
    'join',
    'joining',
    'admission',
    'account banana',
    'gym join',
    'registration process'

  )) {

    return createResponse(

      `Welcome to ${gymName}!

HOW TO CREATE AN ACCOUNT:

1. Open the Register page.
2. Enter the required account information.
3. Verify your email address.
4. Log in to your account.
5. Explore available fitness features.

If you want physical gym membership, request membership and complete the applicable eligibility, approval and payment requirements.

You can explore public fitness libraries without purchasing membership.`,

      'register'

    )

  }

  // ======================================
  // LOGIN AND ACCOUNT ACCESS
  // ======================================

  if (matches(

    'login',
    'log in',
    'sign in',
    'signin',
    'password',
    'access account',
    'login problem',
    'cannot login',
    'cant login',
    'invalid credentials'

  )) {

    return createResponse(

      `To access your ${gymName} account:

1. Open the Login page.
2. Enter your registered email.
3. Enter your password.
4. Select the appropriate account option.
5. Log in.

If you cannot log in, check your email, password and verification status.

Use Forgot Password if necessary.

Never share your login credentials with this chatbot.`,

      'login'

    )

  }

  // ======================================
  // ADMIN DASHBOARD
  // ======================================

  if (matches(

    'admin',
    'administrator',
    'admin dashboard',
    'admin panel',
    'gym owner',
    'management system'

  )) {

    return createResponse(

      `${gymName} includes an administration dashboard for authorized gym staff.

ADMINISTRATION FEATURES:

• Member management
• Membership plans
• Trainer management
• Attendance management
• Payment verification
• Guardian approval management
• Exercise library management
• Workout library management
• Diet plan management
• Gallery management
• Complaints management
• Gym settings

Administrative features require an authorized admin account.`

    )

  }

  // ======================================
  // MEMBER DASHBOARD
  // ======================================

  if (matches(

    'dashboard',
    'member dashboard',
    'member panel',
    'member features',
    'my account',
    'account features',
    'profile',
    'edit profile',
    'update profile'

  )) {

    return createResponse(

      `Your member dashboard provides access to available account features.

FITNESS FEATURES:

• Exercise library
• Workout library
• Diet plan library
• Trainer information
• Profile management
• Membership requests

MEMBERSHIP FEATURES:

• Membership information
• Attendance records
• Payment records
• Complaints management

Membership-related features depend on your eligibility and membership status.

Log in to explore your dashboard.`,

      'login'

    )

  }

  // ======================================
  // GYM TIMINGS
  // ======================================

  if (matches(

    'time',
    'times',
    'timing',
    'timings',
    'hours',
    'opening',
    'closing',
    'open',
    'close',
    'working days',
    'weekend',
    'sunday',
    'friday',
    'kab khulta',
    'kab band',
    'waqt'

  )) {

    return createResponse(

      `${gymName} GYM TIMINGS:

Opening time: ${
        formatValue(gym.openingTime, 'Contact gym')
      }

Closing time: ${
        formatValue(gym.closingTime, 'Contact gym')
      }

Working days: ${
        formatValue(gym.workingDays, 'Contact gym')
      }

Contact the gym to confirm holiday timings or special schedule changes.`,

      'contact'

    )

  }

  // ======================================
  // MATCH MEMBERSHIP PLAN NAMES
  // ======================================

  const matchedPlans = findMatchingItems(

    membershipPlans,

    ['name']

  )

  // ======================================
  // MEMBERSHIP PLANS AND PRICES
  // ======================================

  if (

    matchedPlans.length > 0 ||

    matches(

      'membership',
      'memberships',
      'plan',
      'plans',
      'price',
      'prices',
      'pricing',
      'fee',
      'fees',
      'cost',
      'charges',
      'package',
      'packages',
      'subscription',
      'basic',
      'standard',
      'premium',
      'monthly fee',
      'kitni fees',
      'kitne paise',
      'kitna kharcha'

    )

  ) {

    const availablePlans = matchedPlans.length

      ? matchedPlans

      : membershipPlans

    if (!availablePlans.length) {

      return createResponse(

        `Membership plans are currently unavailable.

Contact ${gymName} for membership information.`,

        'contact'

      )

    }

    const planList = availablePlans

      .slice(0, 6)

      .map((plan, index) => {

        const features = safeArray(plan.features)

          .slice(0, 5)

          .map(feature => `• ${feature}`)

          .join('\n')

        return [

          `${index + 1}. ${plan.name}`,

          `Price: ${formatPrice(plan.price)}`,

          `Duration: ${
            plan.duration !== null &&
            plan.duration !== undefined
              ? `${plan.duration} days`
              : 'Contact gym'
          }`,

          plan.description || '',

          features

        ].filter(Boolean).join('\n')

      })

      .join('\n\n')

    return createResponse(

      `Available membership plans at ${gymName}:\n\n${planList}\n\nEligibility and membership approval requirements apply.

Visit the Plans page for complete information.`,

      'plans'

    )

  }

  // ======================================
  // GYM GALLERY
  // ======================================

  if (matches(

    'gallery',
    'photo',
    'photos',
    'picture',
    'pictures',
    'image',
    'images',
    'gym interior',
    'gym environment',
    'gym photos'

  )) {

    return createResponse(

      `Explore the ${gymName} Gallery to view published photographs of the gym, equipment, facilities and environment.`,

      'gallery'

    )

  }

  // ======================================
  // CONTACT AND LOCATION
  // ======================================

  if (matches(

    'contact',
    'location',
    'address',
    'phone',
    'phone number',
    'email',
    'whatsapp',
    'where is the gym',
    'gym location',
    'where are you located',
    'kahan',
    'kidhar',
    'rabta'

  )) {

    return createResponse(

      `CONTACT ${gymName.toUpperCase()}:

Address: ${
        formatValue(gym.address, 'Not available')
      }

Phone: ${
        formatValue(gym.phone, 'Not available')
      }

Email: ${
        formatValue(gym.email, 'Not available')
      }

Visit our Contact page for more information.`,

      'contact'

    )

  }

  // ======================================
  // PRIVACY AND SECURITY
  // ======================================

  if (matches(

    'privacy',
    'security',
    'secure',
    'personal data',
    'private information',
    'account security',
    'chat history',
    'data protection'

  )) {

    return createResponse(

      `This chatbot is designed to answer questions using public gym information.

It does not retrieve:

• Private member records
• Passwords
• OTP codes
• Private payment information
• Attendance history
• Guardian approval records

Do not share sensitive information in the chat.

Contact the gym administration for account privacy or data handling questions.`,

      'contact'

    )

  }

  // ======================================
  // ABOUT THE CHATBOT
  // ======================================

  if (matches(

    'chatbot',
    'assistant',
    'artificial intelligence',
    'ai',
    'how do you work',
    'what can you do'

  )) {

    return createResponse(

      `I am the ${gymName} Virtual Assistant.

I use programmed conversation rules, local intent recognition and public information from the gym database.

I can help with:

• Free fitness accounts
• Gym memberships
• Eligibility and guardian approval
• Trainers
• Exercises
• Workouts
• Diet plans
• Registration and login
• Payments and attendance
• Complaints
• Gym timings and location

I can also respond to common greetings, emotions and casual questions.

I cannot perform private account or administrative actions.`

    )

  }

  // ======================================
  // ABOUT THE GYM
  // ======================================

  if (matches(

    'about',
    'about gym',
    'about us',
    'fitgym',
    'maneforge gym',
    'fitgym pro',
    'facilities',
    'services',
    'features',
    'benefits',
    'why choose us'

  )) {

    return createResponse(

      `Welcome to ${gymName}!

${gym.tagline || 'Explore our gym and fitness resources.'}

OUR PLATFORM FEATURES:

• Free fitness accounts
• Flexible membership plans
• Trainer information
• Exercise library
• Workout library
• Diet plan library
• Member dashboards
• Membership management
• Attendance management
• Payment management
• Guardian approval
• Complaints management
• Gym gallery

Explore our website to learn more.`,

      'home'

    )

  }

  // ======================================
  // INTELLIGENT INTENT RECOGNITION
  // Fuzzy matching and synonyms
  // ======================================

  if (allowIntentFallback) {

    const detectedIntent = detectIntent(text)

    if (

      detectedIntent.intent !== 'unknown' &&

      detectedIntent.confidence >= 0.82 &&

      typeof detectedIntent.canonical === 'string' &&

      detectedIntent.canonical.trim() &&

      normalizeIntentText(
        detectedIntent.canonical
      ) !== text

    ) {

      return getFallbackResponse(

        detectedIntent.canonical,

        context,

        false

      )

    }

  }

  // ======================================
  // DEFAULT RESPONSE
  // ======================================

  return createResponse(

    `I'm sorry, I couldn't understand your question.

I am the ${gymName} Virtual Assistant.

I can help you with:

👤 ACCOUNT SUPPORT
• Free fitness accounts
• Registration and login
• Email and OTP verification
• Password recovery

💳 MEMBERSHIP
• Membership plans and prices
• Age eligibility
• Guardian approval
• Activation and renewal

🏋️ FITNESS RESOURCES
• Exercise library
• Workout library
• Diet plan library
• Trainers

📋 MEMBER SERVICES
• Payments
• Attendance
• Complaints

📍 GYM INFORMATION
• Timings
• Location
• Contact details
• Gallery

💬 GENERAL CONVERSATION
• Greetings
• Casual questions
• Encouragement
• Jokes

Please try asking your question in a different way.`,

    'contact'

  )

}