import crypto from 'crypto'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'

import User from '../models/User.js'
import PasswordReset from '../models/PasswordReset.js'

import sendPasswordResetEmail from '../utils/sendPasswordResetEmail.js'

// ========================================
// CONFIGURATION
// ========================================

const OTP_EXPIRY = 5 * 60 * 1000

const RESET_EXPIRY = 10 * 60 * 1000

const RESEND_COOLDOWN = 60 * 1000

const MAX_ATTEMPTS = 5

// ========================================
// HASH OTP
// ========================================

function hashOtp(userId, otp) {

  if (!process.env.OTP_SECRET) {

    throw new Error('OTP_SECRET is missing')

  }

  return crypto

    .createHmac('sha256', process.env.OTP_SECRET)

    .update(`password-reset:${userId}:${otp}`)

    .digest('hex')

}

// ========================================
// HASH RESET TOKEN
// ========================================

function hashToken(token) {

  return crypto

    .createHash('sha256')

    .update(token)

    .digest('hex')

}

// ========================================
// NORMALIZE EMAIL
// ========================================

function normalizeEmail(email) {

  return typeof email === 'string'

    ? email.trim().toLowerCase()

    : ''

}

// ========================================
// VALIDATE EMAIL
// ========================================

function isValidEmail(email) {

  return (

    email.length <= 254 &&

    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

  )

}

// ========================================
// 1. FORGOT PASSWORD AND ACCOUNT LOOKUP
// ========================================

async function getResetAccount(email) {
  const user = await User.findOne({ email, isVerified: true, isActive: true })
    .select('_id email tokenVersion')
    .lean()

  if (!Number.isSafeInteger(user?.tokenVersion) || user.tokenVersion < 0 ||
      user.tokenVersion >= Number.MAX_SAFE_INTEGER) {
    return null
  }
  return user
}

export async function forgotPassword(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    const email = normalizeEmail(req.body?.email)

    // Validate Email Address

    if (!isValidEmail(email)) {

      return res.status(400).json({

        success: false,

        message: 'Enter a valid email address'

      })

    }

    // Prevent Account Enumeration Through Response Body

    const genericResponse = {

      success: true,

      message:
        'If your account exists, a verification code will be sent'

    }

    // Find Verified User

    const user = await getResetAccount(email)

    if (!user) {

      return res.status(200).json(genericResponse)

    }

    // ========================================
    // GENERATE SECURE SIX-DIGIT OTP
    // ========================================

    const otp = crypto

      .randomInt(0, 1000000)

      .toString()

      .padStart(6, '0')

    const now = new Date()

    const otpHash = hashOtp(user._id, otp)

    let resetRecord

    // ========================================
    // CREATE OR UPDATE RESET RECORD
    // ========================================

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
            tokenVersion: user.tokenVersion,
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

          returnDocument: 'after',

          runValidators: true

        }

      )

    } catch (error) {

      // Existing Record Within Resend Cooldown

      if (error.code === 11000) {

        return res.status(200).json(genericResponse)

      }

      throw error

    }

    // ========================================
    // SEND PASSWORD RESET EMAIL
    // ========================================

    try {

      await sendPasswordResetEmail(

        user.email,

        otp

      )

    } catch (error) {

      console.error(

        'Password reset email failed:',

        error.name

      )

      // Remove Only The Matching Unverified Record
      // Do Not Remove A Newer Or Verified Reset Record

      try {

        await PasswordReset.deleteOne({

          _id: resetRecord._id,

          userId: user._id,

          otpHash,

          lastSentAt: now,

          verified: false

        })

      } catch (cleanupError) {

        console.error(

          'Password reset cleanup failed:',

          cleanupError.name

        )

      }

    }

    // Always Return Generic Response

    return res.status(200).json(genericResponse)

  } catch (error) {

    console.error(

      'Forgot password error:',

      error.name

    )

    return res.status(500).json({

      success: false,

      message: 'Unable to process password reset'

    })

  }

}

// ========================================
// 2. VERIFY RESET OTP
// ========================================

