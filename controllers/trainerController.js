import { publicList } from '../utils/publicDelivery.js'
import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'

import Trainer from '../models/Trainer.js'
import User from '../models/User.js'
import Member from '../models/Member.js'
import Notification from '../models/Notification.js'

import cloudinary from '../config/cloudinary.js'

// ========================================
// CONSTANTS
// ========================================

const BCRYPT_ROUNDS = 12

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const PHONE_REGEX = /^\+?\d{7,15}$/

const TRAINER_FIELDS = [
  'name',
  'specialization',
  'experience',
  'email',
  'phone',
  'image',
  'availability',
  'status',
  'bio',
  'qualifications',
  'joiningDate'
]

const PUBLIC_FIELDS =
  'name specialization experience image availability status bio qualifications'

const ACCOUNT_FIELDS =
  '_id name email role isActive isVerified mustChangePassword lastLoginAt'

// ========================================
// CREATE CONTROLLER ERROR
// ========================================

function createError(message, status = 400) {

  const error = new Error(message)

  error.status = status

  return error

}

// ========================================
// VALIDATE ADMIN
// ========================================

function requireAdmin(req) {

  if (
    !req.user ||
    req.user.role !== 'admin' ||
    req.user.isVerified !== true ||
    req.user.isActive !== true ||
    req.user.mustChangePassword === true
  ) {

    throw createError('Access denied', 403)

  }

}

// ========================================
// VALIDATE TRAINER SESSION
// ========================================

function requireTrainer(req) {

  if (
    !req.user ||
    req.user.role !== 'trainer' ||
    req.user.isVerified !== true ||
    req.user.isActive !== true ||
    req.user.mustChangePassword === true ||
    !req.trainer ||
    req.trainer.employmentStatus !== 'Active' ||
    String(req.trainer.userId) !== String(req.user._id)
  ) {

    throw createError('Access denied', 403)

  }

}

// ========================================
// VALIDATE OBJECT ID
// ========================================

function validateId(id) {

  if (!mongoose.isObjectIdOrHexString(id)) {

    throw createError('Invalid trainer ID')

  }

}

// ========================================
// VALIDATE BOOLEAN
// ========================================

function parseBoolean(value, field) {

  if (value === true || value === 'true') {

    return true

  }

  if (value === false || value === 'false') {

    return false

  }

  throw createError(`Invalid ${field} value`)

}

// ========================================
// VALIDATE TEMPORARY PASSWORD
// ========================================

