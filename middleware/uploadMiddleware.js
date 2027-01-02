import multer from 'multer'
import sharp from 'sharp'

// ========================================
// STORAGE CONFIGURATION
// ========================================

const storage = multer.memoryStorage()

const MB = 1024 * 1024

const allowedTypes = [

  'image/jpeg',

  'image/png',

  'image/webp'

]

// ========================================
// IMAGE TYPE VALIDATION
// ========================================

function fileFilter(req, file, cb) {

  if (allowedTypes.includes(file.mimetype)) {

    return cb(null, true)

  }

  const error = new Error(
    'Only JPG, PNG and WEBP images are allowed'
  )

  error.code = 'INVALID_IMAGE_TYPE'

  return cb(error)

}

// ========================================
// TRAINER IMAGE UPLOAD
// ========================================

const trainerUpload = multer({

  storage,

  fileFilter,

  limits: {

    fileSize: 5 * MB,

    files: 1,

    // Supports Trainer Profile And Account Fields

    fields: 30,

    parts: 32,

    // Supports Biography And Qualifications JSON

    fieldSize: 32 * 1024,

    fieldNameSize: 100

  }

})

// ========================================
// GYM SETTINGS AND CHATBOT SETTINGS
// ========================================

const settingsUpload = multer({

  storage,

  fileFilter,

  limits: {

    fileSize: 5 * MB,

    files: 7,
    fields: 68,
    parts: 76,

    // Supports Chatbot Quick Questions JSON

    fieldSize: 16 * 1024,

    fieldNameSize: 100

  }

})

// ========================================
// ALLOWED SETTINGS IMAGE FIELDS
// ========================================

const settingsImageFields = [
  { name: 'logo', label: 'Gym logo', maxSize: 5, maxCount: 1 },
  { name: 'heroImage', label: 'Homepage hero image', maxSize: 5, maxCount: 1 },
  { name: 'exerciseHeroImage', label: 'Exercise hero image', maxSize: 4, maxCount: 1 },
  { name: 'workoutHeroImage', label: 'Workout hero image', maxSize: 4, maxCount: 1 },
  { name: 'dietHeroImage', label: 'Diet hero image', maxSize: 4, maxCount: 1 },
  { name: 'socialShareImage', label: 'Social share image', maxSize: 4, maxCount: 1 },
  { name: 'splashLogo', label: 'Splash logo', maxSize: 4, maxCount: 1 }
]

// ========================================
// PAYMENT SCREENSHOT UPLOAD
// ========================================

const paymentUpload = multer({

  storage,

  fileFilter,

  limits: {

    fileSize: 5 * MB,

    files: 1,

    fields: 5,

    parts: 6,

    fieldSize: 4096,

    fieldNameSize: 100

  }

})

// ========================================
// GALLERY IMAGE UPLOAD
// ========================================

const galleryUpload = multer({

  storage,

  fileFilter,

  limits: {

    fileSize: 4 * MB,

    files: 1,

    fields: 10,

    parts: 11,

    fieldSize: 4096,

    fieldNameSize: 100

  }

})

// ========================================
// EXERCISE IMAGE UPLOAD
// ========================================

const exerciseUpload = multer({

  storage,

  fileFilter,

  limits: {

    fileSize: 4 * MB,

    files: 1,

    fields: 10,

    parts: 11,

    fieldSize: 64 * 1024,

    fieldNameSize: 100

  }

})

// ========================================
// DIET PLAN IMAGE UPLOAD
// ========================================

const dietUpload = multer({

  storage,

  fileFilter,

  limits: {

    fileSize: 4 * MB,

    files: 1,

    fields: 10,

    parts: 12,

    // Supports Meals And Ingredients JSON

    fieldSize: 256 * 1024,

    fieldNameSize: 100

  }

})

// ========================================
// HANDLE UPLOAD ERRORS
// ========================================

