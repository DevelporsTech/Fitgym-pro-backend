import { invalidateReads } from './utils/publicDelivery.js'
import generateToken from './utils/generateToken.js'
import jwt from 'jsonwebtoken'
import 'dotenv/config'

import express from 'express'
import cors from 'cors'
import mongoose from 'mongoose'
import multer from 'multer'

// ========================================
// DATABASE CONNECTION
// ========================================

import connectDB from './utils/mongodb.js'

// ========================================
// AUTHENTICATION ROUTES
// ========================================

import authRoutes
  from './routes/authRoutes.js'

import passwordResetRoutes
  from './routes/passwordResetRoutes.js'

// ========================================
// GYM MANAGEMENT ROUTES
// ========================================

import memberRoutes
  from './routes/memberRoutes.js'

import planRoutes
  from './routes/planRoutes.js'

import paymentRoutes
  from './routes/paymentRoutes.js'

import attendanceRoutes
  from './routes/attendanceRoutes.js'

import trainerRoutes
  from './routes/trainerRoutes.js'

import complaintRoutes
  from './routes/complaintRoutes.js'

import settingsRoutes
  from './routes/settingsRoutes.js'

import galleryRoutes
  from './routes/galleryRoutes.js'

// ========================================
// FITNESS LIBRARY ROUTES
// ========================================

import exerciseRoutes
  from './routes/exerciseRoutes.js'

import workoutRoutes
  from './routes/workoutRoutes.js'

import dietPlanRoutes
  from './routes/dietRoutes.js'

// ========================================
// GUARDIAN APPROVAL ROUTES
// ========================================

import guardianApprovalRoutes
  from './routes/guardianApprovalRoutes.js'

// ========================================
// ASSIGNMENT ROUTES
// ========================================

import assignmentRoutes
  from './routes/assignmentRoutes.js'

// ========================================
// NOTIFICATION ROUTES
// ========================================

import notificationRoutes
  from './routes/notificationRoutes.js'

// ========================================
// CHATBOT ROUTES
// ========================================

import chatbotRoutes
  from './routes/chatbotRoutes.js'

// ========================================
// DATABASE MODELS
// ========================================

import User from './models/User.js'
import Member from './models/Member.js'
import Plan from './models/Plan.js'
import Otp from './models/Otp.js'
import Payment from './models/Payment.js'
import Attendance from './models/Attendance.js'
import Trainer from './models/Trainer.js'
import Complaint from './models/Complaint.js'
import Settings from './models/Settings.js'
import Gallery from './models/Gallery.js'

import PasswordReset
  from './models/PasswordReset.js'

import Exercise
  from './models/Exercise.js'

import GuardianApproval
  from './models/GuardianApproval.js'

import Workout
  from './models/Workout.js'

import DietPlan
  from './models/DietPlan.js'

import Assignment
  from './models/Assignment.js'

import Notification
  from './models/Notification.js'

// ========================================
// INITIALIZE EXPRESS
// ========================================

const app = express()

const port = Number(
  process.env.PORT || 5051
)

const isVercel =
  process.env.VERCEL === '1'

const isProduction =
  process.env.NODE_ENV === 'production' ||
  isVercel

let server = null

let shuttingDown = false

let initializationPromise = null

let modelsInitialized = false

// ========================================
// DATABASE MODEL REGISTRY
// ========================================

const databaseModels = {

  User,

  Member,

  Plan,

  Otp,

  Payment,

  Attendance,

  Trainer,

  Complaint,

  Settings,

  Gallery,

  PasswordReset,

  Exercise,

  GuardianApproval,

  Workout,

  DietPlan,

  Assignment,

  Notification

}

// ========================================
// ERROR LOGGING
// ========================================

function logError(message, error) {

  console.error(

    message,

    error?.name || 'Error',

    error?.code || '',

    !isProduction
      ? error?.type || ''
      : ''

  )

}

// ========================================
// VALIDATE ENVIRONMENT VARIABLES
// ========================================

