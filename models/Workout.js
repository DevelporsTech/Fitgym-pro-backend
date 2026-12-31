import mongoose from 'mongoose'

// ========================================
// CUSTOM EXERCISE SCHEMA
// ========================================

const customExerciseSchema = new mongoose.Schema({

  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 100
  },

  category: {
    type: String,
    required: true,
    enum: [
      'Chest',
      'Back',
      'Shoulders',
      'Biceps',
      'Triceps',
      'Legs',
      'Core',
      'Cardio',
      'Full Body',
      'Mobility'
    ]
  },

  difficulty: {
    type: String,
    enum: [
      'Beginner',
      'Intermediate',
      'Advanced'
    ],
    default: 'Beginner'
  },

  equipment: {
    type: String,
    trim: true,
    maxlength: 100,
    default: 'None'
  },

  description: {
    type: String,
    trim: true,
    maxlength: 2000,
    default: ''
  },

  instructions: {

    type: [{
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 500
    }],

    default: [],

    validate: {

      validator: value =>

        Array.isArray(value) &&
        value.length <= 20,

      message:
        'Maximum 20 exercise instructions allowed'

    }

  },

  safetyTips: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: ''
  },

  // Custom Exercise Review

  reviewed: {
    type: Boolean,
    default: false
  },

  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },

  reviewedAt: {
    type: Date,
    default: null
  }

}, {

  _id: false

})

// ========================================
// WORKOUT EXERCISE SCHEMA
// ========================================

const workoutExerciseSchema = new mongoose.Schema({

  // Existing Exercise Library Reference

  exercise: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Exercise',
    default: null
  },

  // Exercise Stored Only Inside Workout

  customExercise: {
    type: customExerciseSchema,
    default: undefined
  },

  // Exercise Order

  order: {
    type: Number,
    required: true,
    min: 1,
    max: 30,
    validate: Number.isInteger
  },

  // Workout-Specific Instructions

  instructions: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: ''
  },

  // Rest And Recovery Guidance

  restGuidance: {
    type: String,
    trim: true,
    maxlength: 300,
    default:
      'Rest as needed and stop if you feel uncomfortable.'
  },

  // Exercise Notes

  notes: {
    type: String,
    trim: true,
    maxlength: 500,
    default: ''
  }

}, {

  _id: false

})

// ========================================
// MAIN WORKOUT SCHEMA
// ========================================

