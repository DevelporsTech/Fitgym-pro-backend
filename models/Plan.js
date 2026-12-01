
import mongoose from 'mongoose'

const planSchema = new mongoose.Schema({

  name: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },

  price: {
    type: Number,
    required: true,
    min: 0
  },

  duration: {
    type: Number,
    required: true,
    min: 1,
    validate: Number.isInteger
  },

  description: {
    type: String,
    default: ''
  },

  features: {
    type: [String],
    default: []
  },

  popular: {
    type: Boolean,
    default: false
  },

  status: {
    type: String,
    enum: ['Active', 'Inactive'],
    default: 'Active'
  }

}, {

  timestamps: true

})

// Allow Only One Popular Plan

planSchema.index(
  { popular: 1 },
  {
    unique: true,
    partialFilterExpression: {
      popular: true
    }
  }
)

const Plan = mongoose.model('Plan', planSchema)

export default Plan