function validateEnvironment() {

  const required = [

    'MONGO_URI',

    'JWT_SECRET',

    'OTP_SECRET'

  ]

  if (isProduction) {

    required.push(

      'FRONTEND_URL',
      'GUARDIAN_APPROVAL_URL',

      'EMAIL_USER',

      'EMAIL_PASS',

      'CLOUDINARY_CLOUD_NAME',

      'CLOUDINARY_API_KEY',

      'CLOUDINARY_API_SECRET'

    )

  }

  const missing = required.filter(

    key => !process.env[key]?.trim()

  )

  if (missing.length > 0) {

    throw new Error(

      'Missing environment variables: ' +

      missing.join(', ')

    )

  }

  if (isProduction) {
    const link = URL.parse(process.env.GUARDIAN_APPROVAL_URL)
    if (!link || link.protocol !== 'https:' || link.username || link.password || link.hash) {
      throw new Error('Invalid HTTPS guardian approval URL')
    }
  }

  // Exercise the configured lifetime at startup before accepting logins.
  const probe = jwt.decode(generateToken('configuration-check'))
  if (!Number.isSafeInteger(probe?.exp) || probe.exp <= probe.iat) {
    throw new Error('JWT_EXPIRES_IN must be a positive duration')
  }

  // Validate server port

  if (

    !Number.isInteger(port) ||

    port < 1 ||

    port > 65535

  ) {

    throw new Error(
      'Invalid PORT configuration'
    )

  }

  // Production configuration

  if (isProduction) {

    if (

      process.env.JWT_SECRET.trim().length < 32 ||

      process.env.OTP_SECRET.trim().length < 32

    ) {

      throw new Error(

        'JWT_SECRET and OTP_SECRET must contain at least 32 characters'

      )

    }

    if (

      process.env.JWT_SECRET ===
      process.env.OTP_SECRET

    ) {

      throw new Error(

        'JWT_SECRET and OTP_SECRET must be different'

      )

    }

  }

}

validateEnvironment()

// ========================================
// INITIALIZE DATABASE MODELS
// ========================================

async function initializeModels() {

  if (modelsInitialized) return

  // Validate imported models

  for (const [name, model] of
    Object.entries(databaseModels)) {

    if (

      !model ||

      typeof model.init !== 'function' ||

      !model.modelName ||

      !model.schema

    ) {

      throw new TypeError(

        `${name} is not a valid Mongoose model. Check its default export.`

      )

    }

  }

  // Initialize models and configured indexes

  for (const [name, model] of
    Object.entries(databaseModels)) {

    try {

      await model.init()

      if (!isProduction) {

        console.log(
          `${name} model initialized successfully`
        )

      }

    } catch (error) {

      logError(

        `Failed to initialize ${name} model:`,

        error

      )

      throw error

    }

  }

  modelsInitialized = true

  console.log(
    'All database models initialized successfully'
  )

}

// ========================================
// ENSURE DATABASE CONNECTION
// ========================================

async function ensureDatabaseReady() {

  if (initializationPromise) {

    return initializationPromise

  }

  if (

    mongoose.connection.readyState === 1 &&

    modelsInitialized

  ) {

    return

  }

  initializationPromise = (async () => {

    if (mongoose.connection.readyState !== 1) {

      await connectDB()

    }

    if (mongoose.connection.readyState !== 1) {

      throw new Error(
        'Database connection unavailable'
      )

    }

    await initializeModels()

  })()

  try {

    await initializationPromise

  } finally {

    initializationPromise = null

  }

}

// ========================================
// EXPRESS CONFIGURATION
// ========================================

app.disable('x-powered-by')
app.use((_req, res, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(_req.method)) res.once('finish', invalidateReads)
  res.set('X-Robots-Tag', 'noindex, nofollow')
  next()
})

// Preserve existing single-proxy configuration

if (isProduction) {

  app.set('trust proxy', 1)

}

// ========================================
// FRONTEND ORIGIN CONFIGURATION
// ========================================

const configuredOrigins = (

  process.env.FRONTEND_URL || ''

)

  .split(',')

  .map(origin =>

    origin.trim().replace(/\/+$/, '')

  )

  .filter(Boolean)