const workoutSchema = new mongoose.Schema({

  // ========================================
  // WORKOUT NAME
  // ========================================

  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 100
  },

  // ========================================
  // WORKOUT DESCRIPTION
  // ========================================

  description: {
    type: String,
    trim: true,
    maxlength: 2000,
    default: ''
  },

  // ========================================
  // WORKOUT CATEGORY
  // ========================================

  category: {
    type: String,
    required: true,
    enum: [
      'Chest',
      'Back',
      'Shoulders',
      'Arms',
      'Legs',
      'Core',
      'Full Body',
      'Cardio',
      'Mobility',
      'Recovery'
    ]
  },

  // ========================================
  // WORKOUT DIFFICULTY
  // ========================================

  difficulty: {
    type: String,
    enum: [
      'Beginner',
      'Intermediate',
      'Advanced'
    ],
    default: 'Beginner'
  },

  // ========================================
  // WORKOUT IMAGE
  // ========================================

  image: {
    type: String,
    trim: true,
    maxlength: 2048,
    default: ''
  },

  // ========================================
  // CLOUDINARY IMAGE IDENTIFIER
  // ========================================

  imagePublicId: {
    type: String,
    trim: true,
    maxlength: 500,
    default: '',
    select: false
  },

  // ========================================
  // EQUIPMENT
  // ========================================

  equipment: {
    type: String,
    trim: true,
    maxlength: 300,
    default: 'No equipment required'
  },

  // ========================================
  // LIBRARY AND CUSTOM EXERCISES
  // ========================================

  exercises: {

    type: [workoutExerciseSchema],

    required: true,

    validate: {

      validator: function (exercises) {

        // Validate Exercise Array

        if (
          !Array.isArray(exercises) ||
          exercises.length < 1 ||
          exercises.length > 30
        ) {

          return false

        }

        // Each Item Must Have Exactly
        // One Exercise Source

        const validSources =
          exercises.every(item => {

            if (!item) {

              return false

            }

            const hasLibraryExercise =
              Boolean(item.exercise)

            const hasCustomExercise =
              Boolean(item.customExercise)

            return (
              hasLibraryExercise !==
              hasCustomExercise
            )

          })

        if (!validSources) {

          return false

        }

        // Prevent Duplicate Library Exercises

        const exerciseIds = exercises

          .filter(item => item.exercise)

          .map(item =>
            String(item.exercise._id || item.exercise)
          )

        // Collect Exercise Order Values

        const exerciseOrders = exercises.map(

          item => item.order

        )

        // Verify Unique Exercises And Order

        return (

          new Set(exerciseIds).size ===
          exerciseIds.length &&

          new Set(exerciseOrders).size ===
          exercises.length

        )

      },

      message:
        'A workout must contain 1 to 30 valid exercises with unique order values and no duplicate library exercises.'

    }

  },

  // ========================================
  // WARM-UP GUIDANCE
  // ========================================

  warmUp: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: ''
  },

  // ========================================
  // COOL-DOWN GUIDANCE
  // ========================================

  coolDown: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: ''
  },

  // ========================================
  // WORKOUT SAFETY TIPS
  // ========================================

  safetyTips: {
    type: String,
    trim: true,
    maxlength: 1500,
    default: ''
  },

  // ========================================
  // TRAINER SUPERVISION
  // ========================================

  requiresSupervision: {
    type: Boolean,
    default: true
  },

  // ========================================
  // WORKOUT PUBLICATION STATUS
  // ========================================

  status: {
    type: String,
    enum: [
      'Draft',
      'Published',
      'Hidden'
    ],
    default: 'Draft'
  },

  // ========================================
  // WORKOUT CREATOR
  // ========================================

  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  // ========================================
  // CREATOR ROLE
  // ========================================

  createdByRole: {
    type: String,
    enum: [
      'admin',
      'trainer'
    ],
    default: null
  },

  // ========================================
  // TRAINER OWNERSHIP
  // ========================================

  trainerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Trainer',
    default: null
  },

  // ========================================
  // LAST UPDATED BY
  // ========================================

  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },

  // ========================================
  // ADMIN APPROVAL STATUS
  // ========================================

  approvalStatus: {
    type: String,
    enum: [
      'Draft',
      'Pending',
      'Approved',
      'Rejected'
    ],
    default: 'Draft'
  },

  // ========================================
  // SUBMITTED FOR APPROVAL AT
  // ========================================

  submittedAt: {
    type: Date,
    default: null
  },

  // ========================================
  // REVIEWED BY ADMIN
  // ========================================

  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },

  // ========================================
  // ADMIN REVIEW DATE
  // ========================================

  reviewedAt: {
    type: Date,
    default: null
  },

  // ========================================
  // ADMIN REVIEW NOTES
  // ========================================

  reviewNotes: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: ''
  },

  // ========================================
  // AGE SUITABILITY
  // ========================================

  ageSuitability: {
    type: String,
    enum: [
      'NotReviewed',
      'AdultsOnly',
      'YouthAppropriate'
    ],
    default: 'NotReviewed'
  },

  // ========================================
  // PUBLICATION DATE
  // ========================================

  publishedAt: {
    type: Date,
    default: null
  },

  // ========================================
  // PUBLISHED BY ADMIN
  // ========================================

  publishedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  }

}, {

  timestamps: true,

  optimisticConcurrency: true,

  // Protect Internal Cloudinary Metadata

  toJSON: {

    transform(doc, ret) {

      delete ret.imagePublicId

      delete ret.__v

      return ret

    }

  }

})

// ========================================
// WORKOUT VALIDATION
// ========================================

