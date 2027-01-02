import { appearanceDefaults, validAppearance } from '../utils/appearance.js'
import mongoose from 'mongoose'
import { validOrigin, validShareImage, validSocialLinks, validText } from '../utils/publicSeo.js'

// ========================================
// DEFAULT CHATBOT QUICK QUESTIONS
// ========================================

const defaultChatbotQuestions = [

  'How can you help me?',
  'What is a free fitness account?',
  'What are your membership plans?',
  'Is age eligibility required?',
  'How does guardian approval work?',
  'Show me your trainers',
  'Show me exercises',
  'Show me workouts',
  'Show me diet plans',
  'What are your gym timings?'

]

// ========================================
// GYM SETTINGS SCHEMA
// ========================================

function hideSplashId(_doc, value) {
  delete value.splashLogoPublicId
  return value
}

export const approvalDefaults = {
  mode: 'Manual',
  requestNotifications: true,
  adminEmails: false,
  pendingReminders: true,
  reminderHours: 24,
  activationEmails: false,
  expiryReminders: true
}

const approvalSchema = new mongoose.Schema({
  mode: { type: String, enum: ['Manual', 'Automatic'] },
  requestNotifications: Boolean,
  adminEmails: Boolean,
  pendingReminders: Boolean,
  reminderHours: { type: Number, enum: [12, 24, 48, 72] },
  activationEmails: Boolean,
  expiryReminders: Boolean
}, { _id: false })

