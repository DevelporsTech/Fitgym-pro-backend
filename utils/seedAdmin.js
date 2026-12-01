
import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'
import dotenv from 'dotenv'
import connectDB from './mongodb.js'
import User from '../models/User.js'

dotenv.config()

async function seedAdmin() {

  try {

    const name = process.env.ADMIN_NAME
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
    const password = process.env.ADMIN_PASSWORD

    if (!name || !email || !password) {
      throw new Error('Admin credentials are missing')
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Invalid admin email')
    }

    if (
      password.length < 12 ||
      Buffer.byteLength(password, 'utf8') > 72 ||
      password === 'YOUR_STRONG_PASSWORD'
    ) {
      throw new Error('Choose a strong admin password')
    }

    await connectDB()

    await User.init()

    const existingUser = await User.findOne({ email })

    if (existingUser) {

      if (existingUser.role !== 'admin') {
        throw new Error('Email belongs to a member account')
      }

      console.log('Admin account already exists')

      return

    }

    const hashedPassword = await bcrypt.hash(password, 12)

    await User.create({
      name,
      email,
      password: hashedPassword,
      role: 'admin',
      isVerified: true
    })

    console.log('Admin account created successfully')

  } catch (error) {

    console.error('Admin Error:', error.message)

    process.exitCode = 1

  } finally {

    await mongoose.disconnect()

  }

}

seedAdmin()
