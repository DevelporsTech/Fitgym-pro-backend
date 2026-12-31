import { publicFitnessPage, publicRead, withSources } from '../utils/publicFitness.js'
import { sendPublic } from '../utils/publicDelivery.js'
import { publishedResourceFilter as published, reviewFilter as reviewed } from '../services/fitnessService.js'
import mongoose from 'mongoose'

import Exercise from '../models/Exercise.js'
import Trainer from '../models/Trainer.js'

import cloudinary from '../config/cloudinary.js'

// ========================================
// EXERCISE CONFIGURATION
// ========================================

const categories = [
  'Chest',
  'Back',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Legs',
  'Core',
  'Cardio',
  'Full Body',
  'Mobility'
]

const difficulties = [
  'Beginner',
  'Intermediate',
  'Advanced'
]

const statuses = [
  'Draft',
  'Published',
  'Hidden'
]

const approvals = [
  'Draft',
  'Pending',
  'Approved',
  'Rejected'
]

const ages = [
  'YouthAppropriate',
  'AdultsOnly'
]

// ========================================
// ALLOWED EXERCISE CONTENT FIELDS
// ========================================

const fields = [
  'name',
  'category',
  'difficulty',
  'equipment',
  'description',
  'instructions',
  'safetyTips',
  'videoUrl'
]

// ========================================
// PUBLIC EXERCISE FIELDS
// ========================================

const publicFields =

  fields.join(' ') +

  ' image ageSuitability status approvalStatus'

// ========================================
// MANAGEMENT POPULATION
// ========================================

const population = [

  {
    path: 'createdBy',
    select: 'name role'
  },

  {
    path: 'trainerId',
    select: 'name specialization image'
  },

  {
    path: 'reviewedBy',
    select: 'name role'
  },

  {
    path: 'publishedBy',
    select: 'name role'
  }

]

// ========================================
// CLOUDINARY CONFIGURATION
// ========================================

const folder = 'fitgym-pro/exercises'

// ========================================
// CUSTOM REQUEST ERROR
// ========================================

class RequestError extends Error {

  constructor(message, status = 400) {

    super(message)

    this.status = status

  }

}

// ========================================
// VALIDATION HELPER
// ========================================

function check(condition, message, status) {

  if (!condition) {

    throw new RequestError(message, status)

  }

}

// ========================================
// CENTRALIZED CONTROLLER ERROR HANDLING
// ========================================

function handler(fn) {

  return async (req, res) => {

    res.set(
      'Cache-Control',
      'private, no-store'
    )

    try {

      return await fn(req, res)

    } catch (err) {

      let status = 500

      let message =
        'Unable to complete exercise request'

      // Controlled Request Errors

      if (err instanceof RequestError) {

        status = err.status

        message = err.message

      }

      // Duplicate Or Concurrent Changes

      else if (

        err.code === 11000 ||

        err.name === 'VersionError'

      ) {

        status = 409

        message =
          'Exercise conflict. Refresh and try again.'

      }

      // Mongoose Validation Errors

      else if (

        ['ValidationError', 'CastError']
          .includes(err.name)

      ) {

        status = 400

        message =
          'Invalid exercise information'

      }

      // Unexpected Server Errors

      else {

        console.error(

          'Exercise error',

          err.name,

          err.code || ''

        )

      }

      return res.status(status).json({

        success: false,

        message

      })

    }

  }

}

// ========================================
// VERIFY AUTHENTICATED ACCOUNT
// ========================================

function requireRole(req, ...roles) {

  const user = req.user

  check(

    user?._id &&

    user.isVerified === true &&

    user.isActive === true &&

    user.mustChangePassword !== true &&

    roles.includes(user.role),

    'Access denied',

    403

  )

}

// ========================================
// VALIDATE EXERCISE ID
// ========================================

function exerciseId(req) {

  const id = req.params.id

  check(

    typeof id === 'string' &&

    mongoose.isObjectIdOrHexString(id),

    'Invalid exercise ID'

  )

  return id

}

// ========================================
// GET EXERCISE OWNERSHIP FILTER
// ========================================

