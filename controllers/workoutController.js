import { publicRead, withSources } from '../utils/publicFitness.js'
import { sendPublic } from '../utils/publicDelivery.js'
import {
  ageSuitabilities, isAvailableWorkout, isCompleteCustom, nonempty,
  publishedResourceFilter, reviewedExerciseFilter, withSupervision
} from '../services/fitnessService.js'
import mongoose from 'mongoose'

import Workout from '../models/Workout.js'
import Exercise from '../models/Exercise.js'
import Trainer from '../models/Trainer.js'

// ========================================
// CONFIGURATION
// ========================================

const categories = [
  'Chest',
  'Back',
  'Shoulders',
  'Arms',
  'Legs',
  'Core',
  'Full Body',
  'Cardio',
  'Mobility',
  'Recovery'
]

const exerciseCategories = [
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

const approvalStatuses = [
  'Draft',
  'Pending',
  'Approved',
  'Rejected'
]

const defaults = {
  name: '',
  description: '',
  category: '',
  difficulty: 'Beginner',
  equipment: 'No equipment required',
  exercises: [],
  warmUp: '',
  coolDown: '',
  safetyTips: '',
  requiresSupervision: true
}

const editableFields = Object.keys(defaults)

const exerciseFields =
  'name category difficulty equipment description image instructions safetyTips videoUrl status approvalStatus ageSuitability updatedAt'

const publicFields =
  'name description category difficulty image equipment warmUp coolDown safetyTips requiresSupervision ' +
  'status approvalStatus ageSuitability reviewedBy reviewedAt exercises.exercise exercises.order ' +
  'exercises.instructions exercises.restGuidance exercises.notes ' +
  'exercises.customExercise.name exercises.customExercise.category exercises.customExercise.difficulty ' +
  'exercises.customExercise.equipment exercises.customExercise.description exercises.customExercise.instructions ' +
  'exercises.customExercise.safetyTips exercises.customExercise.reviewed exercises.customExercise.reviewedBy ' +
  'exercises.customExercise.reviewedAt'

// ========================================
// ERROR HANDLING
// ========================================

function createError(message, status = 400) {

  return Object.assign(
    new Error(message),
    { status }
  )

}

function handleError(res, error) {

  if (error.code === 11000) {

    return res.status(409).json({
      success: false,
      message: 'A workout with this name already exists'
    })

  }

  if (error.name === 'VersionError') {

    return res.status(409).json({
      success: false,
      message: 'Workout changed. Refresh and try again.'
    })

  }

  if (
    error.name === 'ValidationError' ||
    error.name === 'CastError'
  ) {

    return res.status(400).json({
      success: false,
      message: 'Invalid workout information'
    })

  }

  if (
    [400, 401, 403, 404, 409].includes(
      error.status
    )
  ) {

    return res.status(error.status).json({
      success: false,
      message: error.message
    })

  }

  console.error(
    'Workout Controller Error:',
    error.name,
    error.code || ''
  )

  return res.status(500).json({
    success: false,
    message: 'Unable to process workout request'
  })

}

// ========================================
// AUTHENTICATION HELPERS
// ========================================

function requireRole(req, roles) {

  if (
    !req.user ||
    req.user.isVerified !== true ||
    req.user.isActive !== true ||
    req.user.mustChangePassword === true ||
    !roles.includes(req.user.role)
  ) {

    throw createError('Access denied', 403)

  }

}

async function getAuthenticatedTrainer(req) {

  requireRole(req, ['trainer'])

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
// VALIDATE OBJECT ID
// ========================================

function validateId(id) {

  if (!mongoose.isObjectIdOrHexString(id)) {

    throw createError('Invalid MongoDB ID')

  }

}

// ========================================
// GET OWNERSHIP FILTER
// ========================================

async function getOwnershipFilter(req) {

  requireRole(req, ['admin', 'trainer'])

  if (req.user.role === 'admin') {

    return {}

  }

  const trainer =
    await getAuthenticatedTrainer(req)

  return {
    trainerId: trainer._id,
    createdBy: req.user._id,
    createdByRole: 'trainer'
  }

}

// ========================================
// GET MANAGEABLE WORKOUT
// ========================================

async function getManageableWorkout(req) {

  validateId(req.params.id)

  const ownershipFilter =
    await getOwnershipFilter(req)

  const workout = await Workout.findOne({
    _id: req.params.id,
    ...ownershipFilter
  })

  if (!workout) {

    throw createError(
      'Workout not found or access denied',
      404
    )

  }

  return workout

}

// ========================================
// TEXT VALIDATION
// ========================================

function cleanText(value, field, max, min = 0) {

  if (
    typeof value !== 'string' ||
    value.trim().length < min ||
    value.length > max
  ) {

    throw createError(`Invalid ${field}`)

  }

  return value.trim()

}

// ========================================
// PICK ALLOWED EDITABLE FIELDS
// ========================================

function pickEditable(body = {}) {

  return Object.fromEntries(

    editableFields

      .filter(key => Object.hasOwn(body, key))

      .map(key => [key, body[key]])

  )

}

// ========================================
// NORMALIZE CUSTOM EXERCISE
// ========================================

function normalizeCustom(custom) {

  if (
    !custom ||
    typeof custom !== 'object' ||
    Array.isArray(custom)
  ) {

    throw createError('Invalid custom exercise')

  }

  if (!exerciseCategories.includes(custom.category)) {

    throw createError(
      'Invalid custom exercise category'
    )

  }

  const difficulty =
    custom.difficulty ?? 'Beginner'

  if (!difficulties.includes(difficulty)) {

    throw createError(
      'Invalid custom exercise difficulty'
    )

  }

  const instructions =
    custom.instructions ?? []

  if (
    !Array.isArray(instructions) ||
    instructions.length > 20
  ) {

    throw createError(
      'Maximum 20 exercise instructions allowed'
    )

  }

  return {

    name: cleanText(
      custom.name,
      'custom exercise name',
      100,
      2
    ),

    category: custom.category,

    difficulty,

    equipment: cleanText(
      custom.equipment ?? 'None',
      'exercise equipment',
      100
    ),

    description: cleanText(
      custom.description ?? '',
      'exercise description',
      2000
    ),

    instructions: instructions.map(line =>

      cleanText(
        line,
        'exercise instruction',
        500,
        1
      )

    ),

    safetyTips: cleanText(
      custom.safetyTips ?? '',
      'exercise safety tips',
      1000
    ),

    // Never trust client-supplied review fields

    reviewed: false,

    reviewedBy: null,

    reviewedAt: null

  }

}

// ========================================
// VALIDATE WORKOUT DATA
// ========================================

async function validateWorkout(data, req) {

  data.name = cleanText(
    data.name,
    'workout name',
    100,
    2
  )

  if (!categories.includes(data.category)) {

    throw createError('Invalid workout category')

  }

  if (!difficulties.includes(data.difficulty)) {

    throw createError('Invalid workout difficulty')

  }

  const textLimits = {
    description: 2000,
    equipment: 300,
    warmUp: 1000,
    coolDown: 1000,
    safetyTips: 1500
  }

  for (const [field, max] of Object.entries(textLimits)) {

    data[field] = cleanText(
      data[field],
      field,
      max
    )

  }

  if (typeof data.requiresSupervision !== 'boolean') {

    throw createError('Invalid supervision setting')

  }

  if (data.difficulty === 'Advanced') {

    data.requiresSupervision = true

  }

  // Support JSON exercise arrays

  if (typeof data.exercises === 'string') {

    try {

      data.exercises = JSON.parse(data.exercises)

    } catch {

      throw createError('Invalid exercises format')

    }

  }

  if (
    !Array.isArray(data.exercises) ||
    data.exercises.length < 1 ||
    data.exercises.length > 30
  ) {

    throw createError(
      'Select between 1 and 30 exercises'
    )

  }

  const ids = new Set()

  const customNames = new Set()

  data.exercises = data.exercises.map((item, index) => {

    if (
      !item ||
      typeof item !== 'object' ||
      Array.isArray(item)
    ) {

      throw createError('Invalid workout exercise')

    }

    const hasReference =
      item.exercise != null &&
      item.exercise !== ''

    const hasCustom =
      item.customExercise != null

    if (hasReference === hasCustom) {

      throw createError(
        'Select exactly one exercise source'
      )

    }

    const common = {

      order: index + 1,

      instructions: cleanText(
        item.instructions ?? '',
        'workout instructions',
        1000
      ),

      restGuidance: cleanText(
        item.restGuidance ??
          'Rest as needed and stop if uncomfortable.',
        'rest guidance',
        300
      ),

      notes: cleanText(
        item.notes ?? '',
        'exercise notes',
        500
      )

    }

    // Custom exercise

    if (hasCustom) {

      const custom =
        normalizeCustom(item.customExercise)

      const key = custom.name.toLowerCase()

      if (customNames.has(key)) {

        throw createError(
          'Duplicate custom exercises are not allowed'
        )

      }

      customNames.add(key)

      if (custom.difficulty === 'Advanced') {

        data.requiresSupervision = true

      }

      return {
        ...common,
        exercise: null,
        customExercise: custom
      }

    }

    // Existing library exercise

    const reference =
      item.exercise?._id || item.exercise

    validateId(reference)

    const id = String(reference).toLowerCase()

    if (ids.has(id)) {

      throw createError(
        'Duplicate library exercises are not allowed'
      )

    }

    ids.add(id)

    return {
      ...common,
      exercise: id,
      customExercise: null
    }

  })

  // ========================================
  // VERIFY LIBRARY EXERCISE ACCESS
  // ========================================

  if (ids.size) {

    const filter = {

      _id: {
        $in: [...ids]
      }

    }

    if (req.user.role === 'trainer') {

      const trainer =
        await getAuthenticatedTrainer(req)

      filter.$or = [

        {
          trainerId: trainer._id,
          createdBy: req.user._id,
          createdByRole: 'trainer'
        },

        publishedResourceFilter()

      ]

    }

    const exercises = await Exercise.find(filter)

      .select('_id difficulty')

      .lean()

    if (exercises.length !== ids.size) {

      throw createError(
        'One or more exercises are unavailable',
        404
      )

    }

    if (
      exercises.some(
        exercise =>
          exercise.difficulty === 'Advanced'
      )
    ) {

      data.requiresSupervision = true

    }

  }

  return data

}

// ========================================
// VALIDATE WORKOUT REVIEW REQUIREMENTS
// ========================================

function validateReviewRequirements(workout) {

  if (
    !nonempty(workout.description) ||
    !nonempty(workout.warmUp) ||
    !nonempty(workout.coolDown) ||
    !nonempty(workout.safetyTips)
  ) {

    throw createError(
      'Complete the description, warm-up, cool-down and safety guidance'
    )

  }

  if (
    !Array.isArray(workout.exercises) ||
    !workout.exercises.length
  ) {

    throw createError(
      'Workout must contain exercises'
    )

  }

  for (const item of workout.exercises) {

    if (
      item.customExercise &&
      !isCompleteCustom(item.customExercise)
    ) {

      throw createError(
        'Custom exercises require description, instructions and safety guidance'
      )

    }

  }

}

// ========================================
// VALIDATE REFERENCED EXERCISES
// ========================================

async function validateLibraryExercises(
  workout,
  ageSuitability,
  publicOnly = false
) {

  const ids = workout.exercises

    .filter(item => item.exercise)

    .map(item =>
      String(item.exercise._id || item.exercise)
    )

  if (!ids.length) return

  const exercises = await Exercise.find({
    ...reviewedExerciseFilter(),
    _id: { $in: ids }

  }).select(
    '_id status approvalStatus ageSuitability difficulty updatedAt'
  ).lean()

  if (exercises.length !== new Set(ids).size) {

    throw createError(
      'One or more library exercises are unavailable',
      409
    )

  }

  for (const exercise of exercises) {

    if (
      exercise.approvalStatus !== 'Approved' ||
      !['Draft', 'Published'].includes(exercise.status) ||
      !ageSuitabilities.includes(exercise.ageSuitability)
    ) {

      throw createError(
        'All library exercises must be approved and available',
        409
      )

    }

    if (
      ageSuitability === 'YouthAppropriate' &&
      exercise.ageSuitability !== 'YouthAppropriate'
    ) {

      throw createError(
        'A referenced exercise is not approved for this audience',
        409
      )

    }

    if (
      publicOnly &&
      (
        exercise.status !== 'Published' ||
        exercise.ageSuitability !== 'YouthAppropriate'
      )
    ) {

      throw createError(
        'Public workouts require published, general-audience exercises',
        409
      )

    }

    if (
      workout.approvalStatus === 'Approved' &&
      workout.reviewedAt &&
      new Date(exercise.updatedAt) >
        new Date(workout.reviewedAt)
    ) {

      throw createError(
        'A referenced exercise has changed. Review the workout again.',
        409
      )

    }

    if (exercise.difficulty === 'Advanced') {

      workout.requiresSupervision = true

    }

  }

}

// ========================================
// RESET APPROVAL
// ========================================

function resetApproval(workout) {

  workout.status = 'Draft'

  workout.approvalStatus = 'Draft'

  workout.submittedAt = null

  workout.reviewedBy = null

  workout.reviewedAt = null

  workout.reviewNotes = ''

  workout.ageSuitability = 'NotReviewed'

  workout.publishedBy = null

  workout.publishedAt = null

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

function serializeWorkout(
  workout,
  publicOnly = false
) {

  const data = workout.toObject

    ? workout.toObject()

    : { ...workout }

  delete data.imagePublicId

  delete data.__v

  if (publicOnly) {

    delete data.createdBy

    delete data.createdByRole

    delete data.trainerId

    delete data.updatedBy

    delete data.reviewedBy

    delete data.reviewedAt

    delete data.reviewNotes

    delete data.submittedAt

    delete data.publishedBy

    delete data.publishedAt

    data.exercises = (data.exercises || []).map(item => {

      const result = { ...item }

      if (result.customExercise) {

        result.customExercise = {
          ...result.customExercise
        }

        delete result.customExercise.reviewedBy

        delete result.customExercise.reviewedAt

      }

      if (result.exercise) {

        result.exercise = {
          ...result.exercise
        }

        delete result.exercise.updatedAt

      }

      return result

    })

  }

  return withSupervision(data)

}

// ========================================
// POPULATE EXERCISES
// ========================================

async function populateExercises(workout, match = {}, preview = false) {

  return Workout.populate(workout, {

    path: 'exercises.exercise',

    select: preview ? 'status approvalStatus ageSuitability difficulty updatedAt' : exerciseFields,
    options: { lean: true },
    match

  })

}

// ========================================
// SEARCH AND PAGINATION
// ========================================

function getFilters(
  query,
  mode = 'public',
  maxLimit = 100,
  defaultLimit = 20
) {

  const {

    search = '',

    category = '',

    difficulty = '',

    status = '',

    approvalStatus = '',

    page = '1',

    limit = String(defaultLimit)

  } = query

  if (
    typeof page !== 'string' ||
    typeof limit !== 'string'
  ) {

    throw createError('Invalid pagination')

  }

  const currentPage = Number(page)

  const pageLimit = Number(limit)

  if (
    !Number.isSafeInteger(currentPage) ||
    currentPage < 1 ||
    currentPage > 100000 ||
    !Number.isSafeInteger(pageLimit) ||
    pageLimit < 1 ||
    pageLimit > maxLimit
  ) {

    throw createError('Invalid pagination')

  }

  if (
    typeof search !== 'string' ||
    search.length > 100 ||
    typeof category !== 'string' ||
    typeof difficulty !== 'string'
  ) {

    throw createError('Invalid workout filters')

  }

  const filter = mode === 'public'

    ? publishedResourceFilter()

    : {}

  if (category && category !== 'All') {

    if (!categories.includes(category)) {

      throw createError('Invalid workout category')

    }

    filter.category = category

  }

  if (difficulty && difficulty !== 'All') {

    if (!difficulties.includes(difficulty)) {

      throw createError('Invalid workout difficulty')

    }

    filter.difficulty = difficulty

  }

  if (mode !== 'public') {

    if (status && status !== 'All') {

      if (!statuses.includes(status)) {

        throw createError('Invalid workout status')

      }

      filter.status = status

    }

    if (approvalStatus && approvalStatus !== 'All') {

      if (!approvalStatuses.includes(approvalStatus)) {

        throw createError('Invalid approval status')

      }

      filter.approvalStatus = approvalStatus

    }

  }

  if (search.trim()) {

    const escaped = search

      .trim()

      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

    const regex = new RegExp(escaped, 'i')

    filter.$or = [
      { name: regex },
      { description: regex }
    ]

  }

  return {
    filter,
    currentPage,
    pageLimit
  }

}

// ========================================
// SHARED AVAILABLE WORKOUT LIST
// ========================================

async function listAvailable(res, options, flags) {
  return res.json(await loadAvailable(options, flags))
}

async function loadAvailable(
  options,
  {
    publicOnly = true,
    previews = false
  } = {}
) {

  const {
    filter,
    currentPage,
    pageLimit
  } = options

  const cursor = Workout.find(filter)

    .select(publicFields)

    .sort({
      createdAt: -1,
      _id: -1
    })

    .lean()

    .cursor()

  const offset =
    (currentPage - 1) * pageLimit

  let totalWorkouts = 0

  const workouts = []

  try {

    await cursor.eachAsync(async batch => {

      const records = await populateExercises(

        batch,

        publicOnly ? publishedResourceFilter() : reviewedExerciseFilter(), previews

      )

      for (const workout of records) {

        if (!isAvailableWorkout(workout, publicOnly)) {

          continue

        }

        if (
          totalWorkouts >= offset &&
          workouts.length < pageLimit
        ) {

          const availableWorkout = previews ? withSupervision(workout) : serializeWorkout(workout, true)

          if (previews) {

            workouts.push({

              _id: availableWorkout._id,

              name: availableWorkout.name,

              description: availableWorkout.description,

              category: availableWorkout.category,

              difficulty: availableWorkout.difficulty,

              image: availableWorkout.image,

              equipment: availableWorkout.equipment,

              requiresSupervision:
                availableWorkout.requiresSupervision,

              exerciseCount:
                availableWorkout.exercises.length

            })

          } else {

            workouts.push(availableWorkout)

          }

        }

        totalWorkouts += 1

      }

    }, {

      batchSize: 50

    })

  } finally {

    await cursor.close()

  }

  return { success: true, totalWorkouts, currentPage, totalPages: Math.ceil(totalWorkouts / pageLimit), workouts }

}

// ========================================
// PUBLIC WORKOUT PREVIEWS
// ========================================

export async function getPublicWorkoutPreviews(
  req,
  res
) {

  try {

    const options = getFilters(
      req.query,
      'public',
      12,
      12
    )

    const result = await publicRead(req, () => loadAvailable(options, { previews: true }))
    return sendPublic(req, res, { ...result, workouts: result.workouts.map(withSources) })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET MEMBER WORKOUTS
// ========================================

export async function getPublicWorkouts(req, res) {

  try {

    res.set('Cache-Control', 'private, no-store')

    const options = getFilters(
      req.query,
      'public'
    )

    return await listAvailable(
      res,
      options
    )

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// FIND PUBLISHED WORKOUT
// ========================================

async function findPublishedWorkout(id) {

  validateId(id)

  const workout = await Workout.findOne({

    _id: id,
    ...publishedResourceFilter()

  })

    .select(publicFields)

    .populate({

      path: 'exercises.exercise',

      select: exerciseFields,

      match: publishedResourceFilter()

    })

    .lean()

  if (!isAvailableWorkout(workout)) {

    throw createError(
      'Workout is currently unavailable',
      404
    )

  }

  return serializeWorkout(workout, true)

}

// ========================================
// GET PUBLIC WORKOUT DETAIL
// ========================================

export async function getPublicWorkoutDetail(
  req,
  res
) {

  try {

    const workout = await publicRead(req, () => findPublishedWorkout(req.params.id))
    const exercises = workout.exercises.map(item => item.exercise
      ? { ...item, exercise: withSources(item.exercise) } : item)
    return sendPublic(req, res, { workout: { ...withSources(workout), exercises } })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// SHARED MANAGEMENT LIST
// ========================================

async function listManaged(
  req,
  res,
  ownershipFilter = {},
  additionalFilter = {}
) {

  const options = getFilters(
    req.query,
    'management'
  )

  const filter = {

    ...options.filter,

    ...ownershipFilter,

    ...additionalFilter

  }

  const query = Workout.find(filter)

    .select('-imagePublicId -__v')

    .sort({
      createdAt: -1,
      _id: -1
    })

    .skip(
      (options.currentPage - 1) *
      options.pageLimit
    )

    .limit(options.pageLimit)

    .lean()

  const [workouts, totalWorkouts] =
    await Promise.all([

      query,

      Workout.countDocuments(filter)

    ])

  // Trainers cannot populate private exercises
  // belonging to another trainer.

  let exerciseFilter = {}

  if (req.user.role === 'trainer') {

    exerciseFilter = {

      $or: [

        {
          trainerId: req.trainer._id,
          createdBy: req.user._id,
          createdByRole: 'trainer'
        },

        publishedResourceFilter()

      ]

    }

  }

  const populated = await populateExercises(
    workouts,
    exerciseFilter
  )

  return res.status(200).json({

    success: true,

    totalWorkouts,

    currentPage: options.currentPage,

    totalPages: Math.ceil(
      totalWorkouts / options.pageLimit
    ),

    workouts: populated.map(
      workout => serializeWorkout(workout)
    )

  })

}

// ========================================
// GET ALL WORKOUTS - ADMIN
// ========================================

export async function getWorkouts(req, res) {

  try {

    requireRole(req, ['admin'])

    res.set('Cache-Control', 'private, no-store')

    return await listManaged(req, res)

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET TRAINER'S OWN WORKOUTS
// ========================================

export async function getMyWorkouts(req, res) {

  try {

    requireRole(req, ['trainer'])

    res.set('Cache-Control', 'private, no-store')

    const ownershipFilter =
      await getOwnershipFilter(req)

    return await listManaged(
      req,
      res,
      ownershipFilter
    )

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET PENDING WORKOUTS - ADMIN
// ========================================

export async function getPendingWorkouts(req, res) {

  try {

    requireRole(req, ['admin'])

    res.set('Cache-Control', 'private, no-store')

    return await listManaged(

      req,

      res,

      {},

      {
        approvalStatus: 'Pending'
      }

    )

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET SINGLE WORKOUT
// ========================================

export async function getWorkout(req, res) {

  try {

    res.set('Cache-Control', 'private, no-store')

    validateId(req.params.id)

    const authenticated =

      req.user?.isVerified === true &&

      req.user?.isActive === true &&

      req.user?.mustChangePassword !== true

    const isAdmin =

      authenticated &&

      req.user.role === 'admin'

    const isTrainer =

      authenticated &&

      req.user.role === 'trainer'

    let workout

    if (isAdmin) {

      workout = await Workout.findById(
        req.params.id
      )

        .populate(
          'exercises.exercise',
          exerciseFields
        )

        .lean()

    } else if (isTrainer) {

      const ownershipFilter =
        await getOwnershipFilter(req)

      workout = await Workout.findOne({

        _id: req.params.id,

        ...ownershipFilter

      }).lean()

      if (workout) {

        workout = await populateExercises(

          workout,

          {

            $or: [

              {
                trainerId: req.trainer._id,
                createdBy: req.user._id,
                createdByRole: 'trainer'
              },

              publishedResourceFilter()

            ]

          }

        )

      } else {

        workout = await findPublishedWorkout(
          req.params.id
        )

      }

    } else {

      workout = await findPublishedWorkout(
        req.params.id
      )

    }

    if (!workout) {

      throw createError('Workout not found', 404)

    }

    return res.status(200).json({

      success: true,

      workout: serializeWorkout(workout)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// CREATE WORKOUT
// ADMIN AND TRAINER
// ========================================

export async function addWorkout(req, res) {

  try {

    requireRole(req, ['admin', 'trainer'])

    const trainer =

      req.user.role === 'trainer'

        ? await getAuthenticatedTrainer(req)

        : null

    if (
      req.body?.status !== undefined &&
      req.body.status !== 'Draft'
    ) {

      throw createError(
        'New workouts must be created as drafts'
      )

    }

    const data = await validateWorkout({

      ...defaults,

      ...pickEditable(req.body || {})

    }, req)

    const workout = await Workout.create({

      ...data,

      status: 'Draft',

      approvalStatus: 'Draft',

      ageSuitability: 'NotReviewed',

      createdBy: req.user._id,

      createdByRole: req.user.role,

      trainerId: trainer?._id || null,

      updatedBy: req.user._id

    })

    return res.status(201).json({

      success: true,

      message: 'Workout created successfully',

      workout: serializeWorkout(workout)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// UPDATE WORKOUT
// ADMIN AND OWNER TRAINER
// ========================================

export async function updateWorkout(req, res) {

  try {

    const workout =
      await getManageableWorkout(req)

    if (
      req.user.role === 'trainer' &&
      workout.approvalStatus === 'Pending'
    ) {

      throw createError(
        'Withdraw the workout from review before editing',
        409
      )

    }

    if (
      req.body?.status !== undefined &&
      req.body.status !== workout.status
    ) {

      throw createError(
        'Use the publication endpoint to change status'
      )

    }

    const updates =
      pickEditable(req.body || {})

    if (!Object.keys(updates).length) {

      throw createError(
        'No valid workout fields provided'
      )

    }

    const data = await validateWorkout({

      ...defaults,

      ...pickEditable(workout.toObject()),

      ...updates

    }, req)

    workout.set(data)

    resetApproval(workout)

    workout.updatedBy = req.user._id

    await workout.save()

    return res.status(200).json({

      success: true,

      message:
        'Workout updated. A new approval is required.',

      workout: serializeWorkout(workout)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// SUBMIT WORKOUT FOR APPROVAL
// ========================================

export async function submitWorkoutForApproval(
  req,
  res
) {

  try {

    const workout =
      await getManageableWorkout(req)

    if (
      !['Draft', 'Rejected'].includes(
        workout.approvalStatus
      )
    ) {

      throw createError(
        'Only draft or rejected workouts can be submitted',
        409
      )

    }

    validateReviewRequirements(workout)

    await validateLibraryExercises(
      workout,
      'NotReviewed'
    )

    resetApproval(workout)

    workout.approvalStatus = 'Pending'

    workout.submittedAt = new Date()

    workout.updatedBy = req.user._id

    await workout.save()

    return res.status(200).json({

      success: true,

      message: 'Workout submitted for admin approval',

      workout: serializeWorkout(workout)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// WITHDRAW WORKOUT APPROVAL
// ========================================

export async function withdrawWorkoutApproval(
  req,
  res
) {

  try {

    const workout =
      await getManageableWorkout(req)

    if (workout.approvalStatus !== 'Pending') {

      throw createError(
        'Workout is not pending approval',
        409
      )

    }

    resetApproval(workout)

    workout.updatedBy = req.user._id

    await workout.save()

    return res.status(200).json({

      success: true,

      message: 'Workout withdrawn from review',

      workout: serializeWorkout(workout)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// APPROVE OR REJECT WORKOUT
// ADMIN ONLY
// ========================================

export async function reviewWorkout(req, res) {

  try {

    requireRole(req, ['admin'])

    const workout =
      await getManageableWorkout(req)

    const {

      decision,

      reviewNotes = '',

      ageSuitability,

      customExercisesReviewed = false

    } = req.body || {}

    if (
      !['Approved', 'Rejected'].includes(decision)
    ) {

      throw createError(
        'Decision must be Approved or Rejected'
      )

    }

    const notes = cleanText(
      reviewNotes,
      'review notes',
      1000
    )

    if (workout.approvalStatus !== 'Pending') {

      throw createError(
        'Workout is not pending approval',
        409
      )

    }

    const reviewedAt = new Date()

    if (decision === 'Approved') {

      if (!ageSuitabilities.includes(ageSuitability)) {

        throw createError(
          'A valid age suitability review is required'
        )

      }

      validateReviewRequirements(workout)

      await validateLibraryExercises(
        workout,
        ageSuitability
      )

      const hasCustomExercises =
        workout.exercises.some(
          item => Boolean(item.customExercise)
        )

      if (
        hasCustomExercises &&
        customExercisesReviewed !== true
      ) {

        throw createError(
          'Administrator must review all custom exercises'
        )

      }

      // Store server-generated review metadata

      for (const item of workout.exercises) {

        if (item.customExercise) {

          item.customExercise.reviewed = true

          item.customExercise.reviewedBy =
            req.user._id

          item.customExercise.reviewedAt =
            reviewedAt

        }

      }

      workout.ageSuitability = ageSuitability

      if (ageSuitability === 'YouthAppropriate') {

        workout.requiresSupervision = true

      }

    } else {

      if (!notes) {

        throw createError(
          'Rejection reason is required'
        )

      }

      workout.ageSuitability = 'NotReviewed'

      for (const item of workout.exercises) {

        if (item.customExercise) {

          item.customExercise.reviewed = false

          item.customExercise.reviewedBy = null

          item.customExercise.reviewedAt = null

        }

      }

    }

    workout.approvalStatus = decision

    workout.status = 'Draft'

    workout.reviewedBy = req.user._id

    workout.reviewedAt = reviewedAt

    workout.reviewNotes = notes

    workout.publishedBy = null

    workout.publishedAt = null

    workout.updatedBy = req.user._id

    await workout.save()

    return res.status(200).json({

      success: true,

      message:

        decision === 'Approved'

          ? 'Workout approved successfully'

          : 'Workout rejected successfully',

      workout: serializeWorkout(workout)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// UPDATE WORKOUT PUBLICATION STATUS
// ADMIN ONLY
// ========================================

export async function updateWorkoutStatus(req, res) {

  try {

    requireRole(req, ['admin'])

    const workout =
      await getManageableWorkout(req)

    const { status } = req.body || {}

    if (!statuses.includes(status)) {

      throw createError(
        'Invalid workout publication status'
      )

    }

    if (status === 'Published') {

      if (workout.approvalStatus !== 'Approved') {

        throw createError(
          'Only approved workouts can be published',
          409
        )

      }

      if (workout.ageSuitability !== 'YouthAppropriate') {

        throw createError(
          'Workout is not approved for the general public',
          403
        )

      }

      validateReviewRequirements(workout)

      await validateLibraryExercises(

        workout,

        workout.ageSuitability,

        true

      )

      workout.publishedBy = req.user._id

      workout.publishedAt = new Date()

    } else {

      workout.publishedBy = null

      workout.publishedAt = null

    }

    workout.status = status

    workout.updatedBy = req.user._id

    await workout.save()

    return res.status(200).json({

      success: true,

      message: 'Workout publication status updated',

      workout: serializeWorkout(workout)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET APPROVED WORKOUTS
// ADMIN AND TRAINER
// ========================================

export async function getApprovedWorkouts(req, res) {

  try {

    requireRole(req, ['admin', 'trainer'])

    res.set('Cache-Control', 'private, no-store')

    const options = getFilters(
      req.query,
      'management'
    )

    options.filter.approvalStatus = 'Approved'

    options.filter.status = {
      $in: ['Draft', 'Published']
    }

    options.filter.ageSuitability = {
      $in: ageSuitabilities
    }

    if (req.user.role === 'trainer') {

      const ownershipFilter =
        await getOwnershipFilter(req)

      options.filter.$and = [

        {

          $or: [

            ownershipFilter,

            publishedResourceFilter()

          ]

        }

      ]

    }

    return await listAvailable(

      res,

      options,

      {
        publicOnly: false
      }

    )

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// REQUEST WORKOUT RE-REVIEW
// ========================================

export async function requestWorkoutReview(req, res) {

  try {

    const workout =
      await getManageableWorkout(req)

    if (workout.approvalStatus !== 'Approved') {

      throw createError(
        'Only approved workouts require re-review',
        409
      )

    }

    validateReviewRequirements(workout)

    await validateLibraryExercises(

      {
        exercises: workout.exercises,
        approvalStatus: 'Draft'
      },

      'NotReviewed'

    )

    resetApproval(workout)

    workout.approvalStatus = 'Pending'

    workout.submittedAt = new Date()

    workout.updatedBy = req.user._id

    await workout.save()

    return res.status(200).json({

      success: true,

      message: 'Workout submitted for re-review',

      workout: serializeWorkout(workout)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// DELETE WORKOUT - SOFT DELETE
// ========================================

export async function deleteWorkout(req, res) {

  try {

    const workout =
      await getManageableWorkout(req)

    if (workout.approvalStatus === 'Pending') {

      resetApproval(workout)

    }

    workout.status = 'Hidden'

    workout.publishedBy = null

    workout.publishedAt = null

    workout.updatedBy = req.user._id

    await workout.save()

    return res.status(200).json({

      success: true,

      message: 'Workout hidden successfully',

      workout: serializeWorkout(workout)

    })

  } catch (error) {

    return handleError(res, error)

  }

}