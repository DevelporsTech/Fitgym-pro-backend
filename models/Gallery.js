import mongoose from 'mongoose'

// ========================================
// GALLERY SCHEMA
// ========================================

const gallerySchema = new mongoose.Schema({

  // Image Title

  title: {
    type: String,
    required: [true, 'Image title is required'],
    trim: true,
    minlength: 2,
    maxlength: 100
  },

  // Image Description

  description: {
    type: String,
    trim: true,
    maxlength: 500,
    default: ''
  },

  // Image URL

  image: {
    type: String,
    required: [true, 'Gallery image is required'],
    trim: true,
    maxlength: 2048
  },

  // Cloudinary Public ID

  publicId: {
    type: String,
    trim: true,
    maxlength: 500,
    default: '',
    select: false
  },

  // Image Accessibility Text

  altText: {
    type: String,
    trim: true,
    maxlength: 150,
    default: ''
  },

  // Image Display Order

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

  // Image Visibility Status

  status: {
    type: String,
    enum: ['Published', 'Hidden'],
    default: 'Published'
  }

}, {

  timestamps: true,

  optimisticConcurrency: true,

  // Prevent Internal Public ID Exposure

  toJSON: {

    transform(doc, ret) {

      delete ret.publicId

      return ret

    }

  }

})

// ========================================
// DATABASE INDEXES
// ========================================

gallerySchema.index({

  status: 1,

  displayOrder: 1,

  createdAt: 1

})

// ========================================
// CREATE GALLERY MODEL
// ========================================

gallerySchema.index({ status: 1, displayOrder: 1, createdAt: 1, _id: 1 })

const Gallery =
  mongoose.models.Gallery ||
  mongoose.model('Gallery', gallerySchema)

export default Gallery