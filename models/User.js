import mongoose from 'mongoose'

const userSchema = new mongoose.Schema({

  // ========================================
  // BASIC USER INFORMATION
  // ========================================

  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 100
  },

  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    maxlength: 254,
    match: [
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
      'Invalid email address'
    ]
  },

  password: {
    type: String,
    required: true,
    select: false
  },

  // ========================================
  // USER ROLES
  // ========================================

  role: {
    type: String,
    enum: ['admin', 'member', 'trainer'],
    default: 'member'
  },

  // ========================================
  // EMAIL VERIFICATION
  // ========================================

  isVerified: {
    type: Boolean,
    default: false
  },

  // ========================================
  // ACCOUNT STATUS
  // ========================================

  isActive: {
    type: Boolean,
    default: true
  },

  disabledAt: {
    type: Date,
    default: null
  },

  disabledBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },

  // ========================================
  // PASSWORD MANAGEMENT
  // ========================================

  mustChangePassword: {
    type: Boolean,
    default: false
  },

  passwordChangedAt: {
    type: Date,
    default: null
  },

  // ========================================
  // ACCOUNT CREATION TRACKING
  // ========================================

  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },

  lastLoginAt: {
    type: Date,
    default: null
  },

  // ========================================
  // MEMBER SETTINGS
  // ========================================

  membershipPromptSeen: {
    type: Boolean,
    default: false
  },

  // ========================================
  // SESSION SECURITY
  // ========================================

  tokenVersion: {
    type: Number,
    default: 0,
    min: 0,
    validate: Number.isSafeInteger
  }

}, {

  timestamps: true

})

// ========================================
// DATABASE INDEXES
// ========================================

userSchema.index({
  role: 1,
  isActive: 1
})

// ========================================
// PREVENT PASSWORD EXPOSURE
// ========================================

userSchema.set('toJSON', {

  transform(doc, ret) {

    delete ret.password
    delete ret.tokenVersion

    return ret

  }

})

userSchema.set('toObject', {

  transform(doc, ret) {

    delete ret.password
    delete ret.tokenVersion

    return ret

  }

})

// ========================================
// CREATE USER MODEL
// ========================================

const User =
  mongoose.models.User ||
  mongoose.model('User', userSchema)

export default User