// Validate configured frontend origins

for (const origin of configuredOrigins) {

  let url

  try {

    url = new URL(origin)

  } catch {

    throw new Error(
      'Invalid FRONTEND_URL configuration'
    )

  }

  if (

    url.origin !== origin ||

    !['http:', 'https:'].includes(url.protocol)

  ) {

    throw new Error(

      'FRONTEND_URL must contain valid origins'

    )

  }

  if (

    isProduction &&

    url.protocol !== 'https:'

  ) {

    throw new Error(

      'Production frontend must use HTTPS'

    )

  }

}

if (

  isProduction &&

  configuredOrigins.length === 0

) {

  throw new Error(

    'At least one production frontend origin is required'

  )

}

// ========================================
// ALLOWED FRONTEND ORIGINS
// ========================================

const allowedOrigins = new Set([

  ...(!isProduction ? [

    'http://localhost:5173',

    'http://127.0.0.1:5173',

    'http://localhost:5174',

    'http://127.0.0.1:5174'

  ] : []),

  ...configuredOrigins

])

// ========================================
// RESPONSE HEADERS
// ========================================

app.use((req, res, next) => {

  res.setHeader(

    'X-Content-Type-Options',

    'nosniff'

  )

  res.setHeader(

    'X-Frame-Options',

    'DENY'

  )

  res.setHeader(

    'Referrer-Policy',

    'no-referrer'

  )

  res.setHeader(

    'Cache-Control',

    'no-store'

  )

  next()

})

// ========================================
// DEVELOPMENT REQUEST LOGGING
// ========================================

app.use((req, res, next) => {

  if (!isProduction) {

    const start = Date.now()

    res.once('finish', () => {

      const duration = Date.now() - start

      console.log(

        `${req.method} ${req.path} ${res.statusCode} ${duration}ms`

      )

    })

  }

  next()

})

// ========================================
// CORS CONFIGURATION
// ========================================

app.use(cors({

  origin(origin, callback) {

    if (

      !origin ||

      allowedOrigins.has(origin)

    ) {

      return callback(null, true)

    }

    const error = new Error(
      'Origin not allowed'
    )

    error.status = 403

    error.code = 'CORS_ORIGIN_DENIED'

    return callback(error)

  },

  methods: [

    'GET',

    'HEAD',

    'POST',

    'PUT',

    'PATCH',

    'DELETE',

    'OPTIONS'

  ],

  allowedHeaders: ['Content-Type', 'Authorization', 'If-None-Match'],
  exposedHeaders: ['ETag'],

  maxAge: 600

}))

// ========================================
// REQUEST BODY PARSERS
// ========================================

app.use(express.json({

  limit: '1mb'

}))

app.use(express.urlencoded({

  extended: true,

  limit: '1mb',

  parameterLimit: 1000

}))

// ========================================
// ROOT ROUTE
// ========================================

app.get('/', (req, res) => {

  return res.status(200).json({

    success: true,

    message: 'FitGym Pro Backend is running',

    version: '2.0'

  })

})

// ========================================
// API HEALTH CHECK
// ========================================

app.get('/api/health', async (req, res) => {

  try {

    if (!shuttingDown) {

      await ensureDatabaseReady()

    }

  } catch (error) {

    logError(

      'Health initialization failed:',

      error

    )

  }

  const connected =
    mongoose.connection.readyState === 1

  const healthy =

    connected &&

    modelsInitialized &&

    !shuttingDown

  return res.status(

    healthy ? 200 : 503

  ).json({

    success: healthy,

    message: healthy

      ? 'FitGym Pro API is healthy'

      : 'FitGym Pro API is temporarily unavailable',

    database: connected

      ? 'connected'

      : 'disconnected',

    timestamp: new Date().toISOString()

  })

})

// ========================================
// SERVER SHUTDOWN PROTECTION
// ========================================

app.use((req, res, next) => {

  if (shuttingDown) {

    res.setHeader('Retry-After', '3')

    return res.status(503).json({

      success: false,

      message:
        'Server is temporarily unavailable'

    })

  }

  next()

})

