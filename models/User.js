import mongoose from 'mongoose'

const userSchema = new mongoose.Schema({

  name: {
    type: String,
    required: true,
    trim: true
  },

  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },

  password: {
    type: String,
    required: true,
    select: false
  },

  role: {
    type: String,
    enum: ['admin', 'member'],
    default: 'member'
  },

  isVerified: {
    type: Boolean,
    default: false
  },

  tokenVersion: {
    type: Number,
    default: 0,
    min: 0,
    validate: Number.isSafeInteger
  }

}, { timestamps: true })

const User = mongoose.model('User', userSchema)

export default User