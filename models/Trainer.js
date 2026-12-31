import mongoose from 'mongoose'

// ========================================
// TRAINER SCHEMA
// ========================================

const trainerSchema = new mongoose.Schema({

  // ======================================
  // TRAINER LOGIN ACCOUNT
  // ======================================

  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: undefined
  },

  // ======================================
  // PERSONAL INFORMATION
  // ======================================

  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 3,
    maxlength: 100
  },

  specialization: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },

  experience: {
    type: Number,
    required: true,
    min: 0,
    max: 70,
    validate: {
      validator: Number.isInteger,
      message: 'Experience must be an integer'
    }
  },

  email: {
    type: String,
    lowercase: true,
    trim: true,
    default: '',
    maxlength: 254,
    validate: {
      validator: value =>
        value === '' ||
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),

      message: 'Invalid email address'
    }
  },

  phone: {
    type: String,
    trim: true,
    default: '',
    maxlength: 20,
    validate: {
      validator: value =>
        value === '' ||
        /^\+?\d{7,15}$/.test(
          value.replace(/[\s-]/g, '')
        ),

      message: 'Invalid phone number'
    }
  },

  // ======================================
  // TRAINER BIOGRAPHY
  // ======================================

  bio: {
    type: String,
    trim: true,
    default: '',
    maxlength: 1500
  },

  // ======================================
  // TRAINER QUALIFICATIONS
  // ======================================

  qualifications: {
    type: [{
      type: String,
      trim: true,
      minlength: 1,
      maxlength: 200
    }],

    default: [],

    validate: {
      validator: value =>
        Array.isArray(value) &&
        value.length <= 20,

      message: 'Maximum 20 qualifications are allowed'
    }
  },

  // ======================================
  // TRAINER IMAGE URL
  // ======================================

  image: {
    type: String,
    trim: true,
    default: '',
    maxlength: 2048
  },

  // ======================================
  // CLOUDINARY IMAGE PUBLIC ID
  // ======================================

  imagePublicId: {
    type: String,
    trim: true,
    default: '',
    maxlength: 512,
    select: false
  },

  // ======================================
  // TRAINER AVAILABILITY
  // ======================================

  availability: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200
  },

  status: {
    type: String,
    enum: ['Available', 'Unavailable'],
    default: 'Available'
  },

  // ======================================
  // EMPLOYMENT INFORMATION
  // ======================================

  joiningDate: {
    type: Date,
    default: null
  },

  employmentStatus: {
    type: String,
    enum: ['Active', 'Inactive'],
    default: 'Active'
  },

  // ======================================
  // ADMIN TRACKING
  // ======================================

  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },

  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  }

}, {

  timestamps: true,

  optimisticConcurrency: true

})

// ========================================
// DATABASE INDEXES
// ========================================

// Prevent multiple trainer profiles from
// being linked to the same login account.

trainerSchema.index(
  {
    userId: 1
  },
  {
    unique: true,

    partialFilterExpression: {
      userId: {
        $type: 'objectId'
      }
    }
  }
)

// Public trainers listing

trainerSchema.index({
  status: 1,
  createdAt: -1
})

// Employment status filtering

trainerSchema.index({
  employmentStatus: 1,
  createdAt: -1
})

// ========================================
// HIDE INTERNAL INFORMATION
// ========================================

trainerSchema.set('toJSON', {

  transform(doc, ret) {

    delete ret.imagePublicId

    return ret

  }

})

// ========================================
// TRAINER MODEL
// ========================================

trainerSchema.index({ status: 1, name: 1, _id: 1 })

const Trainer =
  mongoose.models.Trainer ||
  mongoose.model('Trainer', trainerSchema)

// ========================================
// EXPORT MODEL
// ========================================

export default Trainer