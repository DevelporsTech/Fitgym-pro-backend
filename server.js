
import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import mongoose from 'mongoose'
import connectDB from './utils/mongodb.js'

// Import Routes

import authRoutes from './routes/authRoutes.js'
import memberRoutes from './routes/memberRoutes.js'
import planRoutes from './routes/planRoutes.js'
import paymentRoutes from './routes/paymentRoutes.js'
import attendanceRoutes from './routes/attendanceRoutes.js'
import trainerRoutes from './routes/trainerRoutes.js'
import complaintRoutes from './routes/complaintRoutes.js'
import settingsRoutes from './routes/settingsRoutes.js'
import galleryRoutes from './routes/galleryRoutes.js'
import passwordResetRoutes from './routes/passwordResetRoutes.js'

// Import Models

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
import PasswordReset from './models/PasswordReset.js'

// Server Configuration

const app = express()

const port = Number(process.env.PORT || 5051)

const isProduction =
  process.env.NODE_ENV === 'production'

const isVercel =
  process.env.VERCEL === '1'

let initializationPromise = null
let modelsInitialized = false
let server = null
let shuttingDown = false

// Validate Environment Variables

function validateEnvironment() {

  const requiredVariables = [
    'MONGO_URI',
    'JWT_SECRET',
    'OTP_SECRET'
  ]

  if (isProduction) {

    requiredVariables.push(
      'FRONTEND_URL',
      'EMAIL_USER',
      'EMAIL_PASS',
      'CLOUDINARY_CLOUD_NAME',
      'CLOUDINARY_API_KEY',
      'CLOUDINARY_API_SECRET'
    )

  }

  const missingVariables = requiredVariables.filter(
    variable => !process.env[variable]?.trim()
  )

  if (missingVariables.length > 0) {

    throw new Error(
      `Missing environment variables: ${missingVariables.join(', ')}`
    )

  }

  if (
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {

    throw new Error('Invalid PORT configuration')

  }

  if (isProduction) {

    if (process.env.JWT_SECRET.length < 32) {

      throw new Error('JWT_SECRET is too short')

    }

    if (process.env.OTP_SECRET.length < 32) {

      throw new Error('OTP_SECRET is too short')

    }

    if (
      process.env.JWT_SECRET === process.env.OTP_SECRET
    ) {

      throw new Error(
        'JWT_SECRET and OTP_SECRET must be different'
      )

    }

  }

}

validateEnvironment()

// Shared Database Connection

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

    if (!modelsInitialized) {

      await Promise.all([

        User.init(),
        Member.init(),
        Plan.init(),
        Otp.init(),
        Payment.init(),
        Attendance.init(),
        Trainer.init(),
        Complaint.init(),
        Settings.init(),
        Gallery.init(),
        PasswordReset.init()

      ])

      modelsInitialized = true

    }

  })()

  try {

    await initializationPromise

  } finally {

    initializationPromise = null

  }

}

// Security Configuration

app.disable('x-powered-by')

if (isProduction) {

  app.set('trust proxy', 1)

}

// Allowed Frontend Origins

const configuredOrigins = (
  process.env.FRONTEND_URL || ''
)
  .split(',')
  .map(origin => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean)

