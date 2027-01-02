
import mongoose from 'mongoose'
import User from '../models/User.js'
import Otp from '../models/Otp.js'
import sendEmail from '../utils/sendEmail.js'
import { generateOtp, hashOtp } from '../utils/generateOtp.js'

// Send OTP

export async function sendOtp(req, res) {

  try {


    const { email } = req.body || {}

    if (typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Email is required'
      })
    }

    const normalizedEmail = email.trim().toLowerCase()

    const user = await User.findOne({
      email: normalizedEmail,
      role: 'member', isActive: true,
      isVerified: false
    })

    const successResponse = {
      success: true,
      message: 'If verification is required, an OTP will be sent'
    }

    if (!user) {


      return res.json(successResponse)

    }


    const now = new Date()

    const cooldown = new Date(
      now.getTime() - 60 * 1000
    )

    const otp = generateOtp()

    const otpHash = hashOtp(normalizedEmail, otp)


    try {

      await Otp.findOneAndUpdate(
        {
          email: normalizedEmail,
          $or: [
            { lastSentAt: { $lte: cooldown } },
            { lastSentAt: { $exists: false } }
          ]
        },
        {
          $set: {
            otpHash,
            attempts: 0,
            lastSentAt: now,
            expiresAt: new Date(
              now.getTime() + 5 * 60 * 1000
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

      if (error.code === 11000) {
        return res.json(successResponse)
      }
      throw error

    }

    // Email Template

    const html = `
      <div style="
        background: #0A0B08;
        padding: 40px 20px;
        font-family: Arial, sans-serif;
        color: white;
      ">

        <div style="
          max-width: 450px;
          margin: auto;
          background: #181A13;
          border: 1px solid #333;
          border-radius: 15px;
          padding: 30px;
          text-align: center;
        ">

          <h1 style="color: #C6FF00;">
            ManeForge Gym
          </h1>

          <h2>Verify Your Email</h2>

          <p style="color: #B4B8AA;">
            Welcome to ManeForge Gym.
            Use the verification code below
            to verify your email address.
          </p>

          <div style="
            background: #0A0B08;
            border: 1px solid #C6FF00;
            border-radius: 10px;
            padding: 20px;
            font-size: 35px;
            font-weight: bold;
            letter-spacing: 8px;
            color: #C6FF00;
            margin: 25px 0;
          ">
            ${otp}
          </div>

          <p>This code expires in 5 minutes.</p>

          <p style="color: #B4B8AA;">
            Do not share this code with anyone.
            If you did not request this code,
            you can ignore this email.
          </p>

          <hr style="border: 1px solid #333;">

          <p style="color: #777777;">
            Powered by ManeForge Gym
          </p>

        </div>

      </div>
    `

    // Send Verification Email

    try {


      await sendEmail(
        normalizedEmail,
        'ManeForge Gym - Email Verification',
        html
      )


    } catch (error) {

      await Otp.deleteOne({
        email: normalizedEmail,
        otpHash
      })

      console.error('SMTP Error:', error.code || 'UNKNOWN')

      throw error

    }

    return res.status(200).json(successResponse)

  } catch (error) {

    console.error('Send OTP Error:', error.code || error.name)

    return res.status(500).json({
      success: false,
      message: 'Unable to send verification email'
    })

  }

}

// Verify OTP

export async function verifyOtp(req, res) {

  try {


    const { email, otp } = req.body || {}

    if (
      typeof email !== 'string' ||
      typeof otp !== 'string' ||
      !/^\d{6}$/.test(otp)
    ) {

      return res.status(400).json({
        success: false,
        message: 'Valid email and six-digit OTP are required'
      })

    }

    const normalizedEmail = email.trim().toLowerCase()

    const otpHash = hashOtp(normalizedEmail, otp)

    const verified = await mongoose.connection.transaction(
      async (session) => {

        const otpRecord = await Otp.findOneAndUpdate(
          {
            email: normalizedEmail,
            expiresAt: { $gt: new Date() },
            attempts: { $lt: 5 }
          },
          {
            $inc: { attempts: 1 }
          },
          {
            returnDocument: 'after',
            session
          }
        ).select('+otpHash')

        if (!otpRecord) {
          return false
        }

        if (otpRecord.otpHash !== otpHash) {
          return false
        }

        const user = await User.findOneAndUpdate(
          {
            email: normalizedEmail,
            role: 'member', isActive: true,
            isVerified: false
          },
          {
            $set: {
              isVerified: true
            }
          },
          {
            returnDocument: 'after',
            session
          }
        )

        if (!user) {
          return false
        }

        await Otp.deleteOne(
          { _id: otpRecord._id },
          { session }
        )

        return true

      }
    )

    if (!verified) {


      return res.status(400).json({
        success: false,
        message: 'Invalid or expired OTP, or attempt limit reached'
      })

    }


    return res.status(200).json({
      success: true,
      message: 'Email verified successfully'
    })

  } catch (error) {

    console.error('Verify OTP Error:', error.code || error.name)

    return res.status(500).json({
      success: false,
      message: 'Email verification failed'
    })

  }

}
