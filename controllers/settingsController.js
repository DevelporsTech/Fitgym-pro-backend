import { appearanceDefaults, appearanceFor, brandDefaults, validAppearance } from '../utils/appearance.js'
import { readOnce, sendPublic, imageSources } from '../utils/publicDelivery.js'
import Settings from '../models/Settings.js'
import { contactAliases, homepageUrls, publicSeo, validateSeo } from '../utils/publicSeo.js'
import Member from '../models/Member.js'
import cloudinary from '../config/cloudinary.js'

import checkMembershipEligibility from '../utils/checkMembershipEligibility.js'

// ========================================
// GENERAL SETTINGS FIELDS
// ========================================

const fieldLimits = {
  seoTitle: 100,
  seoDescription: 300,
  socialShareImage: 2048,
  websiteUrl: 2048,
  whatsappNumber: 30,

  gymName: 100,
  tagline: 200,

  logo: 2048,
  heroImage: 2048,
  primaryColor: 7,
  splashLogo: 2048,
  splashTagline: 100,
  splashBackgroundColor: 7,
  splashLoadingColor: 7,

  heroHeading: 80,
  heroHighlight: 80,
  heroDescription: 300,
  heroPrimaryButton: 30,
  heroSecondaryButton: 30,

  exerciseHeroImage: 2048,
  workoutHeroImage: 2048,
  dietHeroImage: 2048,

  galleryLabel: 100,
  galleryHeading: 100,
  galleryHighlight: 100,
  galleryDescription: 500,

  email: 254,
  phone: 30,
  address: 300,

  openingTime: 5,
  closingTime: 5,
  workingDays: 100,

  // Chatbot text settings

  chatbotName: 60,
  chatbotSubtitle: 60,
  chatbotWelcomeMessage: 1000,
  chatbotPlaceholder: 100,
  chatbotPrimaryColor: 7,
  chatbotPosition: 20

}

// ========================================
// CHATBOT BOOLEAN FIELDS
// ========================================

const chatbotBooleanFields = [

  'chatbotEnabled',
  'chatbotShowQuickQuestions',
  'chatbotMemoryEnabled',
  'chatbotShowMemoryIndicator',
  'chatbotShowOnlineIndicator',
  'chatbotShowBranding'

]

// ========================================
// ALL PUBLIC SETTINGS FIELDS
// ========================================

const splashBooleans = ['splashEnabled', 'useGymLogo']
const splashFields = [
  ...splashBooleans, 'splashLogo', 'splashTagline', 'splashDuration',
  'splashBackgroundColor', 'splashLoadingColor'
]

const allowedFields = [
  'appearance',
  'socialMediaLinks',
  ...splashBooleans,
  'splashDuration',

  ...Object.keys(fieldLimits),

  ...chatbotBooleanFields,

  'chatbotMemoryDuration',

  'chatbotQuickQuestions'

]

// ========================================
// IMAGE CONFIGURATION
// ========================================

const imageFields = {
  socialShareImage: 'social-share',

  logo: 'logos',
  splashLogo: 'splash-logos',

  heroImage: 'hero-images',

  exerciseHeroImage: 'exercise-hero-images',

  workoutHeroImage: 'workout-hero-images',

  dietHeroImage: 'diet-hero-images'

}

const allowedImageTypes = [

  'image/jpeg',
  'image/png',
  'image/webp'

]

// ========================================
// PAYMENT SETTINGS FIELDS
// ========================================

const paymentFieldLimits = {

  jazzCashNumber: 20,
  easyPaisaNumber: 20,
  bankName: 100,
  bankAccountNumber: 34,
  bankAccountTitle: 100

}

const paymentFields = Object.keys(
  paymentFieldLimits
)

// ========================================
// DEFAULT SETTINGS
// ========================================

function getDefaultSettings() {

  return new Settings().toObject({ minimize: false })

}

// ========================================
// VERIFIED ADMIN PROTECTION
// ========================================

function requireVerifiedAdmin(req, res) {

  if (!req.user) {

    res.status(401).json({

      success: false,

      message: 'Authentication required'

    })

    return false

  }

  if (

    req.user.role !== 'admin' ||

    req.user.isVerified !== true

  ) {

    res.status(403).json({

      success: false,

      message: 'Access denied'

    })

    return false

  }

  return true

}

// ========================================
// NORMALIZE BOOLEAN VALUES
// ========================================

function parseBoolean(value) {

  if (

    value === true ||

    value === 'true'

  ) {

    return true

  }

  if (

    value === false ||

    value === 'false'

  ) {

    return false

  }

  return value

}

