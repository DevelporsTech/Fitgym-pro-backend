import mongoose from 'mongoose'

import { randomUUID } from 'node:crypto'

import Workout from '../models/Workout.js'
import Trainer from '../models/Trainer.js'

import cloudinary from '../config/cloudinary.js'

// ========================================
// CLOUDINARY CONFIGURATION
// ========================================

const IMAGE_PREFIX = 'fitgym-pro/workouts/'

const allowedTypes = [
  'image/jpeg',
  'image/png',
  'image/webp'
]

const MAX_IMAGE_SIZE = 4 * 1024 * 1024

// ========================================
// CREATE ERROR
// ========================================

function createError(message, status = 400) {

  return Object.assign(
    new Error(message),
    { status }
  )

}

// ========================================
// VERIFY USER PERMISSIONS
// ========================================

function requireRole(req) {

  if (
    !req.user ||
    req.user.isVerified !== true ||
    req.user.isActive !== true ||
    req.user.mustChangePassword === true ||
    !['admin', 'trainer'].includes(req.user.role)
  ) {

    throw createError(
      'Access denied',
      403
    )

  }

}

// ========================================
// GET AUTHENTICATED TRAINER
// ========================================

async function getAuthenticatedTrainer(req) {

  if (
    !req.trainer?._id ||
    String(req.trainer.userId) !==
      String(req.user._id)
  ) {

    throw createError(
      'Invalid trainer session',
      403
    )

  }

  const trainer = await Trainer.findOne({

    _id: req.trainer._id,

    userId: req.user._id,

    employmentStatus: 'Active'

  }).select('_id userId')

  if (!trainer) {

    throw createError(
      'Trainer profile not found or inactive',
      403
    )

  }

  return trainer

}

// ========================================
// GET WORKOUT OWNERSHIP FILTER
// ========================================

async function getOwnershipFilter(req) {

  requireRole(req)

  // Administrator Can Manage All Workouts

  if (req.user.role === 'admin') {

    return {}

  }

  // Trainer Can Only Manage Own Workouts

  const trainer =
    await getAuthenticatedTrainer(req)

  return {

    trainerId: trainer._id,

    createdBy: req.user._id,

    createdByRole: 'trainer'

  }

}

// ========================================
// VALIDATE WORKOUT ID
// ========================================

function validateId(id) {

  if (
    typeof id !== 'string' ||
    !mongoose.isObjectIdOrHexString(id)
  ) {

    throw createError(
      'Invalid workout ID'
    )

  }

}

// ========================================
// VALIDATE UPLOADED IMAGE
// ========================================

function validateImage(file) {

  if (
    !file ||
    !Buffer.isBuffer(file.buffer) ||
    file.buffer.length === 0
  ) {

    throw createError(
      'A valid workout image is required'
    )

  }

  if (file.buffer.length > MAX_IMAGE_SIZE) {

    throw createError(
      'Image size must not exceed 4 MB',
      413
    )

  }

  if (!allowedTypes.includes(file.mimetype)) {

    throw createError(
      'Only JPG, PNG and WEBP images are allowed',
      415
    )

  }

}

// ========================================
// UPLOAD WORKOUT IMAGE
// ========================================

function uploadImage(file) {

  return new Promise((resolve, reject) => {

    const stream =
      cloudinary.uploader.upload_stream(

        {

          public_id:
            IMAGE_PREFIX + randomUUID(),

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

          // Validate Cloudinary Response

          if (
            typeof result?.secure_url !== 'string' ||

            !result.secure_url.startsWith('https://') ||

            typeof result?.public_id !== 'string' ||

            !result.public_id.startsWith(IMAGE_PREFIX)
          ) {

            return reject(

              new Error(
                'Invalid image upload response'
              )

            )

          }

          resolve(result)

        }

      )

    stream.once('error', reject)

    stream.end(file.buffer)

  })

}

// ========================================
// DELETE UNUSED CLOUDINARY IMAGE
// ========================================

async function cleanupWorkoutImage(publicId) {

  if (!publicId) return true

  // Only Delete Workout Images

  if (
    typeof publicId !== 'string' ||
    !publicId.startsWith(IMAGE_PREFIX)
  ) {

    console.warn(
      'Unexpected workout image public ID'
    )

    return false

  }

  try {

    // Check If Image Is Still Referenced

    const referenced = await Workout.exists({

      imagePublicId: publicId

    })

    if (referenced) return true

    // Delete Unused Image

    const result =
      await cloudinary.uploader.destroy(

        publicId,

        {

          resource_type: 'image',

          invalidate: true

        }

      )

    const cleanupSuccess =

      ['ok', 'not found'].includes(
        result.result
      )

    if (!cleanupSuccess) {

      console.error(
        'Workout image cleanup incomplete'
      )

    }

    return cleanupSuccess

  } catch (error) {

    console.error(

      'Workout image cleanup failed:',

      error.name

    )

    return false

  }

}

// ========================================
// RESET WORKOUT APPROVAL
// ========================================

