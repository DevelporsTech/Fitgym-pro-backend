import { publicFitnessPage, publicRead, withSources } from '../utils/publicFitness.js'
import { sendPublic } from '../utils/publicDelivery.js'
import { publishedResourceFilter as getPublicFilter } from '../services/fitnessService.js'
import mongoose from 'mongoose'

import { randomUUID } from 'node:crypto'

import DietPlan from '../models/DietPlan.js'
import Trainer from '../models/Trainer.js'

import cloudinary from '../config/cloudinary.js'

// ========================================
// CONFIGURATION
// ========================================

const categories =
  DietPlan.schema.path('category').enumValues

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

const ageSuitabilities = [
  'AdultsOnly',
  'YouthAppropriate'
]

const IMAGE_PREFIX = 'fitgym-pro/diet-plans/'

const MAX_IMAGE_SIZE = 4 * 1024 * 1024

const allowedTypes = [
  'image/jpeg',
  'image/png',
  'image/webp'
]

const textLimits = {
  name: 100,
  description: 2000,
  nutritionTips: 1500,
  allergyNotes: 1000
}

const publicFields =
  'name description category image meals.name meals.description meals.ingredients meals.allergyNotes ' +
  'nutritionTips allergyNotes status ageSuitability createdAt updatedAt'

// ========================================
// CREATE CONTROLLED ERROR
// ========================================

function fail(message, status = 400) {

  const error = new Error(message)

  error.status = status

  error.isDietError = true

  throw error

}

// ========================================
// ROLE PROTECTION
// ========================================

function requireRole(req, roles) {

  if (!req.user?._id) {

    fail('Authentication required', 401)

  }

  if (

    req.user.isVerified !== true ||

    req.user.isActive !== true ||

    req.user.mustChangePassword === true ||

    !roles.includes(req.user.role)

  ) {

    fail('Access denied', 403)

  }

}

function ensureAdmin(req) {

  requireRole(req, ['admin'])

}

// ========================================
// AUTHENTICATED TRAINER
// ========================================

async function getAuthenticatedTrainer(req) {

  requireRole(req, ['trainer'])

  if (

    !req.trainer?._id ||

    String(req.trainer.userId) !==
      String(req.user._id)

  ) {

    fail('Invalid trainer session', 403)

  }

  const trainer = await Trainer.findOne({

    _id: req.trainer._id,

    userId: req.user._id,

    employmentStatus: 'Active'

  })

    .select('_id userId')

    .lean()

  if (!trainer) {

    fail(
      'Trainer profile not found or inactive',
      403
    )

  }

  return trainer

}

// ========================================
// OWNERSHIP FILTER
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
// CENTRALIZED ERROR HANDLING
// ========================================

function handleError(res, error) {

  if (error.code === 11000) {

    return res.status(409).json({

      success: false,

      message:
        'A nutrition guide with this name already exists'

    })

  }

  if (

    error.name === 'VersionError' ||

    error.name === 'DocumentNotFoundError'

  ) {

    return res.status(409).json({

      success: false,

      message:
        'Diet plan changed. Refresh and try again.'

    })

  }

  if (

    error.name === 'ValidationError' ||

    error.name === 'CastError'

  ) {

    return res.status(400).json({

      success: false,

      message: 'Invalid nutrition guide information'

    })

  }

  if (

    error.isDietError === true &&

    [400, 401, 403, 404, 409, 413, 415]
      .includes(error.status)

  ) {

    return res.status(error.status).json({

      success: false,

      message: error.message

    })

  }

  console.error(

    'Diet Controller Error:',

    error.name

  )

  return res.status(500).json({

    success: false,

    message:
      'Unable to process nutrition guide request'

  })

}

// ========================================
// VALIDATE DIET PLAN ID
// ========================================

function validateId(id) {

  if (

    typeof id !== 'string' ||

    !mongoose.isObjectIdOrHexString(id)

  ) {

    fail('Invalid diet plan ID')

  }

}

// ========================================
// CLEAN TEXT
// ========================================

function cleanText(
  value,
  label,
  limit,
  required = false
) {

  if (typeof value !== 'string') {

    fail(`${label} must be text`)

  }

  const result = value.trim()

  if (result.length > limit) {

    fail(
      `${label} must not exceed ${limit} characters`
    )

  }

  if (required && !result) {

    fail(`${label} is required`)

  }

  return result

}