// ========================================
// DATABASE READINESS MIDDLEWARE
// ========================================

app.use('/api', async (req, res, next) => {

  try {

    await ensureDatabaseReady()

  } catch (error) {

    logError(

      'Database initialization failed:',

      error

    )

    res.setHeader(

      'Retry-After',

      '3'

    )

    return res.status(503).json({

      success: false,

      message:
        'Database temporarily unavailable. Please try again.'

    })

  }

  return next()

})

// ========================================
// AUTHENTICATION ROUTES
// ========================================

app.use(

  '/api/auth',

  passwordResetRoutes

)

app.use(

  '/api/auth',

  authRoutes

)

// ========================================
// MEMBER MANAGEMENT
// ========================================

app.use(

  '/api/members',

  memberRoutes

)

// ========================================
// MEMBERSHIP PLANS
// ========================================

app.use(

  '/api/plans',

  planRoutes

)

// ========================================
// PAYMENT MANAGEMENT
// ========================================

app.use(

  '/api/payments',

  paymentRoutes

)

// ========================================
// MEMBER ATTENDANCE
// ADMIN AND ASSIGNED TRAINERS
// ========================================

app.use(

  '/api/attendance',

  attendanceRoutes

)

// ========================================
// TRAINER MANAGEMENT
// ========================================

app.use(

  '/api/trainers',

  trainerRoutes

)

// ========================================
// COMPLAINT MANAGEMENT
// ========================================

app.use(

  '/api/complaints',

  complaintRoutes

)

// ========================================
// GYM SETTINGS
// ========================================

app.use(

  '/api/settings',

  settingsRoutes

)

// ========================================
// GALLERY MANAGEMENT
// ========================================

app.use(

  '/api/gallery',

  galleryRoutes

)

// ========================================
// EXERCISE LIBRARY
// ========================================

app.use(

  '/api/exercises',

  exerciseRoutes

)

// ========================================
// WORKOUT MANAGEMENT
// ========================================

app.use(

  '/api/workouts',

  workoutRoutes

)

// ========================================
// DIET PLAN MANAGEMENT
// ========================================

app.use(

  '/api/diet-plans',

  dietPlanRoutes

)

// ========================================
// GUARDIAN APPROVAL MANAGEMENT
// ========================================

app.use(

  '/api/guardian-approval',

  guardianApprovalRoutes

)

// ========================================
// ASSIGNMENT MANAGEMENT
// ========================================

// Trainer assignments
// Member assignments
// Shared exercise library
// Shared workout library
// Shared diet plan library
// Member feedback
// Trainer feedback
// Assignment statistics

app.use(

  '/api/assignments',

  assignmentRoutes

)

// ========================================
// NOTIFICATION MANAGEMENT
// ========================================

app.use(

  '/api/notifications',

  notificationRoutes

)

// ========================================
// CHATBOT
// ========================================

app.use(

  '/api/chatbot',

  chatbotRoutes

)

// ========================================
// ROUTE NOT FOUND
// ========================================

app.use((req, res) => {

  return res.status(404).json({

    success: false,

    message: 'API route not found'

  })

})

// ========================================
// GLOBAL ERROR HANDLER
// ========================================

