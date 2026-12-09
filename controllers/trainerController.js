
import mongoose from 'mongoose'
import Trainer from '../models/Trainer.js'
import cloudinary from '../config/cloudinary.js'

// Upload Image to Cloudinary

function uploadImage(file) {

  return new Promise((resolve, reject) => {

    const stream = cloudinary.uploader.upload_stream(

      {
        folder: 'fitgym-pro/trainers',
        resource_type: 'image',
        allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
        overwrite: false
      },

      (error, result) => {

        if (error) {

          return reject(error)

        }

        if (!result?.secure_url || !result?.public_id) {

          return reject(
            new Error('Invalid image upload response')
          )

        }

        resolve(result)

      }

    )

    stream.once('error', reject)

    stream.end(file.buffer)

  })

}

// Cleanup Failed Upload

async function cleanupImage(publicId) {

  if (!publicId) return

  try {

    await cloudinary.uploader.destroy(publicId)

  } catch {

    console.error('Image cleanup failed')

  }

}

// Validate Trainer Data

function validateTrainer(data) {

  if (
    typeof data.name !== 'string' ||
    data.name.trim().length < 3 ||
    data.name.trim().length > 100
  ) {

    return 'Name must contain 3 to 100 characters'

  }

  if (
    typeof data.specialization !== 'string' ||
    !data.specialization.trim() ||
    data.specialization.length > 100
  ) {

    return 'Valid specialization is required'

  }

  if (
    !Number.isInteger(data.experience) ||
    data.experience < 0 ||
    data.experience > 70
  ) {

    return 'Experience must be an integer between 0 and 70'

  }

  if (
    typeof data.availability !== 'string' ||
    !data.availability.trim() ||
    data.availability.length > 200
  ) {

    return 'Valid availability is required'

  }

  if (
    typeof data.email !== 'string' ||
    data.email.length > 254 ||
    (
      data.email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        data.email.trim()
      )
    )
  ) {

    return 'Invalid email address'

  }

  if (
    typeof data.phone !== 'string' ||
    (
      data.phone.trim() &&
      !/^\+?\d{7,15}$/.test(
        data.phone.replace(/[\s-]/g, '')
      )
    )
  ) {

    return 'Invalid phone number'

  }

  if (
    typeof data.image !== 'string' ||
    data.image.length > 2048
  ) {

    return 'Invalid image URL'

  }

  if (data.image) {

    const localImage =
      /^\/(?!\/)[a-zA-Z0-9/_-]+\.(jpg|jpeg|png|webp)$/i

    if (!localImage.test(data.image)) {

      try {

        const imageUrl = new URL(data.image)

        if (
          imageUrl.protocol !== 'https:' ||
          imageUrl.username ||
          imageUrl.password
        ) {

          return 'Image must use a valid HTTPS URL'

        }

      } catch {

        return 'Invalid image URL'

      }

    }

  }

  if (
    !['Available', 'Unavailable'].includes(data.status)
  ) {

    return 'Invalid trainer status'

  }

  return null

}

// Convert Multipart Experience

function parseExperience(value) {

  if (
    typeof value === 'string' &&
    /^\d+$/.test(value.trim())
  ) {

    return Number(value)

  }

  return value

}

// Normalize Trainer Data

function normalizeTrainer(data) {

  return {

    name: data.name.trim(),

    specialization: data.specialization.trim(),

    experience: data.experience,

    email: data.email.trim().toLowerCase(),

    phone: data.phone.replace(/[\s-]/g, ''),

    image: data.image.trim(),

    availability: data.availability.trim(),

    status: data.status

  }

}

// Get Public Trainers

export async function getPublicTrainers(req, res) {

  try {

    const trainers = await Trainer.find({
      status: 'Available'
    })
      .select(
        'name specialization experience image availability status'
      )
      .sort({ name: 1 })
      .lean()
      .exec()

    return res.status(200).json({

      success: true,

      totalTrainers: trainers.length,

      trainers

    })

  } catch (error) {

    console.error(
      'Public Trainers Error:',
      error.name
    )

    return res.status(500).json({

      success: false,

      message: 'Unable to fetch trainers'

    })

  }

}

