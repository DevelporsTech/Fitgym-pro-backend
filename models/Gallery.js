
import mongoose from 'mongoose'

const gallerySchema = new mongoose.Schema({

  title: {
    type: String,
    required: [true, 'Image title is required'],
    trim: true,
    minlength: 2,
    maxlength: 100
  },

  description: {
    type: String,
    trim: true,
    maxlength: 500,
    default: ''
  },

  image: {
    type: String,
    required: [true, 'Gallery image is required'],
    trim: true,
    maxlength: 2048
  },

  publicId: {
    type: String,
    trim: true,
    maxlength: 500,
    default: '',
    select: false
  },

  altText: {
    type: String,
    trim: true,
    maxlength: 150,
    default: ''
  },

  displayOrder: {
    type: Number,
    default: 0,
    min: 0,
    max: 10000,
    validate: {
      validator: Number.isInteger,
      message: 'Display order must be an integer'
    }
  },

  status: {
    type: String,
    enum: ['Published', 'Hidden'],
    default: 'Published'
  }

}, {
  timestamps: true
})

gallerySchema.index({
  status: 1,
  displayOrder: 1,
  createdAt: 1
})

const Gallery = mongoose.model(
  'Gallery',
  gallerySchema
)

export default Gallery