app.use((error, req, res, next) => {

  if (res.headersSent) {

    return next(error)

  }

  logError(

    'Server error:',

    error

  )

  let status = [

    error.status,

    error.statusCode

  ].find(value =>

    Number.isInteger(value) &&

    value >= 400 &&

    value <= 599

  ) || 500

  let message

  // ========================================
  // MULTER UPLOAD ERRORS
  // ========================================

  if (error instanceof multer.MulterError) {

    status = [

      'LIMIT_FILE_SIZE',

      'LIMIT_FIELD_VALUE'

    ].includes(error.code)

      ? 413

      : 400

    const uploadMessages = {

      LIMIT_FILE_SIZE:
        'Image exceeds the allowed file size',

      LIMIT_FILE_COUNT:
        'Too many files uploaded',

      LIMIT_UNEXPECTED_FILE:
        'Unexpected upload field or too many files',

      LIMIT_FIELD_COUNT:
        'Too many form fields',

      LIMIT_FIELD_VALUE:
        'Form field is too large',

      LIMIT_PART_COUNT:
        'Too many multipart form parts',

      LIMIT_FIELD_KEY:
        'Form field name is too long'

    }

    message =

      uploadMessages[error.code] ||

      'Invalid file upload'

  }

  // ========================================
  // INVALID IMAGE TYPE
  // ========================================

  else if (

    error.code === 'INVALID_IMAGE_TYPE' ||

    error.message ===
      'Only JPG, PNG and WEBP images are allowed'

  ) {

    status = 415

    message =
      'Only JPG, PNG and WEBP images are allowed'

  }

  // ========================================
  // CORS ERROR
  // ========================================

  else if (

    error.code === 'CORS_ORIGIN_DENIED'

  ) {

    status = 403

    message = 'Origin not allowed'

  }

  // ========================================
  // INVALID JSON
  // ========================================

  else if (

    error.type === 'entity.parse.failed'

  ) {

    status = 400

    message = 'Invalid JSON request body'

  }

  // ========================================
  // REQUEST TOO LARGE
  // ========================================

  else if (

    error.type === 'entity.too.large'

  ) {

    status = 413

    message = 'Request size is too large'

  }

  // ========================================
  // DUPLICATE DATABASE RECORD
  // ========================================

  else if (error.code === 11000) {

    status = 409

    message =
      'A record with these unique details already exists'

  }

  // ========================================
  // DOCUMENT VERSION CONFLICT
  // ========================================

  else if (

    error.name === 'VersionError' ||

    error.name === 'DocumentNotFoundError'

  ) {

    status = 409

    message =
      'Record has changed. Refresh and try again.'

  }

  // ========================================
  // MONGOOSE VALIDATION ERROR
  // ========================================

  else if (

    error.name === 'ValidationError' ||

    error.name === 'CastError'

  ) {

    status = 400

    message = 'Invalid or missing data'

  }

  // ========================================
  // JWT AUTHENTICATION ERRORS
  // ========================================

  else if (

    error.name === 'TokenExpiredError' ||

    error.name === 'JsonWebTokenError' ||

    error.name === 'NotBeforeError'

  ) {

    status = 401

    message =
      'Invalid or expired session. Please login again.'

  }

  // ========================================
  // DATABASE CONNECTION ERRORS
  // ========================================

  else if (

    error.name === 'MongoServerSelectionError' ||

    error.name === 'MongooseServerSelectionError' ||

    error.name === 'MongoNetworkError'

  ) {

    status = 503

    message =
      'Database temporarily unavailable'

    res.setHeader(

      'Retry-After',

      '3'

    )

  }

  // ========================================
  // DEFAULT ERROR MESSAGES
  // ========================================

  const messages = {

    400: 'Invalid request',

    401: 'Authentication required',

    403: 'Access denied',

    404: 'Resource not found',

    405: 'Method not allowed',

    409: 'Record conflict',

    413: 'Request size is too large',

    415: 'Unsupported media type',

    422: 'Invalid request information',

    429: 'Too many requests',

    500: 'Internal server error',

    503: 'Service temporarily unavailable'

  }

  return res.status(status).json({

    success: false,

    message:

      message ||

      messages[status] ||

      'Unable to process request'

  })

})

// ========================================
// GRACEFUL SERVER SHUTDOWN
// ========================================

async function shutdown(signal) {

  if (shuttingDown) return

  shuttingDown = true

  console.log(

    `Received ${signal}. Shutting down...`

  )

  const timeout = setTimeout(() => {

    console.error(
      'Graceful shutdown timed out'
    )

    process.exit(1)

  }, 25000)

  timeout.unref()

  try {

    if (server) {

      await new Promise((resolve, reject) => {

        server.close(error => {

          if (error) {

            return reject(error)

          }

          resolve()

        })

        server.closeIdleConnections?.()

      })

    }

    await mongoose.disconnect()

    clearTimeout(timeout)

    console.log(
      'MongoDB connection closed'
    )

    console.log(
      'FitGym Pro Backend stopped successfully'
    )

    process.exit(0)

  } catch (error) {

    logError(

      'Shutdown error:',

      error

    )

    process.exit(1)

  }

}

