import crypto from 'crypto'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import User from '../models/User.js'
import PasswordReset from '../models/PasswordReset.js'
import sendPasswordResetEmail from '../utils/sendPasswordResetEmail.js'

const OTP_EXPIRY = 5 * 60 * 1000
const RESET_EXPIRY = 10 * 60 * 1000
const RESEND_COOLDOWN = 60 * 1000
const MAX_ATTEMPTS = 5


// Hash OTP

function hashOtp(userId, otp) {

  if (!process.env.OTP_SECRET) {
    throw new Error('OTP_SECRET is missing')
  }

  return crypto
    .createHmac('sha256', process.env.OTP_SECRET)
    .update(`password-reset:${userId}:${otp}`)
    .digest('hex')

}


// Hash Reset Token

function hashToken(token) {

  return crypto
    .createHash('sha256')
    .update(token)
    .digest('hex')

}


// Normalize Email

function normalizeEmail(email) {

  return typeof email === 'string'
    ? email.trim().toLowerCase()
    : ''

}


// Validate Email

function isValidEmail(email) {

  return email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

}


// 1. Forgot Password

export async function forgotPassword(req, res) {

  try {

    const email = normalizeEmail(req.body?.email)

    if (!isValidEmail(email)) {

      return res.status(400).json({
        success: false,
        message: 'Enter a valid email address'
      })

    }

    const genericResponse = {
      success: true,
      message: 'If your account exists, a verification code will be sent'
    }

    const user = await User.findOne({
      email,
      isVerified: true
    })

    if (!user) {
      return res.status(200).json(genericResponse)
    }

    const otp = crypto
      .randomInt(0, 1000000)
      .toString()
      .padStart(6, '0')

    const now = new Date()

    const otpHash = hashOtp(user._id, otp)

    let resetRecord

    try {

      resetRecord = await PasswordReset.findOneAndUpdate(

        {
          userId: user._id,
          lastSentAt: {
            $lte: new Date(
              now.getTime() - RESEND_COOLDOWN
            )
          }
        },

        {
          $set: {
            otpHash,

            otpExpiresAt: new Date(
              now.getTime() + OTP_EXPIRY
            ),

            attempts: 0,

            lastSentAt: now,

            verified: false,

            resetTokenHash: null,

            resetTokenExpiresAt: null,

            expiresAt: new Date(
              now.getTime() + OTP_EXPIRY
            )
          }
        },

        {
          upsert: true,
          new: true,
          runValidators: true
        }

      )

    } catch (error) {

      if (error.code === 11000) {
        return res.status(200).json(genericResponse)
      }

      throw error

    }

    try {

      await sendPasswordResetEmail(user.email, otp)

    } catch (error) {

      console.error('Password reset email failed')

    }

    return res.status(200).json(genericResponse)

  } catch (error) {

    console.error('Forgot password error:', error.name)

    return res.status(500).json({
      success: false,
      message: 'Unable to process password reset'
    })

  }

}


// 2. Verify Reset OTP