const settingsSchema = new mongoose.Schema(

  {
    membershipApproval: { type: approvalSchema, select: false },

    // ========================================
    // SINGLE SETTINGS DOCUMENT
    // ========================================

    key: {
      type: String,
      required: true,
      unique: true,
      enum: ['gym-settings'],
      default: 'gym-settings'
    },

    // ========================================
    // GENERAL GYM SETTINGS
    // ========================================

    appearance: { type: mongoose.Schema.Types.Mixed, validate: validAppearance, default: undefined },

    gymName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      default: 'ManeForge Gym'
    },

    seoTitle: { type: String, trim: true, maxlength: 100, default: '', validate: validText },
    seoDescription: { type: String, trim: true, maxlength: 300, default: '', validate: validText },
    websiteUrl: { type: String, trim: true, maxlength: 2048, default: '', validate: validOrigin },
    socialShareImage: { type: String, trim: true, maxlength: 2048, default: '', validate: validShareImage },
    whatsappNumber: { type: String, trim: true, default: '', match: /^(?:|\+?[1-9]\d{6,14})$/ },
    socialMediaLinks: { type: mongoose.Schema.Types.Mixed, default: () => ({}), validate: validSocialLinks },
    tagline: {
      type: String,
      trim: true,
      maxlength: 200,
      default: 'Build Strength. Stay Fit.'
    },

    // ========================================
    // GYM BRANDING
    // ========================================

    logo: {
      type: String,
      trim: true,
      maxlength: 2048,
      default: ''
    },

    heroImage: {
      type: String,
      trim: true,
      maxlength: 2048,
      default: '/gym.jpg'
    },

    // Splash screen. The custom asset stays saved when the gym logo is selected.
    splashEnabled: { type: Boolean, default: true },
    useGymLogo: { type: Boolean, default: true },
    splashLogo: { type: String, trim: true, maxlength: 2048, default: '' },
    splashLogoPublicId: { type: String, select: false, default: '' },
    splashTagline: {
      type: String,
      trim: true,
      maxlength: 100,
      default: 'Train Like a Beast. Rise Like a King.'
    },
    splashBackgroundColor: {
      type: String,
      trim: true,
      match: /^#[0-9a-fA-F]{6}$/,
      default: appearanceDefaults.dark.background
    },
    splashLoadingColor: {
      type: String,
      trim: true,
      match: /^#[0-9a-fA-F]{6}$/,
      default: appearanceDefaults.dark.primary
    },
    splashDuration: {
      type: Number,
      min: 1,
      max: 5,
      default: 2
    },

    primaryColor: {
      type: String,
      trim: true,
      match: /^#[0-9a-fA-F]{6}$/,
      default: appearanceDefaults.dark.primary
    },

    // ========================================
    // HERO SECTION SETTINGS
    // ========================================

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

    // ========================================
    // EXERCISE HERO SECTION
    // ========================================

    exerciseHeroImage: {
      type: String,
      trim: true,
      maxlength: 2048,
      default: '/gym.jpg'
    },

    // ========================================
    // WORKOUT HERO SECTION
    // ========================================

    workoutHeroImage: {
      type: String,
      trim: true,
      maxlength: 2048,
      default: '/gym.jpg'
    },

    // ========================================
    // DIET PLAN HERO SECTION
    // ========================================

    dietHeroImage: {
      type: String,
      trim: true,
      maxlength: 2048,
      default: ''
    },

    // ========================================
    // GALLERY SECTION SETTINGS
    // ========================================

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

    // ========================================
    // CHATBOT SETTINGS
    // ========================================

    chatbotEnabled: {
      type: Boolean,
      default: true
    },

    // Empty name uses dynamic gym name

    chatbotName: {
      type: String,
      trim: true,
      maxlength: 60,
      default: ''
    },

    chatbotSubtitle: {
      type: String,
      trim: true,
      maxlength: 60,
      default: 'Gym Support'
    },

    // Empty message uses default welcome

    chatbotWelcomeMessage: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ''
    },

    chatbotPlaceholder: {
      type: String,
      trim: true,
      minlength: 1,
      maxlength: 100,
      default: 'Ask me anything about the gym...'
    },

    // Empty color uses gym primary color

    chatbotPrimaryColor: {
      type: String,
      trim: true,
      match: /^(?:|#[0-9a-fA-F]{6})$/,
      default: ''
    },

    // ========================================
    // CHATBOT QUICK QUESTIONS
    // ========================================

    chatbotShowQuickQuestions: {
      type: Boolean,
      default: true
    },

    chatbotQuickQuestions: {

      type: [

        {
          type: String,
          trim: true,
          minlength: 1,
          maxlength: 150
        }

      ],

      default: () => [
        ...defaultChatbotQuestions
      ],

      validate: {

        validator(value) {

          if (!Array.isArray(value)) {

            return false

          }

          if (value.length > 15) {

            return false

          }

          const normalizedQuestions =
            value.map(question =>

              String(question)

                .trim()

                .toLowerCase()

            )

          if (
            normalizedQuestions.some(
              question => !question
            )
          ) {

            return false

          }

          return (

            new Set(normalizedQuestions).size ===

            normalizedQuestions.length

          )

        },

        message:
          'Provide up to 15 unique, non-empty chatbot questions'

      }

    },

    // ========================================
    // CHATBOT CONVERSATION MEMORY
    // ========================================

    chatbotMemoryEnabled: {
      type: Boolean,
      default: true
    },

    chatbotMemoryDuration: {
      type: Number,
      min: 5,
      max: 30,
      default: 15,

      validate: {

        validator(value) {

          return Number.isInteger(value)

        },

        message:
          'Chatbot memory duration must be a whole number'

      }
    },

    chatbotShowMemoryIndicator: {
      type: Boolean,
      default: true
    },

    // ========================================
    // CHATBOT APPEARANCE
    // ========================================

    chatbotPosition: {
      type: String,
      enum: [
        'bottom-right',
        'bottom-left'
      ],
      default: 'bottom-right'
    },

    chatbotShowOnlineIndicator: {
      type: Boolean,
      default: true
    },

    chatbotShowBranding: {
      type: Boolean,
      default: true
    },

    // ========================================
    // PRIVATE PAYMENT ACCOUNT SETTINGS
    // ========================================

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

    // ========================================
    // CONTACT INFORMATION
    // ========================================

    email: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 254,
      default: '',

      validate: {

        validator(value) {

          return (

            value === '' ||

            /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)

          )

        },

        message: 'Invalid gym email address'

      }
    },

    phone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: '',

      validate: {

        validator(value) {

          if (value === '') {

            return true

          }

          const normalizedPhone =
            value.replace(/[\s()-]/g, '')

          return /^\+?\d{7,15}$/.test(
            normalizedPhone
          )

        },

        message: 'Invalid gym phone number'

      }
    },

    address: {
      type: String,
      trim: true,
      maxlength: 300,
      default: 'Sheikhupura, Punjab, Pakistan'
    },

    // ========================================
    // GYM WORKING HOURS
    // ========================================

    openingTime: {
      type: String,
      trim: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
      default: '06:00'
    },

    closingTime: {
      type: String,
      trim: true,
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
    timestamps: true,
    toJSON: { transform: hideSplashId },
    toObject: { transform: hideSplashId }
  }

)

// ========================================
// CREATE SETTINGS MODEL
// ========================================

const Settings =

  mongoose.models.Settings ||

  mongoose.model(
    'Settings',
    settingsSchema
  )

export default Settings