// ========================================
// START BACKEND SERVER
// ========================================

async function startServer() {

  try {

    console.log('====================================')

    console.log('Starting FitGym Pro Backend V2')

    console.log('====================================')

    await ensureDatabaseReady()

    server = app.listen(

      port,

      '0.0.0.0',

      () => {

        console.log('====================================')

        console.log('FitGym Pro Backend Started')

        console.log('====================================')

        console.log(
          `Server running on port ${port}`
        )

        console.log(
          `Environment: ${process.env.NODE_ENV || 'development'}`
        )

        console.log(
          'MongoDB Connected Successfully'
        )

        if (!isProduction) {

          console.log(
            `Database: ${mongoose.connection.name}`
          )

        }

        console.log(
          'All Database Models Initialized'
        )

        console.log('====================================')

        console.log('REGISTERED ROUTERS')

        console.log('====================================')

        const registeredRoutes = [

          'Authentication',

          'Password Reset',

          'Members',

          'Membership Plans',

          'Payments',

          'Member Attendance',

          'Trainers',

          'Complaints',

          'Settings',

          'Gallery',

          'Exercises',

          'Workouts',

          'Diet Plans',

          'Guardian Approval',

          'Assignments',

          'Notifications',

          'Chatbot'

        ]

        for (const route of registeredRoutes) {

          console.log(`${route} Routes Loaded`)

        }

        console.log('====================================')

        console.log('API HEALTH')

        console.log('====================================')

        console.log(
          `http://localhost:${port}/api/health`
        )

        console.log('====================================')

        console.log('AUTHENTICATION')

        console.log('====================================')

        console.log('POST /api/auth/register')

        console.log('POST /api/auth/login')

        console.log('GET /api/auth/me')

        console.log('====================================')

        console.log('FITNESS LIBRARY')

        console.log('====================================')

        console.log('GET /api/exercises/public')

        console.log('GET /api/workouts/public')

        console.log('GET /api/diet-plans/public')

        console.log('====================================')

        console.log('TRAINER MANAGEMENT')

        console.log('====================================')

        console.log('GET /api/exercises/me')

        console.log('GET /api/workouts/me')

        console.log('GET /api/diet-plans/me')

        console.log('====================================')

        console.log('ASSIGNMENT MANAGEMENT')

        console.log('====================================')

        console.log(
          'GET /api/assignments/library?type=Exercise&memberId=<id>'
        )

        console.log(
          'GET /api/assignments/library?type=Workout'
        )

        console.log(
          'GET /api/assignments/library?type=DietPlan'
        )

        console.log(
          'GET /api/assignments/trainer'
        )

        console.log(
          'GET /api/assignments/me'
        )

        console.log(
          'GET /api/assignments/stats'
        )

        console.log(
          'POST /api/assignments'
        )

        console.log('====================================')

        console.log('FitGym Pro Backend Ready')

        console.log('====================================')

      }

    )

    // ========================================
    // SERVER STARTUP ERRORS
    // ========================================

    server.on('error', error => {

      if (error.code === 'EADDRINUSE') {

        console.error(

          `Port ${port} is already in use. Stop the previous server before restarting.`

        )

      } else {

        logError(

          'Server startup error:',

          error

        )

      }

      process.exit(1)

    })

    // ========================================
    // SHUTDOWN SIGNALS
    // ========================================

    process.once(

      'SIGTERM',

      () => shutdown('SIGTERM')

    )

    process.once(

      'SIGINT',

      () => shutdown('SIGINT')

    )

  } catch (error) {

    logError(

      'Startup failed:',

      error

    )

    process.exit(1)

  }

}

// ========================================
// LOCAL AND NON-SERVERLESS STARTUP
// ========================================

if (!isVercel) {

  startServer()

}

// ========================================
// EXPORT FOR VERCEL
// ========================================

export default app
