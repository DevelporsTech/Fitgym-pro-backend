import mongoose from 'mongoose'

// ========================================
// MEMBERSHIP PLAN SCHEMA
// ========================================

const planSchema = new mongoose.Schema({

  // Plan Name

  name: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    minlength: 2,
    maxlength: 100
  },

  // Plan Price

  price: {
    type: Number,
    required: true,
    min: 0.01,

    validate: {
      validator: Number.isFinite,
      message: 'Invalid plan price'
    }
  },

  // Plan Duration In Days

  duration: {
    type: Number,
    required: true,
    min: 1,
    max: 3650,

    validate: {
      validator: Number.isSafeInteger,
      message: 'Duration must be a whole number'
    }
  },

  // Plan Description

  description: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: ''
  },

  // Membership Features

  features: {

    type: [{
      type: String,
      trim: true,
      minlength: 1,
      maxlength: 200
    }],

    default: [],

    validate: {
      validator(value) {

        return (
          Array.isArray(value) &&
          value.length <= 30
        )

      },

      message: 'A plan cannot contain more than 30 features'
    }

  },

  // Popular Plan

  popular: {
    type: Boolean,
    default: false
  },

  // Plan Status

  status: {
    type: String,
    enum: ['Active', 'Inactive'],
    default: 'Active'
  }

}, {

  timestamps: true

})

// ========================================
// ALLOW ONLY ONE POPULAR PLAN
// ========================================

planSchema.index(

  {
    popular: 1
  },

  {
    unique: true,

    partialFilterExpression: {
      popular: true
    }
  }

)

// ========================================
// CREATE PLAN MODEL
// ========================================

planSchema.index({ status: 1, price: 1, _id: 1 })

const Plan =
  mongoose.models.Plan ||
  mongoose.model('Plan', planSchema)

export default Plan