// ========================================
// NORMALIZE MEMORY DURATION
// ========================================

function parseMemoryDuration(value) {

  if (typeof value === 'number') {

    return value

  }

  if (

    typeof value === 'string' &&

    /^\d+$/.test(value.trim())

  ) {

    return Number(value.trim())

  }

  return value

}

// ========================================
// NORMALIZE QUICK QUESTIONS
// ========================================

function parseQuickQuestions(value) {

  let questions = value

  // FormData sends arrays as JSON strings

  if (typeof questions === 'string') {

    try {

      questions = JSON.parse(questions)

    } catch {

      return value

    }

  }

  if (!Array.isArray(questions)) {

    return questions

  }

  return questions.map(question =>

    typeof question === 'string'

      ? question.trim()

      : question

  )

}

// ========================================
// NORMALIZE SETTINGS FIELD
// ========================================

function normalizeSetting(field, value) {
  if (['appearance', 'socialMediaLinks'].includes(field) && typeof value === 'string') {
    try { return JSON.parse(value) } catch { return value }
  }
  if (field === 'whatsappNumber' && typeof value === 'string') return value.replace(/[ ()-]/g, '')

  if (field === 'splashDuration' && typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim())) {
    return Number(value.trim())
  }

  if (splashBooleans.includes(field) || chatbotBooleanFields.includes(field)) {

    return parseBoolean(value)

  }

  if (field === 'chatbotMemoryDuration') {

    return parseMemoryDuration(value)

  }

  if (field === 'chatbotQuickQuestions') {

    return parseQuickQuestions(value)

  }

  return typeof value === 'string'

    ? value.trim()

    : value

}

// ========================================
// UPLOAD IMAGE TO CLOUDINARY
// ========================================

function uploadImage(file, folder) {

  return new Promise((resolve, reject) => {

    const stream =
      cloudinary.uploader.upload_stream(

        {

          folder:
            `fitgym-pro/settings/${folder}`,

          resource_type: 'image',

          allowed_formats: [

            'jpg',
            'jpeg',
            'png',
            'webp'

          ],

          overwrite: false

        },

        (error, result) => {

          if (error) {

            return reject(error)

          }

          if (

            !result?.secure_url ||

            !result?.public_id

          ) {

            return reject(

              new Error('Image upload failed')

            )

          }

          resolve(result)

        }

      )

    stream.on('error', reject)

    stream.end(file.buffer)

  })

}

// ========================================
// CLEANUP FAILED IMAGE UPLOADS
// ========================================

async function cleanupUploads(images) {

  await Promise.allSettled(

    images.map(image =>

      cloudinary.uploader.destroy(

        image.public_id,

        {

          resource_type: 'image'

        }

      )

    )

  )

}

// ========================================
// VALIDATE IMAGE URL
// ========================================

function isValidImage(value) {

  if (value === '') {

    return true

  }

  const localPath =
    /^\/(?!\/)[a-zA-Z0-9/_-]+\.(jpg|jpeg|png|webp)$/i

  if (localPath.test(value)) {

    return true

  }

  try {

    const url = new URL(value)

    return (

      url.protocol === 'https:' &&

      !url.username &&

      !url.password

    )

  } catch {

    return false

  }

}

// ========================================
// VALIDATE UPLOADED IMAGE
// ========================================

function validateImageFile(file, field) {

  if (!file) {

    return null

  }

  if (!allowedImageTypes.includes(file.mimetype)) {

    return 'Only JPG, PNG and WEBP images are allowed'

  }

  if (

    !Buffer.isBuffer(file.buffer) ||

    file.buffer.length === 0 ||

    file.size === 0

  ) {

    return `${field} image is empty`

  }

  const maxSize =

    ['logo', 'heroImage'].includes(field)

      ? 5 * 1024 * 1024

      : 4 * 1024 * 1024

  if (file.buffer.length > maxSize) {

    return `${field} image must not exceed ${
      maxSize / (1024 * 1024)
    } MB`

  }

  return null

}

// ========================================
// VALIDATE CHATBOT SETTINGS
// ========================================

