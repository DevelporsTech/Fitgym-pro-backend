import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'
import dotenv from 'dotenv'
import connectDB from './mongodb.js'
import User from '../models/User.js'
import PasswordReset from '../models/PasswordReset.js'

dotenv.config()

async function resetMemberPassword() {

  try {

    if (process.env.NODE_ENV !== 'development') {
      throw new Error(
        'Test password reset is only allowed in development'
      )
    }

    const email = process.env.TEST_MEMBER_EMAIL
      ?.trim().toLowerCase()

    const newPassword = process.env.TEST_MEMBER_PASSWORD

    if (!email) {
      throw new Error('TEST_MEMBER_EMAIL is required')
    }

    if (
      !newPassword ||
      newPassword.length < 12 ||
      Buffer.byteLength(newPassword, 'utf8') > 72
    ) {
      throw new Error(
        'Choose a valid password of at least 12 characters'
      )
    }

    await connectDB()

    const hashedPassword = await bcrypt.hash(
      newPassword,
      12
    )

    await mongoose.connection.transaction(
      async session => {

        const user = await User.findOneAndUpdate(

          {
            email,
            role: 'member'
          },

          {
            $set: {
              password: hashedPassword
            },

            $inc: {
              tokenVersion: 1
            }
          },

          {
            new: true,
            runValidators: true,
            session
          }

        )

        if (!user) {
          throw new Error('Member not found')
        }

        await PasswordReset.deleteMany(
          {
            userId: user._id
          },
          { session }
        )

      }
    )

    console.log('Member password reset successfully')

    console.log('Previous login sessions invalidated')

    console.log('Pending password reset requests removed')

  } catch (error) {

    console.error('Password reset failed:', error.message)

    process.exitCode = 1

  } finally {

    await mongoose.disconnect()

  }

}

resetMemberPassword()