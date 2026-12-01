import Settings from '../models/Settings.js'
import cloudinary from '../config/cloudinary.js'

// General Settings Fields

const fieldLimits = {
  gymName: 100,
  tagline: 200,
  logo: 2048,
  heroImage: 2048,
  primaryColor: 7,

  heroHeading: 80,
  heroHighlight: 80,
  heroDescription: 300,
  heroPrimaryButton: 30,
  heroSecondaryButton: 30,

  galleryLabel: 100,
  galleryHeading: 100,
  galleryHighlight: 100,
  galleryDescription: 500,

  email: 254,
  phone: 30,
  address: 300,
  openingTime: 5,
  closingTime: 5,
  workingDays: 100
}

const allowedFields = Object.keys(fieldLimits)


// Payment Settings Fields

const paymentFieldLimits = {
  jazzCashNumber: 20,
  easyPaisaNumber: 20,
  bankName: 100,
  bankAccountNumber: 34,
  bankAccountTitle: 100
}

const paymentFields = Object.keys(paymentFieldLimits)


// Upload Image To Cloudinary

function uploadImage(file, folder) {

  return new Promise((resolve, reject) => {

    const stream = cloudinary.uploader.upload_stream(

      {
        folder: `fitgym-pro/settings/${folder}`,
        resource_type: 'image',
        allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
        overwrite: false
      },

      (error, result) => {

        if (error) {
          return reject(error)
        }

        if (!result?.secure_url || !result?.public_id) {
          return reject(new Error('Image upload failed'))
        }

        resolve(result)

      }

    )

    stream.on('error', reject)

    stream.end(file.buffer)

  })

}


// Cleanup Failed Uploads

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


// Validate Image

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


// Validate General Settings

function validateSettings(data) {

  for (const field of Object.keys(data)) {

    if (typeof data[field] !== 'string') {
      return `${field} must be a string`
    }

    if (data[field].length > fieldLimits[field]) {
      return `${field} is too long`
    }

  }

  if (
    data.gymName !== undefined &&
    data.gymName.trim().length < 2
  ) {
    return 'Gym name must contain at least 2 characters'
  }

  const requiredFields = {
    heroHeading: 'Hero heading',
    heroPrimaryButton: 'Primary button text',
    heroSecondaryButton: 'Secondary button text',
    galleryHeading: 'Gallery heading'
  }

  for (const [field, label] of Object.entries(requiredFields)) {

    if (
      data[field] !== undefined &&
      !data[field].trim()
    ) {
      return `${label} is required`
    }

  }

  if (
    data.primaryColor !== undefined &&
    !/^#[0-9a-fA-F]{6}$/.test(data.primaryColor)
  ) {
    return 'Invalid primary color'
  }

  if (
    data.email &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)
  ) {
    return 'Invalid email address'
  }

  if (
    data.phone &&
    !/^\+?[\d\s-]{7,30}$/.test(data.phone)
  ) {
    return 'Invalid phone number'
  }

  const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/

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

  if (
    data.logo !== undefined &&
    !isValidImage(data.logo)
  ) {
    return 'Invalid logo image'
  }

  if (
    data.heroImage !== undefined &&
    !isValidImage(data.heroImage)
  ) {
    return 'Invalid hero image'
  }

  return null

}


// Get Or Create Default Settings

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
        new: true,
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


// Serialize Public Settings

function publicSettings(settings) {

  const result = {}

  for (const field of allowedFields) {

    result[field] = settings[field]

  }

  return result

}


// Get Public Gym Settings

export async function getSettings(req, res) {

  try {

    const settings = await findSettings()

    if (!settings) {

      return res.status(404).json({
        success: false,
        message: 'Settings not found'
      })

    }

    return res.status(200).json({
      success: true,
      settings: publicSettings(settings)
    })

  } catch (error) {

    console.error(
      'Get Settings Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch gym settings'
    })

  }

}