function validateChatbotSettings(data) {

  // ======================================
  // BOOLEAN SETTINGS
  // ======================================

  for (const field of chatbotBooleanFields) {

    if (

      Object.hasOwn(data, field) &&

      typeof data[field] !== 'boolean'

    ) {

      return `${field} must be true or false`

    }

  }

  // ======================================
  // CHATBOT PRIMARY COLOR
  // ======================================

  if (

    data.chatbotPrimaryColor !== undefined &&

    !/^(?:|#[0-9a-fA-F]{6})$/.test(

      data.chatbotPrimaryColor

    )

  ) {

    return 'Invalid chatbot primary color'

  }

  // ======================================
  // CHATBOT PLACEHOLDER
  // ======================================

  if (

    data.chatbotPlaceholder !== undefined &&

    !data.chatbotPlaceholder.trim()

  ) {

    return 'Chatbot placeholder cannot be empty'

  }

  // ======================================
  // CHATBOT POSITION
  // ======================================

  if (

    data.chatbotPosition !== undefined &&

    ![

      'bottom-right',

      'bottom-left'

    ].includes(data.chatbotPosition)

  ) {

    return 'Invalid chatbot position'

  }

  // ======================================
  // MEMORY DURATION
  // ======================================

  if (

    data.chatbotMemoryDuration !== undefined

  ) {

    const duration =
      data.chatbotMemoryDuration

    if (

      !Number.isInteger(duration) ||

      duration < 5 ||

      duration > 30

    ) {

      return 'Chatbot memory duration must be between 5 and 30 minutes'

    }

  }

  // ======================================
  // QUICK QUESTIONS
  // ======================================

  if (

    data.chatbotQuickQuestions !== undefined

  ) {

    const questions =
      data.chatbotQuickQuestions

    if (!Array.isArray(questions)) {

      return 'Chatbot quick questions must be an array'

    }

    if (questions.length > 15) {

      return 'A maximum of 15 quick questions is allowed'

    }

    for (const question of questions) {

      if (typeof question !== 'string') {

        return 'Each quick question must be a string'

      }

      if (!question.trim()) {

        return 'Quick questions cannot be empty'

      }

      if (question.length > 150) {

        return 'Quick questions cannot exceed 150 characters'

      }

    }

    const normalizedQuestions =

      questions.map(question =>

        question

          .trim()

          .toLowerCase()

      )

    if (

      new Set(normalizedQuestions).size !==

      normalizedQuestions.length

    ) {

      return 'Duplicate quick questions are not allowed'

    }

  }

  return null

}

// ========================================
// VALIDATE GENERAL SETTINGS
// ========================================

function validateSettings(data) {

  for (const field of splashBooleans) {
    if (Object.hasOwn(data, field) && typeof data[field] !== 'boolean') {
      return field + ' must be true or false'
    }
  }
  if (Object.hasOwn(data, 'splashDuration')) {
    const seconds = data.splashDuration
    if (!Number.isFinite(seconds) || seconds < 1 || seconds > 5) {
      return 'Splash duration must be between 1 and 5 seconds'
    }
  }

  // Validate string fields only

  for (const field of Object.keys(fieldLimits)) {

    if (!Object.hasOwn(data, field)) {

      continue

    }

    if (typeof data[field] !== 'string') {

      return `${field} must be a string`

    }

    if (data[field].length > fieldLimits[field]) {

      return `${field} is too long`

    }

  }

  // ======================================
  // GYM NAME
  // ======================================

  if (

    data.gymName !== undefined &&

    data.gymName.trim().length < 2

  ) {

    return 'Gym name must contain at least 2 characters'

  }

  // ======================================
  // REQUIRED FIELDS
  // ======================================

  const requiredFields = {

    heroHeading: 'Hero heading',

    heroPrimaryButton: 'Primary button text',

    heroSecondaryButton: 'Secondary button text',

    galleryHeading: 'Gallery heading'

  }

  for (

    const [field, label]

    of Object.entries(requiredFields)

  ) {

    if (

      data[field] !== undefined &&

      !data[field].trim()

    ) {

      return `${label} is required`

    }

  }

  // ======================================
  // PRIMARY COLOR
  // ======================================

  for (const field of ['primaryColor', 'splashBackgroundColor', 'splashLoadingColor']) {
    if (Object.hasOwn(data, field) && !/^#[0-9a-fA-F]{6}$/.test(data[field])) {
      return field === 'primaryColor' ? 'Invalid primary color' : field + ' must use #RRGGBB'
    }
  }

  // ======================================
  // EMAIL
  // ======================================

  if (

    data.email &&

    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)

  ) {

    return 'Invalid email address'

  }

  // ======================================
  // PHONE NUMBER
  // ======================================

  if (data.phone) {

    const normalizedPhone =

      data.phone.replace(/[\s()-]/g, '')

    if (!/^\+?\d{7,15}$/.test(normalizedPhone)) {

      return 'Invalid phone number'

    }

  }

  // ======================================
  // WORKING HOURS
  // ======================================

  const timeRegex =
    /^([01]\d|2[0-3]):[0-5]\d$/

  if (

    data.openingTime !== undefined &&

    !timeRegex.test(data.openingTime)

  ) {

    return 'Invalid opening time'

  }

  if (

    data.closingTime !== undefined &&

    !timeRegex.test(data.closingTime)

  ) {

    return 'Invalid closing time'

  }

  // ======================================
  // VALIDATE ALL IMAGE URLS
  // ======================================

  const imageLabels = {

    logo: 'logo',
    splashLogo: 'splash logo',

    heroImage: 'hero',

    exerciseHeroImage: 'exercise hero',

    workoutHeroImage: 'workout hero',

    dietHeroImage: 'diet hero'

  }

  for (

    const [field, label]

    of Object.entries(imageLabels)

  ) {

    if (

      data[field] !== undefined &&

      !isValidImage(data[field])

    ) {

      return `Invalid ${label} image`

    }

  }

  // ======================================
  // VALIDATE CHATBOT SETTINGS
  // ======================================

  const seoError = validateSeo(data)
  if (seoError) return seoError

  const chatbotError =
    validateChatbotSettings(data)

  if (chatbotError) {

    return chatbotError

  }

  return null

}

