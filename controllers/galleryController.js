import { publicList } from '../utils/publicDelivery.js'
import mongoose from 'mongoose'
import Gallery from '../models/Gallery.js'
import cloudinary from '../config/cloudinary.js'

// ========================================
// ALLOWED GALLERY FIELDS
// ========================================

const allowedFields = [
  'title',
  'description',
  'altText',
  'displayOrder',
  'status'
]

const gallerySort = {
  displayOrder: 1,
  createdAt: 1,
  _id: 1
}

const publicFields =
  'title description image altText displayOrder'

const adminFields =
  'title description image altText displayOrder status createdAt updatedAt'

// ========================================
// UPLOAD IMAGE TO CLOUDINARY
// ========================================

function uploadImage(file) {

  return new Promise((resolve, reject) => {

    const stream = cloudinary.uploader.upload_stream({

      folder: 'fitgym-pro/gallery',

      resource_type: 'image',

      allowed_formats: [
        'jpg',
        'jpeg',
        'png',
        'webp'
      ],

      overwrite: false

    }, (error, result) => {

      if (error) {

        return reject(error)

      }

      if (!result?.secure_url || !result?.public_id) {

        return reject(
          new Error('Invalid image upload result')
        )

      }

      resolve(result)

    })

    stream.once('error', reject)

    stream.end(file.buffer)

  })

}

// ========================================
// REMOVE UNUSED CLOUDINARY IMAGE
// ========================================

async function deleteCloudinaryImage(publicId) {

  // No Cloudinary Image To Delete

  if (!publicId) {

    return true

  }

  // Verify Cloudinary Public ID

  if (

    typeof publicId !== 'string' ||

    !publicId.startsWith('fitgym-pro/gallery/')

  ) {

    console.warn('Unexpected gallery public ID')

    return false

  }

  try {

    // Check Whether Another Gallery References Image

    const referenced = await Gallery.exists({

      publicId

    }).exec()

    if (referenced) {

      return true

    }

    // Delete Cloudinary Image

    const result = await cloudinary.uploader.destroy(

      publicId,

      {

        resource_type: 'image',

        invalidate: true

      }

    )

    return ['ok', 'not found'].includes(
      result.result
    )

  } catch {

    console.error('Gallery image cleanup failed')

    return false

  }

}

// ========================================
// NORMALIZE GALLERY FORM DATA
// ========================================

function normalizeData(body = {}) {

  const data = {}

  for (const field of allowedFields) {

    if (!Object.hasOwn(body || {}, field)) {

      continue

    }

    const value = body[field]

    if (field === 'displayOrder') {

      data[field] =

        typeof value === 'string' &&

        /^\d+$/.test(value.trim())

          ? Number(value)

          : value

    } else {

      data[field] =

        typeof value === 'string'

          ? value.trim()

          : value

    }

  }

  return data

}

// ========================================
// VALIDATE GALLERY DATA
// ========================================

function validateGallery(data) {

  // Validate Title

  if (

    typeof data.title !== 'string' ||

    data.title.length < 2 ||

    data.title.length > 100

  ) {

    return 'Title must contain 2 to 100 characters'

  }

  // Validate Description

  if (

    typeof data.description !== 'string' ||

    data.description.length > 500

  ) {

    return 'Description must not exceed 500 characters'

  }

  // Validate Alt Text

  if (

    typeof data.altText !== 'string' ||

    data.altText.length > 150

  ) {

    return 'Alt text must not exceed 150 characters'

  }

  // Validate Display Order

  if (

    !Number.isInteger(data.displayOrder) ||

    data.displayOrder < 0 ||

    data.displayOrder > 10000

  ) {

    return 'Display order must be between 0 and 10000'

  }

  // Validate Gallery Status

  if (

    !['Published', 'Hidden'].includes(data.status)

  ) {

    return 'Invalid gallery status'

  }

  return null

}

// ========================================
// VALIDATE UPLOADED FILE
// ========================================

function validateFile(file) {

  if (!file) {

    return null

  }

  const allowedTypes = [

    'image/jpeg',

    'image/png',

    'image/webp'

  ]

  // Validate Image Type

  if (!allowedTypes.includes(file.mimetype)) {

    return 'Only JPG, PNG and WEBP images are allowed'

  }

  // Validate Image Buffer And Size
  // Maximum Size: 4 MB

  if (

    !Buffer.isBuffer(file.buffer) ||

    file.buffer.length <= 0 ||

    file.buffer.length > 4 * 1024 * 1024

  ) {

    return 'Image must be between 1 byte and 4 MB'

  }

  return null

}

// ========================================
// REMOVE INTERNAL CLOUDINARY METADATA
// ========================================

function serializeGallery(item) {

  const data = item.toObject

    ? item.toObject()

    : { ...item }

  delete data.publicId

  delete data.__v

  return data

}

// ========================================
// HANDLE CONTROLLER ERRORS
// ========================================

