import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import User from '../models/User.js'
import Member from '../models/Member.js'
import Plan from '../models/Plan.js'
import generateToken from '../utils/generateToken.js'


// Register Member

export async function register(req, res) {

  try {

    const {
      name,
      email,
      phone,
      plan,
      password
    } = req.body || {}

    if (
      [name, email, phone, plan, password].some(
        value => typeof value !== 'string' || !value.trim()
      )
    ) {
      return res.status(400).json({
        success: false,
        message: 'All fields are required'
      })
    }

    const normalizedEmail = email.trim().toLowerCase()

    const normalizedPhone = phone.replace(/[\s-]/g, '')

    if (
      name.trim().length < 3 ||
      name.trim().length > 100
    ) {
      return res.status(400).json({
        success: false,
        message: 'Name must contain 3 to 100 characters'
      })
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

    if (!emailRegex.test(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid email address'
      })
    }

    const phoneRegex = /^\+?\d{7,15}$/

    if (!phoneRegex.test(normalizedPhone)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid phone number'
      })
    }

    if (
      password.length < 8 ||
      Buffer.byteLength(password, 'utf8') > 72
    ) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters and at most 72 bytes'
      })
    }

    if (!mongoose.isObjectIdOrHexString(plan)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid membership plan'
      })
    }

    const existingUser = await User.findOne({
      email: normalizedEmail
    })

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'Email already registered'
      })
    }

    const existingMember = await Member.findOne({
      email: normalizedEmail
    })

    if (existingMember) {
      return res.status(409).json({
        success: false,
        message: 'Email already registered'
      })
    }

    const hashedPassword = await bcrypt.hash(
      password,
      12
    )

    await mongoose.connection.transaction(
      async (session) => {

        const selectedPlan = await Plan.findOne({
          _id: plan,
          status: 'Active'
        }).session(session)

        if (!selectedPlan) {

          const error = new Error(
            'Membership plan not available'
          )

          error.status = 404

          throw error

        }

        const [user] = await User.create(
          [{
            name: name.trim(),
            email: normalizedEmail,
            password: hashedPassword,
            role: 'member',
            isVerified: false,
            tokenVersion: 0
          }],
          { session }
        )

        await Member.create(
          [{
            userId: user._id,
            name: name.trim(),
            email: normalizedEmail,
            phone: normalizedPhone,
            plan: selectedPlan._id,
            joining: new Date(),
            expiry: new Date(),
            status: 'Pending'
          }],
          { session }
        )

      }
    )

    return res.status(201).json({
      success: true,
      message: 'Registration successful. Email verification required.'
    })

  } catch (error) {

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'Email already registered'
      })
    }

    if (error.status === 404) {
      return res.status(404).json({
        success: false,
        message: error.message
      })
    }

    console.error('Registration Error:', error.name)

    return res.status(500).json({
      success: false,
      message: 'Registration failed'
    })

  }

}


// Login User

export async function login(req, res) {

  try {

    const { email, password } = req.body || {}

    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !email.trim() ||
      !password
    ) {

      return res.status(400).json({
        success: false,
        message: 'Email and password are required'
      })

    }

    const normalizedEmail = email.trim().toLowerCase()

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
      Buffer.byteLength(password, 'utf8') > 72
    ) {

      return res.status(400).json({
        success: false,
        message: 'Invalid email or password format'
      })

    }

    // Find User

    const user = await User.findOne({
      email: normalizedEmail
    }).select('+password')

    if (!user) {

      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      })

    }

    // Compare Password

    const isPasswordCorrect = await bcrypt.compare(
      password,
      user.password
    )

    if (!isPasswordCorrect) {

      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      })

    }

    // Check Email Verification

    if (!user.isVerified) {

      return res.status(403).json({
        success: false,
        message: 'Please verify your email before login',
        requiresVerification: true
      })

    }

    // Check User Role

    if (!['admin', 'member'].includes(user.role)) {

      return res.status(403).json({
        success: false,
        message: 'Access denied'
      })

    }

    // Generate JWT With Current Token Version

    const token = generateToken(
      user._id,
      user.tokenVersion ?? 0
    )

    // Return User Data

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isVerified: user.isVerified
      }
    })

  } catch (error) {

    console.error('Login Error:', error.name)

    return res.status(500).json({
      success: false,
      message: 'Login failed'
    })

  }

}