// Update General Gym Settings - Admin Only

export async function updateSettings(req, res) {

  if (!req.user) {

    return res.status(401).json({
      success: false,
      message: 'Authentication required'
    })

  }

  if (req.user.role !== 'admin') {

    return res.status(403).json({
      success: false,
      message: 'Access denied'
    })

  }

  const uploadedImages = []

  let saved = false

  let databaseWriteStarted = false

  try {

    const body = req.body || {}

    const updates = {}


    // Collect Allowed Settings

    for (const field of allowedFields) {

      if (Object.hasOwn(body, field)) {

        updates[field] =
          typeof body[field] === 'string'
            ? body[field].trim()
            : body[field]

      }

    }


    // Get Uploaded Images

    const logoFile = req.files?.logo?.[0]

    const heroFile = req.files?.heroImage?.[0]


    // Reject Empty Images

    if (
      (logoFile && logoFile.size === 0) ||
      (heroFile && heroFile.size === 0)
    ) {

      return res.status(400).json({
        success: false,
        message: 'Selected image is empty'
      })

    }


    // Prepare Image Fields

    if (logoFile) {
      updates.logo = ''
    }

    if (heroFile) {
      updates.heroImage = ''
    }


    // Check Empty Request

    if (Object.keys(updates).length === 0) {

      return res.status(400).json({
        success: false,
        message: 'No valid settings provided'
      })

    }


    // Validate Settings

    const validationError = validateSettings(updates)

    if (validationError) {

      return res.status(400).json({
        success: false,
        message: validationError
      })

    }

    await findSettings()


    // Upload Gym Logo

    if (logoFile) {

      const uploadedLogo = await uploadImage(
        logoFile,
        'logos'
      )

      uploadedImages.push(uploadedLogo)

      updates.logo = uploadedLogo.secure_url

    }


    // Upload Hero Image

    if (heroFile) {

      const uploadedHero = await uploadImage(
        heroFile,
        'hero-images'
      )

      uploadedImages.push(uploadedHero)

      updates.heroImage = uploadedHero.secure_url

    }


    // Validate Final Settings

    const finalValidationError =
      validateSettings(updates)

    if (finalValidationError) {

      await cleanupUploads(uploadedImages)

      return res.status(400).json({
        success: false,
        message: finalValidationError
      })

    }


    // Save Settings To MongoDB

    databaseWriteStarted = true

    const settings = await Settings.findOneAndUpdate(

      {
        key: 'gym-settings'
      },

      {
        $set: updates
      },

      {
        new: true,
        runValidators: true
      }

    )

    if (!settings) {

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
      settings: publicSettings(settings)
    })

  } catch (error) {

    if (
      !saved &&
      uploadedImages.length > 0 &&
      (
        !databaseWriteStarted ||
        error.name === 'ValidationError'
      )
    ) {

      await cleanupUploads(uploadedImages)

    }

    console.error(
      'Update Settings Error:',
      error.name
    )

    if (error.name === 'ValidationError') {

      return res.status(400).json({
        success: false,
        message: 'Invalid gym settings'
      })

    }

    return res.status(500).json({
      success: false,
      message: 'Failed to update gym settings or upload images'
    })

  }

}


// Reset General Settings - Admin Only

export async function resetSettings(req, res) {

  if (!req.user) {

    return res.status(401).json({
      success: false,
      message: 'Authentication required'
    })

  }

  if (req.user.role !== 'admin') {

    return res.status(403).json({
      success: false,
      message: 'Access denied'
    })

  }

  try {

    const defaults = new Settings().toObject()

    const resetData = {}


    // Reset Only General Settings
    // Payment Account Settings Remain Unchanged

    for (const field of allowedFields) {

      resetData[field] = defaults[field]

    }

    await findSettings()

    const settings = await Settings.findOneAndUpdate(

      {
        key: 'gym-settings'
      },

      {
        $set: resetData
      },

      {
        new: true,
        runValidators: true
      }

    )

    if (!settings) {

      return res.status(404).json({
        success: false,
        message: 'Settings document not found'
      })

    }

    return res.status(200).json({
      success: true,
      message: 'Gym settings reset successfully',
      settings: publicSettings(settings)
    })

  } catch (error) {

    console.error(
      'Reset Settings Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Failed to reset gym settings'
    })

  }

}


