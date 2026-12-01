import multer from 'multer'

// Store Images Temporarily in Memory

const storage = multer.memoryStorage()

// Allowed Image Types

const allowedTypes = [
  'image/jpeg',
  'image/png',
  'image/webp'
]

// Validate Image Type

function fileFilter(req, file, cb) {

  if (allowedTypes.includes(file.mimetype)) {

    return cb(null, true)

  }

  cb(
    new Error('Only JPG, PNG and WEBP images are allowed')
  )

}

// Trainer Image Upload

const trainerUpload = multer({

  storage,
  fileFilter,

  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 10,
    parts: 11,
    fieldSize: 4096
  }

})

// Gym Logo, Hero Image and Settings Upload

const settingsUpload = multer({

  storage,
  fileFilter,

  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 2,
    fields: 20,
    parts: 23,
    fieldSize: 4096
  }

})

// Payment Screenshot Upload

const paymentUpload = multer({

  storage,
  fileFilter,

  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 5,
    parts: 6,
    fieldSize: 4096
  }

})

// Gallery Image Upload

const galleryUpload = multer({

  storage,
  fileFilter,

  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 10,
    parts: 11,
    fieldSize: 4096
  }

})

// Handle Upload Errors

function handleUploadError(error, res) {

  let message = error.message || 'Image upload failed'

  if (error instanceof multer.MulterError) {

    switch (error.code) {

      case 'LIMIT_FILE_SIZE':

        message = 'Each image must not exceed 5 MB'
        break

      case 'LIMIT_FILE_COUNT':

        message = 'Too many images selected'
        break

      case 'LIMIT_UNEXPECTED_FILE':

        message = 'Unexpected image field or too many images'
        break

      case 'LIMIT_FIELD_COUNT':

        message = 'Too many form fields'
        break

      case 'LIMIT_FIELD_VALUE':

        message = 'Form field value is too large'
        break

      case 'LIMIT_PART_COUNT':

        message = 'Too many form parts'
        break

      default:

        message = 'Invalid image upload request'

    }

  }

  return res.status(400).json({

    success: false,
    message

  })

}

// Trainer Image Middleware

function uploadTrainerImage(req, res, next) {

  trainerUpload.single('image')(req, res, error => {

    if (error) {

      return handleUploadError(error, res)

    }

    next()

  })

}

// Gym Branding Images Middleware

function uploadGymImages(req, res, next) {

  settingsUpload.fields([

    {
      name: 'logo',
      maxCount: 1
    },

    {
      name: 'heroImage',
      maxCount: 1
    }

  ])(req, res, error => {

    if (error) {

      return handleUploadError(error, res)

    }

    next()

  })

}

// Payment Screenshot Middleware

function uploadPaymentProof(req, res, next) {

  paymentUpload.single('paymentProof')(
    req,
    res,
    error => {

      if (error) {

        return handleUploadError(error, res)

      }

      if (req.file && req.file.size === 0) {

        return res.status(400).json({

          success: false,
          message: 'Payment screenshot is empty'

        })

      }

      next()

    }
  )

}

// Gallery Image Middleware

function uploadGalleryImage(req, res, next) {

  galleryUpload.single('image')(
    req,
    res,
    error => {

      if (error) {

        return handleUploadError(error, res)

      }

      if (req.file && req.file.size === 0) {

        return res.status(400).json({

          success: false,
          message: 'Gallery image is empty'

        })

      }

      next()

    }
  )

}

// Export All Upload Middleware

export {

  uploadTrainerImage,
  uploadGymImages,
  uploadPaymentProof,
  uploadGalleryImage

}