// ========================================
// GET OR CREATE SETTINGS DOCUMENT
// ========================================

async function findSettings() {

  try {

    return await Settings.findOneAndUpdate(

      {

        key: 'gym-settings'

      },

      {

        $setOnInsert: {

          key: 'gym-settings'

        }

      },

      {

        returnDocument: 'after',

        upsert: true,

        setDefaultsOnInsert: true,

        timestamps: false

      }

    )

  } catch (error) {

    if (error.code === 11000) {

      return await Settings.findOne({

        key: 'gym-settings'

      })

    }

    throw error

  }

}

// ========================================
// SERIALIZE PUBLIC SETTINGS
// ========================================

function publicSettings(settings) {

  const result = {}

  const defaults = getDefaultSettings()

  // Explicit public field whitelist

  for (const field of allowedFields) {

    result[field] =

      settings[field] ??

      defaults[field]

  }

  // ======================================
  // HERO IMAGE FALLBACKS
  // ======================================

  Object.assign(result, brandDefaults(result))
  const policy = appearanceFor(result)
  result.appearance = { ...policy, dark: { ...policy.dark, primary: result.primaryColor } }
  Object.assign(result, publicSeo(result))
  result.effectiveSplashLogo = result.useGymLogo ? result.logo : result.splashLogo

  result.exerciseHeroImage =

    settings.exerciseHeroImage ||

    '/gym.jpg'

  result.workoutHeroImage =

    settings.workoutHeroImage ||

    '/gym.jpg'

  result.dietHeroImage =

    settings.dietHeroImage || ''

  // ======================================
  // CHATBOT SETTINGS FALLBACKS
  // ======================================

  result.chatbotEnabled =

    typeof settings.chatbotEnabled === 'boolean'

      ? settings.chatbotEnabled

      : defaults.chatbotEnabled

  result.chatbotName =

    settings.chatbotName ?? ''

  result.chatbotSubtitle =

    settings.chatbotSubtitle ??

    'Gym Support'

  result.chatbotWelcomeMessage =

    settings.chatbotWelcomeMessage ?? ''

  result.chatbotPlaceholder =

    settings.chatbotPlaceholder ||

    defaults.chatbotPlaceholder

  result.chatbotPrimaryColor =

    result.chatbotPrimaryColor ?? ''

  // ======================================
  // QUICK QUESTIONS FALLBACK
  // ======================================

  result.chatbotQuickQuestions =

    Array.isArray(settings.chatbotQuickQuestions)

      ? Array.from(settings.chatbotQuickQuestions)

      : defaults.chatbotQuickQuestions

  // ======================================
  // MEMORY DURATION FALLBACK
  // ======================================

  const duration =
    settings.chatbotMemoryDuration

  result.chatbotMemoryDuration =

    Number.isInteger(duration) &&

    duration >= 5 &&

    duration <= 30

      ? duration

      : 15

  // ======================================
  // CHATBOT POSITION FALLBACK
  // ======================================

  result.chatbotPosition =

    [

      'bottom-right',

      'bottom-left'

    ].includes(settings.chatbotPosition)

      ? settings.chatbotPosition

      : 'bottom-right'

  // ======================================
  // SERVER-LEVEL CHATBOT STATUS
  // ======================================

  result.chatbotAvailable =

    process.env.CHATBOT_ENABLED === 'true' &&

    result.chatbotEnabled === true

  return result

}

