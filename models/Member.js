
import mongoose from 'mongoose'

const memberSchema = new mongoose.Schema({

  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    unique: true,
    sparse: true
  },

  name: {
    type: String,
    required: true,
    trim: true
  },

  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true
  },

  phone: {
    type: String,
    default: ''
  },

  plan: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Plan',
    required: true
  },

  joining: {
    type: Date,
    default: Date.now
  },

  expiry: {
    type: Date,
    required: true
  },

  status: {
    type: String,
    enum: ['Active', 'Expired', 'Pending'],
    default: 'Pending'
  }

}, { timestamps: true })

const Member = mongoose.model('Member', memberSchema)

export default Member
