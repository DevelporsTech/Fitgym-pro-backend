
import 'dotenv/config'
import mongoose from 'mongoose'

// Shared Connection Promise

let connectionPromise = null

async function connectDB() {

  // Reuse Existing Connection

  if (mongoose.connection.readyState === 1) {

    return mongoose

  }

  // Reuse Ongoing Connection Attempt

  if (connectionPromise) {

    return connectionPromise

  }

  const mongoURI = process.env.MONGO_URI?.trim()

  if (!mongoURI) {

    throw new Error('MONGO_URI is required')

  }

  try {

    // Create Database Connection

    connectionPromise = mongoose.connect(mongoURI, {

      serverSelectionTimeoutMS: 15000,

      connectTimeoutMS: 10000,

      maxPoolSize: 10,

      minPoolSize: 0,

      maxIdleTimeMS: 60000

    })

    const connection = await connectionPromise

    console.log('MongoDB Connected Successfully')

    return connection

  } catch (error) {

    console.error(
      'MongoDB Connection Failed:',
      error.name
    )

    throw error

  } finally {

    connectionPromise = null

  }

}

export default connectDB
