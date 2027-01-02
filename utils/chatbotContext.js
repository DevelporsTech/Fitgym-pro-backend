import { isAvailableWorkout, publishedResourceFilter } from '../services/fitnessService.js'
import Settings from '../models/Settings.js'
import Plan from '../models/Plan.js'
import Trainer from '../models/Trainer.js'
import Exercise from '../models/Exercise.js'
import Workout from '../models/Workout.js'
import DietPlan from '../models/DietPlan.js'

// ========================================
// CONFIGURATION
// ========================================

const MAX_PLANS = 20

const MAX_TRAINERS = 20

const MAX_EXERCISES = 50

const MAX_WORKOUTS = 30

const MAX_DIET_PLANS = 30

// ========================================
// SAFE TEXT
// ========================================

function safeText(value, maxLength = 500) {

  if (typeof value !== 'string') {

    return ''

  }

  return value.trim().slice(0, maxLength)

}

// ========================================
// SAFE TEXT ARRAY
// ========================================

function safeTextArray(
  values,
  maxItems = 20,
  maxLength = 300
) {

  if (!Array.isArray(values)) {

    return []

  }

  return values

    .slice(0, maxItems)

    .map(value => safeText(value, maxLength))

    .filter(Boolean)

}

// ========================================
// SAFE NUMBER
// ========================================

function safeNumber(value) {

  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < 0
  ) {

    return null

  }

  return value

}

// ========================================
// GET CHATBOT CONTEXT
// ========================================