// ========================================
// GET PUBLIC GYM SETTINGS
// ========================================

const seoFields = [
  'gymName', 'email', 'phone', 'seoTitle', 'seoDescription', 'socialShareImage',
  'websiteUrl', 'whatsappNumber', 'socialMediaLinks'
]

export async function getSettings(req, res) {
  try {
    const { view = 'full' } = req.query
    if (!['seo', 'sitemap', 'full'].includes(view)) {
      return res.status(400).json({ success: false, message: 'Invalid settings view' })
    }
    const fields = view === 'sitemap' ? ['websiteUrl'] : view === 'seo' ? seoFields : allowedFields
    const record = await readOnce('gym/' + view, () => Settings.findOne({ key: 'gym-settings' })
      .select(fields.join(' ') + ' -_id').lean().exec())
    if (view === 'sitemap') return sendPublic(req, res, { urls: homepageUrls(record?.websiteUrl) })
    const settings = view === 'seo'
      ? publicSeo({ gymName: 'ManeForge Gym', ...record })
      : publicSettings(record ?? {})
    for (const field of Object.keys(imageFields)) {
      const sources = imageSources(settings[field])
      if (sources) settings[field + 'Sources'] = sources
    }
    return sendPublic(req, res, { settings })
  } catch (error) {
    console.error('Get Settings Error:', error.name)
    return res.status(500).json({ success: false, message: 'Failed to fetch gym settings' })
  }
}


// ========================================
// UPDATE GENERAL GYM SETTINGS
// VERIFIED ADMIN ONLY
// ========================================

// Only IDs assigned by our upload path can be retired. Never derive an ID from a URL.
function isSplashId(value) {
  return typeof value === 'string' &&
    /^fitgym-pro\/settings\/splash-logos\/[a-zA-Z0-9_-]+$/.test(value)
}

async function retireSplashLogo(publicId, url) {
  if (!publicId) return true
  if (!isSplashId(publicId)) return false

  try {
    // The same URL might still be in use as the main logo or another gym image.
    const current = await Settings.findOne({ key: 'gym-settings' })
      .select('+splashLogoPublicId').lean()
    if (!current) return false
    if (current.splashLogoPublicId === publicId ||
        Object.keys(imageFields).some(field => {
          const value = current[field]
          return value && (value === url || value.includes('/' + publicId + '.'))
        })) return true

    const result = await cloudinary.uploader.destroy(publicId, {
      resource_type: 'image', invalidate: true
    })
    return ['ok', 'not found'].includes(result?.result)
  } catch (error) {
    console.error('Splash logo cleanup failed', error.name)
    return false
  }
}

async function savePublicSettings(updates) {
  const replacingLogo = Object.hasOwn(updates, 'splashLogoPublicId')
  // The pre-update document from this atomic write identifies the exact asset
  // replaced, even if two administrators upload logos at the same time.
  const save = upsert => {
    const query = Settings.findOneAndUpdate(
      { key: 'gym-settings' }, { $set: updates },
      { returnDocument: replacingLogo ? 'before' : 'after', runValidators: true, upsert }
    )
    if (replacingLogo) query.select('+splashLogoPublicId')
    return query.exec()
  }
  let settings
  try {
    settings = await save(true)
    // A successful insertion has no pre-image to retire.
    if (!settings && replacingLogo) settings = new Settings()
  } catch (error) {
    if (error.code !== 11000) throw error
    settings = await save(false)
  }
  if (!settings) return null
  if (!replacingLogo) return { settings: publicSettings(settings) }

  const previousId = settings.splashLogoPublicId
  const previousUrl = settings.splashLogo
  settings.set(updates)
  const cleaned = previousId === updates.splashLogoPublicId ||
    await retireSplashLogo(previousId, previousUrl)

  return { settings: publicSettings(settings), cleanupPending: !cleaned }
}