function handleError(res, error) {

  console.error(

    'Gallery controller error:',

    error.name

  )

  // Mongoose Validation Error

  if (error.name === 'ValidationError') {

    return res.status(400).json({

      success: false,

      message: 'Invalid gallery information'

    })

  }

  // Internal Server Error

  return res.status(500).json({

    success: false,

    message: 'Unable to complete gallery request'

  })

}

// ========================================
// GET PUBLIC GALLERY
// ========================================

async function getPublicGallery(req, res) {

  try {

    // Only Return Published Images

    return await publicList(req, res, 'gallery', Gallery.find({

      status: 'Published'

    })

      .select(publicFields)

      .sort(gallerySort), 'totalImages')

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET ADMIN GALLERY
// ========================================

async function getGallery(req, res) {

  try {

    const {

      status,

      search

    } = req.query

    const filter = {}

    // ====================================
    // FILTER BY STATUS
    // ====================================

    if (status) {

      if (

        !['Published', 'Hidden'].includes(status)

      ) {

        return res.status(400).json({

          success: false,

          message: 'Invalid gallery status'

        })

      }

      filter.status = status

    }

    // ====================================
    // SEARCH GALLERY
    // ====================================

    if (search !== undefined) {

      if (

        typeof search !== 'string' ||

        search.length > 100

      ) {

        return res.status(400).json({

          success: false,

          message: 'Invalid search value'

        })

      }

      // Prevent Regex Injection

      const safeSearch = search

        .trim()

        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

      if (safeSearch) {

        filter.$or = [

          {

            title: {

              $regex: safeSearch,

              $options: 'i'

            }

          },

          {

            description: {

              $regex: safeSearch,

              $options: 'i'

            }

          }

        ]

      }

    }

    // ====================================
    // FETCH GALLERY IMAGES
    // ====================================

    const gallery = await Gallery.find(filter)

      .select(adminFields)

      .sort(gallerySort)

      .lean()

      .exec()

    return res.status(200).json({

      success: true,

      totalImages: gallery.length,

      gallery

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET SINGLE GALLERY IMAGE
// ========================================

async function getGalleryImage(req, res) {

  try {

    const { id } = req.params

    // Validate Gallery ID

    if (!mongoose.isObjectIdOrHexString(id)) {

      return res.status(400).json({

        success: false,

        message: 'Invalid gallery image ID'

      })

    }

    // Find Gallery Image

    const gallery = await Gallery.findById(id)

      .select(adminFields)

      .lean()

      .exec()

    if (!gallery) {

      return res.status(404).json({

        success: false,

        message: 'Gallery image not found'

      })

    }

    return res.status(200).json({

      success: true,

      gallery: serializeGallery(gallery)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// ADD NEW GALLERY IMAGE
// ========================================

async function addGalleryImage(req, res) {

  let uploadedImage = null

  let saved = false

  try {

    // ====================================
    // PREPARE GALLERY DATA
    // ====================================

    const data = {

      title: '',

      description: '',

      altText: '',

      displayOrder: 0,

      status: 'Published',

      ...normalizeData(req.body)

    }

    // Validate Gallery Data

    const validationError =
      validateGallery(data)

    if (validationError) {

      return res.status(400).json({

        success: false,

        message: validationError

      })

    }

    // Require Gallery Image

    if (!req.file) {

      return res.status(400).json({

        success: false,

        message: 'Please select a gallery image'

      })

    }

    // Validate Uploaded File

    const fileError = validateFile(req.file)

    if (fileError) {

      return res.status(400).json({

        success: false,

        message: fileError

      })

    }

    // ====================================
    // UPLOAD IMAGE TO CLOUDINARY
    // ====================================

    try {

      uploadedImage = await uploadImage(req.file)

    } catch {

      return res.status(400).json({

        success: false,

        message: 'Unable to upload gallery image'

      })

    }

    // ====================================
    // SAVE IMAGE INFORMATION TO MONGODB
    // ====================================

    const gallery = await Gallery.create({

      ...data,

      image: uploadedImage.secure_url,

      publicId: uploadedImage.public_id

    })

    saved = true

    return res.status(201).json({

      success: true,

      message: 'Gallery image added successfully',

      gallery: serializeGallery(gallery)

    })

  } catch (error) {

    // Cleanup Uploaded Image On Confirmed Failure

    if (

      uploadedImage &&

      !saved &&

      (

        error.name === 'ValidationError' ||

        error.code === 11000

      )

    ) {

      await deleteCloudinaryImage(

        uploadedImage.public_id

      )

    }

    return handleError(res, error)

  }

}

// ========================================
// UPDATE GALLERY IMAGE
// ========================================

async function updateGalleryImage(req, res) {

  let uploadedImage = null

  let saved = false

  try {

    const { id } = req.params

    // Validate Gallery ID

    if (!mongoose.isObjectIdOrHexString(id)) {

      return res.status(400).json({

        success: false,

        message: 'Invalid gallery image ID'

      })

    }

    // ====================================
    // FIND EXISTING GALLERY IMAGE
    // ====================================

    const gallery = await Gallery.findById(id)

      .select('+publicId')

      .lean()

      .exec()

    if (!gallery) {

      return res.status(404).json({

        success: false,

        message: 'Gallery image not found'

      })

    }

    // Normalize Update Data

    const updates = normalizeData(req.body)

    // Reject Empty Update Request

    if (

      Object.keys(updates).length === 0 &&

      !req.file

    ) {

      return res.status(400).json({

        success: false,

        message: 'No gallery changes provided'

      })

    }

    // Merge Existing And Updated Data

    const mergedData = {

      ...gallery,

      ...updates

    }

    // Validate Gallery Data

    const validationError = validateGallery(

      mergedData

    )

    if (validationError) {

      return res.status(400).json({

        success: false,

        message: validationError

      })

    }

    // Validate Replacement Image

    const fileError = validateFile(req.file)

    if (fileError) {

      return res.status(400).json({

        success: false,

        message: fileError

      })

    }

    // Preserve Previous Cloudinary Public ID

    const oldPublicId = gallery.publicId

    // ====================================
    // REMOVE UNCHANGED FIELDS
    // ====================================

    for (const field of Object.keys(updates)) {

      if (updates[field] === gallery[field]) {

        delete updates[field]

      }

    }

    // Avoid Unnecessary Database Writes

    if (

      Object.keys(updates).length === 0 &&

      !req.file

    ) {

      return res.status(200).json({

        success: true,

        message: 'No changes required',

        cleanupPending: false,

        gallery: serializeGallery(gallery)

      })

    }

    // ====================================
    // UPLOAD REPLACEMENT IMAGE
    // ====================================

    if (req.file) {

      try {

        uploadedImage = await uploadImage(req.file)

      } catch {

        return res.status(400).json({

          success: false,

          message: 'Unable to upload replacement image'

        })

      }

      updates.image = uploadedImage.secure_url

      updates.publicId = uploadedImage.public_id

    }

    // ====================================
    // UPDATE MONGODB FIRST
    // ====================================

    const updatedGallery =

      await Gallery.findOneAndUpdate(

        {

          _id: id,

          updatedAt: gallery.updatedAt

        },

        {

          $set: updates

        },

        {

          returnDocument: 'after',

          runValidators: true

        }

      )

        .select(adminFields)

        .lean()

        .exec()

    // ====================================
    // HANDLE CONCURRENT UPDATE CONFLICT
    // ====================================

    if (!updatedGallery) {

      if (uploadedImage) {

        await deleteCloudinaryImage(

          uploadedImage.public_id

        )

      }

      return res.status(409).json({

        success: false,

        message:

          'Gallery changed during editing. Please refresh and try again.'

      })

    }

    saved = true

    // ====================================
    // DELETE PREVIOUS CLOUDINARY IMAGE
    // ====================================

    let cleanupSuccess = true

    if (

      uploadedImage &&

      oldPublicId &&

      oldPublicId !== uploadedImage.public_id

    ) {

      cleanupSuccess = await deleteCloudinaryImage(

        oldPublicId

      )

    }

    return res.status(200).json({

      success: true,

      message: 'Gallery image updated successfully',

      cleanupPending: !cleanupSuccess,

      gallery: serializeGallery(updatedGallery)

    })

  } catch (error) {

    // Cleanup Replacement Image On Confirmed Failure

    if (

      uploadedImage &&

      !saved &&

      (

        error.name === 'ValidationError' ||

        error.code === 11000

      )

    ) {

      await deleteCloudinaryImage(

        uploadedImage.public_id

      )

    }

    return handleError(res, error)

  }

}

// ========================================
// DELETE GALLERY IMAGE
// ========================================

async function deleteGalleryImage(req, res) {

  try {

    const { id } = req.params

    // Validate Gallery ID

    if (!mongoose.isObjectIdOrHexString(id)) {

      return res.status(400).json({

        success: false,

        message: 'Invalid gallery image ID'

      })

    }

    // ====================================
    // REMOVE MONGODB RECORD FIRST
    // ====================================

    const gallery = await Gallery.findOneAndDelete({

      _id: id

    })

      .select('_id +publicId')

      .lean()

      .exec()

    if (!gallery) {

      return res.status(404).json({

        success: false,

        message: 'Gallery image not found'

      })

    }

    // ====================================
    // REMOVE CLOUDINARY IMAGE
    // ====================================

    const cleanupSuccess =

      await deleteCloudinaryImage(

        gallery.publicId

      )

    return res.status(200).json({

      success: true,

      message: 'Gallery image deleted successfully',

      cleanupPending: !cleanupSuccess

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// EXPORT GALLERY CONTROLLERS
// ========================================

export {

  getPublicGallery,

  getGallery,

  getGalleryImage,

  addGalleryImage,

  updateGalleryImage,

  deleteGalleryImage

}