
import mongoose from 'mongoose'

const trainerSchema = new mongoose.Schema({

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
    validate: Number.isInteger
  },

  email: {
    type: String,
    lowercase: true,
    trim: true,
    default: ''
  },

  phone: {
    type: String,
    trim: true,
    default: ''
  },

  image: {
    type: String,
    default: '',
    maxlength: 2048
  },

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
  }

}, {
  timestamps: true
})

trainerSchema.index({
  status: 1,
  createdAt: -1
})

const Trainer = mongoose.model(
  'Trainer',
  trainerSchema
)

export default Trainer
