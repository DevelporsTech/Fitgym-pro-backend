import mongoose from 'mongoose'

// ========================================
// EXERCISE CONFIGURATION
// ========================================

const exerciseCategories = [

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

const difficultyLevels = [

  'Beginner',

  'Intermediate',

  'Advanced'

]

const publicationStatuses = [

  'Draft',

  'Published',

  'Hidden'

]

const approvalStatuses = [

  'Draft',

  'Pending',

  'Approved',

  'Rejected'

]

const ageSuitabilities = [

  'NotReviewed',

  'AdultsOnly',

  'YouthAppropriate'

]

// ========================================
// EXERCISE SCHEMA
// ========================================

const exerciseSchema = new mongoose.Schema({

  // ========================================
  // EXERCISE NAME
  // ========================================

  name: {

    type: String,

    required: [
      true,
      'Exercise name is required'
    ],

    trim: true,

    minlength: [
      2,
      'Exercise name must contain at least 2 characters'
    ],

    maxlength: [
      100,
      'Exercise name cannot exceed 100 characters'
    ]

  },

  // ========================================
  // EXERCISE CATEGORY
  // ========================================

  category: {

    type: String,

    required: [
      true,
      'Exercise category is required'
    ],

    enum: exerciseCategories

  },

  // ========================================
  // DIFFICULTY LEVEL
  // ========================================

  difficulty: {

    type: String,

    enum: difficultyLevels,

    required: true,

    default: 'Beginner'

  },

  // ========================================
  // REQUIRED EQUIPMENT
  // ========================================

  equipment: {

    type: String,

    trim: true,

    maxlength: 100,

    default: 'None'

  },

  // ========================================
  // EXERCISE DESCRIPTION
  // ========================================

  description: {

    type: String,

    trim: true,

    maxlength: 2000,

    default: ''

  },

  // ========================================
  // EXERCISE INSTRUCTIONS
  // ========================================

  instructions: {

    type: [

      {

        type: String,

        required: true,

        trim: true,

        minlength: 1,

        maxlength: 500

      }

    ],

    default: [],

    validate: {

      validator(value) {

        return (

          Array.isArray(value) &&

          value.length <= 20 &&

          value.every(item =>

            typeof item === 'string' &&

            item.trim().length > 0 &&

            item.length <= 500

          )

        )

      },

      message:

        'Maximum 20 non-empty instructions with 500 characters each are allowed'

    }

  },

  // ========================================
  // EXERCISE SAFETY TIPS
  // ========================================

  safetyTips: {

    type: String,

    trim: true,

    maxlength: 1000,

    default: ''

  },

  // ========================================
  // EXERCISE IMAGE
  // ========================================

  image: {

    type: String,

    trim: true,

    maxlength: 2048,

    default: ''

  },

  // ========================================
  // CLOUDINARY IMAGE PUBLIC ID
  // ========================================

  imagePublicId: {

    type: String,

    trim: true,

    maxlength: 500,

    default: '',

    select: false

  },

  // ========================================
  // EXERCISE VIDEO URL
  // ========================================

  videoUrl: {

    type: String,

    trim: true,

    maxlength: 2048,

    default: '',

    validate: {

      validator(value) {

        if (value === '') {

          return true

        }

        if (typeof value !== 'string') {

          return false

        }

        try {

          const url = new URL(value)

          return (

            url.protocol === 'https:' &&

            !url.username &&

            !url.password

          )

        } catch {

          return false

        }

      },

      message:

        'Exercise video must use a valid HTTPS URL'

    }

  },

  // ========================================
  // EXERCISE PUBLICATION STATUS
  // ========================================

  status: {

    type: String,

    enum: publicationStatuses,

    required: true,

    default: 'Draft'

  },

  // ========================================
  // EXERCISE CREATOR
  // ========================================

  createdBy: {

    type: mongoose.Schema.Types.ObjectId,

    ref: 'User',

    default: null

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
  // APPROVAL STATUS
  // ========================================

  approvalStatus: {

    type: String,

    enum: approvalStatuses,

    required: true,

    default: 'Draft'

  },

  // ========================================
  // SUBMISSION DATE
  // ========================================

  submittedAt: {

    type: Date,

    default: null

  },

  // ========================================
  // REVIEWED BY ADMINISTRATOR
  // ========================================

  reviewedBy: {

    type: mongoose.Schema.Types.ObjectId,

    ref: 'User',

    default: null

  },

  // ========================================
  // REVIEW DATE
  // ========================================

  reviewedAt: {

    type: Date,

    default: null

  },

  // ========================================
  // ADMINISTRATOR REVIEW NOTES
  // ========================================

  reviewNotes: {

    type: String,

    trim: true,

    maxlength: 1000,

    default: ''

  },

  // ========================================
  // PUBLICATION DATE
  // ========================================

  publishedAt: {

    type: Date,

    default: null

  },

  // ========================================
  // PUBLISHED BY ADMINISTRATOR
  // ========================================

  publishedBy: {

    type: mongoose.Schema.Types.ObjectId,

    ref: 'User',

    default: null

  },

  // ========================================
  // AGE SUITABILITY
  // ========================================

  ageSuitability: {

    type: String,

    enum: ageSuitabilities,

    required: true,

    default: 'NotReviewed'

  }

}, {

  // Automatic Created And Updated Dates

  timestamps: true,

  // Prevent Conflicting Document Saves

  optimisticConcurrency: true,

  // Protect Internal Cloudinary Information

  toJSON: {

    virtuals: true,

    transform(doc, ret) {

      delete ret.imagePublicId

      delete ret.__v

      return ret

    }

  }

})

// ========================================
// EXERCISE OWNERSHIP VALIDATION
// ========================================

exerciseSchema.pre('validate', function () {

  // ========================================
  // TRAINER-CREATED EXERCISES
  // ========================================

  if (this.createdByRole === 'trainer') {

    if (!this.trainerId) {

      this.invalidate(

        'trainerId',

        'Trainer ID is required for trainer-created exercises'

      )

    }

    if (!this.createdBy) {

      this.invalidate(

        'createdBy',

        'Exercise creator is required'

      )

    }

  }

  // ========================================
  // ADMIN-CREATED EXERCISES
  // ========================================

  if (
    this.isNew &&
    this.createdByRole === 'admin' &&
    !this.createdBy
  ) {

    this.invalidate(

      'createdBy',

      'Administrator creator is required'

    )

  }

  // Require Creator Information For New Records

  if (
    this.isNew &&
    !this.createdByRole
  ) {

    this.invalidate(

      'createdByRole',

      'Exercise creator role is required'

    )

  }

  // ========================================
  // PENDING APPROVAL VALIDATION
  // ========================================

  if (this.approvalStatus === 'Pending') {

    if (!this.submittedAt) {

      this.invalidate(

        'submittedAt',

        'Submission date is required'

      )

    }

    if (this.status === 'Published') {

      this.invalidate(

        'status',

        'Pending exercises cannot be published'

      )

    }

  }

  // ========================================
  // REVIEW INFORMATION VALIDATION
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
  // REJECTED EXERCISE VALIDATION
  // ========================================

  if (this.approvalStatus === 'Rejected') {

    if (!this.reviewNotes?.trim()) {

      this.invalidate(

        'reviewNotes',

        'Rejection reason is required'

      )

    }

    if (this.status === 'Published') {

      this.invalidate(

        'status',

        'Rejected exercises cannot be published'

      )

    }

  }

  // ========================================
  // APPROVED EXERCISE VALIDATION
  // ========================================

  if (this.approvalStatus === 'Approved') {

    if (

      ![

        'YouthAppropriate',

        'AdultsOnly'

      ].includes(this.ageSuitability)

    ) {

      this.invalidate(

        'ageSuitability',

        'Age suitability review is required'

      )

    }

  }

  // ========================================
  // CONTENT COMPLETENESS VALIDATION
  // ========================================

  if (

    this.approvalStatus === 'Pending' ||

    this.approvalStatus === 'Approved' ||

    this.status === 'Published'

  ) {

    // Description Required

    if (!this.description?.trim()) {

      this.invalidate(

        'description',

        'Exercise description is required before review'

      )

    }

    // Instructions Required

    if (!this.instructions?.length) {

      this.invalidate(

        'instructions',

        'Exercise instructions are required before review'

      )

    }

    // Safety Guidance Required

    if (!this.safetyTips?.trim()) {

      this.invalidate(

        'safetyTips',

        'Exercise safety tips are required before review'

      )

    }

  }

  // ========================================
  // PUBLICATION VALIDATION
  // ========================================

  if (this.status === 'Published') {

    // Administrator Approval Required

    if (this.approvalStatus !== 'Approved') {

      this.invalidate(

        'approvalStatus',

        'Only approved exercises can be published'

      )

    }

    // Public Age Suitability Required

    if (
      this.ageSuitability !== 'YouthAppropriate'
    ) {

      this.invalidate(

        'ageSuitability',

        'Public exercises require a youth-appropriate review'

      )

    }

    // Review Information Required

    if (!this.reviewedBy) {

      this.invalidate(

        'reviewedBy',

        'Exercise reviewer is required before publication'

      )

    }

    if (!this.reviewedAt) {

      this.invalidate(

        'reviewedAt',

        'Exercise review date is required before publication'

      )

    }

    // Publishing Administrator Required

    if (!this.publishedBy) {

      this.invalidate(

        'publishedBy',

        'Publishing administrator is required'

      )

    }

    // Publication Date Required

    if (!this.publishedAt) {

      this.invalidate(

        'publishedAt',

        'Publication date is required'

      )

    }

  }

})

// ========================================
// EXERCISE VIRTUAL PROPERTIES
// ========================================

// Check Published Status

exerciseSchema
  .virtual('isPublished')
  .get(function () {

    return this.status === 'Published'

  })

// Check Pending Review

exerciseSchema
  .virtual('isPending')
  .get(function () {

    return this.approvalStatus === 'Pending'

  })

// Check Approved Status

exerciseSchema
  .virtual('isApproved')
  .get(function () {

    return this.approvalStatus === 'Approved'

  })

// Check Rejected Status

exerciseSchema
  .virtual('isRejected')
  .get(function () {

    return this.approvalStatus === 'Rejected'

  })

// Check Hidden Status

exerciseSchema
  .virtual('isHidden')
  .get(function () {

    return this.status === 'Hidden'

  })

// Check Trainer-Created Exercise

exerciseSchema
  .virtual('isTrainerExercise')
  .get(function () {

    return this.createdByRole === 'trainer'

  })

// Check Public Publication Eligibility

exerciseSchema
  .virtual('canPublish')
  .get(function () {

    return (

      this.status !== 'Published' &&

      this.approvalStatus === 'Approved' &&

      this.ageSuitability === 'YouthAppropriate' &&

      Boolean(this.reviewedBy) &&

      Boolean(this.reviewedAt) &&

      Boolean(this.description?.trim()) &&

      Boolean(this.instructions?.length) &&

      Boolean(this.safetyTips?.trim())

    )

  })

// ========================================
// DATABASE INDEXES
// ========================================

// Exercise Library Queries

exerciseSchema.index({ status: 1, approvalStatus: 1, ageSuitability: 1, name: 1, _id: 1 })

exerciseSchema.index({

  status: 1,

  category: 1,

  name: 1

})

// Recently Created Exercises

exerciseSchema.index({

  createdAt: -1

})

// Trainer Exercise Management

exerciseSchema.index({

  trainerId: 1,

  createdAt: -1

})

// Pending Approval Queries

exerciseSchema.index({

  approvalStatus: 1,

  submittedAt: -1

})

// Public Exercise Library

exerciseSchema.index({

  status: 1,

  approvalStatus: 1,

  ageSuitability: 1,

  category: 1,

  name: 1

})

// Creator Exercise History

exerciseSchema.index({

  createdBy: 1,

  createdAt: -1

})

// ========================================
// CREATE EXERCISE MODEL
// ========================================

const Exercise =

  mongoose.models.Exercise ||

  mongoose.model(

    'Exercise',

    exerciseSchema

  )

// ========================================
// EXPORT MODEL
// ========================================

export default Exercise