import mongoose from 'mongoose'

const otpSchema = new mongoose.Schema({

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

  otpHash: {
    type: String,
    required: true,
    select: false,
    match: /^[a-f0-9]{64}$/
  },

  attempts: {
    type: Number,
    default: 0,
    min: 0,
    max: 5,
    validate: Number.isSafeInteger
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


// Automatically Delete Expired OTP Records

otpSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
)


// Prevent OTP Hash Exposure

otpSchema.set('toJSON', {

  transform(doc, ret) {

    delete ret.otpHash

    return ret

  }

})


// Create OTP Model

const Otp =
  mongoose.models.Otp ||
  mongoose.model('Otp', otpSchema)

export default Otp