workoutSchema.pre('validate', function () {

  // ========================================
  // VALIDATE TRAINER OWNERSHIP
  // ========================================

  if (
    this.createdByRole === 'trainer' &&
    !this.trainerId
  ) {

    this.invalidate(

      'trainerId',

      'Trainer ID is required for trainer-created workouts'

    )

  }

  if (
    this.createdByRole === 'admin' &&
    this.trainerId
  ) {

    this.invalidate(

      'trainerId',

      'Admin-created workouts cannot have trainer ownership'

    )

  }

  // ========================================
  // VALIDATE SUPERVISION
  // ========================================

  if (
    this.difficulty === 'Advanced' ||
    this.ageSuitability === 'YouthAppropriate' ||
    (this.exercises || []).some(
      item =>
        item.customExercise?.difficulty === 'Advanced'
    )
  ) {

    this.requiresSupervision = true

  }

  // ========================================
  // VALIDATE PENDING APPROVAL
  // ========================================

  if (
    this.approvalStatus === 'Pending' &&
    !this.submittedAt
  ) {

    this.invalidate(

      'submittedAt',

      'Submission date is required'

    )

  }

  // ========================================
  // VALIDATE ADMIN REVIEW
  // ========================================

  if (
    ['Approved', 'Rejected'].includes(
      this.approvalStatus
    )
  ) {

    if (!this.reviewedBy) {

      this.invalidate(

        'reviewedBy',

        'Administrator reviewer is required'

      )

    }

    if (!this.reviewedAt) {

      this.invalidate(

        'reviewedAt',

        'Review date is required'

      )

    }

  }

  // ========================================
  // VALIDATE REJECTION REASON
  // ========================================

  if (
    this.approvalStatus === 'Rejected' &&
    !this.reviewNotes?.trim()
  ) {

    this.invalidate(

      'reviewNotes',

      'Rejection reason is required'

    )

  }

  // ========================================
  // VALIDATE AGE SUITABILITY
  // ========================================

  if (
    this.approvalStatus === 'Approved' &&
    this.ageSuitability === 'NotReviewed'
  ) {

    this.invalidate(

      'ageSuitability',

      'Age suitability review is required'

    )

  }

  // ========================================
  // VALIDATE PUBLICATION PERMISSION
  // ========================================

  if (this.status === 'Published') {

    if (this.approvalStatus !== 'Approved') {

      this.invalidate(

        'approvalStatus',

        'Only approved workouts can be published'

      )

    }

    if (
      this.ageSuitability !== 'YouthAppropriate'
    ) {

      this.invalidate(

        'ageSuitability',

        'Public workouts must be approved for general audiences'

      )

    }

    if (!this.publishedBy) {

      this.invalidate(

        'publishedBy',

        'Publishing administrator is required'

      )

    }

    if (!this.publishedAt) {

      this.invalidate(

        'publishedAt',

        'Publication date is required'

      )

    }

  }

  // ========================================
  // VALIDATE CUSTOM EXERCISE REVIEW METADATA
  // ========================================

  for (const item of this.exercises || []) {

    const custom = item?.customExercise

    if (!custom) {

      continue

    }

    if (
      custom.reviewed &&
      (
        !custom.reviewedBy ||
        !custom.reviewedAt
      )
    ) {

      this.invalidate(

        'exercises',

        'Reviewed custom exercises require reviewer information'

      )

    }

  }

  // ========================================
  // APPROVED WORKOUT REQUIREMENTS
  // ========================================

  if (
    this.approvalStatus !== 'Approved' &&
    this.status !== 'Published'
  ) {

    return

  }

  // Require Complete Workout Information

  if (!this.description?.trim()) {

    this.invalidate(

      'description',

      'Approved workouts require a description'

    )

  }

  // Require Safety And Recovery Guidance

  if (
    !this.warmUp?.trim() ||
    !this.coolDown?.trim() ||
    !this.safetyTips?.trim()
  ) {

    this.invalidate(

      'status',

      'Approved workouts require warm-up, cool-down and safety guidance'

    )

  }

  // ========================================
  // VALIDATE APPROVED CUSTOM EXERCISES
  // ========================================

  for (const item of this.exercises || []) {

    const custom = item?.customExercise

    if (!custom) {

      continue

    }

    if (
      !custom.reviewed ||
      !custom.reviewedBy ||
      !custom.reviewedAt ||
      !custom.description?.trim() ||
      !custom.instructions?.length ||
      !custom.safetyTips?.trim()
    ) {

      this.invalidate(

        'exercises',

        'Approved custom exercises require administrator review, description, instructions and safety tips'

      )

    }

    // Custom Exercises Must Be Reviewed
    // By The Workout Approving Administrator

    if (
      custom.reviewedBy &&
      this.reviewedBy &&
      String(custom.reviewedBy) !==
        String(this.reviewedBy)
    ) {

      this.invalidate(

        'exercises',

        'Custom exercises must be reviewed by the approving administrator'

      )

    }

  }

})

// ========================================
// DATABASE INDEXES
// ========================================

// Prevent Duplicate Workout Names

workoutSchema.index({ status: 1, approvalStatus: 1, ageSuitability: 1, createdAt: -1, _id: -1 })

workoutSchema.index(

  { name: 1 },

  {

    unique: true,

    collation: {

      locale: 'en',

      strength: 2

    }

  }

)

// ========================================
// WORKOUT LIBRARY INDEX
// ========================================

workoutSchema.index({

  status: 1,

  category: 1,

  difficulty: 1

})

// ========================================
// RECENT WORKOUTS INDEX
// ========================================

workoutSchema.index({

  status: 1,

  createdAt: -1

})

// ========================================
// TRAINER WORKOUTS INDEX
// ========================================

workoutSchema.index({

  trainerId: 1,

  createdAt: -1

})

// ========================================
// ADMIN APPROVAL QUEUE INDEX
// ========================================

workoutSchema.index({

  approvalStatus: 1,

  submittedAt: -1

})

// ========================================
// APPROVED WORKOUTS INDEX
// ========================================

workoutSchema.index({

  status: 1,

  approvalStatus: 1,

  ageSuitability: 1,

  category: 1,

  difficulty: 1

})

// ========================================
// CREATOR WORKOUTS INDEX
// ========================================

workoutSchema.index({

  createdBy: 1,

  createdAt: -1

})

// ========================================
// REFERENCED EXERCISES INDEX
// ========================================

workoutSchema.index({

  'exercises.exercise': 1

})

// ========================================
// CREATE WORKOUT MODEL
// ========================================

const Workout =
  mongoose.models.Workout ||
  mongoose.model('Workout', workoutSchema)

// ========================================
// EXPORT MODEL
// ========================================

export default Workout