export async function verifyResetOtp(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    const email = normalizeEmail(req.body?.email)

    const otp = req.body?.otp

    // Validate Email And OTP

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

    // Find Verified User

    const user = await getResetAccount(email)

    if (!user) {

      return res.status(400).json(invalidResponse)

    }

    const now = new Date()

    const otpHash = hashOtp(user._id, otp)

    // ========================================
    // GENERATE SECURE RESET TOKEN
    // ========================================

    const resetToken = crypto

      .randomBytes(32)

      .toString('hex')

    const resetTokenHash = hashToken(resetToken)

    const resetTokenExpiresAt = new Date(

      now.getTime() + RESET_EXPIRY

    )

    // ========================================
    // ACTIVE RESET RECORD FILTER
    // ========================================

    const activeFilter = {

      userId: user._id,
      tokenVersion: user.tokenVersion,

      verified: false,

      otpExpiresAt: { $gt: now },

      expiresAt: { $gt: now },

      attempts: { $lt: MAX_ATTEMPTS }

    }

    // ========================================
    // ATOMIC OTP VERIFICATION
    // ========================================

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

        {

          returnDocument: 'after',

          runValidators: true

        }

      )

    // ========================================
    // HANDLE INVALID OTP
    // ========================================

    if (!verifiedRecord) {

      await PasswordReset.updateOne(

        {

          ...activeFilter,

          otpHash: { $ne: otpHash }

        },

        {

          $inc: {

            attempts: 1

          }

        }

      )

      return res.status(400).json(invalidResponse)

    }

    // ========================================
    // RETURN RESET TOKEN
    // ========================================

    return res.status(200).json({

      success: true,

      message: 'OTP verified successfully',

      resetToken

    })

  } catch (error) {

    console.error(

      'Verify reset OTP error:',

      error.name

    )

    return res.status(500).json({

      success: false,

      message: 'Unable to verify OTP'

    })

  }

}

// ========================================
// 3. RESET PASSWORD
// ========================================

export async function resetPassword(req, res) {

  res.set('Cache-Control', 'private, no-store')

  let session

  try {

    const email = normalizeEmail(req.body?.email)

    const {

      resetToken,

      newPassword,

      confirmPassword

    } = req.body || {}

    // ========================================
    // VALIDATE RESET REQUEST
    // ========================================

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

    // ========================================
    // VALIDATE NEW PASSWORD
    // ========================================

    if (

      typeof newPassword !== 'string' ||

      !newPassword.trim() ||
      newPassword.length < 12 ||

      Buffer.byteLength(newPassword, 'utf8') > 72

    ) {

      return res.status(400).json({

        success: false,

        message:
          'Password must contain at least 12 characters and at most 72 bytes'

      })

    }

    // Confirm Password Match

    if (newPassword !== confirmPassword) {

      return res.status(400).json({

        success: false,

        message: 'Passwords do not match'

      })

    }

    // ========================================
    // FIND VERIFIED USER
    // ========================================

    const user = await getResetAccount(email)

    if (!user) {

      return res.status(400).json({

        success: false,

        message: 'Invalid or expired reset token'

      })

    }

    // ========================================
    // HASH AND VALIDATE RESET TOKEN
    // ========================================

    const resetTokenHash = hashToken(resetToken)

    const now = new Date()

    const tokenFilter = {

      userId: user._id,
      tokenVersion: user.tokenVersion,

      verified: true,

      resetTokenHash,

      resetTokenExpiresAt: { $gt: now },

      expiresAt: { $gt: now }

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

    // ========================================
    // HASH NEW PASSWORD
    // ========================================

    const hashedPassword = await bcrypt.hash(

      newPassword,

      12

    )

    // ========================================
    // START DATABASE TRANSACTION
    // ========================================

    session = await mongoose.startSession()

    await session.withTransaction(async () => {

      const transactionNow = new Date()

      // ======================================
      // CONSUME SINGLE-USE RESET TOKEN
      // ======================================

      const resetRecord =

        await PasswordReset.findOneAndDelete(

          {

            ...tokenFilter,

            resetTokenExpiresAt: {

              $gt: transactionNow

            },

            expiresAt: {

              $gt: transactionNow

            }

          },

          {

            session

          }

        )

      if (!resetRecord) {

        const error = new Error('Invalid reset token')

        error.status = 400

        throw error

      }

      // ======================================
      // UPDATE PASSWORD
      // INVALIDATE PREVIOUS JWT SESSIONS
      // ======================================

      const result = await User.updateOne(

        {

          _id: user._id,

          email,

          isVerified: true,
          isActive: true,
          tokenVersion: user.tokenVersion

        },

        {

          $set: {

            password: hashedPassword,
            passwordChangedAt: transactionNow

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

        throw Object.assign(new Error('Account changed'), { status: 400 })

      }

    })

    // ========================================
    // PASSWORD RESET SUCCESSFUL
    // ========================================

    return res.status(200).json({

      success: true,

      message:
        'Password reset successfully. Please login again.'

    })

  } catch (error) {

    console.error(

      'Reset password error:',

      error.name

    )

    return res.status(

      error.status === 400 ? 400 : 500

    ).json({

      success: false,

      message: error.status === 400

        ? 'Invalid or expired reset token'

        : 'Unable to reset password'

    })

  } finally {

    // Always Close MongoDB Session

    if (session) {

      await session.endSession()

    }

  }

}