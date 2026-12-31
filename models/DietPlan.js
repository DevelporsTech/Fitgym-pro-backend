import mongoose from 'mongoose'

// ========================================
// MEAL SCHEMA
// ========================================

const mealSchema = new mongoose.Schema({

  // Meal Name

  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 100
  },

  // Meal Ingredients

  ingredients: {

    type: [{

      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 150

    }],

    default: [],

    validate: {

      validator: values =>

        Array.isArray(values) &&

        values.length <= 30 &&

        values.every(value =>

          typeof value === 'string' &&

          value.trim().length > 0

        ),

      message:
        'Provide up to 30 non-empty ingredients per meal'

    }

  },

  // Meal Description

  description: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: ''
  },

  // Meal Allergy Information

  allergyNotes: {
    type: String,
    trim: true,
    maxlength: 500,
    default: ''
  }

}, {

  _id: false

})

// ========================================
// MAIN DIET PLAN SCHEMA
// ========================================

const dietPlanSchema = new mongoose.Schema({

  // ========================================
  // DIET PLAN NAME
  // ========================================

  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 100
  },

  // ========================================
  // DIET PLAN DESCRIPTION
  // ========================================

  description: {
    type: String,
    trim: true,
    maxlength: 2000,
    default: ''
  },

  // ========================================
  // DIET PLAN CATEGORIES
  // ========================================

  category: {

    type: String,

    required: true,

    enum: [

      'Breakfast',

      'Lunch',

      'Dinner',

      'Snacks',

      'Balanced Meals',

      'Vegetarian Meals',

      'Hydration',

      'Nutrition Education'

    ]

  },

  // ========================================
  // DIET PLAN IMAGE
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
  // MEAL IDEAS
  // ========================================

  meals: {

    type: [mealSchema],

    default: [],

    validate: {

      validator: values =>

        Array.isArray(values) &&

        values.length <= 20 &&

        values.every(meal => meal != null),

      message:
        'A guide may include up to 20 valid meal ideas'

    }

  },

  // ========================================
  // GENERAL NUTRITION TIPS
  // ========================================

  nutritionTips: {
    type: String,
    trim: true,
    maxlength: 1500,
    default: ''
  },

  // ========================================
  // ALLERGY INFORMATION
  // ========================================

  allergyNotes: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: ''
  },

  // ========================================
  // DIET PLAN PUBLICATION STATUS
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
  // CREATED BY USER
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
  // UPDATED BY USER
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
  // SUBMITTED FOR APPROVAL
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
  // PUBLISHED BY ADMINISTRATOR
  // ========================================

  publishedBy: {

    type: mongoose.Schema.Types.ObjectId,

    ref: 'User',

    default: null

  }

}, {

  timestamps: true,

  // Prevent Conflicting Document Updates

  optimisticConcurrency: true,

  // Protect Internal Image Metadata

  toJSON: {

    transform(doc, ret) {

      delete ret.imagePublicId

      delete ret.__v

      return ret

    }

  }

})

// ========================================
// DIET PLAN VALIDATION
// ========================================