export async function getChatbotContext() {

  // ======================================
  // FETCH PUBLIC DATABASE INFORMATION
  // ======================================

  const [

    settings,

    plans,

    trainers,

    exercises,

    workouts,

    dietPlans

  ] = await Promise.all([

    // GYM SETTINGS

    Settings.findOne({ key: 'gym-settings' })

      .select(
        'gymName tagline address phone email openingTime closingTime workingDays'
      )

      .lean(),

    // ACTIVE MEMBERSHIP PLANS

    Plan.find({

      status: 'Active'

    })

      .select(
        'name price duration description features'
      )

      .sort({ price: 1 })

      .limit(MAX_PLANS)

      .lean(),

    // AVAILABLE TRAINERS

    Trainer.find({

      status: 'Available',
      $or: [{ employmentStatus: 'Active' }, { employmentStatus: { $exists: false } }]

    })

      .select(
        'name specialization experience availability'
      )

      .sort({ name: 1 })

      .limit(MAX_TRAINERS)

      .lean(),

    // PUBLISHED EXERCISES

    Exercise.find(publishedResourceFilter())

      .select(
        'name description category muscleGroup difficulty equipment'
      )

      .sort({ name: 1 })

      .limit(MAX_EXERCISES)

      .lean(),

    // PUBLISHED WORKOUTS

    Workout.find(publishedResourceFilter())

      .select('name description category difficulty warmUp coolDown safetyTips exercises ' +
        'status approvalStatus ageSuitability reviewedBy reviewedAt')
      .populate({
        path: 'exercises.exercise',
        match: publishedResourceFilter(),
        select: 'status approvalStatus ageSuitability updatedAt'
      })

      .sort({ name: 1 })

      .limit(MAX_WORKOUTS)

      .lean(),

    // PUBLISHED DIET PLANS

    DietPlan.find(publishedResourceFilter())

      .select(
        'name description category meals nutritionTips allergyNotes'
      )

      .sort({ name: 1 })

      .limit(MAX_DIET_PLANS)

      .lean()

  ])

  // ======================================
  // PUBLIC GYM INFORMATION
  // ======================================

  const gym = {

    name:
      safeText(settings?.gymName, 100) ||
      'ManeForge Gym',

    tagline:
      safeText(settings?.tagline),

    address:
      safeText(settings?.address),

    phone:
      safeText(settings?.phone, 50),

    email:
      safeText(settings?.email, 150),

    openingTime:
      safeText(settings?.openingTime, 100),

    closingTime:
      safeText(settings?.closingTime, 100),

    workingDays:
      Array.isArray(settings?.workingDays)

        ? safeTextArray(
            settings.workingDays,
            7,
            30
          ).join(', ')

        : safeText(settings?.workingDays)

  }

  // ======================================
  // MEMBERSHIP PLAN INFORMATION
  // ======================================

  const membershipPlans = plans.map(plan => ({

    name:
      safeText(plan.name, 100),

    price:
      safeNumber(plan.price),

    currency:
      'PKR',

    duration:
      safeNumber(plan.duration),

    description:
      safeText(plan.description, 500),

    features:
      safeTextArray(plan.features, 20, 200)

  }))

  // ======================================
  // TRAINER INFORMATION
  // ======================================

  const availableTrainers = trainers.map(trainer => ({

    name:
      safeText(trainer.name, 100),

    specialization:
      safeText(trainer.specialization, 100),

    experience:
      safeNumber(trainer.experience),

    availability:
      safeText(trainer.availability, 200)

  }))

  // ======================================
  // EXERCISE LIBRARY INFORMATION
  // ======================================

  const exerciseLibrary = exercises.map(exercise => ({

    name:
      safeText(exercise.name, 100),

    description:
      safeText(exercise.description, 500),

    category:
      safeText(exercise.category, 100),

    muscleGroup:
      safeText(exercise.muscleGroup, 100),

    difficulty:
      safeText(exercise.difficulty, 100),

    equipment:
      Array.isArray(exercise.equipment)

        ? safeTextArray(
            exercise.equipment,
            10,
            100
          ).join(', ')

        : safeText(exercise.equipment, 200)

  }))

  // ======================================
  // WORKOUT LIBRARY INFORMATION
  // ======================================

  const workoutLibrary = workouts.filter(workout => isAvailableWorkout(workout)).map(workout => ({

    name:
      safeText(workout.name, 100),

    description:
      safeText(workout.description, 500),

    category:
      safeText(workout.category, 100),

    difficulty:
      safeText(workout.difficulty, 100)

  }))

  // ======================================
  // DIET PLAN LIBRARY INFORMATION
  // ======================================

  const dietPlanLibrary = dietPlans.map(plan => ({

    name:
      safeText(plan.name, 100),

    description:
      safeText(plan.description, 500),

    category:
      safeText(plan.category, 100),

    nutritionTips:
      safeText(plan.nutritionTips, 500),

    allergyNotes:
      safeText(plan.allergyNotes, 500),

    meals:

      Array.isArray(plan.meals)

        ? plan.meals.slice(0, 10).map(meal => ({

            name:
              safeText(meal?.name, 100),

            description:
              safeText(meal?.description, 300),

            ingredients:
              safeTextArray(
                meal?.ingredients,
                20,
                150
              ),

            allergyNotes:
              safeText(meal?.allergyNotes, 300)

          }))

        : []

  }))

  // ======================================
  // PLATFORM FEATURES
  // ======================================

  const platformFeatures = {

    freeFitnessAccount: {

      available: true,

      membershipRequired: false,

      emailVerificationRequired: true,

      features: [

        'Exercise Library',

        'Workout Library',

        'Diet Plan Library',

        'Trainer Information',

        'Member Dashboard',

        'Profile Management',

        'Request Gym Membership'

      ]

    },

    gymMembership: {

      eligibilityVerificationRequired: true,

      adultAge: 18,

      guardianApprovalRequiredForMinors: true,

      administrativeApprovalRequired: true,

      features: [

        'Membership Management',

        'Attendance Records',

        'Payment Records',

        'Complaints Management',

        'Membership Status',

        'Membership Renewal'

      ]

    },

    authentication: {

      registration: true,

      emailVerification: true,

      login: true,

      passwordRecovery: true

    }

  }

  // ======================================
  // AVAILABLE WEBSITE PAGES
  // ======================================

  const availablePages = [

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

  ]

  // ======================================
  // RETURN COMPLETE PUBLIC CONTEXT
  // ======================================

  return {

    gym,

    membershipPlans,

    trainers: availableTrainers,

    exercises: exerciseLibrary,

    workouts: workoutLibrary,

    dietPlans: dietPlanLibrary,

    platformFeatures,

    availablePages,

    libraryLimits: {

      exercises: MAX_EXERCISES,

      workouts: MAX_WORKOUTS,

      dietPlans: MAX_DIET_PLANS

    }

  }

}