for (const origin of configuredOrigins) {

  const url = new URL(origin)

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

const allowedOrigins = [

  ...(!isProduction
    ? ['http://localhost:5173']
    : []),

  ...configuredOrigins

]

// Security Response Headers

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

// Request Logger

app.use((req, res, next) => {

  if (!isProduction) {

    console.log(`${req.method} ${req.path}`)

  }

  next()

})

// CORS Configuration

app.use(cors({

  origin: (origin, callback) => {

    if (
      !origin ||
      allowedOrigins.includes(origin)
    ) {

      return callback(null, true)

    }

    const error = new Error('Origin not allowed')

    error.status = 403

    callback(error)

  },

  methods: [

    'GET',
    'POST',
    'PUT',
    'PATCH',
    'DELETE',
    'OPTIONS'

  ],

  allowedHeaders: [

    'Content-Type',
    'Authorization'

  ],

  maxAge: 600

}))

// Body Parsers

app.use(express.json({

  limit: '1mb'

}))

app.use(express.urlencoded({

  extended: true,

  limit: '1mb'

}))

// Home Route

app.get('/', (req, res) => {

  res.status(200).json({

    success: true,

    message: 'FitGym Pro Backend is running'

  })

})

// Health Check

app.get('/api/health', async (req, res) => {

  try {

    if (!shuttingDown) {

      await ensureDatabaseReady()

    }

  } catch (error) {

    console.error(
      'Health initialization failed:',
      error.name
    )

  }

  const databaseConnected =
    mongoose.connection.readyState === 1

  const healthy =
    databaseConnected &&
    modelsInitialized &&
    !shuttingDown

  res.status(healthy ? 200 : 503).json({

    success: healthy,

    message: healthy
      ? 'FitGym Pro API is healthy'
      : 'FitGym Pro API is temporarily unavailable',

    database: databaseConnected
      ? 'connected'
      : 'disconnected'

  })

})

// Reject Requests During Shutdown

app.use((req, res, next) => {

  if (shuttingDown) {

    return res.status(503).json({

      success: false,

      message: 'Server is temporarily unavailable'

    })

  }

  next()

})

// Database Readiness Middleware

app.use('/api', async (req, res, next) => {

  try {

    await ensureDatabaseReady()

    next()

  } catch (error) {

    console.error(
      'Database initialization failed:',
      error.name
    )

    res.setHeader('Retry-After', '3')

    res.status(503).json({

      success: false,

      message: 'Database temporarily unavailable. Please try again.'

    })

  }

})

// Password Reset Routes

app.use('/api/auth', passwordResetRoutes)

// Authentication Routes

app.use('/api/auth', authRoutes)

// Member Routes

app.use('/api/members', memberRoutes)

// Membership Plan Routes

app.use('/api/plans', planRoutes)

// Payment Routes

app.use('/api/payments', paymentRoutes)

// Attendance Routes

app.use('/api/attendance', attendanceRoutes)

// Trainer Routes

app.use('/api/trainers', trainerRoutes)

// Complaint Routes

app.use('/api/complaints', complaintRoutes)

// Gym Settings Routes

app.use('/api/settings', settingsRoutes)

// Gallery Routes

app.use('/api/gallery', galleryRoutes)

// 404 Handler

app.use((req, res) => {

  res.status(404).json({

    success: false,

    message: 'API route not found'

  })

})

// Global Error Handler

app.use((error, req, res, next) => {

  console.error('Server error:', error.name)

  if (res.headersSent) {

    return next(error)

  }

  const status =
    Number.isInteger(error.status) &&
    error.status >= 400 &&
    error.status <= 599
      ? error.status
      : 500

  let message = 'Unable to process request'

  if (status === 400) {

    message = 'Invalid request'

  }

  if (status === 403) {

    message = 'Access denied'

  }

  if (status === 413) {

    message = 'Request size is too large'

  }

  res.status(status).json({

    success: false,

    message

  })

})

// Graceful Shutdown

async function shutdown(signal) {

  if (shuttingDown) return

  shuttingDown = true

  console.log(
    `Received ${signal}. Shutting down...`
  )

  const forceShutdown = setTimeout(() => {

    console.error('Graceful shutdown timed out')

    process.exit(1)

  }, 25000)

  forceShutdown.unref()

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

    clearTimeout(forceShutdown)

    console.log('Database connection closed')

    console.log('Server stopped successfully')

    process.exit(0)

  } catch (error) {

    console.error(
      'Shutdown error:',
      error.name
    )

    process.exit(1)

  }

}

// Start Traditional Server

async function startServer() {

  try {

    await ensureDatabaseReady()

    server = app.listen(

      port,

      '0.0.0.0',

      () => {

        console.log('====================================')

        console.log('FitGym Pro Backend Started')

        console.log(`Server running on port ${port}`)

        console.log(
          `Environment: ${process.env.NODE_ENV || 'development'}`
        )

        console.log('Database Connected')

        console.log('Auth Routes Loaded')

        console.log('Member Routes Loaded')

        console.log('Plan Routes Loaded')

        console.log('Payment Routes Loaded')

        console.log('Attendance Routes Loaded')

        console.log('Trainer Routes Loaded')

        console.log('Complaint Routes Loaded')

        console.log('Settings Routes Loaded')

        console.log('Gallery Routes Loaded')

        console.log('Password Reset Routes Loaded')

        console.log('Health Check: /api/health')

        console.log('====================================')

      }

    )

    server.on('error', error => {

      console.error(
        'Server startup error:',
        error.code || error.name
      )

      process.exit(1)

    })

    process.once('SIGTERM', () => {

      shutdown('SIGTERM')

    })

    process.once('SIGINT', () => {

      shutdown('SIGINT')

    })

  } catch (error) {

    console.error(
      'Startup failed:',
      error.name
    )

    process.exit(1)

  }

}

// Start Locally or on Traditional Hosting

if (!isVercel) {

  startServer()

}

// Export Express App for Vercel

export default app
