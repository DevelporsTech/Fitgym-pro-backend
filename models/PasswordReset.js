import mongoose from 'mongoose'

// ========================================
// PASSWORD RESET SCHEMA
// ========================================

const passwordResetSchema = new mongoose.Schema({

  // Associated User

  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },

  // Bind both stages of recovery to the session version at issuance.
  tokenVersion: {
    type: Number,
    min: 0,
    required: true,
    validate: Number.isSafeInteger
  },

  // Hashed OTP

  otpHash: {
    type: String,
    required: true,
    select: false,

    match: [
      /^[a-f0-9]{64}$/,
      'Invalid OTP hash format'
    ]
  },

  // OTP Expiration

  otpExpiresAt: {
    type: Date,
    required: true
  },

  // OTP Verification Attempts

  attempts: {
    type: Number,
    default: 0,
    min: 0,
    max: 5,

    validate: {
      validator: Number.isSafeInteger,
      message: 'Attempts must be an integer'
    }
  },

  // Last OTP Sent Time

  lastSentAt: {
    type: Date,
    default: Date.now
  },

  // OTP Verification Status

  verified: {
    type: Boolean,
    default: false
  },

  // Hashed Password Reset Token

  resetTokenHash: {
    type: String,
    default: null,
    select: false,

    validate: {
      validator: value =>

        value === null ||

        (
          typeof value === 'string' &&
          /^[a-f0-9]{64}$/.test(value)
        ),

      message: 'Invalid reset token hash format'
    }
  },

  // Reset Token Expiration

  resetTokenExpiresAt: {
    type: Date,
    default: null
  },

  // Automatic Record Expiration

  expiresAt: {
    type: Date,
    required: true
  }

}, {

  timestamps: true,

  // Protect Sensitive Hashes In JSON Responses

  toJSON: {

    transform(doc, ret) {

      delete ret.otpHash

      delete ret.resetTokenHash

      return ret

    }

  }

})

// ========================================
// DATABASE INDEXES
// ========================================

// Automatically Remove Expired Reset Records

passwordResetSchema.index(

  { expiresAt: 1 },

  { expireAfterSeconds: 0 }

)

// ========================================
// CREATE PASSWORD RESET MODEL
// ========================================

const PasswordReset =

  mongoose.models.PasswordReset ||

  mongoose.model(
    'PasswordReset',
    passwordResetSchema
  )

export default PasswordReset