function validatePassword(password) {

  if (
    typeof password !== 'string' ||
    password.trim().length === 0 ||
    password.length < 12 ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {

    throw createError(
      'Temporary password must contain at least 12 characters and at most 72 bytes'
    )

  }

}

// ========================================
// VALIDATE EMAIL
// ========================================

function normalizeEmail(email) {

  if (typeof email !== 'string') {

    throw createError('Invalid email address')

  }

  const normalized = email.trim().toLowerCase()

  if (
    normalized.length > 254 ||
    !EMAIL_REGEX.test(normalized)
  ) {

    throw createError('Invalid email address')

  }

  return normalized

}

// ========================================
// UPLOAD IMAGE TO CLOUDINARY
// ========================================

function uploadImage(file) {

  return new Promise((resolve, reject) => {

    if (
      !file?.buffer ||
      !file.buffer.length ||
      file.buffer.length > 5 * 1024 * 1024 ||
      ![
        'image/jpeg',
        'image/png',
        'image/webp'
      ].includes(file.mimetype)
    ) {

      return reject(
        createError('Invalid trainer image')
      )

    }

    const stream = cloudinary.uploader.upload_stream(

      {
        folder: 'fitgym-pro/trainers',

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

          return reject(
            createError('Unable to upload trainer image')
          )

        }

        if (
          !result?.secure_url ||
          !result?.public_id
        ) {

          return reject(
            createError('Invalid image upload response')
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
// CLEANUP CLOUDINARY IMAGE
// ========================================

async function cleanupImage(publicId) {

  if (
    typeof publicId !== 'string' ||
    !publicId.startsWith('fitgym-pro/trainers/')
  ) {

    return

  }

  try {

    const result = await cloudinary.uploader.destroy(

      publicId,

      {
        resource_type: 'image',
        invalidate: true
      }

    )

    if (
      result.result !== 'ok' &&
      result.result !== 'not found'
    ) {

      console.warn('Trainer image cleanup incomplete')

    }

  } catch (error) {

    console.error(
      'Trainer image cleanup failed:',
      error.name
    )

  }

}

// ========================================
// PARSE EXPERIENCE
// ========================================

function parseExperience(value) {

  if (
    typeof value === 'string' &&
    /^\d+$/.test(value.trim())
  ) {

    return Number(value)

  }

  return value

}

// ========================================
// PARSE QUALIFICATIONS
// ========================================

function parseQualifications(value) {

  if (typeof value === 'string') {

    try {

      value = JSON.parse(value)

    } catch {

      throw createError(
        'Qualifications must be a valid JSON array'
      )

    }

  }

  if (
    !Array.isArray(value) ||
    value.length > 20 ||
    value.some(item =>
      typeof item !== 'string' ||
      !item.trim() ||
      item.trim().length > 200
    )
  ) {

    throw createError('Invalid qualifications')

  }

  return value.map(item => item.trim())

}

// ========================================
// VALIDATE IMAGE URL
// ========================================

function validateImageUrl(image) {

  if (
    typeof image !== 'string' ||
    image.length > 2048
  ) {

    throw createError('Invalid image URL')

  }

  if (!image.trim()) {

    return

  }

  const localImage =
    /^\/(?!\/)[a-zA-Z0-9/_-]+\.(jpg|jpeg|png|webp)$/i

  if (localImage.test(image.trim())) {

    return

  }

  try {

    const url = new URL(image.trim())

    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password
    ) {

      throw new Error('Invalid URL')

    }

  } catch {

    throw createError(
      'Image must use a valid HTTPS URL'
    )

  }

}

// ========================================
// VALIDATE AND NORMALIZE TRAINER
// ========================================

function normalizeTrainer(data) {

  if (
    typeof data.name !== 'string' ||
    data.name.trim().length < 3 ||
    data.name.trim().length > 100
  ) {

    throw createError(
      'Name must contain 3 to 100 characters'
    )

  }

  if (
    typeof data.specialization !== 'string' ||
    !data.specialization.trim() ||
    data.specialization.trim().length > 100
  ) {

    throw createError(
      'Valid specialization is required'
    )

  }

  const experience =
    parseExperience(data.experience)

  if (
    !Number.isInteger(experience) ||
    experience < 0 ||
    experience > 70
  ) {

    throw createError(
      'Experience must be an integer between 0 and 70'
    )

  }

  if (
    typeof data.availability !== 'string' ||
    !data.availability.trim() ||
    data.availability.trim().length > 200
  ) {

    throw createError(
      'Valid availability is required'
    )

  }

  if (typeof data.email !== 'string') {

    throw createError('Invalid email address')

  }

  const email = data.email.trim()
    ? normalizeEmail(data.email)
    : ''

  if (
    typeof data.phone !== 'string' ||
    data.phone.length > 40
  ) {

    throw createError('Invalid phone number')

  }

  const phone =
    data.phone.replace(/[\s-]/g, '')

  if (phone && !PHONE_REGEX.test(phone)) {

    throw createError('Invalid phone number')

  }

  if (
    !['Available', 'Unavailable'].includes(
      data.status
    )
  ) {

    throw createError('Invalid trainer status')

  }

  if (
    typeof data.bio !== 'string' ||
    data.bio.trim().length > 1500
  ) {

    throw createError(
      'Bio must not exceed 1500 characters'
    )

  }

  validateImageUrl(data.image)

  const qualifications =
    parseQualifications(data.qualifications)

  let joiningDate = null

  if (
    data.joiningDate !== null &&
    data.joiningDate !== undefined &&
    data.joiningDate !== ''
  ) {

    if (
      typeof data.joiningDate !== 'string' &&
      !(data.joiningDate instanceof Date)
    ) {

      throw createError('Invalid joining date')

    }

    joiningDate = new Date(data.joiningDate)

    if (Number.isNaN(joiningDate.getTime())) {

      throw createError('Invalid joining date')

    }

  }

  return {

    name: data.name.trim(),

    specialization:
      data.specialization.trim(),

    experience,

    email,

    phone,

    image: data.image.trim(),

    availability:
      data.availability.trim(),

    status: data.status,

    bio: data.bio.trim(),

    qualifications,

    joiningDate

  }

}

// ========================================
// PICK ALLOWED FIELDS
// ========================================

function pickFields(body, allowedFields) {

  const result = {}

  for (const field of allowedFields) {

    if (Object.hasOwn(body || {}, field)) {

      result[field] = body[field]

    }

  }

  return result

}

// ========================================
// CHECK EMAIL AVAILABILITY
// ========================================

async function checkEmailAvailability(
  email,
  session,
  excludedTrainerId = null,
  excludedUserId = null
) {

  if (!email) {

    return

  }

  const userFilter = { email }

  if (excludedUserId) {

    userFilter._id = {
      $ne: excludedUserId
    }

  }

  const existingUser = await User.exists(
    userFilter
  ).session(session)

  if (existingUser) {

    throw createError(
      'Email is already registered',
      409
    )

  }

  const existingMember = await Member.exists({
    email
  }).session(session)

  if (existingMember) {

    throw createError(
      'Email belongs to an existing member',
      409
    )

  }

  const trainerFilter = { email }

  if (excludedTrainerId) {

    trainerFilter._id = {
      $ne: excludedTrainerId
    }

  }

  const existingTrainer = await Trainer.exists(
    trainerFilter
  ).session(session)

  if (existingTrainer) {

    throw createError(
      'Email belongs to another trainer',
      409
    )

  }

}

// ========================================
// CREATE NOTIFICATION
// ========================================

async function createNotification(
  {
    recipientId,
    senderId,
    type,
    title,
    message,
    referenceId
  },
  session
) {

  await Notification.create(

    [{
      recipientId,

      recipientRole: 'trainer',

      senderId,

      type,

      title,

      message,

      referenceModel: 'Trainer',

      referenceId,

      targetPage: 'profile',

      priority: 'Normal'
    }],

    { session }

  )

}

// ========================================
// FORMAT TRAINER RESPONSE
// ========================================

function formatTrainer(trainer, account = null) {

  const data = typeof trainer.toObject === 'function'
    ? trainer.toObject()
    : { ...trainer }

  delete data.imagePublicId

  delete data.password

  delete data.tokenVersion

  return {

    ...data,

    hasLoginAccount: Boolean(data.userId),

    account: account
      ? {
          id: account._id,
          email: account.email,
          isActive: account.isActive === true,
          isVerified: account.isVerified === true,
          mustChangePassword:
            account.mustChangePassword === true,
          lastLoginAt:
            account.lastLoginAt || null
        }
      : null

  }

}

// ========================================
// GET TRAINER ACCOUNT
// ========================================

async function getTrainerAccount(trainer) {

  if (!trainer.userId) {

    return null

  }

  return User.findOne({
    _id: trainer.userId,
    role: 'trainer'
  })
    .select(ACCOUNT_FIELDS)
    .lean()

}

// ========================================
// HANDLE CONTROLLER ERRORS
// ========================================

function handleTrainerError(res, error, message) {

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

  if (
    error.name === 'VersionError' ||
    error.code === 11000
  ) {

    return res.status(409).json({
      success: false,
      message:
        'Trainer record conflicts with an existing record. Please refresh and try again.'
    })

  }

  if (
    error.name === 'DocumentNotFoundError'
  ) {

    return res.status(404).json({
      success: false,
      message: 'Trainer not found'
    })

  }

  if (
    error.name === 'ValidationError' ||
    error.name === 'CastError'
  ) {

    return res.status(400).json({
      success: false,
      message: 'Invalid trainer data'
    })

  }

  console.error(message, error.name, error.code || '')
  return res.status(500).json({ success: false, message })

}

// ========================================
// GET PUBLIC TRAINERS
// ========================================

export async function getPublicTrainers(req, res) {

  try {

    return await publicList(req, res, 'trainers', Trainer.find({

      status: 'Available',

      $or: [
        { employmentStatus: 'Active' },
        { employmentStatus: { $exists: false } }
      ]

    })

      .select(PUBLIC_FIELDS)

      .sort({ name: 1, _id: 1 }), 'totalTrainers')

  } catch (error) {

    return handleTrainerError(
      res,
      error,
      'Unable to fetch trainers'
    )

  }

}

// ========================================
// GET ALL TRAINERS - ADMIN
// ========================================

export async function getTrainers(req, res) {

  try {

    requireAdmin(req)

    const {
      search = '',
      status = '',
      employmentStatus = '',
      page = '1',
      limit = '20'
    } = req.query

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
      !Number.isInteger(pageLimit) ||
      pageLimit < 1 ||
      pageLimit > 100
    ) {

      throw createError('Invalid pagination')

    }

    if (
      typeof search !== 'string' ||
      search.length > 100
    ) {

      throw createError('Invalid search value')

    }

    const filter = {}

    // ====================================
    // SEARCH TRAINERS
    // ====================================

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
        },

        {
          email: {
            $regex: safeSearch,
            $options: 'i'
          }
        }

      ]

    }

    // ====================================
    // FILTER AVAILABILITY
    // ====================================

    if (status !== '') {

      if (
        !['Available', 'Unavailable'].includes(
          status
        )
      ) {

        throw createError('Invalid trainer status')

      }

      filter.status = status

    }

    // ====================================
    // FILTER EMPLOYMENT STATUS
    // ====================================

    if (employmentStatus !== '') {

      if (
        !['Active', 'Inactive'].includes(
          employmentStatus
        )
      ) {

        throw createError(
          'Invalid employment status'
        )

      }

      if (employmentStatus === 'Active') {

        filter.$and = [{
          $or: [
            { employmentStatus: 'Active' },
            {
              employmentStatus: {
                $exists: false
              }
            }
          ]
        }]

      } else {

        filter.employmentStatus = 'Inactive'

      }

    }

    // ====================================
    // GET TRAINERS
    // ====================================

    const [trainers, totalTrainers] =
      await Promise.all([

        Trainer.find(filter)

          .sort({ createdAt: -1, _id: -1 })

          .skip((currentPage - 1) * pageLimit)

          .limit(pageLimit)

          .lean(),

        Trainer.countDocuments(filter)

      ])

    // ====================================
    // GET LINKED LOGIN ACCOUNTS
    // ====================================

    const userIds = trainers

      .map(trainer => trainer.userId)

      .filter(Boolean)

    const accounts = await User.find({

      _id: { $in: userIds },

      role: 'trainer'

    })

      .select(ACCOUNT_FIELDS)

      .lean()

    const accountMap = new Map(

      accounts.map(account => [
        String(account._id),
        account
      ])

    )

    // ====================================
    // COUNT ASSIGNED MEMBERS
    // ====================================

    const memberCounts = await Member.aggregate([

      {
        $match: {

          assignedTrainer: {
            $in: trainers.map(trainer => trainer._id)
          }

        }
      },

      {
        $group: {

          _id: '$assignedTrainer',

          count: { $sum: 1 }

        }
      }

    ])

    const memberCountMap = new Map(

      memberCounts.map(item => [
        String(item._id),
        item.count
      ])

    )

    const formattedTrainers = trainers.map(

      trainer => ({

        ...formatTrainer(
          trainer,
          accountMap.get(String(trainer.userId))
        ),

        assignedMembersCount:
          memberCountMap.get(String(trainer._id)) || 0

      })

    )

    return res.status(200).json({

      success: true,

      totalTrainers,

      currentPage,

      totalPages: Math.ceil(
        totalTrainers / pageLimit
      ),

      trainers: formattedTrainers

    })

  } catch (error) {

    return handleTrainerError(
      res,
      error,
      'Unable to fetch trainers'
    )

  }

}

// ========================================
// GET SINGLE TRAINER - ADMIN
// ========================================

export async function getTrainer(req, res) {

  try {

    requireAdmin(req)

    const { id } = req.params

    validateId(id)

    const trainer = await Trainer.findById(id)

      .lean()

    if (!trainer) {

      throw createError('Trainer not found', 404)

    }

    const [account, assignedMembersCount] =
      await Promise.all([

        getTrainerAccount(trainer),

        Member.countDocuments({
          assignedTrainer: trainer._id
        })

      ])

    return res.status(200).json({

      success: true,

      trainer: {

        ...formatTrainer(trainer, account),

        assignedMembersCount

      }

    })

  } catch (error) {

    return handleTrainerError(
      res,
      error,
      'Unable to fetch trainer'
    )

  }

}

// ========================================
// ADD TRAINER
// ========================================

export async function addTrainer(req, res) {

  let uploadedImage = null

  let databaseWriteStarted = false

  try {

    requireAdmin(req)

    const body = req.body || {}

    const createLoginAccount = parseBoolean(

      body.createLoginAccount ?? false,

      'createLoginAccount'

    )

    const data = normalizeTrainer({

      email: '',

      phone: '',

      image: '',

      status: 'Available',

      bio: '',

      qualifications: [],

      joiningDate: new Date(),

      ...pickFields(body, TRAINER_FIELDS),

      ...(req.file ? { image: '' } : {})

    })

    let hashedPassword = null

    // ====================================
    // VALIDATE LOGIN ACCOUNT
    // ====================================

    if (createLoginAccount) {

      if (!data.email) {

        throw createError(
          'Email is required for trainer login'
        )

      }

      validatePassword(body.password)

      const emailVerified = parseBoolean(

        body.emailOwnershipConfirmed ?? false,

        'emailOwnershipConfirmed'

      )

      if (!emailVerified) {

        throw createError(
          'Confirm trainer email ownership before creating login credentials'
        )

      }

      hashedPassword = await bcrypt.hash(
        body.password,
        BCRYPT_ROUNDS
      )

    }

    // ====================================
    // UPLOAD IMAGE
    // ====================================

    if (req.file) {

      uploadedImage = await uploadImage(req.file)

      data.image = uploadedImage.secure_url

      validateImageUrl(data.image)

    }

    let trainerResult

    let accountResult = null

    // ====================================
    // CREATE TRAINER TRANSACTION
    // ====================================

    databaseWriteStarted = true

    await mongoose.connection.transaction(

      async session => {

        accountResult = null

        await checkEmailAvailability(
          data.email,
          session
        )

        // ==================================
        // CREATE USER LOGIN ACCOUNT
        // ==================================

        if (createLoginAccount) {

          const [account] = await User.create(

            [{
              name: data.name,

              email: data.email,

              password: hashedPassword,

              role: 'trainer',

              isVerified: true,

              isActive: true,

              mustChangePassword: true,

              tokenVersion: 0,

              membershipPromptSeen: true,

              createdBy: req.user._id
            }],

            { session }

          )

          accountResult = account

        }

        // ==================================
        // CREATE TRAINER PROFILE
        // ==================================

        const [trainer] = await Trainer.create(

          [{
            ...data,

            userId: accountResult?._id,

            imagePublicId:
              uploadedImage?.public_id || '',

            employmentStatus: 'Active',

            createdBy: req.user._id,

            updatedBy: req.user._id
          }],

          { session }

        )

        trainerResult = trainer

        // ==================================
        // ACCOUNT CREATED NOTIFICATION
        // ==================================

        if (accountResult) {

          await createNotification({

            recipientId: accountResult._id,

            senderId: req.user._id,

            type: 'AccountCreated',

            title: 'Trainer Account Created',

            message:
              'Your trainer account has been created. Change your temporary password before accessing your dashboard.',

            referenceId: trainer._id

          }, session)

        }

      }

    )

    uploadedImage = null

    return res.status(201).json({

      success: true,

      message: createLoginAccount

        ? 'Trainer and login account created successfully'

        : 'Trainer added successfully',

      trainer: formatTrainer(
        trainerResult,
        accountResult
      )

    })

  } catch (error) {

    if (
      uploadedImage &&
      (
        !databaseWriteStarted ||
        error.name === 'ValidationError' ||
        error.code === 11000 ||
        [400, 404, 409].includes(error.status)
      )
    ) {

      await cleanupImage(
        uploadedImage.public_id
      )

    }

    return handleTrainerError(
      res,
      error,
      'Unable to add trainer'
    )

  }

}

// ========================================
// UPDATE TRAINER - ADMIN
// ========================================

export async function updateTrainer(req, res) {

  let uploadedImage = null

  let databaseWriteStarted = false

  let oldImagePublicId = ''

  let newImagePublicId = ''

  try {

    requireAdmin(req)

    const { id } = req.params

    validateId(id)

    const updates = pickFields(
      req.body,
      TRAINER_FIELDS
    )

    if (req.file) {

      updates.image = ''

    }

    if (Object.keys(updates).length === 0) {

      throw createError(
        'No valid fields to update'
      )

    }

    if (req.file) {

      uploadedImage = await uploadImage(req.file)

      updates.image = uploadedImage.secure_url

    }

    let trainerResult

    let accountResult = null

    databaseWriteStarted = true

    await mongoose.connection.transaction(

      async session => {

        accountResult = null

        const trainer = await Trainer.findById(id)

          .select('+imagePublicId')

          .session(session)

        if (!trainer) {

          throw createError('Trainer not found', 404)

        }

        oldImagePublicId =
          trainer.imagePublicId || ''

        const oldImage = trainer.image || ''

        const normalized = normalizeTrainer({

          ...trainer.toObject(),

          ...updates

        })

        // ==================================
        // PROTECT LINKED LOGIN EMAIL
        // ==================================

        if (
          trainer.userId &&
          normalized.email !== trainer.email
        ) {

          throw createError(
            'Use the dedicated verified email change process for linked trainer accounts',
            409
          )

        }

        if (
          normalized.email !== trainer.email
        ) {

          await checkEmailAvailability(

            normalized.email,

            session,

            trainer._id,

            trainer.userId

          )

        }

        // ==================================
        // UPDATE TRAINER FIELDS
        // ==================================

        for (const field of Object.keys(updates)) {

          trainer[field] = normalized[field]

        }

        if (uploadedImage) {

          trainer.imagePublicId =
            uploadedImage.public_id

        } else if (

          Object.hasOwn(updates, 'image') &&

          normalized.image !== oldImage

        ) {

          trainer.imagePublicId = ''

        }

        trainer.updatedBy = req.user._id

        await trainer.save({ session })

        newImagePublicId =
          trainer.imagePublicId || ''

        // ==================================
        // SYNCHRONIZE LINKED USER NAME
        // ==================================

        if (trainer.userId) {

          accountResult = await User.findOneAndUpdate(

            {
              _id: trainer.userId,
              role: 'trainer'
            },

            {
              $set: {
                name: trainer.name
              }
            },

            {
              returnDocument: 'after',
              runValidators: true,
              session
            }

          ).select(ACCOUNT_FIELDS)

          if (!accountResult) {

            throw createError(
              'Linked trainer account not found',
              409
            )

          }

        }

        trainerResult = trainer

      }

    )

    uploadedImage = null

    // ====================================
    // CLEANUP PREVIOUS IMAGE
    // ====================================

    if (
      oldImagePublicId &&
      oldImagePublicId !== newImagePublicId
    ) {

      await cleanupImage(oldImagePublicId)

    }

    return res.status(200).json({

      success: true,

      message: 'Trainer updated successfully',

      trainer: formatTrainer(
        trainerResult,
        accountResult
      )

    })

  } catch (error) {

    if (
      uploadedImage &&
      (
        !databaseWriteStarted ||
        error.name === 'ValidationError' ||
        error.name === 'VersionError' ||
        error.code === 11000 ||
        [400, 404, 409].includes(error.status)
      )
    ) {

      await cleanupImage(
        uploadedImage.public_id
      )

    }

    return handleTrainerError(
      res,
      error,
      'Unable to update trainer'
    )

  }

}

// ========================================
// CREATE LOGIN FOR EXISTING TRAINER
// ========================================

export async function createTrainerAccount(req, res) {

  try {

    requireAdmin(req)

    const { id } = req.params

    validateId(id)

    const {
      email,
      password,
      emailOwnershipConfirmed = false
    } = req.body || {}

    const normalizedEmail =
      normalizeEmail(email)

    validatePassword(password)

    if (
      !parseBoolean(
        emailOwnershipConfirmed,
        'emailOwnershipConfirmed'
      )
    ) {

      throw createError(
        'Trainer email ownership must be confirmed'
      )

    }

    const hashedPassword = await bcrypt.hash(
      password,
      BCRYPT_ROUNDS
    )

    let trainerResult

    let accountResult

    await mongoose.connection.transaction(

      async session => {

        const trainer = await Trainer.findById(id)

          .session(session)

        if (!trainer) {

          throw createError('Trainer not found', 404)

        }

        if (trainer.userId) {

          throw createError(
            'Trainer already has a login account',
            409
          )

        }

        if (
          trainer.employmentStatus !== 'Active'
        ) {

          throw createError(
            'Trainer employment must be active',
            409
          )

        }

        await checkEmailAvailability(

          normalizedEmail,

          session,

          trainer._id

        )

        const [account] = await User.create(

          [{
            name: trainer.name,

            email: normalizedEmail,

            password: hashedPassword,

            role: 'trainer',

            isVerified: true,

            isActive: true,

            mustChangePassword: true,

            membershipPromptSeen: true,

            tokenVersion: 0,

            createdBy: req.user._id
          }],

          { session }

        )

        trainer.userId = account._id

        trainer.email = normalizedEmail

        trainer.updatedBy = req.user._id

        await trainer.save({ session })

        await createNotification({

          recipientId: account._id,

          senderId: req.user._id,

          type: 'AccountCreated',

          title: 'Login Account Created',

          message:
            'Your trainer login account is ready. Please change your temporary password after login.',

          referenceId: trainer._id

        }, session)

        trainerResult = trainer

        accountResult = account

      }

    )

    return res.status(201).json({

      success: true,

      message:
        'Trainer login account created successfully',

      trainer: formatTrainer(
        trainerResult,
        accountResult
      )

    })

  } catch (error) {

    return handleTrainerError(
      res,
      error,
      'Unable to create trainer account'
    )

  }

}

// ========================================
// ENABLE OR DISABLE TRAINER LOGIN
// ========================================

export async function updateTrainerAccountStatus(
  req,
  res
) {

  try {

    requireAdmin(req)

    const { id } = req.params

    validateId(id)

    const isActive = parseBoolean(

      req.body?.isActive,

      'isActive'

    )

    let accountResult

    let trainerResult

    await mongoose.connection.transaction(

      async session => {

        const trainer = await Trainer.findById(id)

          .session(session)

        if (!trainer) {

          throw createError('Trainer not found', 404)

        }

        if (!trainer.userId) {

          throw createError(
            'Trainer does not have a login account',
            409
          )

        }

        if (
          isActive &&
          trainer.employmentStatus !== 'Active'
        ) {

          throw createError(
            'Inactive trainers cannot have login access',
            409
          )

        }

        const account = await User.findOne({

          _id: trainer.userId,

          role: 'trainer'

        })

          .select('+tokenVersion')

          .session(session)

        if (!account) {

          throw createError(
            'Trainer account not found',
            404
          )

        }

        if (isActive && account.isVerified !== true) {

          throw createError(
            'Trainer email ownership must be verified',
            409
          )

        }

        if (account.isActive !== isActive) {

          const version =
            account.tokenVersion ?? 0

          if (
            !Number.isSafeInteger(version) ||
            version < 0 ||
            version >= Number.MAX_SAFE_INTEGER
          ) {

            throw createError(
              'Invalid account session version',
              409
            )

          }

          account.isActive = isActive

          account.disabledAt =
            isActive ? null : new Date()

          account.disabledBy =
            isActive ? null : req.user._id

          account.tokenVersion = version + 1

          await account.save({ session })

          await createNotification({

            recipientId: account._id,

            senderId: req.user._id,

            type: 'AccountUpdated',

            title: 'Account Status Updated',

            message: isActive

              ? 'Your trainer login account has been enabled.'

              : 'Your trainer login account has been disabled.',

            referenceId: trainer._id

          }, session)

        }

        trainer.updatedBy = req.user._id

        await trainer.save({ session })

        accountResult = account

        trainerResult = trainer

      }

    )

    return res.status(200).json({

      success: true,

      message: isActive

        ? 'Trainer account enabled successfully'

        : 'Trainer account disabled successfully',

      trainer: formatTrainer(
        trainerResult,
        accountResult
      )

    })

  } catch (error) {

    return handleTrainerError(
      res,
      error,
      'Unable to update trainer account status'
    )

  }

}

// ========================================
// RESET TRAINER PASSWORD - ADMIN
// ========================================

export async function resetTrainerPassword(req, res) {

  try {

    requireAdmin(req)

    res.set('Cache-Control', 'no-store')

    const { id } = req.params

    validateId(id)

    const {
      password,
      confirmPassword
    } = req.body || {}

    validatePassword(password)

    if (password !== confirmPassword) {

      throw createError('Passwords do not match')

    }

    const hashedPassword = await bcrypt.hash(
      password,
      BCRYPT_ROUNDS
    )

    await mongoose.connection.transaction(

      async session => {

        const trainer = await Trainer.findById(id)

          .session(session)

        if (!trainer) {

          throw createError('Trainer not found', 404)

        }

        if (!trainer.userId) {

          throw createError(
            'Trainer does not have a login account',
            409
          )

        }

        const account = await User.findOne({

          _id: trainer.userId,

          role: 'trainer'

        })

          .select('+password +tokenVersion')

          .session(session)

        if (!account) {

          throw createError(
            'Trainer account not found',
            404
          )

        }

        const samePassword = await bcrypt.compare(

          password,

          account.password

        )

        if (samePassword) {

          throw createError(
            'Temporary password must be different from the current password'
          )

        }

        const version =
          account.tokenVersion ?? 0

        if (
          !Number.isSafeInteger(version) ||
          version < 0 ||
          version >= Number.MAX_SAFE_INTEGER
        ) {

          throw createError(
            'Invalid account session version',
            409
          )

        }

        // ==================================
        // RESET PASSWORD
        // ==================================

        account.password = hashedPassword

        account.mustChangePassword = true

        account.passwordChangedAt = new Date()

        account.tokenVersion = version + 1

        await account.save({ session })

        // ==================================
        // NOTIFY TRAINER
        // ==================================

        await createNotification({

          recipientId: account._id,

          senderId: req.user._id,

          type: 'AccountUpdated',

          title: 'Password Reset',

          message:
            'Your administrator has reset your password. Contact the administrator for your temporary credentials.',

          referenceId: trainer._id

        }, session)

      }

    )

    return res.status(200).json({

      success: true,

      message:
        'Trainer password reset successfully. Previous sessions have been invalidated.',

      mustChangePassword: true

    })

  } catch (error) {

    return handleTrainerError(
      res,
      error,
      'Unable to reset trainer password'
    )

  }

}

// ========================================
// UPDATE TRAINER EMPLOYMENT STATUS
// ========================================

export async function updateTrainerEmploymentStatus(
  req,
  res
) {

  try {

    requireAdmin(req)

    const { id } = req.params

    validateId(id)

    const { employmentStatus } = req.body || {}

    if (
      !['Active', 'Inactive'].includes(
        employmentStatus
      )
    ) {

      throw createError(
        'Invalid employment status'
      )

    }

    let trainerResult

    let accountResult = null

    await mongoose.connection.transaction(

      async session => {

        accountResult = null

        const trainer = await Trainer.findById(id)

          .session(session)

        if (!trainer) {

          throw createError('Trainer not found', 404)

        }

        // ==================================
        // CHECK ASSIGNED MEMBERS
        // ==================================

        if (employmentStatus === 'Inactive') {

          const assignedMembers = await Member.exists({

            assignedTrainer: trainer._id

          }).session(session)

          if (assignedMembers) {

            throw createError(
              'Transfer or unassign all members before deactivating this trainer',
              409
            )

          }

          trainer.status = 'Unavailable'

        }

        trainer.employmentStatus =
          employmentStatus

        trainer.updatedBy = req.user._id

        // ==================================
        // DISABLE LINKED ACCOUNT
        // ==================================

        if (trainer.userId) {

          const account = await User.findOne({

            _id: trainer.userId,

            role: 'trainer'

          })

            .select('+tokenVersion')

            .session(session)

          if (!account) {

            throw createError(
              'Linked trainer account not found',
              409
            )

          }

          if (
            employmentStatus === 'Inactive' &&
            account.isActive !== false
          ) {

            const version =
              account.tokenVersion ?? 0

            if (
              !Number.isSafeInteger(version) ||
              version < 0 ||
              version >= Number.MAX_SAFE_INTEGER
            ) {

              throw createError(
                'Invalid account session version',
                409
              )

            }

            account.isActive = false

            account.disabledAt = new Date()

            account.disabledBy = req.user._id

            account.tokenVersion = version + 1

            await account.save({ session })

          }

          accountResult = account

        }

        await trainer.save({ session })

        trainerResult = trainer

      }

    )

    return res.status(200).json({

      success: true,

      message:
        'Trainer employment status updated successfully',

      trainer: formatTrainer(
        trainerResult,
        accountResult
      )

    })

  } catch (error) {

    return handleTrainerError(
      res,
      error,
      'Unable to update employment status'
    )

  }

}

// ========================================
// GET MY TRAINER PROFILE
// ========================================

export async function getMyTrainerProfile(req, res) {

  try {

    requireTrainer(req)

    const trainer = await Trainer.findOne({

      _id: req.trainer._id,

      userId: req.user._id,

      employmentStatus: 'Active'

    }).lean()

    if (!trainer) {

      throw createError('Trainer profile not found', 404)

    }

    const assignedMembersCount =
      await Member.countDocuments({

        assignedTrainer: trainer._id

      })

    return res.status(200).json({

      success: true,

      trainer: {

        ...formatTrainer(trainer, req.user),

        assignedMembersCount

      }

    })

  } catch (error) {

    return handleTrainerError(
      res,
      error,
      'Unable to fetch trainer profile'
    )

  }

}

// ========================================
// UPDATE MY TRAINER PROFILE
// ========================================

export async function updateMyTrainerProfile(req, res) {

  let uploadedImage = null

  let databaseWriteStarted = false

  try {

    requireTrainer(req)

    // Trainers cannot change their role,
    // employment, login email or qualifications.

    const allowedFields = [

      'phone',

      'bio',

      'image'

    ]

    const updates = pickFields(

      req.body,

      allowedFields

    )

    if (req.file) {

      updates.image = ''

    }

    if (Object.keys(updates).length === 0) {

      throw createError(
        'No valid profile fields to update'
      )

    }

    const trainer = await Trainer.findOne({

      _id: req.trainer._id,

      userId: req.user._id,

      employmentStatus: 'Active'

    }).select('+imagePublicId')

    if (!trainer) {

      throw createError('Trainer profile not found', 404)

    }

    const oldImagePublicId =
      trainer.imagePublicId || ''

    const oldImage = trainer.image || ''

    const data = normalizeTrainer({

      ...trainer.toObject(),

      ...updates

    })

    if (req.file) {

      uploadedImage = await uploadImage(req.file)

      data.image = uploadedImage.secure_url

      validateImageUrl(data.image)

    }

    for (const field of Object.keys(updates)) {

      trainer[field] = data[field]

    }

    if (uploadedImage) {

      trainer.imagePublicId =
        uploadedImage.public_id

    } else if (

      Object.hasOwn(updates, 'image') &&

      data.image !== oldImage

    ) {

      trainer.imagePublicId = ''

    }

    trainer.updatedBy = req.user._id

    databaseWriteStarted = true

    await trainer.save()

    uploadedImage = null

    if (
      oldImagePublicId &&
      oldImagePublicId !== trainer.imagePublicId
    ) {

      await cleanupImage(oldImagePublicId)

    }

    return res.status(200).json({

      success: true,

      message: 'Profile updated successfully',

      trainer: formatTrainer(
        trainer,
        req.user
      )

    })

  } catch (error) {

    if (
      uploadedImage &&
      (
        !databaseWriteStarted ||
        error.name === 'ValidationError' ||
        error.name === 'VersionError' ||
        error.name === 'DocumentNotFoundError'
      )
    ) {

      await cleanupImage(
        uploadedImage.public_id
      )

    }

    return handleTrainerError(
      res,
      error,
      'Unable to update trainer profile'
    )

  }

}

// ========================================
// DELETE TRAINER - SAFE ARCHIVING
// ========================================

export async function deleteTrainer(req, res) {

  try {

    requireAdmin(req)

    const { id } = req.params

    validateId(id)

    await mongoose.connection.transaction(

      async session => {

        const trainer = await Trainer.findById(id)

          .session(session)

        if (!trainer) {

          throw createError('Trainer not found', 404)

        }

        // ==================================
        // REQUIRE UNAVAILABLE STATUS
        // ==================================

        if (trainer.status !== 'Unavailable') {

          throw createError(
            'Set trainer status to Unavailable before removing',
            409
          )

        }

        // ==================================
        // PROTECT ASSIGNED MEMBERS
        // ==================================

        const assignedMembers = await Member.exists({

          assignedTrainer: trainer._id

        }).session(session)

        if (assignedMembers) {

          throw createError(
            'Transfer or unassign all members before removing this trainer',
            409
          )

        }

        // ==================================
        // DISABLE LINKED USER ACCOUNT
        // ==================================

        if (trainer.userId) {

          const account = await User.findOne({

            _id: trainer.userId,

            role: 'trainer'

          })

            .select('+tokenVersion')

            .session(session)

          if (!account) {

            throw createError(
              'Linked trainer account not found',
              409
            )

          }

          if (account.isActive !== false) {

            const version =
              account.tokenVersion ?? 0

            if (
              !Number.isSafeInteger(version) ||
              version < 0 ||
              version >= Number.MAX_SAFE_INTEGER
            ) {

              throw createError(
                'Invalid account session version',
                409
              )

            }

            account.isActive = false

            account.disabledAt = new Date()

            account.disabledBy = req.user._id

            account.tokenVersion = version + 1

            await account.save({ session })

          }

        }

        // ==================================
        // ARCHIVE TRAINER
        // ==================================

        // Preserve attendance, assignments
        // and historical trainer references.

        trainer.employmentStatus = 'Inactive'

        trainer.status = 'Unavailable'

        trainer.updatedBy = req.user._id

        await trainer.save({ session })

      }

    )

    return res.status(200).json({

      success: true,

      message: 'Trainer archived successfully',

      archived: true

    })

  } catch (error) {

    return handleTrainerError(
      res,
      error,
      'Unable to remove trainer'
    )

  }

}