async function ownership(req) {

  requireRole(req, 'admin', 'trainer')

  // Administrators Can Manage All Exercises

  if (req.user.role === 'admin') {

    return {}

  }

  // Validate Trainer Session

  check(

    req.trainer?._id &&

    String(req.trainer.userId) ===
      String(req.user._id),

    'Invalid trainer session',

    403

  )

  // Verify Active Trainer Employment

  const trainer = await Trainer.findOne({

    _id: req.trainer._id,

    userId: req.user._id,

    employmentStatus: 'Active'

  }).select('_id')

  check(

    trainer,

    'Trainer profile missing or inactive',

    403

  )

  // Trainers Can Manage Their Own Exercises

  return {

    trainerId: trainer._id,

    createdBy: req.user._id,

    createdByRole: 'trainer'

  }

}

// ========================================
// GET MANAGEABLE EXERCISE
// ========================================

async function manageable(req) {

  const filter = {

    _id: exerciseId(req),

    ...await ownership(req)

  }

  const doc = await Exercise.findOne(filter)

    .select('+imagePublicId')

  check(

    doc,

    'Exercise not found or access denied',

    404

  )

  return doc

}

// ========================================
// SAFE EXERCISE RESPONSE
// ========================================

function reply(
  res,
  doc,
  message,
  code = 200,
  extra = {}
) {

  const exercise = doc.toObject()

  // Remove Private Cloudinary Information

  delete exercise.imagePublicId

  delete exercise.__v

  return res.status(code).json({

    success: true,

    message,

    exercise,

    ...extra

  })

}

// ========================================
// NORMALIZE EXERCISE CONTENT
// ========================================

function content(body = {}) {

  const data = {}

  for (const key of fields) {

    if (!Object.hasOwn(body, key)) {

      continue

    }

    let value = body[key]

    // Parse Multipart Exercise Instructions

    if (key === 'instructions') {

      if (typeof value === 'string') {

        try {

          value = JSON.parse(value)

        } catch {

          throw new RequestError(

            'Invalid instructions format'

          )

        }

      }

      check(

        Array.isArray(value) &&

        value.every(
          item => typeof item === 'string'
        ),

        'Instructions must be an array of text'

      )

      data[key] = value.map(
        item => item.trim()
      )

    } else {

      check(

        typeof value === 'string',

        'Invalid ' + key

      )

      data[key] = value.trim()

    }

  }

  return data

}

// ========================================
// VALIDATE EXERCISE CONTENT
// ========================================

function validate(data, complete = false) {

  // Exercise Name

  check(

    typeof data.name === 'string' &&

    data.name.trim().length >= 2 &&

    data.name.length <= 100,

    'Name must contain 2 to 100 characters'

  )

  // Exercise Category

  check(

    categories.includes(data.category),

    'Invalid category'

  )

  // Exercise Difficulty

  check(

    difficulties.includes(data.difficulty),

    'Invalid difficulty'

  )

  // Text Field Limits

  const limits = {

    equipment: 100,

    description: 2000,

    safetyTips: 1000,

    videoUrl: 2048

  }

  for (
    const [key, limit] of Object.entries(limits)
  ) {

    check(

      typeof data[key] === 'string' &&

      data[key].length <= limit,

      'Invalid ' + key

    )

  }

  // Exercise Instructions

  check(

    Array.isArray(data.instructions) &&

    data.instructions.length <= 20 &&

    data.instructions.every(item =>

      typeof item === 'string' &&

      item.trim() &&

      item.length <= 500

    ),

    'Provide up to 20 non-empty instructions of at most 500 characters each'

  )

  // Exercise Video URL

  if (data.videoUrl) {

    let url

    try {

      url = new URL(data.videoUrl)

    } catch {

      throw new RequestError(
        'Invalid video URL'
      )

    }

    check(

      url.protocol === 'https:' &&

      !url.username &&

      !url.password,

      'Video URL must use HTTPS without credentials'

    )

  }

  // Review And Publication Requirements

  if (complete) {

    check(

      data.description.trim() &&

      data.instructions.length &&

      data.safetyTips.trim(),

      'Description, instructions and safety tips are required for review'

    )

  }

}

// ========================================
// RESET EXERCISE APPROVAL
// ========================================

function reset(doc) {

  Object.assign(doc, {

    status: 'Draft',

    approvalStatus: 'Draft',

    ageSuitability: 'NotReviewed',

    submittedAt: null,

    reviewedBy: null,

    reviewedAt: null,

    reviewNotes: '',

    publishedBy: null,

    publishedAt: null

  })

}