function resetWorkoutApproval(workout) {

  // Remove Workout From Publication

  workout.status = 'Draft'

  // Reset Approval Status

  workout.approvalStatus = 'Draft'

  // Reset Submission Information

  workout.submittedAt = null

  // Reset Administrator Review

  workout.reviewedBy = null

  workout.reviewedAt = null

  workout.reviewNotes = ''

  // Reset Age Suitability

  workout.ageSuitability = 'NotReviewed'

  // Reset Publication Information

  workout.publishedAt = null

  workout.publishedBy = null

  // Reset Custom Exercise Reviews

  for (const item of workout.exercises || []) {

    if (item.customExercise) {

      item.customExercise.reviewed = false

      item.customExercise.reviewedBy = null

      item.customExercise.reviewedAt = null

    }

  }

}

// ========================================
// SERIALIZE WORKOUT
// ========================================

function serializeWorkout(workout) {

  const data = workout.toObject()

  // Remove Internal Database Metadata

  delete data.imagePublicId

  delete data.__v

  return data

}

// ========================================
// ERROR HANDLING
// ========================================

function handleError(res, error) {

  // Expected Application Errors

  if (
    [400, 401, 403, 404, 409, 413, 415]
      .includes(error.status)
  ) {

    return res.status(error.status).json({

      success: false,

      message: error.message

    })

  }

  // Validation Errors

  if (
    error.name === 'ValidationError' ||
    error.name === 'CastError'
  ) {

    return res.status(400).json({

      success: false,

      message:
        'Invalid workout image information'

    })

  }

  // Concurrent Update Errors

  if (
    error.name === 'VersionError' ||
    error.name === 'DocumentNotFoundError' ||
    error.code === 11000
  ) {

    return res.status(409).json({

      success: false,

      message:
        'Workout changed. Refresh and try again.'

    })

  }

  // Unexpected Server Errors

  console.error(

    'Workout image update failed:',

    error.name,

    error.code || ''

  )

  return res.status(500).json({

    success: false,

    message:
      'Unable to update workout image'

  })

}

// ========================================
// UPDATE WORKOUT IMAGE
// ADMIN AND OWNER TRAINER
// ========================================

export async function updateWorkoutImage(req, res) {

  res.set(
    'Cache-Control',
    'private, no-store'
  )

  let uploadedImage = null

  let databaseWriteStarted = false

  try {

    // ========================================
    // VERIFY USER PERMISSIONS
    // ========================================

    requireRole(req)

    const { id } = req.params

    validateId(id)

    // ========================================
    // VALIDATE UPLOADED IMAGE
    // ========================================

    validateImage(req.file)

    // ========================================
    // VERIFY WORKOUT OWNERSHIP
    // ========================================

    const ownershipFilter =
      await getOwnershipFilter(req)

    // Load Complete Document So Model
    // Validation Middleware Can Execute

    const workout = await Workout.findOne({

      _id: id,

      ...ownershipFilter

    })

      .select('+imagePublicId')

      .exec()

    if (!workout) {

      throw createError(

        'Workout not found or access denied',

        404

      )

    }

    // ========================================
    // PREVENT TRAINER EDITS DURING REVIEW
    // ========================================

    if (
      req.user.role === 'trainer' &&
      workout.approvalStatus === 'Pending'
    ) {

      throw createError(

        'Withdraw the workout from review before changing its image',

        409

      )

    }

    // ========================================
    // STORE PREVIOUS IMAGE PUBLIC ID
    // ========================================

    const previousImageId =
      workout.imagePublicId

    // ========================================
    // UPLOAD NEW IMAGE TO CLOUDINARY
    // ========================================

    uploadedImage = await uploadImage(

      req.file

    )

    // ========================================
    // RECHECK TRAINER EMPLOYMENT
    // ========================================

    if (req.user.role === 'trainer') {

      await getAuthenticatedTrainer(req)

    }

    // ========================================
    // UPDATE WORKOUT IMAGE
    // ========================================

    workout.image =
      uploadedImage.secure_url

    workout.imagePublicId =
      uploadedImage.public_id

    workout.updatedBy =
      req.user._id

    // ========================================
    // RESET WORKOUT APPROVAL
    // ========================================

    resetWorkoutApproval(workout)

    // ========================================
    // SAVE WORKOUT
    // ========================================

    databaseWriteStarted = true

    // Executes Schema Validation And
    // Optimistic Concurrency Protection

    await workout.save()

    // ========================================
    // REMOVE PREVIOUS CLOUDINARY IMAGE
    // ========================================

    let cleanupSuccess = true

    if (
      previousImageId &&
      previousImageId !== uploadedImage.public_id
    ) {

      cleanupSuccess =
        await cleanupWorkoutImage(

          previousImageId

        )

    }

    // ========================================
    // RETURN UPDATED WORKOUT
    // ========================================

    return res.status(200).json({

      success: true,

      message:
        'Workout image updated. A new approval is required.',

      cleanupPending: !cleanupSuccess,

      workout: serializeWorkout(workout)

    })

  } catch (error) {

    // ========================================
    // CLEANUP CONFIRMED FAILED UPLOADS
    // ========================================

    if (
      uploadedImage &&
      (
        !databaseWriteStarted ||
        error.name === 'ValidationError' ||
        error.name === 'CastError' ||
        error.name === 'VersionError' ||
        error.name === 'DocumentNotFoundError' ||
        error.code === 11000
      )
    ) {

      await cleanupWorkoutImage(

        uploadedImage.public_id

      )

    }

    // Retain Uploaded Image If Database
    // Write Outcome Is Uncertain

    return handleError(res, error)

  }

}