// Validate Pakistani IBAN

function isValidPakistanIBAN(value) {

  if (!/^PK\d{2}[A-Z]{4}[A-Z0-9]{16}$/.test(value)) {
    return false
  }

  const rearranged =
    value.slice(4) + value.slice(0, 4)

  let remainder = 0

  for (const character of rearranged) {

    const digits = /[A-Z]/.test(character)
      ? String(character.charCodeAt(0) - 55)
      : character

    for (const digit of digits) {

      remainder =
        (remainder * 10 + Number(digit)) % 97

    }

  }

  return remainder === 1

}


// Validate Payment Settings

function validatePaymentSettings(data) {

  for (const field of paymentFields) {

    if (typeof data[field] !== 'string') {
      return `${field} must be a string`
    }

    if (data[field].length > paymentFieldLimits[field]) {
      return `${field} is too long`
    }

  }

  const mobileRegex = /^(?:03\d{9}|\+923\d{9})$/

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

    const accountNumber = data.bankAccountNumber

    if (accountNumber.startsWith('PK')) {

      if (!isValidPakistanIBAN(accountNumber)) {
        return 'Invalid Pakistani IBAN'
      }

    } else if (!/^[A-Z0-9]{6,34}$/.test(accountNumber)) {

      return 'Invalid bank account number'

    }

  }

  return null

}


// Serialize Payment Settings

function serializePaymentSettings(settings) {

  const result = {}

  for (const field of paymentFields) {

    result[field] = settings?.[field] || ''

  }

  return result

}


// Payment Fields Projection

const paymentProjection = paymentFields
  .map(field => `+${field}`)
  .join(' ')


// Get Payment Account Details

export async function getPaymentSettings(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    if (!req.user) {

      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      })

    }

    if (!['admin', 'member'].includes(req.user.role)) {

      return res.status(403).json({
        success: false,
        message: 'Access denied'
      })

    }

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
      paymentSettings: serializePaymentSettings(settings)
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


// Update Payment Account Details - Admin Only

export async function updatePaymentSettings(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    if (!req.user) {

      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      })

    }

    if (req.user.role !== 'admin') {

      return res.status(403).json({
        success: false,
        message: 'Only administrators can update payment settings'
      })

    }

    const body = req.body || {}

    const updates = {}


    // Collect Payment Fields

    for (const field of paymentFields) {

      if (
        !Object.hasOwn(body, field) ||
        typeof body[field] !== 'string'
      ) {

        return res.status(400).json({
          success: false,
          message: `${field} must be provided as a string`
        })

      }

      updates[field] = body[field].trim()

    }


    // Normalize Mobile Numbers

    updates.jazzCashNumber =
      updates.jazzCashNumber.replace(/[\s-]/g, '')

    updates.easyPaisaNumber =
      updates.easyPaisaNumber.replace(/[\s-]/g, '')


    // Normalize Bank Account Number

    updates.bankAccountNumber =
      updates.bankAccountNumber
        .replace(/[\s-]/g, '')
        .toUpperCase()


    // Validate Payment Details

    const validationError =
      validatePaymentSettings(updates)

    if (validationError) {

      return res.status(400).json({
        success: false,
        message: validationError
      })

    }

    await findSettings()


    // Save Payment Settings

    const settings = await Settings.findOneAndUpdate(

      {
        key: 'gym-settings'
      },

      {
        $set: updates
      },

      {
        new: true,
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
      paymentSettings: serializePaymentSettings(settings)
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