export async function updateSettings(req, res) {

  res.set('Cache-Control', 'no-store')

  if (!requireVerifiedAdmin(req, res)) {

    return

  }

  const uploadedImages = []

  let saved = false

  let databaseWriteStarted = false

  try {

    const body = req.body || {}

    if (

      typeof body !== 'object' ||

      Array.isArray(body)

    ) {

      return res.status(400).json({

        success: false,

        message: 'Invalid request body'

      })

    }

    if (Object.hasOwn(body, 'splashLogoPublicId')) {
      return res.status(400).json({ success: false, message: 'Private fields cannot be set' })
    }
    if (Object.hasOwn(body, 'splashLogo') && body.splashLogo !== '') {
      return res.status(400).json({ success: false, message: 'Upload the splash logo as a file' })
    }

    const updates = {}

    // ====================================
    // COLLECT ALLOWED SETTINGS
    // ====================================

    for (const field of allowedFields) {

      if (Object.hasOwn(body, field)) {

        updates[field] = normalizeSetting(

          field,

          body[field]

        )

      }

    }

    // ====================================
    // COLLECT AND VALIDATE IMAGES
    // ====================================

    for (const [alias, key] of Object.entries(contactAliases)) {
      if (!Object.hasOwn(body, alias)) continue
      const value = normalizeSetting(key, body[alias])
      if (Object.hasOwn(updates, key) && value !== updates[key]) {
        return res.status(400).json({ success: false, message: 'Conflicting values for ' + key })
      }
      updates[key] = value
    }
    if (Object.hasOwn(updates, 'appearance')) {
      if (!validAppearance(updates.appearance) || (Object.hasOwn(updates, 'primaryColor') &&
          updates.primaryColor !== updates.appearance.dark.primary)) {
        return res.status(400).json({ success: false, message: 'Invalid appearance settings' })
      }
      // Keep the existing primaryColor API authoritative for the dark palette.
      updates.primaryColor = updates.appearance.dark.primary
    }
    if (updates.splashLogo === '') updates.splashLogoPublicId = ''

    const files = {}

    for (const field of Object.keys(imageFields)) {

      const file = req.files?.[field]?.[0]

      if (!file) {

        continue

      }

      const imageError =
        validateImageFile(file, field)

      if (imageError) {

        return res.status(400).json({

          success: false,

          message: imageError

        })

      }

      files[field] = file

      updates[field] = ''

    }

    // ====================================
    // RESET EMPTY EXERCISE HERO
    // ====================================

    if (

      !files.exerciseHeroImage &&

      updates.exerciseHeroImage === ''

    ) {

      updates.exerciseHeroImage = '/gym.jpg'

    }

    // ====================================
    // RESET EMPTY WORKOUT HERO
    // ====================================

    if (

      !files.workoutHeroImage &&

      updates.workoutHeroImage === ''

    ) {

      updates.workoutHeroImage = '/gym.jpg'

    }

    // ====================================
    // RESET EMPTY DIET HERO
    // ====================================

    if (

      !files.dietHeroImage &&

      updates.dietHeroImage === ''

    ) {

      updates.dietHeroImage = ''

    }

    // ====================================
    // REJECT EMPTY REQUEST
    // ====================================

    if (Object.keys(updates).length === 0) {

      return res.status(400).json({

        success: false,

        message: 'No valid settings provided'

      })

    }

    // ====================================
    // VALIDATE SETTINGS
    // ====================================

    const validationError =
      validateSettings(updates)

    if (validationError) {

      return res.status(400).json({

        success: false,

        message: validationError

      })

    }


    // ====================================
    // UPLOAD SELECTED IMAGES
    // ====================================

    for (

      const [field, file]

      of Object.entries(files)

    ) {

      const uploadedImage = await uploadImage(

        file,

        imageFields[field]

      )

      if (field === 'splashLogo') {
        if (!isSplashId(uploadedImage.public_id)) throw new Error('Unexpected splash asset identifier')
        updates.splashLogoPublicId = uploadedImage.public_id
      }
      uploadedImages.push(uploadedImage)

      updates[field] =
        uploadedImage.secure_url

    }

    // ====================================
    // VALIDATE FINAL SETTINGS
    // ====================================

    const finalValidationError =
      validateSettings(updates)

    if (finalValidationError) {

      await cleanupUploads(uploadedImages)

      return res.status(400).json({

        success: false,

        message: finalValidationError

      })

    }

    // ====================================
    // SAVE SETTINGS TO MONGODB
    // ====================================

    databaseWriteStarted = true
    const result = await savePublicSettings(updates)

    if (!result) {

      await cleanupUploads(uploadedImages)

      return res.status(404).json({

        success: false,

        message: 'Settings document not found'

      })

    }

    saved = true

    return res.status(200).json({

      success: true,

      message: 'Gym settings updated successfully',
      ...result

    })

  } catch (error) {

    // Avoid deleting images if the database
    // write may already have succeeded

    if (

      !saved &&

      uploadedImages.length > 0 &&

      (

        !databaseWriteStarted ||

        error.name === 'ValidationError' || error.name === 'CastError'

      )

    ) {

      await cleanupUploads(uploadedImages)

    }

    console.error(

      'Update Settings Error:',

      error.name

    )

    if (

      error.name === 'ValidationError' ||

      error.name === 'CastError'

    ) {

      return res.status(400).json({

        success: false,

        message: 'Invalid gym settings'

      })

    }

    return res.status(500).json({

      success: false,

      message:
        'Failed to update gym settings or upload images'

    })

  }

}

