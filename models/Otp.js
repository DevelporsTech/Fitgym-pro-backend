
import mongoose from 'mongoose'

const otpSchema = new mongoose.Schema({

  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },

  otpHash: {
    type: String,
    required: true,
    select: false
  },

  attempts: {
    type: Number,
    default: 0
  },

  lastSentAt: {
    type: Date,
    default: Date.now
  },

  expiresAt: {
    type: Date,
    required: true
  }

}, { timestamps: true })

otpSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
)

const Otp = mongoose.model('Otp', otpSchema)

export default Otp