// ========================================
// CLEAN AND VALIDATE MEALS
// ========================================

function cleanMeals(value) {

  // Parse multipart meal information

  if (typeof value === 'string') {

    try {

      value = JSON.parse(value)

    } catch {

      fail('Invalid meals JSON')

    }

  }

  if (

    !Array.isArray(value) ||

    value.length > 20

  ) {

    fail('Provide up to 20 meal ideas')

  }

  return value.map((meal, index) => {

    if (

      !meal ||

      typeof meal !== 'object' ||

      Array.isArray(meal)

    ) {

      fail(`Invalid meal ${index + 1}`)

    }

    const allowedFields = [

      'name',

      'ingredients',

      'description',

      'allergyNotes'

    ]

    if (

      Object.keys(meal).some(

        key => !allowedFields.includes(key)

      )

    ) {

      fail('Unknown meal field')

    }

    const name = cleanText(

      meal.name,

      `Meal ${index + 1} name`,

      100,

      true

    )

    if (name.length < 2) {

      fail(
        `Meal ${index + 1} name must contain at least 2 characters`
      )

    }

    const ingredients =
      meal.ingredients ?? []

    if (

      !Array.isArray(ingredients) ||

      ingredients.length > 30

    ) {

      fail(
        `Meal ${index + 1} allows up to 30 ingredients`
      )

    }

    return {

      name,

      ingredients: ingredients.map(item =>

        cleanText(

          item,

          'Ingredient',

          150,

          true

        )

      ),

      description: cleanText(

        meal.description ?? '',

        'Meal description',

        1000

      ),

      allergyNotes: cleanText(

        meal.allergyNotes ?? '',

        'Meal allergy notes',

        500

      )

    }

  })

}

// ========================================
// PREPARE DIET PLAN DATA
// ========================================

function prepareData(body = {}) {

  if (

    !body ||

    typeof body !== 'object' ||

    Array.isArray(body)

  ) {

    fail('Invalid nutrition guide data')

  }

  // Status must use its dedicated endpoint

  if (Object.hasOwn(body, 'status')) {

    fail(
      'Use the publication endpoint to change status'
    )

  }

  const allowedFields = [

    ...Object.keys(textLimits),

    'category',

    'meals'

  ]

  if (

    Object.keys(body).some(

      key => !allowedFields.includes(key)

    )

  ) {

    fail(
      'Unknown or protected nutrition guide field'
    )

  }

  const data = {}

  for (

    const [field, limit] of
      Object.entries(textLimits)

  ) {

    if (Object.hasOwn(body, field)) {

      data[field] = cleanText(

        body[field],

        field,

        limit,

        field === 'name'

      )

    }

  }

  if (

    data.name !== undefined &&

    data.name.length < 2

  ) {

    fail(
      'Name must contain at least 2 characters'
    )

  }

  if (Object.hasOwn(body, 'category')) {

    if (!categories.includes(body.category)) {

      fail('Invalid nutrition guide category')

    }

    data.category = body.category

  }

  if (Object.hasOwn(body, 'meals')) {

    data.meals = cleanMeals(body.meals)

  }

  return data

}

// ========================================
// VALIDATE REVIEW REQUIREMENTS
// ========================================

function validateReviewRequirements(dietPlan) {

  if (!dietPlan.description?.trim()) {

    fail(
      'A description is required before review'
    )

  }

  if (!dietPlan.nutritionTips?.trim()) {

    fail(
      'Nutrition information is required before review'
    )

  }

  const educationalCategories = [

    'Hydration',

    'Nutrition Education'

  ]

  if (

    !educationalCategories.includes(
      dietPlan.category
    ) &&

    !dietPlan.meals?.length

  ) {

    fail('At least one meal idea is required')

  }

  for (const [index, meal] of
    (dietPlan.meals || []).entries()) {

    if (!meal?.name?.trim()) {

      fail(`Meal ${index + 1} requires a name`)

    }

    if (

      !meal.ingredients?.length ||

      meal.ingredients.some(

        ingredient =>

          typeof ingredient !== 'string' ||

          !ingredient.trim()

      )

    ) {

      fail(
        `Meal ${index + 1} requires ingredient information`
      )

    }

    if (!meal.description?.trim()) {

      fail(
        `Meal ${index + 1} requires a description`
      )

    }

    if (!meal.allergyNotes?.trim()) {

      fail(
        `Meal ${index + 1} requires allergy information`
      )

    }

  }

}

