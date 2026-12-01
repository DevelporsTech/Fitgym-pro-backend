
import mongoose from 'mongoose'

async function connectDB() {

  try {

    const mongoURI = process.env.MONGO_URI

    if (!mongoURI) {

      throw new Error('MONGO_URI is required')

    }

    const connection = await mongoose.connect(mongoURI, {

      serverSelectionTimeoutMS: 15000,

      connectTimeoutMS: 10000,

      maxPoolSize: 10,

      minPoolSize: 0

    })

    console.log('MongoDB Connected Successfully')

    return connection

  } catch (error) {

    console.error('MongoDB Connection Failed:', error.name)

    throw error

  }

}

export default connectDB