export async function verifyResetOtp(req, res) {

  try {

    const email = normalizeEmail(req.body?.email)

    const otp = req.body?.otp

    if (
      !isValidEmail(email) ||
      typeof otp !== 'string' ||
      !/^\d{6}$/.test(otp)
    ) {

      return res.status(400).json({
        success: false,
        message: 'Enter a valid email and six-digit OTP'
      })

    }

    const invalidResponse = {
      success: false,
      message: 'Invalid or expired OTP'
    }

    const user = await User.findOne({
      email,
      isVerified: true
    })

    if (!user) {
      return res.status(400).json(invalidResponse)
    }

    const now = new Date()

    const otpHash = hashOtp(user._id, otp)

    const resetToken = crypto
      .randomBytes(32)
      .toString('hex')

    const resetTokenHash = hashToken(resetToken)

    const resetTokenExpiresAt = new Date(
      now.getTime() + RESET_EXPIRY
    )

    const activeFilter = {
      userId: user._id,
      verified: false,
      otpExpiresAt: { $gt: now },
      attempts: { $lt: MAX_ATTEMPTS }
    }

    const verifiedRecord =
      await PasswordReset.findOneAndUpdate(

        {
          ...activeFilter,
          otpHash
        },

        {
          $set: {
            verified: true,
            resetTokenHash,
            resetTokenExpiresAt,
            expiresAt: resetTokenExpiresAt
          }
        },

        { new: true }

      )

    if (!verifiedRecord) {

      await PasswordReset.updateOne(

        {
          ...activeFilter,
          otpHash: { $ne: otpHash }
        },

        {
          $inc: { attempts: 1 }
        }

      )

      return res.status(400).json(invalidResponse)

    }

    res.set('Cache-Control', 'no-store')

    return res.status(200).json({
      success: true,
      message: 'OTP verified successfully',
      resetToken
    })

  } catch (error) {

    console.error('Verify reset OTP error:', error.name)

    return res.status(500).json({
      success: false,
      message: 'Unable to verify OTP'
    })

  }

}


// 3. Reset Password

export async function resetPassword(req, res) {

  let session

  try {

    const email = normalizeEmail(req.body?.email)

    const {
      resetToken,
      newPassword,
      confirmPassword
    } = req.body || {}

    if (
      !isValidEmail(email) ||
      typeof resetToken !== 'string' ||
      !/^[a-f0-9]{64}$/.test(resetToken)
    ) {

      return res.status(400).json({
        success: false,
        message: 'Invalid password reset request'
      })

    }

    if (
      typeof newPassword !== 'string' ||
      newPassword.length < 12 ||
      Buffer.byteLength(newPassword, 'utf8') > 72
    ) {

      return res.status(400).json({
        success: false,
        message: 'Password must contain at least 12 characters and at most 72 bytes'
      })

    }

    if (newPassword !== confirmPassword) {

      return res.status(400).json({
        success: false,
        message: 'Passwords do not match'
      })

    }

    const user = await User.findOne({
      email,
      isVerified: true
    })

    if (!user) {

      return res.status(400).json({
        success: false,
        message: 'Invalid or expired reset token'
      })

    }

    const resetTokenHash = hashToken(resetToken)

    const tokenFilter = {
      userId: user._id,
      verified: true,
      resetTokenHash,
      resetTokenExpiresAt: { $gt: new Date() }
    }

    const validToken = await PasswordReset.exists(
      tokenFilter
    )

    if (!validToken) {

      return res.status(400).json({
        success: false,
        message: 'Invalid or expired reset token'
      })

    }

    const hashedPassword = await bcrypt.hash(
      newPassword,
      12
    )

    session = await mongoose.startSession()

    await session.withTransaction(async () => {

      // Consume Reset Token

      const resetRecord =
        await PasswordReset.findOneAndDelete(

          {
            ...tokenFilter,
            resetTokenExpiresAt: { $gt: new Date() }
          },

          { session }

        )

      if (!resetRecord) {

        const error = new Error('Invalid reset token')

        error.status = 400

        throw error

      }

      // Update Password And Invalidate Old Sessions

      const result = await User.updateOne(

        {
          _id: user._id,
          email,
          isVerified: true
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
          session,
          runValidators: true
        }

      )

      if (result.matchedCount !== 1) {
        throw new Error('Unable to update password')
      }

    })

    return res.status(200).json({
      success: true,
      message: 'Password reset successfully. Please login again.'
    })

  } catch (error) {

    console.error('Reset password error:', error.name)

    return res.status(error.status === 400 ? 400 : 500)
      .json({
        success: false,
        message: error.status === 400
          ? 'Invalid or expired reset token'
          : 'Unable to reset password'
      })

  } finally {

    if (session) {
      await session.endSession()
    }

  }

}