import mongoose from 'mongoose'

const settingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      enum: ['gym-settings'],
      default: 'gym-settings'
    },

    // General Gym Settings

    gymName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      default: 'FitGym Pro'
    },

    tagline: {
      type: String,
      trim: true,
      maxlength: 200,
      default: 'Build Strength. Stay Fit.'
    },

    // Gym Branding

    logo: {
      type: String,
      maxlength: 2048,
      default: ''
    },

    heroImage: {
      type: String,
      maxlength: 2048,
      default: '/gym.jpg'
    },

    primaryColor: {
      type: String,
      match: /^#[0-9a-fA-F]{6}$/,
      default: '#f97316'
    },

    // Hero Section Settings

    heroHeading: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80,
      default: 'BUILD STRENGTH.'
    },

    heroHighlight: {
      type: String,
      trim: true,
      maxlength: 80,
      default: 'STAY FIT.'
    },

    heroDescription: {
      type: String,
      trim: true,
      maxlength: 300,
      default: 'Modern equipment. Expert trainers. Flexible plans.'
    },

    heroPrimaryButton: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 30,
      default: 'Join Now'
    },

    heroSecondaryButton: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 30,
      default: 'View Plans'
    },

    // Gallery Section Settings

    galleryLabel: {
      type: String,
      trim: true,
      maxlength: 100,
      default: 'EXPLORE OUR FACILITIES'
    },

    galleryHeading: {
      type: String,
      trim: true,
      minlength: 1,
      maxlength: 100,
      default: 'GYM'
    },

    galleryHighlight: {
      type: String,
      trim: true,
      maxlength: 100,
      default: 'GALLERY'
    },

    galleryDescription: {
      type: String,
      trim: true,
      maxlength: 500,
      default: 'Discover our equipment and training environment.'
    },

    // Payment Account Settings

    jazzCashNumber: {
      type: String,
      trim: true,
      maxlength: 20,
      default: '',
      select: false,
      match: /^(?:|03\d{9}|\+923\d{9})$/
    },

    easyPaisaNumber: {
      type: String,
      trim: true,
      maxlength: 20,
      default: '',
      select: false,
      match: /^(?:|03\d{9}|\+923\d{9})$/
    },

    bankName: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
      select: false
    },

    bankAccountNumber: {
      type: String,
      trim: true,
      maxlength: 34,
      default: '',
      select: false,
      match: /^[a-zA-Z0-9]*$/
    },

    bankAccountTitle: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
      select: false
    },

    // Contact Information

    email: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 254,
      default: ''
    },

    phone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: ''
    },

    address: {
      type: String,
      trim: true,
      maxlength: 300,
      default: 'Sheikhupura, Punjab, Pakistan'
    },

    // Gym Working Hours

    openingTime: {
      type: String,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
      default: '06:00'
    },

    closingTime: {
      type: String,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
      default: '23:00'
    },

    workingDays: {
      type: String,
      trim: true,
      maxlength: 100,
      default: 'Monday - Saturday'
    }
  },
  {
    timestamps: true
  }
)

const Settings = mongoose.model(
  'Settings',
  settingsSchema
)

export default Settings