// ========================================
// UPLOAD EXERCISE IMAGE
// ========================================

function upload(file) {

  // Validate Image Type

  check(

    [
      'image/jpeg',
      'image/png',
      'image/webp'
    ].includes(file.mimetype),

    'Only JPG, PNG and WEBP images are allowed',

    415

  )

  // Validate Image Size

  check(

    Buffer.isBuffer(file.buffer) &&

    file.buffer.length > 0 &&

    file.buffer.length <= 4 * 1024 * 1024,

    'Provide a non-empty image up to 4 MB',

    413

  )

  // Upload To Cloudinary

  return new Promise((resolve, reject) => {

    const stream =
      cloudinary.uploader.upload_stream(

        {

          folder,

          resource_type: 'image',

          overwrite: false,

          allowed_formats: [

            'jpg',

            'jpeg',

            'png',

            'webp'

          ]

        },

        (error, result) => {

          if (error) {

            return reject(error)

          }

          if (

            !result?.secure_url?.startsWith('https://') ||

            !result.public_id

          ) {

            return reject(

              new Error('Invalid image response')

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
// CLEANUP UNUSED CLOUDINARY IMAGE
// ========================================

async function cleanup(id) {

  if (!id) return true

  // Only Delete Exercise Images

  if (

    typeof id !== 'string' ||

    !id.startsWith(folder + '/')

  ) {

    return false

  }

  try {

    // Check Remaining Database References

    if (

      await Exercise.exists({

        imagePublicId: id

      })

    ) {

      return true

    }

    // Delete Unused Image

    const result =
      await cloudinary.uploader.destroy(

        id,

        {

          resource_type: 'image',

          invalidate: true

        }

      )

    return [

      'ok',

      'not found'

    ].includes(result.result)

  } catch {

    console.error(

      'Exercise image cleanup failed'

    )

    return false

  }

}

// ========================================
// SAVE EXERCISE WITH IMAGE MANAGEMENT
// ========================================

async function saveContent(doc, file) {

  const previous = doc.imagePublicId

  const image = file

    ? await upload(file)

    : null

  let started = false

  try {

    if (image) {

      doc.image = image.secure_url

      doc.imagePublicId = image.public_id

    }

    started = true

    await doc.save()

  } catch (err) {

    // Cleanup On Confirmed Database Failure

    if (

      image &&

      (

        !started ||

        err.code === 11000 ||

        [

          'ValidationError',

          'CastError',

          'VersionError'

        ].includes(err.name)

      )

    ) {

      await cleanup(image.public_id)

    }

    throw err

  }

  // Remove Previous Image After Successful Save

  if (

    !image ||

    !previous ||

    previous === image.public_id

  ) {

    return false

  }

  return !(await cleanup(previous))

}

// ========================================
// BUILD EXERCISE QUERY
// ========================================

function buildQuery(query, management) {

  const {

    page = '1',

    limit = '20',

    search = ''

  } = query

  const currentPage = Number(page)

  const pageLimit = Number(limit)

  // Validate Pagination

  check(

    typeof page === 'string' &&

    typeof limit === 'string' &&

    Number.isSafeInteger(currentPage) &&

    currentPage >= 1 &&

    currentPage <= 10000 &&

    Number.isSafeInteger(pageLimit) &&

    pageLimit >= 1 &&

    pageLimit <= 100,

    'Invalid pagination'

  )

  // Validate Search

  check(

    typeof search === 'string' &&

    search.length <= 100,

    'Invalid search'

  )

  const filter = {}

  // General Filters

  const options = {

    category: categories,

    difficulty: difficulties

  }

  // Management Filters

  if (management) {

    options.status = statuses

    options.approvalStatus = approvals

    options.ageSuitability = [

      'NotReviewed',

      ...ages

    ]

  }

  // Apply Valid Filters

  for (
    const [key, allowed] of Object.entries(options)
  ) {

    const value = query[key]

    if (
      value === undefined ||
      value === ''
    ) {

      continue

    }

    check(

      allowed.includes(value),

      'Invalid ' + key

    )

    filter[key] = value

  }

  // Search Exercise Name And Equipment

  if (search.trim()) {

    const escaped = search.trim().replace(

      /[.*+?^${}()|[\]\\]/g,

      '\\$&'

    )

    const pattern = {

      $regex: escaped,

      $options: 'i'

    }

    filter.$or = [

      {
        name: pattern
      },

      {
        equipment: pattern
      }

    ]

  }

  return {

    filter,

    currentPage,

    pageLimit

  }

}

// ========================================
// CENTRALIZED EXERCISE LIST CONTROLLER
// ========================================

function list(mode) {

  return handler(async (req, res) => {

    const basic =

      mode === 'public' ||

      mode === 'approved'

    let scope = {}

    // ====================================
    // PUBLIC EXERCISES
    // ====================================

    if (mode === 'public') {

      scope = published()

    }

    // ====================================
    // TRAINER'S OWN EXERCISES
    // ====================================

    else if (mode === 'mine') {

      requireRole(req, 'trainer')

      scope = await ownership(req)

    }

    // ====================================
    // APPROVED EXERCISES
    // ====================================

    else if (mode === 'approved') {

      const own = await ownership(req)

      scope = {

        ...reviewed(),

        status: {

          $in: [
            'Draft',
            'Published'
          ]

        },

        ageSuitability: {

          $in: ages

        }

      }

      // Trainers Can Access Their Own Approved
      // Exercises And Shared Public Exercises

      if (req.user.role === 'trainer') {

        scope.$or = [

          own,

          published()

        ]

      }

    }

    // ====================================
    // ADMIN EXERCISES
    // ====================================

    else {

      requireRole(req, 'admin')

      if (mode === 'pending') {

        scope.approvalStatus = 'Pending'

      }

    }

    // ====================================
    // APPLY QUERY FILTERS
    // ====================================

    const {

      filter,

      currentPage,

      pageLimit

    } = buildQuery(

      req.query,

      mode !== 'public'

    )

    // Keep Access Restrictions Separate
    // From User-Provided Search Filters

    const where = {

      $and: [

        scope,

        filter

      ]

    }

    if (mode === 'public') {
      const fields = req.query.view === 'summary'
        ? 'name category difficulty description equipment image videoUrl'
        : publicFields
      const query = Exercise.find(where).select(fields).sort({ name: 1, _id: 1 })
      return publicFitnessPage(req, res, query, currentPage, pageLimit, 'exercises', 'totalExercises')
    }
    const query = Exercise.find(where)

      .select(

        basic

          ? publicFields

          : '-imagePublicId -__v'

      )

      .sort(

        basic

          ? { name: 1, _id: 1 }

          : { createdAt: -1, _id: -1 }

      )

      .skip(

        (currentPage - 1) * pageLimit

      )

      .limit(pageLimit)

    // Populate Creator And Reviewer Names

    if (!basic) {

      query.populate(population)

    }

    const [exercises, totalExercises] =
      await Promise.all([

        query.lean(),

        Exercise.countDocuments(where)

      ])

    return res.status(200).json({

      success: true,

      exercises,

      totalExercises,

      currentPage,

      totalPages: Math.ceil(

        totalExercises / pageLimit

      )

    })

  })

}

// ========================================
// GET PUBLIC EXERCISES
// GET /api/exercises/public
// ========================================

export const getPublicExercises =
  list('public')

// ========================================
// GET ALL EXERCISES - ADMIN
// GET /api/exercises/admin
// ========================================

export const getExercises =
  list('admin')

// ========================================
// GET TRAINER'S OWN EXERCISES
// GET /api/exercises/me
// ========================================

export const getMyExercises =
  list('mine')

// ========================================
// GET PENDING EXERCISES
// GET /api/exercises/pending
// ========================================

export const getPendingExercises =
  list('pending')

// ========================================
// GET APPROVED EXERCISES
// GET /api/exercises/approved
// ========================================

export const getApprovedExercises =
  list('approved')

// ========================================
// GET SINGLE EXERCISE
// ========================================

export const getExercise = handler(

  async (req, res) => {

    const _id = exerciseId(req)

    let exercise

    // Admin Or Trainer Management Access

    if (

      req.user?.role === 'admin' ||

      req.user?.role === 'trainer'

    ) {

      exercise = await Exercise.findOne({

        _id,

        ...await ownership(req)

      })

        .select('-imagePublicId -__v')

        .populate(population)

        .lean()

    }

    // Public Exercise Access

    if (!exercise) {

      exercise = await publicRead(req, () => Exercise.findOne({ _id, ...published() })
        .select(publicFields).lean().exec())

    }

    check(

      exercise,

      'Exercise not found',

      404

    )

    if (!req.user) return sendPublic(req, res, { exercise: withSources(exercise) })
    return res.status(200).json({ success: true, exercise })

  }

)

// ========================================
// CREATE EXERCISE
// POST /api/exercises
// ========================================

export const addExercise = handler(

  async (req, res) => {

    const own = await ownership(req)

    // New Exercises Must Begin As Drafts

    check(

      req.body?.status === undefined ||

      req.body.status === 'Draft',

      'New exercises must be drafts'

    )

    const data = {

      difficulty: 'Beginner',

      equipment: 'None',

      description: '',

      instructions: [],

      safetyTips: '',

      videoUrl: '',

      ...content(req.body)

    }

    validate(data)

    // Create Exercise Document

    const doc = new Exercise({

      ...data,

      createdBy: req.user._id,

      createdByRole: req.user.role,

      trainerId: own.trainerId || null,

      updatedBy: req.user._id

    })

    // Initialize Approval Information

    reset(doc)

    // Save Exercise And Optional Image

    await saveContent(doc, req.file)

    return reply(

      res,

      doc,

      'Exercise created as a draft',

      201

    )

  }

)

// ========================================
// UPDATE EXERCISE
// PUT /api/exercises/:id
// ========================================

export const updateExercise = handler(

  async (req, res) => {

    const doc = await manageable(req)

    // Prevent Editing Pending Exercises

    check(

      doc.approvalStatus !== 'Pending',

      'Withdraw from review before editing',

      409

    )

    // Prevent Direct Publication Changes

    check(

      req.body?.status === undefined ||

      req.body.status === doc.status,

      'Use the publication endpoint to change status'

    )

    // Normalize Content Changes

    const changes = content(req.body)

    check(

      Object.keys(changes).length || req.file,

      'No valid changes provided'

    )

    // Validate Complete Updated Content

    validate({

      ...doc.toObject(),

      ...changes

    })

    // Detect Actual Content Changes

    const changed = Object.entries(changes)

      .some(([key, value]) =>

        key === 'instructions'

          ? JSON.stringify(doc.instructions) !==
            JSON.stringify(value)

          : doc[key] !== value

      )

    // Preserve Approval When Nothing Changed

    if (!changed && !req.file) {

      return reply(

        res,

        doc,

        'No changes detected'

      )

    }

    // Update Content

    Object.assign(doc, changes)

    // Changed Content Requires Another Review

    reset(doc)

    doc.updatedBy = req.user._id

    // Save Changes

    const cleanupPending =
      await saveContent(doc, req.file)

    return reply(

      res,

      doc,

      'Exercise updated. Submit for review again.',

      200,

      {
        cleanupPending
      }

    )

  }

)

// ========================================
// CENTRALIZED WORKFLOW UPDATE
// ========================================

function transition(adminOnly, change) {

  return handler(async (req, res) => {

    // Administrator-Only Actions

    if (adminOnly) {

      requireRole(req, 'admin')

    }

    // Check Exercise Ownership

    const doc = await manageable(req)

    // Apply Requested Workflow Change

    const message = change(doc, req)

    doc.updatedBy = req.user._id

    await doc.save()

    return reply(

      res,

      doc,

      message

    )

  })

}

// ========================================
// SUBMIT EXERCISE FOR ADMIN APPROVAL
// PATCH /api/exercises/:id/submit
// ========================================

export const submitExerciseForApproval =
  transition(false, doc => {

    check(

      ['Draft', 'Rejected'].includes(

        doc.approvalStatus

      ),

      'Only drafts or rejected exercises can be submitted',

      409

    )

    // Validate Review Requirements

    validate(doc, true)

    // Clear Previous Review

    reset(doc)

    // Submit For Review

    doc.approvalStatus = 'Pending'

    doc.submittedAt = new Date()

    return 'Exercise submitted for review'

  })

// ========================================
// WITHDRAW EXERCISE FROM APPROVAL
// PATCH /api/exercises/:id/withdraw
// ========================================

export const withdrawExerciseApproval =
  transition(false, doc => {

    check(

      doc.approvalStatus === 'Pending',

      'Exercise is not pending review',

      409

    )

    reset(doc)

    return 'Review request withdrawn'

  })

// ========================================
// ADMIN REVIEW EXERCISE
// PATCH /api/exercises/:id/review
// ========================================

export const reviewExercise =
  transition(true, (doc, req) => {

    const {

      decision,

      reviewNotes = '',

      ageSuitability

    } = req.body || {}

    // Exercise Must Be Pending

    check(

      doc.approvalStatus === 'Pending',

      'Exercise is not pending review',

      409

    )

    // Validate Review Decision

    check(

      ['Approved', 'Rejected'].includes(decision),

      'Invalid review decision'

    )

    // Validate Review Notes

    check(

      typeof reviewNotes === 'string' &&

      reviewNotes.trim().length <= 1000,

      'Invalid review notes'

    )

    // ====================================
    // APPROVE EXERCISE
    // ====================================

    if (decision === 'Approved') {

      validate(doc, true)

      check(

        ages.includes(ageSuitability),

        'Select a reviewed age suitability'

      )

      doc.ageSuitability = ageSuitability

    }

    // ====================================
    // REJECT EXERCISE
    // ====================================

    else {

      check(

        reviewNotes.trim(),

        'Rejection reason is required'

      )

      doc.ageSuitability = 'NotReviewed'

    }

    // Save Review Information

    doc.approvalStatus = decision

    doc.reviewedBy = req.user._id

    doc.reviewedAt = new Date()

    doc.reviewNotes = reviewNotes.trim()

    // Publication Remains Separate

    doc.status = 'Draft'

    doc.publishedAt = null

    doc.publishedBy = null

    return decision === 'Approved'

      ? 'Exercise approved'

      : 'Exercise rejected'

  })

// ========================================
// UPDATE EXERCISE PUBLICATION STATUS
// PATCH /api/exercises/:id/status
// ========================================

export const updateExerciseStatus =
  transition(true, (doc, req) => {

    const status = req.body?.status

    // Validate Publication Status

    check(

      statuses.includes(status),

      'Invalid publication status'

    )

    // Prevent Visibility Changes During Review

    check(

      doc.approvalStatus !== 'Pending',

      'Withdraw from review before changing visibility',

      409

    )

    // ====================================
    // PUBLISH EXERCISE
    // ====================================

    if (status === 'Published') {

      // Approval Required

      check(

        doc.approvalStatus === 'Approved',

        'Approval required',

        409

      )

      // Reviewer Information Required

      check(

        doc.reviewedBy && doc.reviewedAt,

        'Review information is incomplete',

        409

      )

      // General Public Age Suitability

      check(

        doc.ageSuitability === 'YouthAppropriate',

        'Exercise is not approved for the general public',

        403

      )

      // Complete Exercise Validation

      validate(doc, true)

      // Preserve Existing Publication Date

      if (doc.status !== 'Published') {

        doc.publishedBy = req.user._id

        doc.publishedAt = new Date()

      }

    }

    // ====================================
    // HIDE OR RESTORE DRAFT
    // ====================================

    else {

      doc.publishedBy = null

      doc.publishedAt = null

    }

    doc.status = status

    const messages = {

      Published: 'Exercise published',

      Hidden: 'Exercise hidden',

      Draft: 'Draft restored'

    }

    return messages[status]

  })

// ========================================
// SOFT DELETE EXERCISE
// DELETE /api/exercises/:id
// ========================================

export const deleteExercise =
  transition(false, doc => {

    // Cancel Pending Review When Removing

    if (doc.approvalStatus === 'Pending') {

      reset(doc)

    }

    // Preserve Database Record

    doc.status = 'Hidden'

    doc.publishedAt = null

    doc.publishedBy = null

    return 'Exercise hidden'

  })
export const requestExerciseReview = transition(false, doc => {
  check(doc.approvalStatus === 'Approved', 'Only approved exercises can be re-reviewed', 409)
  validate(doc, true)
  reset(doc)
  doc.approvalStatus = 'Pending'
  doc.submittedAt = new Date()
  return 'Exercise submitted for re-review'
})