// Get All Trainers - Admin

export async function getTrainers(req, res) {

  try {

    const {

      search = '',

      status = '',

      page = '1',

      limit = '20'

    } = req.query

    const currentPage = Number(page)

    const pageLimit = Number(limit)

    if (
      !Number.isSafeInteger(currentPage) ||
      currentPage < 1 ||
      currentPage > 100000 ||
      !Number.isInteger(pageLimit) ||
      pageLimit < 1 ||
      pageLimit > 100
    ) {

      return res.status(400).json({

        success: false,

        message: 'Invalid pagination'

      })

    }

    if (
      typeof search !== 'string' ||
      search.length > 100
    ) {

      return res.status(400).json({

        success: false,

        message: 'Invalid search value'

      })

    }

    const filter = {}

    if (search.trim()) {

      const safeSearch = search.trim().replace(

        /[.*+?^${}()|[\]\\]/g,

        '\\$&'

      )

      filter.$or = [

        {
          name: {
            $regex: safeSearch,
            $options: 'i'
          }
        },

        {
          specialization: {
            $regex: safeSearch,
            $options: 'i'
          }
        }

      ]

    }

    if (status !== '') {

      if (
        !['Available', 'Unavailable'].includes(status)
      ) {

        return res.status(400).json({

          success: false,

          message: 'Invalid trainer status'

        })

      }

      filter.status = status

    }

    const skip = (currentPage - 1) * pageLimit

    const [trainers, totalTrainers] = await Promise.all([

      Trainer.find(filter)

        .sort({ createdAt: -1, _id: -1 })

        .skip(skip)

        .limit(pageLimit)

        .lean()

        .exec(),

      Trainer.countDocuments(filter).exec()

    ])

    return res.status(200).json({

      success: true,

      totalTrainers,

      currentPage,

      totalPages: Math.ceil(
        totalTrainers / pageLimit
      ),

      trainers

    })

  } catch (error) {

    console.error(
      'Get Trainers Error:',
      error.name
    )

    return res.status(500).json({

      success: false,

      message: 'Unable to fetch trainers'

    })

  }

}

// Get Single Trainer

export async function getTrainer(req, res) {

  try {

    const { id } = req.params

    if (!mongoose.isObjectIdOrHexString(id)) {

      return res.status(400).json({

        success: false,

        message: 'Invalid trainer ID'

      })

    }

    const trainer = await Trainer.findById(id)

      .lean()

      .exec()

    if (!trainer) {

      return res.status(404).json({

        success: false,

        message: 'Trainer not found'

      })

    }

    return res.status(200).json({

      success: true,

      trainer

    })

  } catch (error) {

    console.error(
      'Get Trainer Error:',
      error.name
    )

    return res.status(500).json({

      success: false,

      message: 'Unable to fetch trainer'

    })

  }

}

// Add Trainer

export async function addTrainer(req, res) {

  let uploadedImage = null

  let databaseWriteStarted = false

  try {

    const {

      name,

      specialization,

      experience,

      availability,

      email = '',

      phone = '',

      image = '',

      status = 'Available'

    } = req.body || {}

    const data = {

      name,

      specialization,

      experience: parseExperience(experience),

      availability,

      email,

      phone,

      image: req.file ? '' : image,

      status

    }

    const validationError = validateTrainer(data)

    if (validationError) {

      return res.status(400).json({

        success: false,

        message: validationError

      })

    }

    if (req.file) {

      try {

        uploadedImage = await uploadImage(req.file)

        data.image = uploadedImage.secure_url

      } catch {

        return res.status(400).json({

          success: false,

          message:
            'Unable to upload image. Please select a valid image and try again'

        })

      }

    }

    const normalized = normalizeTrainer(data)

    databaseWriteStarted = true

    const trainer = await Trainer.create(normalized)

    uploadedImage = null

    return res.status(201).json({

      success: true,

      message: 'Trainer added successfully',

      trainer

    })

  } catch (error) {

    if (
      uploadedImage &&
      (
        !databaseWriteStarted ||
        error.name === 'ValidationError' ||
        error.code === 11000
      )
    ) {

      await cleanupImage(uploadedImage.public_id)

    }

    console.error(
      'Add Trainer Error:',
      error.name
    )

    return res.status(500).json({

      success: false,

      message: 'Unable to add trainer'

    })

  }

}