// ========================================
// IMAGE VALIDATION
// ========================================

function validateImage(file) {

  if (!file) return

  if (

    !Buffer.isBuffer(file.buffer) ||

    file.buffer.length === 0

  ) {

    fail('A valid image is required')

  }

  if (file.buffer.length > MAX_IMAGE_SIZE) {

    fail('Image size must not exceed 4 MB', 413)

  }

  if (!allowedTypes.includes(file.mimetype)) {

    fail(
      'Only JPG, PNG and WEBP images are allowed',
      415
    )

  }

}

// ========================================
// UPLOAD IMAGE TO CLOUDINARY
// ========================================

function uploadImage(file) {

  validateImage(file)

  return new Promise((resolve, reject) => {

    const publicId =
      IMAGE_PREFIX + randomUUID()

    const stream =
      cloudinary.uploader.upload_stream(

        {

          public_id: publicId,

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

            typeof result?.secure_url !== 'string' ||

            !result.secure_url.startsWith('https://') ||

            result.public_id !== publicId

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

async function cleanupImage(publicId) {

  if (!publicId) return true

  if (

    typeof publicId !== 'string' ||

    !publicId.startsWith(IMAGE_PREFIX)

  ) {

    console.warn(
      'Unexpected diet plan image public ID'
    )

    return false

  }

  try {

    // Check whether another record uses the image

    const referenced = await DietPlan.exists({

      imagePublicId: publicId

    })

    if (referenced) return true

    const result =
      await cloudinary.uploader.destroy(

        publicId,

        {

          resource_type: 'image',

          invalidate: true

        }

      )

    return ['ok', 'not found'].includes(
      result.result
    )

  } catch (error) {

    console.error(

      'Diet Image Cleanup Error:',

      error.name

    )

    return false

  }

}

// ========================================
// DETECT CONFIRMED DATABASE FAILURE
// ========================================

function isDefiniteWriteFailure(error) {

  return (

    error.name === 'ValidationError' ||

    error.name === 'CastError' ||

    error.name === 'VersionError' ||

    error.name === 'DocumentNotFoundError' ||

    error.code === 11000

  )

}

// ========================================
// PROTECT INTERNAL DATABASE FIELDS
// ========================================

function serializeDietPlan(dietPlan) {

  const data =

    typeof dietPlan.toObject === 'function'

      ? dietPlan.toObject()

      : { ...dietPlan }

  delete data.imagePublicId

  delete data.__v

  return data

}

// ========================================
// RESET APPROVAL AFTER CONTENT CHANGES
// ========================================

function resetApproval(dietPlan) {

  dietPlan.status = 'Draft'

  dietPlan.approvalStatus = 'Draft'

  dietPlan.submittedAt = null

  dietPlan.reviewedBy = null

  dietPlan.reviewedAt = null

  dietPlan.reviewNotes = ''

  dietPlan.ageSuitability = 'NotReviewed'

  dietPlan.publishedAt = null

  dietPlan.publishedBy = null

}

// ========================================
// GET MANAGEABLE DIET PLAN
// ========================================

async function getManageableDietPlan(req) {

  validateId(req.params.id)

  const ownershipFilter =
    await getOwnershipFilter(req)

  const dietPlan = await DietPlan.findOne({

    _id: req.params.id,

    ...ownershipFilter

  }).select('+imagePublicId')

  if (!dietPlan) {

    fail(
      'Nutrition guide not found or access denied',
      404
    )

  }

  return dietPlan

}

// ========================================
// SEARCH AND PAGINATION
// ========================================

function buildListFilters(req, publicOnly) {

  const {

    search = '',

    category = 'All',

    status = 'All',

    approvalStatus = 'All'

  } = req.query

  const page = Number(req.query.page ?? 1)

  const limit = Number(req.query.limit ?? 12)

  if (

    !Number.isSafeInteger(page) ||

    page < 1 ||

    page > 100000 ||

    !Number.isSafeInteger(limit) ||

    limit < 1 ||

    limit > 100

  ) {

    fail('Invalid pagination')

  }

  if (

    typeof search !== 'string' ||

    search.length > 100

  ) {

    fail('Invalid search')

  }

  if (

    typeof category !== 'string' ||

    typeof status !== 'string' ||

    typeof approvalStatus !== 'string'

  ) {

    fail('Invalid filter')

  }

  const filter = {}

  if (category && category !== 'All') {

    if (!categories.includes(category)) {

      fail('Invalid category')

    }

    filter.category = category

  }

  if (

    !publicOnly &&

    status &&

    status !== 'All'

  ) {

    if (!statuses.includes(status)) {

      fail('Invalid publication status')

    }

    filter.status = status

  }

  if (

    !publicOnly &&

    approvalStatus &&

    approvalStatus !== 'All'

  ) {

    if (

      !approvalStatuses.includes(approvalStatus)

    ) {

      fail('Invalid approval status')

    }

    filter.approvalStatus = approvalStatus

  }

  if (search.trim()) {

    const escaped = search.trim().replace(

      /[.*+?^${}()|[\]\\]/g,

      '\\$&'

    )

    filter.$or = [

      {

        name: {

          $regex: escaped,

          $options: 'i'

        }

      },

      {

        description: {

          $regex: escaped,

          $options: 'i'

        }

      }

    ]

  }

  return {

    filter,

    page,

    limit

  }

}

// ========================================
// SHARED DIET PLAN LIST
// ========================================

async function listPlans(
  req,
  res,
  baseFilter,
  publicOnly = false
) {

  const {

    filter,

    page,

    limit

  } = buildListFilters(req, publicOnly)

  const finalFilter = {

    $and: [

      baseFilter,

      filter

    ]

  }

  if (publicOnly) {
    const fields = req.query.view === 'summary'
      ? 'name description category image meals.name nutritionTips allergyNotes'
      : publicFields
    const query = DietPlan.find(finalFilter).select(fields).sort({ createdAt: -1, _id: -1 })
    return publicFitnessPage(req, res, query, page, limit, 'dietPlans', 'totalDietPlans')
  }
  const query = DietPlan.find(finalFilter)

    .sort({

      createdAt: -1,

      _id: -1

    })

    .skip((page - 1) * limit)

    .limit(limit)

    .select('-imagePublicId -__v')

  // Populate creator names for administrators

  if (

    !publicOnly &&

    req.user?.role === 'admin'

  ) {

    query.populate('createdBy', 'name')

    query.populate('trainerId', 'name')

    query.populate('reviewedBy', 'name')

  }

  const [

    dietPlans,

    totalDietPlans

  ] = await Promise.all([

    query.lean().exec(),

    DietPlan.countDocuments(finalFilter).exec()

  ])

  return res.status(200).json({

    success: true,

    totalDietPlans,

    currentPage: page,

    totalPages: Math.ceil(
      totalDietPlans / limit
    ),

    dietPlans

  })

}

// ========================================
// GET PUBLIC DIET PLANS
// ========================================

export async function getPublicDietPlans(req, res) {

  res.set('Cache-Control', 'no-store')

  try {

    return await listPlans(

      req,

      res,

      getPublicFilter(),

      true

    )

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET SINGLE PUBLIC DIET PLAN
// ========================================

export async function getPublicDietPlan(req, res) {

  res.set('Cache-Control', 'no-store')

  try {

    validateId(req.params.id)

    const dietPlan = await publicRead(req, () => DietPlan.findOne({
      _id: req.params.id, ...getPublicFilter()
    }).select(publicFields).lean().exec())

    if (!dietPlan) {

      fail('Nutrition guide not found', 404)

    }

    return sendPublic(req, res, { dietPlan: withSources(dietPlan) })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET ALL DIET PLANS - ADMIN
// ========================================

export async function getDietPlans(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    ensureAdmin(req)

    return await listPlans(req, res, {})

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET TRAINER'S OWN DIET PLANS
// ========================================

export async function getMyDietPlans(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    requireRole(req, ['trainer'])

    const ownershipFilter =
      await getOwnershipFilter(req)

    return await listPlans(

      req,

      res,

      ownershipFilter

    )

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET PENDING DIET PLANS
// ========================================

export async function getPendingDietPlans(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    ensureAdmin(req)

    return await listPlans(

      req,

      res,

      {

        approvalStatus: 'Pending',

        status: 'Draft'

      }

    )

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET APPROVED DIET PLANS
// ========================================

export async function getApprovedDietPlans(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    requireRole(req, ['admin', 'trainer'])

    const approvedFilter = {

      approvalStatus: 'Approved',

      status: {

        $in: ['Draft', 'Published']

      },

      ageSuitability: {

        $in: ageSuitabilities

      },

      reviewedBy: {

        $ne: null

      },

      reviewedAt: {

        $type: 'date'

      }

    }

    if (req.user.role === 'admin') {

      return await listPlans(

        req,

        res,

        approvedFilter

      )

    }

    const ownershipFilter =
      await getOwnershipFilter(req)

    return await listPlans(

      req,

      res,

      {

        $and: [

          approvedFilter,

          {

            $or: [

              ownershipFilter,

              getPublicFilter()

            ]

          }

        ]

      },

      true

    )

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET SINGLE PROTECTED DIET PLAN
// ========================================

export async function getDietPlan(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    validateId(req.params.id)

    const ownershipFilter =
      await getOwnershipFilter(req)

    const query = DietPlan.findOne({

      _id: req.params.id,

      ...ownershipFilter

    }).select('-imagePublicId -__v')

    if (req.user.role === 'admin') {

      query.populate('createdBy', 'name')

      query.populate('trainerId', 'name')

      query.populate('reviewedBy', 'name')

    }

    let dietPlan = await query.lean()

    // The trainer's /me/:id route must
    // only return personally owned guides.

    if (

      !dietPlan &&

      req.user.role === 'trainer' &&

      req.route?.path === '/:id'

    ) {

      dietPlan = await DietPlan.findOne({

        _id: req.params.id,

        ...getPublicFilter()

      })

        .select(publicFields)

        .lean()

    }

    if (!dietPlan) {

      fail('Nutrition guide not found', 404)

    }

    return res.status(200).json({

      success: true,

      dietPlan

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// CREATE DIET PLAN
// ========================================

export async function addDietPlan(req, res) {

  res.set('Cache-Control', 'private, no-store')

  let uploaded = null

  let databaseWriteStarted = false

  try {

    requireRole(req, ['admin', 'trainer'])

    const data = prepareData(req.body)

    if (!data.name || !data.category) {

      fail('Name and category are required')

    }

    validateImage(req.file)

    const trainer =

      req.user.role === 'trainer'

        ? await getAuthenticatedTrainer(req)

        : null

    const draft = new DietPlan({

      ...data,

      createdBy: req.user._id,

      createdByRole: req.user.role,

      trainerId: trainer?._id ?? null,

      updatedBy: req.user._id,

      status: 'Draft',

      approvalStatus: 'Draft',

      ageSuitability: 'NotReviewed'

    })

    await draft.validate()

    if (req.file) {

      uploaded = await uploadImage(req.file)

      draft.image = uploaded.secure_url

      draft.imagePublicId = uploaded.public_id

    }

    if (req.user.role === 'trainer') {

      await getAuthenticatedTrainer(req)

    }

    databaseWriteStarted = true

    const dietPlan = await draft.save()

    return res.status(201).json({

      success: true,

      message:
        'Nutrition guide created successfully as a draft',

      dietPlan: serializeDietPlan(dietPlan)

    })

  } catch (error) {

    if (

      uploaded &&

      (

        !databaseWriteStarted ||

        isDefiniteWriteFailure(error)

      )

    ) {

      await cleanupImage(uploaded.public_id)

    }

    return handleError(res, error)

  }

}

// ========================================
// UPDATE DIET PLAN
// ========================================

export async function updateDietPlan(req, res) {

  res.set('Cache-Control', 'private, no-store')

  let uploaded = null

  let databaseWriteStarted = false

  try {

    const dietPlan =
      await getManageableDietPlan(req)

    if (dietPlan.approvalStatus === 'Pending') {

      fail(
        'Withdraw the guide from review before editing',
        409
      )

    }

    if (

      req.user.role === 'trainer' &&

      dietPlan.status === 'Hidden'

    ) {

      fail(
        'Hidden diet plans cannot be edited by trainers',
        403
      )

    }

    const data = prepareData(req.body)

    validateImage(req.file)

    if (

      !Object.keys(data).length &&

      !req.file

    ) {

      fail('No changes provided')

    }

    const previousPublicId =
      dietPlan.imagePublicId

    const wasHidden =
      dietPlan.status === 'Hidden'

    dietPlan.set(data)

    dietPlan.updatedBy = req.user._id

    // Content changes require a fresh review

    resetApproval(dietPlan)

    // Keep hidden guides hidden until restored

    if (wasHidden) {

      dietPlan.status = 'Hidden'

    }

    await dietPlan.validate()

    if (req.file) {

      uploaded = await uploadImage(req.file)

      dietPlan.image = uploaded.secure_url

      dietPlan.imagePublicId = uploaded.public_id

    }

    if (req.user.role === 'trainer') {

      await getAuthenticatedTrainer(req)

    }

    databaseWriteStarted = true

    await dietPlan.save()

    let cleanupSuccess = true

    if (

      uploaded &&

      previousPublicId &&

      previousPublicId !== uploaded.public_id

    ) {

      cleanupSuccess =
        await cleanupImage(previousPublicId)

    }

    return res.status(200).json({

      success: true,

      message:
        'Nutrition guide updated. A new approval is required.',

      cleanupPending: !cleanupSuccess,

      dietPlan: serializeDietPlan(dietPlan)

    })

  } catch (error) {

    if (

      uploaded &&

      (

        !databaseWriteStarted ||

        isDefiniteWriteFailure(error)

      )

    ) {

      await cleanupImage(uploaded.public_id)

    }

    return handleError(res, error)

  }

}

// ========================================
// SUBMIT FOR ADMIN APPROVAL
// ========================================

export async function submitDietPlanForApproval(
  req,
  res
) {

  res.set('Cache-Control', 'private, no-store')

  try {

    const dietPlan =
      await getManageableDietPlan(req)

    if (dietPlan.status !== 'Draft') {

      fail(
        'Only visible drafts can be submitted for review',
        409
      )

    }

    if (

      !['Draft', 'Rejected'].includes(

        dietPlan.approvalStatus

      )

    ) {

      fail(
        'This guide cannot be submitted for review',
        409
      )

    }

    validateReviewRequirements(dietPlan)

    resetApproval(dietPlan)

    dietPlan.approvalStatus = 'Pending'

    dietPlan.submittedAt = new Date()

    dietPlan.updatedBy = req.user._id

    await dietPlan.save()

    return res.status(200).json({

      success: true,

      message:
        'Nutrition guide submitted for administrator approval',

      dietPlan: serializeDietPlan(dietPlan)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// WITHDRAW SUBMISSION
// ========================================

export async function withdrawDietPlanApproval(
  req,
  res
) {

  res.set('Cache-Control', 'private, no-store')

  try {

    const dietPlan =
      await getManageableDietPlan(req)

    if (

      dietPlan.approvalStatus !== 'Pending' ||

      dietPlan.status !== 'Draft'

    ) {

      fail(
        'Only pending guides can be withdrawn',
        409
      )

    }

    resetApproval(dietPlan)

    dietPlan.updatedBy = req.user._id

    await dietPlan.save()

    return res.status(200).json({

      success: true,

      message:
        'Nutrition guide returned to draft',

      dietPlan: serializeDietPlan(dietPlan)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// APPROVE OR REJECT DIET PLAN
// ADMIN ONLY
// ========================================

export async function reviewDietPlan(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    ensureAdmin(req)

    const {

      decision,

      reviewNotes = '',

      ageSuitability

    } = req.body ?? {}

    if (

      !['Approved', 'Rejected'].includes(decision)

    ) {

      fail('Invalid review decision')

    }

    const notes = cleanText(

      reviewNotes,

      'Review notes',

      1000,

      decision === 'Rejected'

    )

    const dietPlan =
      await getManageableDietPlan(req)

    if (

      dietPlan.approvalStatus !== 'Pending' ||

      dietPlan.status !== 'Draft'

    ) {

      fail(
        'Only pending guides can be reviewed',
        409
      )

    }

    if (decision === 'Approved') {

      validateReviewRequirements(dietPlan)

      if (

        !ageSuitabilities.includes(ageSuitability)

      ) {

        fail('Age suitability review is required')

      }

      dietPlan.ageSuitability = ageSuitability

    } else {

      dietPlan.ageSuitability = 'NotReviewed'

    }

    dietPlan.approvalStatus = decision

    dietPlan.reviewedBy = req.user._id

    dietPlan.reviewedAt = new Date()

    dietPlan.reviewNotes = notes

    // Approval does not automatically publish

    dietPlan.status = 'Draft'

    dietPlan.publishedAt = null

    dietPlan.publishedBy = null

    dietPlan.updatedBy = req.user._id

    await dietPlan.save()

    return res.status(200).json({

      success: true,

      message:
        `Nutrition guide ${decision.toLowerCase()} successfully`,

      dietPlan: serializeDietPlan(dietPlan)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// UPDATE PUBLICATION STATUS
// ADMIN ONLY
// ========================================

export async function updateDietPlanStatus(
  req,
  res
) {

  res.set('Cache-Control', 'private, no-store')

  try {

    ensureAdmin(req)

    const { status } = req.body ?? {}

    if (!statuses.includes(status)) {

      fail('Invalid publication status')

    }

    const dietPlan =
      await getManageableDietPlan(req)

    if (dietPlan.approvalStatus === 'Pending') {

      fail(
        'Complete or withdraw the pending review first',
        409
      )

    }

    if (status === 'Published') {

      if (dietPlan.status === 'Hidden') {

        fail(
          'Restore the hidden guide before publishing',
          409
        )

      }

      if (

        dietPlan.approvalStatus !== 'Approved' ||

        !dietPlan.reviewedBy ||

        !dietPlan.reviewedAt

      ) {

        fail(
          'Only reviewed and approved nutrition guides can be published',
          409
        )

      }

      if (

        dietPlan.ageSuitability !==
          'YouthAppropriate'

      ) {

        fail(
          'Public nutrition guides must be suitable for general audiences',
          403
        )

      }

      validateReviewRequirements(dietPlan)

      dietPlan.publishedAt = new Date()

      dietPlan.publishedBy = req.user._id

    } else {

      dietPlan.publishedAt = null

      dietPlan.publishedBy = null

    }

    dietPlan.status = status

    dietPlan.updatedBy = req.user._id

    await dietPlan.save()

    const messages = {

      Published:
        'Diet plan published successfully',

      Hidden:
        'Diet plan hidden successfully',

      Draft:
        'Diet plan returned to draft successfully'

    }

    return res.status(200).json({

      success: true,

      message: messages[status],

      dietPlan: serializeDietPlan(dietPlan)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// REQUEST ANOTHER REVIEW
// ========================================

export async function requestDietPlanReview(
  req,
  res
) {

  res.set('Cache-Control', 'private, no-store')

  try {

    const dietPlan =
      await getManageableDietPlan(req)

    if (dietPlan.status === 'Hidden') {

      fail(
        'Restore the hidden guide before requesting review',
        409
      )

    }

    if (

      dietPlan.approvalStatus !== 'Approved'

    ) {

      fail(
        'Only approved guides can request another review',
        409
      )

    }

    validateReviewRequirements(dietPlan)

    resetApproval(dietPlan)

    dietPlan.approvalStatus = 'Pending'

    dietPlan.submittedAt = new Date()

    dietPlan.updatedBy = req.user._id

    await dietPlan.save()

    return res.status(200).json({

      success: true,

      message:
        'Nutrition guide submitted for another review',

      dietPlan: serializeDietPlan(dietPlan)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// HIDE DIET PLAN
// SOFT DELETE
// ========================================

export async function deleteDietPlan(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    const dietPlan =
      await getManageableDietPlan(req)

    if (dietPlan.approvalStatus === 'Pending') {

      fail(
        'Withdraw the pending submission before hiding',
        409
      )

    }

    if (dietPlan.status === 'Hidden') {

      fail('Diet plan is already hidden', 409)

    }

    dietPlan.status = 'Hidden'

    dietPlan.publishedAt = null

    dietPlan.publishedBy = null

    dietPlan.updatedBy = req.user._id

    await dietPlan.save()

    return res.status(200).json({

      success: true,

      message:
        'Nutrition guide hidden successfully',

      dietPlan: serializeDietPlan(dietPlan)

    })

  } catch (error) {

    return handleError(res, error)

  }

}