function handleUploadError(
  error,
  res,
  maxSize = 5
) {

  let message = 'Invalid image upload request'

  let status = 400

  console.error('Image Upload Error:', {

    code: error.code || 'UPLOAD_ERROR',

    name: error.name

  })

  // ========================================
  // INVALID IMAGE TYPE
  // ========================================

  if (

    error.code === 'INVALID_IMAGE_TYPE' ||

    error.message ===
      'Only JPG, PNG and WEBP images are allowed'

  ) {

    message =
      'Only JPG, PNG and WEBP images are allowed'

    status = 415

  }

  // ========================================
  // MULTER ERRORS
  // ========================================

  if (error instanceof multer.MulterError) {

    switch (error.code) {

      case 'LIMIT_FILE_SIZE':

        message =
          `Each image must not exceed ${maxSize} MB`

        status = 413

        break

      case 'LIMIT_FILE_COUNT':

        message = 'Too many images selected'

        break

      case 'LIMIT_UNEXPECTED_FILE':

        message = error.field

          ? `Unexpected image field or duplicate image: ${error.field}`

          : 'Unexpected image field or too many images'

        break

      case 'LIMIT_FIELD_COUNT':

        message = 'Too many form fields'

        break

      case 'LIMIT_FIELD_VALUE':

        message = 'Form field value is too large'

        status = 413

        break

      case 'LIMIT_PART_COUNT':

        message = 'Too many form parts'

        break

      case 'LIMIT_FIELD_KEY':

        message = 'Form field name is too long'

        break

      default:

        message = 'Invalid image upload request'

    }

  }

  return res.status(status).json({

    success: false,

    message,

    code: error.code || 'UPLOAD_ERROR',

    field: error.field || null

  })

}

// ========================================
// CHECK EMPTY IMAGE
// ========================================

function isEmptyImage(file) {

  return Boolean(

    file &&

    (

      !Buffer.isBuffer(file.buffer) ||

      file.buffer.length === 0

    )

  )

}

// ========================================
// VALIDATE IMAGE SIZE
// ========================================

function exceedsImageSize(file, maxSize) {

  return Boolean(

    file &&

    Buffer.isBuffer(file.buffer) &&

    file.buffer.length > maxSize * MB

  )

}

// ========================================
// DETECT ACTUAL IMAGE SIGNATURE
// ========================================

function detectImageType(buffer) {

  if (!Buffer.isBuffer(buffer)) {

    return null

  }

  // JPEG Signature

  if (

    buffer.length >= 3 &&

    buffer[0] === 0xff &&

    buffer[1] === 0xd8 &&

    buffer[2] === 0xff

  ) {

    return 'image/jpeg'

  }

  // PNG Signature

  const pngSignature = Buffer.from([

    0x89,

    0x50,

    0x4e,

    0x47,

    0x0d,

    0x0a,

    0x1a,

    0x0a

  ])

  if (

    buffer.length >= 8 &&

    buffer.subarray(0, 8).equals(pngSignature)

  ) {

    return 'image/png'

  }

  // WEBP Signature

  if (

    buffer.length >= 16 &&

    buffer.toString('ascii', 0, 4) === 'RIFF' &&

    buffer.toString('ascii', 8, 12) === 'WEBP' &&

    ['VP8 ', 'VP8L', 'VP8X'].includes(

      buffer.toString('ascii', 12, 16)

    )

  ) {

    return 'image/webp'

  }

  return null

}

// ========================================
// VALIDATE IMAGE CONTENT
// ========================================

function hasValidImageSignature(file) {

  if (!file) {

    return true

  }

  if (isEmptyImage(file)) {

    return false

  }

  const detectedType =
    detectImageType(file.buffer)

  return Boolean(

    detectedType &&

    allowedTypes.includes(detectedType) &&

    detectedType === file.mimetype

  )

}

// ========================================
// VALIDATE SINGLE IMAGE
// ========================================

function validateSingleImage(

  file,

  res,

  label,

  maxSize

) {

  // Image Is Optional At Middleware Level
  // Controllers Decide When It Is Required

  if (!file) {

    return true

  }

  // ========================================
  // CHECK EMPTY IMAGE
  // ========================================

  if (isEmptyImage(file)) {

    res.status(400).json({

      success: false,

      message: `${label} is empty`

    })

    return false

  }

  // ========================================
  // CHECK IMAGE SIZE
  // ========================================

  if (exceedsImageSize(file, maxSize)) {

    res.status(413).json({

      success: false,

      message:
        `${label} must not exceed ${maxSize} MB`

    })

    return false

  }

  // ========================================
  // CHECK IMAGE SIGNATURE
  // ========================================

  if (!hasValidImageSignature(file)) {

    res.status(415).json({

      success: false,

      message:
        `${label} must be a valid JPG, PNG or WEBP image`

    })

    return false

  }

  return true

}

// ========================================
// VERCEL COMBINED IMAGE SIZE PROTECTION
// ========================================