// ========================================
// RESET GENERAL SETTINGS
// VERIFIED ADMIN ONLY
// ========================================

export function resetSettings(req, res) {
  return resetPublicSettings(req, res, false)
}

export function resetSplashSettings(req, res) {
  return resetPublicSettings(req, res, true)
}

async function resetPublicSettings(req, res, splashOnly) {
  res.set('Cache-Control', 'no-store')
  if (!requireVerifiedAdmin(req, res)) return

  try {
    const defaults = getDefaultSettings()
    const fields = splashOnly ? splashFields : allowedFields
    const resetData = Object.fromEntries(fields.map(field => [field, defaults[field]]))
    if (!splashOnly) resetData.appearance = appearanceDefaults
    resetData.splashLogoPublicId = ''

    const result = await savePublicSettings(resetData)
    if (!result) {
      return res.status(404).json({ success: false, message: 'Settings document not found' })
    }

    return res.status(200).json({
      success: true,
      message: splashOnly ? 'Splash settings reset successfully' : 'Gym settings reset successfully',
      ...result
    })
  } catch (error) {
    console.error('Reset Settings Error:', error.name)
    return res.status(500).json({ success: false, message: 'Failed to reset settings' })
  }
}

// ========================================
// VALIDATE PAKISTANI IBAN
// ========================================

function isValidPakistanIBAN(value) {

  if (

    !/^PK\d{2}[A-Z]{4}[A-Z0-9]{16}$/.test(value)

  ) {

    return false

  }

  const rearranged =

    value.slice(4) +

    value.slice(0, 4)

  let remainder = 0

  for (const character of rearranged) {

    const digits =

      /[A-Z]/.test(character)

        ? String(character.charCodeAt(0) - 55)

        : character

    for (const digit of digits) {

      remainder =

        (remainder * 10 + Number(digit)) % 97

    }

  }

  return remainder === 1

}

// ========================================
// VALIDATE PAYMENT SETTINGS
// ========================================

function validatePaymentSettings(data) {

  for (const field of paymentFields) {

    if (typeof data[field] !== 'string') {

      return `${field} must be a string`

    }

    if (

      data[field].length >

      paymentFieldLimits[field]

    ) {

      return `${field} is too long`

    }

  }

  const mobileRegex =
    /^(?:03\d{9}|\+923\d{9})$/

  if (

    data.jazzCashNumber &&

    !mobileRegex.test(data.jazzCashNumber)

  ) {

    return 'Invalid JazzCash number'

  }

  if (

    data.easyPaisaNumber &&

    !mobileRegex.test(data.easyPaisaNumber)

  ) {

    return 'Invalid EasyPaisa number'

  }

  const bankFields = [

    data.bankName,

    data.bankAccountNumber,

    data.bankAccountTitle

  ]

  if (

    bankFields.some(Boolean) &&

    !bankFields.every(Boolean)

  ) {

    return 'Complete all bank account fields'

  }

  if (data.bankAccountNumber) {

    const accountNumber =
      data.bankAccountNumber

    if (accountNumber.startsWith('PK')) {

      if (!isValidPakistanIBAN(accountNumber)) {

        return 'Invalid Pakistani IBAN'

      }

    } else if (

      !/^[A-Z0-9]{6,34}$/.test(accountNumber)

    ) {

      return 'Invalid bank account number'

    }

  }

  return null

}

// ========================================
// SERIALIZE PRIVATE PAYMENT SETTINGS
// ========================================

function serializePaymentSettings(settings) {

  const result = {}

  for (const field of paymentFields) {

    result[field] =

      settings?.[field] || ''

  }

  return result

}

const paymentProjection = paymentFields

  .map(field => `+${field}`)

  .join(' ')

// ========================================
// GET PAYMENT ACCOUNT DETAILS
// ========================================

