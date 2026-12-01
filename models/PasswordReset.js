import mongoose from 'mongoose'

const passwordResetSchema = new mongoose.Schema({

  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },

  otpHash: {
    type: String,
    required: true,
    select: false
  },

  otpExpiresAt: {
    type: Date,
    required: true
  },

  attempts: {
    type: Number,
    default: 0,
    min: 0,
    max: 5
  },

  lastSentAt: {
    type: Date,
    default: Date.now
  },

  verified: {
    type: Boolean,
    default: false
  },

  resetTokenHash: {
    type: String,
    default: null,
    select: false
  },

  resetTokenExpiresAt: {
    type: Date,
    default: null
  },

  expiresAt: {
    type: Date,
    required: true
  }

}, {
  timestamps: true
})

passwordResetSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
)

const PasswordReset = mongoose.model(
  'PasswordReset',
  passwordResetSchema
)

export default PasswordReset