// Update Trainer

export async function updateTrainer(req, res) {

  let uploadedImage = null

  let databaseWriteStarted = false

  try {

    const { id } = req.params

    if (!mongoose.isObjectIdOrHexString(id)) {

      return res.status(400).json({

        success: false,

        message: 'Invalid trainer ID'

      })

    }

    const trainer = await Trainer.findById(id)

    if (!trainer) {

      return res.status(404).json({

        success: false,

        message: 'Trainer not found'

      })

    }

    const allowedFields = [

      'name',

      'specialization',

      'experience',

      'email',

      'phone',

      'image',

      'availability',

      'status'

    ]

    const updates = {}

    for (const field of allowedFields) {

      if (Object.hasOwn(req.body || {}, field)) {

        updates[field] = req.body[field]

      }

    }

    if (Object.hasOwn(updates, 'experience')) {

      updates.experience = parseExperience(
        updates.experience
      )

    }

    if (req.file) {

      updates.image = ''

    }

    if (Object.keys(updates).length === 0) {

      return res.status(400).json({

        success: false,

        message: 'No valid fields to update'

      })

    }

    const data = {

      ...trainer.toObject(),

      ...updates

    }

    const validationError = validateTrainer(data)

    if (validationError) {

      return res.status(400).json({

        success: false,

        message: validationError

      })

    }

    if (req.file) {

      try {

        uploadedImage = await uploadImage(req.file)

        data.image = uploadedImage.secure_url

      } catch {

        return res.status(400).json({

          success: false,

          message:
            'Unable to upload image. Please select a valid image and try again'

        })

      }

    }

    const normalized = normalizeTrainer(data)

    for (const field of Object.keys(updates)) {

      trainer[field] = normalized[field]

    }

    // Save Only When Data Has Changed

    if (trainer.isModified()) {

      databaseWriteStarted = true

      await trainer.save()

    }

    uploadedImage = null

    return res.status(200).json({

      success: true,

      message: 'Trainer updated successfully',

      trainer

    })

  } catch (error) {

    if (
      uploadedImage &&
      (
        !databaseWriteStarted ||
        error.name === 'ValidationError' ||
        error.code === 11000
      )
    ) {

      await cleanupImage(uploadedImage.public_id)

    }

    console.error(
      'Update Trainer Error:',
      error.name
    )

    return res.status(500).json({

      success: false,

      message: 'Unable to update trainer'

    })

  }

}

// Delete Trainer

export async function deleteTrainer(req, res) {

  try {

    const { id } = req.params

    if (!mongoose.isObjectIdOrHexString(id)) {

      return res.status(400).json({

        success: false,

        message: 'Invalid trainer ID'

      })

    }

    const trainer = await Trainer.findOneAndDelete({

      _id: id,

      status: 'Unavailable'

    })

      .select('_id')

      .lean()

      .exec()

    if (!trainer) {

      const exists = await Trainer.exists({

        _id: id

      })

      return res.status(exists ? 409 : 404).json({

        success: false,

        message: exists
          ? 'Set trainer status to Unavailable before deleting'
          : 'Trainer not found'

      })

    }

    return res.status(200).json({

      success: true,

      message: 'Trainer deleted successfully'

    })

  } catch (error) {

    console.error(
      'Delete Trainer Error:',
      error.name
    )

    return res.status(500).json({

      success: false,

      message: 'Unable to delete trainer'

    })

  }

}
