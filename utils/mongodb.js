import 'dotenv/config'
import mongoose from 'mongoose'

// ========================================
// MONGOOSE CONFIGURATION
// ========================================

mongoose.set('bufferCommands', true)

mongoose.set('bufferTimeoutMS', 20000)

// ========================================
// SHARED CONNECTION PROMISE
// ========================================

let connectionPromise = null

// ========================================
// ENVIRONMENT CONFIGURATION
// ========================================

const isProduction =
  process.env.NODE_ENV === 'production' || process.env.VERCEL === '1'

// ========================================
// DATABASE CONNECTION
// ========================================

async function connectDB() {

  // Reuse Existing Connection

  if (
    mongoose.connection.readyState === 1 &&
    mongoose.connection.db
  ) {

    return mongoose

  }

  // Reuse Ongoing Connection Attempt

  if (connectionPromise) {

    return connectionPromise

  }

  // Validate MongoDB URI

  const mongoURI = process.env.MONGO_URI?.trim()

  if (!mongoURI) {

    throw new Error('MONGO_URI is required')

  }

  // Validate MongoDB URI Format

  if (
    !mongoURI.startsWith('mongodb://') &&
    !mongoURI.startsWith('mongodb+srv://')
  ) {

    throw new Error('Invalid MONGO_URI format')

  }

  try {

    connectionPromise = (async () => {

      // Connect MongoDB

      const connection = await mongoose.connect(
        mongoURI,
        {

          serverSelectionTimeoutMS: 15000,

          connectTimeoutMS: 10000,

          maxPoolSize: 10,

          minPoolSize: 0,

          maxIdleTimeMS: 60000,

          autoIndex: !isProduction,

          autoCreate: !isProduction

        }
      )

      // Verify Connection State

      if (mongoose.connection.readyState !== 1) {

        throw new Error(
          'MongoDB connection is not ready'
        )

      }

      // Verify Database Instance

      if (!mongoose.connection.db) {

        throw new Error(
          'MongoDB database instance is unavailable'
        )

      }

      // Verify Database Communication

      await mongoose.connection.db
        .admin()
        .ping()

      console.log(
        'MongoDB Connected Successfully'
      )

      console.log(
        `Database: ${mongoose.connection.name}`
      )

      console.log(
        'MongoDB Connection Verified'
      )

      return connection

    })()

    return await connectionPromise

  } catch (error) {

    if (isProduction) {

      console.error(

        'MongoDB Connection Failed:',

        error.name,

        error.code || ''

      )

    } else {

      console.error(
        'MongoDB Connection Failed:',
        error
      )

    }

    throw error

  } finally {

    connectionPromise = null

  }

}

// ========================================
// DATABASE CONNECTION EVENTS
// ========================================

mongoose.connection.on('disconnected', () => {

  console.warn(
    'MongoDB Disconnected'
  )

})

mongoose.connection.on('reconnected', () => {

  console.log(
    'MongoDB Reconnected Successfully'
  )

})

mongoose.connection.on('error', error => {

  console.error(

    'MongoDB Connection Error:',

    error.name,

    error.code || ''

  )

})

// ========================================
// EXPORT DATABASE CONNECTION
// ========================================

export default connectDB