function validateCombinedImageSize(
  images,
  res,
  localLimit = 22
) {

  const totalImageSize = images.reduce(

    (total, file) =>

      total + file.buffer.length,

    0

  )

  const isVercel =
    process.env.VERCEL === '1'

  const maxTotalSize = isVercel

    ? 4 * MB

    : localLimit * MB

  if (totalImageSize > maxTotalSize) {

    res.status(413).json({

      success: false,

      message: isVercel

        ? 'Combined images must not exceed 4 MB. Upload images separately or compress them.'

        : `Combined images must not exceed ${localLimit} MB`

    })

    return false

  }

  return true

}

// ========================================
// REUSABLE SINGLE IMAGE MIDDLEWARE
// ========================================

function createSingleImageMiddleware({

  uploader,

  fieldName,

  label,

  maxSize

}) {

  const upload = uploader.single(fieldName)

  return function imageUploadMiddleware(
    req,
    res,
    next
  ) {

    upload(req, res, error => {

      if (error) {

        return handleUploadError(

          error,

          res,

          maxSize

        )

      }

      if (

        !validateSingleImage(

          req.file,

          res,

          label,

          maxSize

        )

      ) {

        return

      }

      if (

        req.file &&

        !validateCombinedImageSize(

          [req.file],

          res,

          maxSize

        )

      ) {

        return

      }

      next()

    })

  }

}

// ========================================
// TRAINER IMAGE MIDDLEWARE
// ADMIN AND TRAINER PROFILE
// ========================================

const uploadTrainerImage =
  createSingleImageMiddleware({

    uploader: trainerUpload,

    fieldName: 'image',

    label: 'Trainer image',

    maxSize: 5

  })

// ========================================
// GYM BRANDING AND CHATBOT MIDDLEWARE
// ========================================

function uploadGymImages(req, res, next) {
  settingsUpload.fields(settingsImageFields)(req, res, async error => {
    if (error) return handleUploadError(error, res)

    const images = []
    for (const { name, label, maxSize } of settingsImageFields) {
      const file = req.files?.[name]?.[0]
      if (!file) continue
      if (!validateSingleImage(file, res, label, maxSize)) return
      images.push(file)
    }

    if (!validateCombinedImageSize(images, res, 26)) return

    const decodedImages = { logo: 'gym logo', splashLogo: 'splash logo', socialShareImage: 'social image' }
    for (const [field, label] of Object.entries(decodedImages)) {
      const file = req.files?.[field]?.[0]
      if (!file) continue
      try {
        // Decode pixels as well as checking the signature. A header alone
        // can be copied onto arbitrary bytes. Bound decompression per upload.
        const image = sharp(file.buffer, {
          animated: true, limitInputPixels: 32_000_000, failOn: 'warning'
        })
        const { format } = await image.metadata()
        if ('image/' + format !== file.mimetype) throw new Error('Image format mismatch')
        await image.stats()
      } catch {
        return res.status(415).json({
          success: false,
          message: 'Invalid ' + label +
              '. Use a complete JPG, PNG or WEBP up to 32 megapixels.'
        })
      }
    }

    next()
  })
}

// ========================================
// PAYMENT PROOF MIDDLEWARE
// ========================================

const uploadPaymentProof =
  createSingleImageMiddleware({

    uploader: paymentUpload,

    fieldName: 'paymentProof',

    label: 'Payment screenshot',

    maxSize: 5

  })

// ========================================
// GALLERY IMAGE MIDDLEWARE
// ========================================

const uploadGalleryImage =
  createSingleImageMiddleware({

    uploader: galleryUpload,

    fieldName: 'image',

    label: 'Gallery image',

    maxSize: 4

  })

// ========================================
// EXERCISE IMAGE MIDDLEWARE
// ========================================

const uploadExerciseImage =
  createSingleImageMiddleware({

    uploader: exerciseUpload,

    fieldName: 'image',

    label: 'Exercise image',

    maxSize: 4

  })

// ========================================
// DIET PLAN IMAGE MIDDLEWARE
// ========================================

const uploadDietImage =
  createSingleImageMiddleware({

    uploader: dietUpload,

    fieldName: 'image',

    label: 'Diet plan image',

    maxSize: 4

  })

// ========================================
// EXPORT ALL MIDDLEWARE
// ========================================

export {

  uploadTrainerImage,

  uploadGymImages,

  uploadPaymentProof,

  uploadGalleryImage,

  uploadExerciseImage,

  uploadDietImage

}