dietPlanSchema.pre('validate', function () {

  // ========================================
  // VALIDATE TRAINER OWNERSHIP
  // ========================================

  if (
    this.createdByRole === 'trainer' &&
    !this.trainerId
  ) {

    this.invalidate(

      'trainerId',

      'Trainer ID is required for trainer-created nutrition guides'

    )

  }

  // ========================================
  // VALIDATE ADMIN OWNERSHIP
  // ========================================

  if (
    this.createdByRole === 'admin' &&
    this.trainerId
  ) {

    this.invalidate(

      'trainerId',

      'Admin-created nutrition guides cannot have trainer ownership'

    )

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
  // VALIDATE ADMIN REVIEW INFORMATION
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
    ![
      'AdultsOnly',
      'YouthAppropriate'
    ].includes(this.ageSuitability)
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

    // Only Approved Guides Can Be Published

    if (this.approvalStatus !== 'Approved') {

      this.invalidate(

        'approvalStatus',

        'Only approved nutrition guides can be published'

      )

    }

    // Public Guides Must Be Suitable
    // For General Audiences

    if (
      this.ageSuitability !== 'YouthAppropriate'
    ) {

      this.invalidate(

        'ageSuitability',

        'Public nutrition guides must be suitable for general audiences'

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

  // ========================================
  // APPROVED AND PUBLISHED GUIDE VALIDATION
  // ========================================

  if (
    this.approvalStatus !== 'Approved' &&
    this.status !== 'Published'
  ) {

    return

  }

  // ========================================
  // VALIDATE DESCRIPTION
  // ========================================

  if (!this.description?.trim()) {

    this.invalidate(

      'description',

      'Approved nutrition guides require a description'

    )

  }

  // ========================================
  // VALIDATE NUTRITION INFORMATION
  // ========================================

  if (!this.nutritionTips?.trim()) {

    this.invalidate(

      'nutritionTips',

      'Approved nutrition guides require nutrition information'

    )

  }

  // ========================================
  // EDUCATIONAL CATEGORIES
  // ========================================

  const educationalCategories = [

    'Hydration',

    'Nutrition Education'

  ]

  // Educational Guides Do Not Necessarily
  // Require Meal Ideas

  if (!educationalCategories.includes(this.category)) {

    if (!this.meals?.length) {

      this.invalidate(

        'meals',

        'Approved meal guides require at least one meal idea'

      )

    }

  }

  // ========================================
  // VALIDATE APPROVED MEAL INFORMATION
  // ========================================

  for (
    const [index, meal]
    of (this.meals || []).entries()
  ) {

    if (!meal) {

      this.invalidate(

        `meals.${index}`,

        'Invalid meal information'

      )

      continue

    }

    // Validate Ingredients

    if (!meal.ingredients?.length) {

      this.invalidate(

        `meals.${index}.ingredients`,

        'Approved meals require ingredient information'

      )

    }

    // Validate Meal Description

    if (!meal.description?.trim()) {

      this.invalidate(

        `meals.${index}.description`,

        'Approved meals require a description'

      )

    }

    // Validate Allergy Information

    if (!meal.allergyNotes?.trim()) {

      this.invalidate(

        `meals.${index}.allergyNotes`,

        'Approved meals require allergy information'

      )

    }

  }

})

// ========================================
// DATABASE INDEXES
// ========================================

// Prevent Duplicate Diet Plan Names

dietPlanSchema.index({ status: 1, approvalStatus: 1, ageSuitability: 1, createdAt: -1, _id: -1 })

dietPlanSchema.index(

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
// PUBLIC DIET PLAN SEARCH INDEX
// ========================================

dietPlanSchema.index({

  status: 1,

  category: 1,

  createdAt: -1

})

// ========================================
// TRAINER DIET PLANS INDEX
// ========================================

dietPlanSchema.index({

  trainerId: 1,

  createdAt: -1

})

// ========================================
// ADMIN APPROVAL QUEUE INDEX
// ========================================

dietPlanSchema.index({

  approvalStatus: 1,

  submittedAt: -1

})

// ========================================
// APPROVED DIET PLANS INDEX
// ========================================

dietPlanSchema.index({

  status: 1,

  approvalStatus: 1,

  ageSuitability: 1,

  category: 1,

  createdAt: -1

})

// ========================================
// CREATOR DIET PLANS INDEX
// ========================================

dietPlanSchema.index({

  createdBy: 1,

  createdAt: -1

})

// ========================================
// CREATE DIET PLAN MODEL
// ========================================

const DietPlan =

  mongoose.models.DietPlan ||

  mongoose.model(

    'DietPlan',

    dietPlanSchema

  )

// ========================================
// EXPORT MODEL
// ========================================

export default DietPlan