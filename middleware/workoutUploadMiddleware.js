import multer from 'multer'

// Maximum Image Size: 4 MB

const MAX_IMAGE_SIZE = 4 * 1024 * 1024

// Allowed Image Types

const allowedTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp'
])

// Multer Configuration

const upload = multer({

  storage: multer.memoryStorage(),

  fileFilter(req, file, callback) {

    if (!allowedTypes.has(file.mimetype)) {

      const error = new Error(
        'Only JPG, PNG and WEBP images are allowed'
      )

      error.code = 'INVALID_IMAGE_TYPE'

      return callback(error)

    }

    callback(null, true)

  },

  limits: {
    fileSize: MAX_IMAGE_SIZE,
    files: 1,
    fields: 0,
    parts: 2
  }

}).single('image')

// ========================================
// VALIDATE IMAGE SIGNATURE
// ========================================

function matchesImageType(file) {

  const buffer = file?.buffer

  if (!Buffer.isBuffer(buffer)) {

    return false

  }

  switch (file.mimetype) {

    case 'image/jpeg':

      return buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff

    case 'image/png':

      return buffer.length >= 8 &&
        buffer.subarray(0, 8).equals(
          Buffer.from([
            0x89,
            0x50,
            0x4e,
            0x47,
            0x0d,
            0x0a,
            0x1a,
            0x0a
          ])
        )

    case 'image/webp':

      return buffer.length >= 12 &&
        buffer.toString('ascii', 0, 4) === 'RIFF' &&
        buffer.toString('ascii', 8, 12) === 'WEBP'

    default:

      return false

  }

}

// ========================================
// HANDLE UPLOAD ERRORS
// ========================================

function handleUploadError(error, res) {

  const messages = {

    LIMIT_FILE_SIZE:
      'Workout image must not exceed 4 MB',

    LIMIT_FILE_COUNT:
      'Select only one workout image',

    LIMIT_UNEXPECTED_FILE:
      'Use the image field and select only one image',

    LIMIT_FIELD_COUNT:
      'No additional form fields are allowed',

    LIMIT_PART_COUNT:
      'Too many form parts',

    INVALID_IMAGE_TYPE:
      'Only JPG, PNG and WEBP images are allowed'

  }

  return res.status(400).json({

    success: false,

    message:
      messages[error.code] ||
      'Invalid workout image upload'

  })

}

// ========================================
// WORKOUT IMAGE UPLOAD MIDDLEWARE
// ========================================

export function uploadWorkoutImage(req, res, next) {

  if (!req.is('multipart/form-data')) {

    return res.status(415).json({

      success: false,

      message:
        'Use multipart/form-data to upload a workout image'

    })

  }

  upload(req, res, error => {

    if (error) {

      return handleUploadError(error, res)

    }

    if (!req.file || !req.file.size) {

      return res.status(400).json({

        success: false,

        message: 'Please select a workout image'

      })

    }

    if (!matchesImageType(req.file)) {

      return res.status(400).json({

        success: false,

        message: 'The uploaded file is not a supported image'

      })

    }

    next()

  })

}

export default uploadWorkoutImage