export async function getPaymentSettings(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    // ====================================
    // AUTHENTICATION
    // ====================================

    if (!req.user) {

      return res.status(401).json({

        success: false,

        message: 'Authentication required'

      })

    }

    // ====================================
    // ROLE AND VERIFICATION
    // ====================================

    if (

      !['admin', 'member'].includes(req.user.role) ||

      req.user.isVerified !== true

    ) {

      return res.status(403).json({

        success: false,

        message: 'Access denied'

      })

    }

    // ====================================
    // MEMBERSHIP REQUIREMENTS
    // ====================================

    if (req.user.role === 'member') {

      const member = await Member.findOne({

        userId: req.user._id

      }).select(

        '_id ageCategory guardianApprovalStatus eligibilityVerifiedAt eligibilityVerifiedBy guardianApprovedAt guardianApprovedBy +application'

      )

      if (!member) {

        return res.status(403).json({

          success: false,

          code: 'MEMBERSHIP_REQUIRED',

          message: 'Gym membership is required'

        })

      }

      // ==================================
      // VERIFY MEMBERSHIP ELIGIBILITY
      // ==================================

      const held = member.application && !member.application.activatedAt &&
      ['Rejected', 'NeedsInfo'].includes(member.application.decision)
    if (held || !checkMembershipEligibility(member)) {

        return res.status(403).json({

          success: false,

          code: 'MEMBERSHIP_ELIGIBILITY_REQUIRED',

          message:
            'Membership eligibility and any required guardian consent must be verified before accessing payment details'

        })

      }

      // ==================================
      // GUARDIAN-MANAGED PAYMENT PROTECTION
      // ==================================

      if (

        member.ageCategory !== 'Adult' ||

        member.guardianApprovalStatus !== 'NotRequired'

      ) {

        return res.status(403).json({

          success: false,

          code: 'GUARDIAN_MANAGED_PAYMENT_REQUIRED',

          message:
            'Payments must be managed by a parent or legal guardian through the gym administrator'

        })

      }

    }

    // ====================================
    // GET PRIVATE PAYMENT SETTINGS
    // ====================================

    await findSettings()

    const settings = await Settings.findOne({

      key: 'gym-settings'

    }).select(paymentProjection)

    if (!settings) {

      return res.status(404).json({

        success: false,

        message: 'Settings not found'

      })

    }

    return res.status(200).json({

      success: true,

      paymentSettings:
        serializePaymentSettings(settings)

    })

  } catch (error) {

    console.error(

      'Get Payment Settings Error:',

      error.name

    )

    return res.status(500).json({

      success: false,

      message: 'Failed to fetch payment settings'

    })

  }

}

// ========================================
// UPDATE PAYMENT ACCOUNT DETAILS
// VERIFIED ADMIN ONLY
// ========================================

export async function updatePaymentSettings(req, res) {

  res.set('Cache-Control', 'private, no-store')

  if (!requireVerifiedAdmin(req, res)) {

    return

  }

  try {

    const body = req.body || {}

    const updates = {}

    // ====================================
    // COLLECT PAYMENT FIELDS
    // ====================================

    for (const field of paymentFields) {

      if (

        !Object.hasOwn(body, field) ||

        typeof body[field] !== 'string'

      ) {

        return res.status(400).json({

          success: false,

          message:
            `${field} must be provided as a string`

        })

      }

      updates[field] = body[field].trim()

    }

    // ====================================
    // NORMALIZE MOBILE NUMBERS
    // ====================================

    updates.jazzCashNumber =

      updates.jazzCashNumber.replace(

        /[\s-]/g,

        ''

      )

    updates.easyPaisaNumber =

      updates.easyPaisaNumber.replace(

        /[\s-]/g,

        ''

      )

    // ====================================
    // NORMALIZE BANK ACCOUNT NUMBER
    // ====================================

    updates.bankAccountNumber =

      updates.bankAccountNumber

        .replace(/[\s-]/g, '')

        .toUpperCase()

    // ====================================
    // VALIDATE PAYMENT SETTINGS
    // ====================================

    const validationError =
      validatePaymentSettings(updates)

    if (validationError) {

      return res.status(400).json({

        success: false,

        message: validationError

      })

    }

    await findSettings()

    // ====================================
    // SAVE PAYMENT SETTINGS
    // ====================================

    const settings = await Settings.findOneAndUpdate(

      {

        key: 'gym-settings'

      },

      {

        $set: updates

      },

      {

        returnDocument: 'after',

        runValidators: true

      }

    ).select(paymentProjection)

    if (!settings) {

      return res.status(404).json({

        success: false,

        message: 'Settings not found'

      })

    }

    return res.status(200).json({

      success: true,

      message: 'Payment account details updated successfully',

      paymentSettings:
        serializePaymentSettings(settings)

    })

  } catch (error) {

    console.error(

      'Update Payment Settings Error:',

      error.name

    )

    if (error.name === 'ValidationError') {

      return res.status(400).json({

        success: false,

        message: 'Invalid payment account details'

      })

    }

    return res.status(500).json({

      success: false,

      message: 'Failed to update payment settings'

    })

  }

}