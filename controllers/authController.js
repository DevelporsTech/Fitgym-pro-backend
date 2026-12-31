import { membershipFields, membershipStatusOf } from '../services/membershipService.js'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import User from '../models/User.js'
import Member from '../models/Member.js'
import Plan from '../models/Plan.js'
import Trainer from '../models/Trainer.js'
import generateToken from '../utils/generateToken.js'

// ========================================
// AUTHENTICATION CONSTANTS
// ========================================

const VALID_ROLES = [
  'admin',
  'member',
  'trainer'
]

const EMAIL_REGEX =
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const PHONE_REGEX = /^\+?\d{7,15}$/

const BCRYPT_ROUNDS = 12

// ========================================
// PASSWORD VALIDATION
// ========================================

function isValidPassword(password) {

  return (
    typeof password === 'string' &&
    password.trim().length > 0 &&
    password.length >= 8 &&
    Buffer.byteLength(password, 'utf8') <= 72
  )

}

// ========================================
// GET MEMBERSHIP INFORMATION
// ========================================

async function getMembershipInfo(user) {

  // Admin and trainer accounts do not
  // require gym memberships.

  if (user.role !== 'member') {

    return {
      membershipStatus: null,
      hasMembership: false,
      hasActiveMembership: false,
      showMembershipPrompt: false
    }

  }

  const member = await Member.findOne({
    userId: user._id
  })
    .select(membershipFields)
    .lean()

  if (!member) {

    return {
      membershipStatus: 'None',
      hasMembership: false,
      hasActiveMembership: false,
      showMembershipPrompt:
        !user.membershipPromptSeen
    }

  }

  const membershipStatus = membershipStatusOf(member)
  const hasActiveMembership = membershipStatus === 'Active'

  return {
    membershipStatus,
    hasMembership: true,
    hasActiveMembership,
    showMembershipPrompt: false
  }

}

// ========================================
// GET TRAINER INFORMATION
// ========================================

async function getTrainerInfo(user) {

  if (user.role !== 'trainer') {

    return null

  }

  return Trainer.findOne({
    userId: user._id
  })
    .select(
      '_id userId name email specialization ' +
      'experience phone image availability ' +
      'status employmentStatus joiningDate ' +
      'bio qualifications'
    )
    .lean()

}

// ========================================
// FORMAT AUTHENTICATED USER
// ========================================

function formatUser(
  user,
  membership,
  trainer = null
) {

  return {

    id: user._id,

    name: user.name,

    email: user.email,

    role: user.role,

    isVerified: user.isVerified,

    isActive: user.isActive !== false,

    mustChangePassword:
      user.mustChangePassword === true,

    membershipPromptSeen:
      Boolean(user.membershipPromptSeen),

    lastLoginAt:
      user.lastLoginAt || null,

    ...membership,

    trainerId:
      trainer?._id || null,

    trainerProfile:
      trainer || null

  }

}

// ========================================
// REGISTER USER
// ========================================

export async function register(req, res) {

  try {

    const {
      name,
      email,
      phone = '',
      plan = '',
      password
    } = req.body || {}

    // ====================================
    // VALIDATE REQUIRED FIELDS
    // ====================================

    if (
      [name, email, password].some(
        value =>
          typeof value !== 'string' ||
          !value.trim()
      )
    ) {

      return res.status(400).json({
        success: false,
        message: 'Name, email and password are required'
      })

    }

    // ====================================
    // VALIDATE OPTIONAL FIELDS
    // ====================================

    if (
      typeof phone !== 'string' ||
      typeof plan !== 'string'
    ) {

      return res.status(400).json({
        success: false,
        message: 'Invalid registration information'
      })

    }

    const normalizedName = name.trim()

    const normalizedEmail =
      email.trim().toLowerCase()

    const normalizedPhone =
      phone.replace(/[\s-]/g, '')

    const normalizedPlan = plan.trim()

    const wantsMembership =
      Boolean(normalizedPlan)

    // ====================================
    // VALIDATE NAME
    // ====================================

    if (
      normalizedName.length < 3 ||
      normalizedName.length > 100
    ) {

      return res.status(400).json({
        success: false,
        message: 'Name must contain 3 to 100 characters'
      })

    }

    // ====================================
    // VALIDATE EMAIL
    // ====================================

    if (
      normalizedEmail.length > 254 ||
      !EMAIL_REGEX.test(normalizedEmail)
    ) {

      return res.status(400).json({
        success: false,
        message: 'Invalid email address'
      })

    }

    // ====================================
    // VALIDATE PHONE
    // ====================================

    if (
      normalizedPhone &&
      !PHONE_REGEX.test(normalizedPhone)
    ) {

      return res.status(400).json({
        success: false,
        message: 'Invalid phone number'
      })

    }

    // ====================================
    // VALIDATE PASSWORD
    // ====================================

    if (!isValidPassword(password)) {

      return res.status(400).json({
        success: false,
        message:
          'Password must be at least 8 characters and at most 72 bytes'
      })

    }

    // ====================================
    // VALIDATE MEMBERSHIP INFORMATION
    // ====================================

    if (wantsMembership) {

      if (!normalizedPhone) {

        return res.status(400).json({
          success: false,
          message:
            'Phone number is required for gym membership'
        })

      }

      if (
        !mongoose.isObjectIdOrHexString(
          normalizedPlan
        )
      ) {

        return res.status(400).json({
          success: false,
          message: 'Invalid membership plan'
        })

      }

    }

    // ====================================
    // CHECK EXISTING USER
    // ====================================

    const existingUser = await User.exists({
      email: normalizedEmail
    })

    if (existingUser) {

      return res.status(409).json({
        success: false,
        message: 'Email already registered'
      })

    }

    // ====================================
    // CHECK EXISTING MEMBER
    // ====================================

    const existingMember = await Member.exists({
      email: normalizedEmail
    })

    if (existingMember) {

      return res.status(409).json({
        success: false,
        message: 'Email already registered'
      })

    }

    // ====================================
    // CHECK EXISTING TRAINER
    // ====================================

    const existingTrainer = await Trainer.exists({
      email: normalizedEmail
    })

    if (existingTrainer) {

      return res.status(409).json({
        success: false,
        message:
          'This email is already associated with a trainer. Contact the administrator.'
      })

    }

    // ====================================
    // HASH PASSWORD
    // ====================================

    const hashedPassword = await bcrypt.hash(
      password,
      BCRYPT_ROUNDS
    )

    // ====================================
    // CREATE ACCOUNT TRANSACTION
    // ====================================

    await mongoose.connection.transaction(
      async session => {

        let selectedPlan = null

        // ==================================
        // FIND MEMBERSHIP PLAN
        // ==================================

        if (wantsMembership) {

          selectedPlan = await Plan.findOne({
            _id: normalizedPlan,
            status: 'Active'
          }).session(session)

          if (!selectedPlan) {

            const error = new Error(
              'Membership plan not available'
            )

            error.status = 404

            throw error

          }

        }

        // ==================================
        // CREATE USER ACCOUNT
        // ==================================

        const [user] = await User.create(
          [{
            name: normalizedName,
            email: normalizedEmail,
            password: hashedPassword,

            // Public registration always
            // creates a member account.

            role: 'member',

            isVerified: false,

            isActive: true,

            mustChangePassword: false,

            membershipPromptSeen:
              wantsMembership,

            tokenVersion: 0
          }],
          { session }
        )

        // ==================================
        // CREATE GYM MEMBERSHIP
        // ==================================

        if (wantsMembership) {

          const now = new Date()

          await Member.create(
            [{
              userId: user._id,

              name: normalizedName,

              email: normalizedEmail,

              phone: normalizedPhone,

              plan: selectedPlan._id,

              joining: now,

              expiry: now,

              status: 'Pending'
            }],
            { session }
          )

        }

      }
    )

    // ====================================
    // REGISTRATION RESPONSE
    // ====================================

    return res.status(201).json({

      success: true,

      message:
        'Registration successful. Email verification required.',

      accountType:
        wantsMembership ? 'gym' : 'fitness',

      membershipStatus:
        wantsMembership ? 'Pending' : 'None',

      requiresVerification: true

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

    console.error(
      'Registration Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Registration failed'
    })

  }

}

// ========================================
// LOGIN USER
// ========================================

export async function login(req, res) {

  try {

    res.set('Cache-Control', 'no-store')

    const {
      email,
      password
    } = req.body || {}

    // ====================================
    // VALIDATE LOGIN FIELDS
    // ====================================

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

    const normalizedEmail =
      email.trim().toLowerCase()

    if (
      normalizedEmail.length > 254 ||
      !EMAIL_REGEX.test(normalizedEmail) ||
      Buffer.byteLength(password, 'utf8') > 72
    ) {

      return res.status(400).json({
        success: false,
        message: 'Invalid email or password format'
      })

    }

    // ====================================
    // FIND USER
    // ====================================

    const user = await User.findOne({
      email: normalizedEmail
    }).select('+password +tokenVersion')

    if (!user) {

      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      })

    }

    // ====================================
    // COMPARE PASSWORD
    // ====================================

    const isPasswordCorrect =
      await bcrypt.compare(
        password,
        user.password
      )

    if (!isPasswordCorrect) {

      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      })

    }

    // ====================================
    // CHECK ACCOUNT STATUS
    // ====================================

    if (user.isActive !== true) {

      return res.status(403).json({

        success: false,

        code: 'ACCOUNT_DISABLED',

        message:
          'Your account is disabled. Contact the administrator.'

      })

    }

    // ====================================
    // CHECK EMAIL VERIFICATION
    // ====================================

    if (user.isVerified !== true) {

      return res.status(403).json({

        success: false,

        code: 'ACCOUNT_NOT_VERIFIED',

        message:
          'Please verify your email before login',

        requiresVerification: true

      })

    }

    // ====================================
    // CHECK USER ROLE
    // ====================================

    if (!VALID_ROLES.includes(user.role)) {

      return res.status(403).json({
        success: false,
        message: 'Access denied'
      })

    }

    // ====================================
    // VALIDATE TOKEN VERSION
    // ====================================

    const currentTokenVersion =
      user.tokenVersion ?? 0

    if (
      !Number.isSafeInteger(currentTokenVersion) ||
      currentTokenVersion < 0
    ) {

      return res.status(403).json({
        success: false,
        message: 'Invalid account session'
      })

    }

    // ====================================
    // GET TRAINER PROFILE
    // ====================================

    const trainer = await getTrainerInfo(user)

    if (user.role === 'trainer') {

      if (!trainer) {

        return res.status(403).json({

          success: false,

          code: 'TRAINER_PROFILE_NOT_FOUND',

          message:
            'Trainer profile not found. Contact the administrator.'

        })

      }

      if (trainer.employmentStatus !== 'Active') {

        return res.status(403).json({

          success: false,

          code: 'TRAINER_INACTIVE',

          message:
            'Your trainer account is inactive'

        })

      }

    }

    // ====================================
    // GET MEMBERSHIP INFORMATION
    // ====================================

    const membership =
      await getMembershipInfo(user)

    // ====================================
    // UPDATE LAST LOGIN
    // ====================================

    const loginTime = new Date()

    const loginUpdate = await User.updateOne(
      {
        _id: user._id,
        isActive: true,
        isVerified: true,
        role: user.role,
        password: user.password,
        tokenVersion: currentTokenVersion
      },
      {
        $set: {
          lastLoginAt: loginTime
        }
      }
    )

    if (loginUpdate.matchedCount !== 1) {

      return res.status(401).json({
        success: false,
        message: 'Account changed. Please login again'
      })

    }

    user.lastLoginAt = loginTime

    // ====================================
    // GENERATE JWT TOKEN
    // ====================================

    const token = generateToken(
      user._id,
      currentTokenVersion
    )

    // ====================================
    // MANDATORY PASSWORD CHANGE
    // ====================================

    if (user.mustChangePassword === true) {

      return res.status(200).json({

        success: true,

        message:
          'Please change your temporary password before continuing',

        token,

        mustChangePassword: true,

        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          isVerified: true,
          isActive: true,
          mustChangePassword: true
        }

      })

    }

    // ====================================
    // SUCCESSFUL LOGIN RESPONSE
    // ====================================

    return res.status(200).json({

      success: true,

      message: 'Login successful',

      token,

      mustChangePassword: false,

      user: formatUser(
        user,
        membership,
        trainer
      )

    })

  } catch (error) {

    console.error(
      'Login Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Login failed'
    })

  }

}

// ========================================
// CHANGE PASSWORD
// ========================================

export async function changePassword(req, res) {

  try {

    res.set('Cache-Control', 'no-store')

    // ====================================
    // VERIFY AUTHENTICATION
    // ====================================

    if (!req.user?._id) {

      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      })

    }

    const {
      currentPassword,
      newPassword,
      confirmPassword
    } = req.body || {}

    // ====================================
    // VALIDATE REQUIRED FIELDS
    // ====================================

    if (
      typeof currentPassword !== 'string' ||
      !currentPassword ||
      Buffer.byteLength(
        currentPassword,
        'utf8'
      ) > 72 ||
      typeof newPassword !== 'string' ||
      typeof confirmPassword !== 'string'
    ) {

      return res.status(400).json({
        success: false,
        message: 'All password fields are required'
      })

    }

    // ====================================
    // VALIDATE NEW PASSWORD
    // ====================================

    if (!isValidPassword(newPassword)) {

      return res.status(400).json({

        success: false,

        message:
          'New password must be at least 8 characters and at most 72 bytes'

      })

    }

    // ====================================
    // CONFIRM NEW PASSWORD
    // ====================================

    if (newPassword !== confirmPassword) {

      return res.status(400).json({
        success: false,
        message: 'Passwords do not match'
      })

    }

    // ====================================
    // FIND AUTHENTICATED USER
    // ====================================

    const user = await User.findById(
      req.user._id
    ).select('+password +tokenVersion')

    if (!user) {

      return res.status(404).json({
        success: false,
        message: 'User account not found'
      })

    }

    // ====================================
    // CHECK ACCOUNT STATUS
    // ====================================

    if (
      user.isActive !== true ||
      user.isVerified !== true ||
      !VALID_ROLES.includes(user.role)
    ) {

      return res.status(403).json({
        success: false,
        message: 'Access denied'
      })

    }

    // ====================================
    // VALIDATE SESSION VERSION
    // ====================================

    const currentTokenVersion =
      user.tokenVersion ?? 0

    if (
      !Number.isSafeInteger(currentTokenVersion) ||
      currentTokenVersion < 0 ||
      currentTokenVersion >= Number.MAX_SAFE_INTEGER ||
      currentTokenVersion !==
        (req.user.tokenVersion ?? 0)
    ) {

      return res.status(401).json({

        success: false,

        code: 'SESSION_EXPIRED',

        message:
          'Session expired. Please login again'

      })

    }

    // ====================================
    // VERIFY TRAINER PROFILE
    // ====================================

    const trainer = await getTrainerInfo(user)

    if (
      user.role === 'trainer' &&
      (
        !trainer ||
        trainer.employmentStatus !== 'Active'
      )
    ) {

      return res.status(403).json({
        success: false,
        message: 'Trainer account is inactive'
      })

    }

    // ====================================
    // VERIFY CURRENT PASSWORD
    // ====================================

    const isCurrentPasswordCorrect =
      await bcrypt.compare(
        currentPassword,
        user.password
      )

    if (!isCurrentPasswordCorrect) {

      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect'
      })

    }

    // ====================================
    // PREVENT PASSWORD REUSE
    // ====================================

    const isSamePassword =
      await bcrypt.compare(
        newPassword,
        user.password
      )

    if (isSamePassword) {

      return res.status(400).json({

        success: false,

        message:
          'New password must be different from your current password'

      })

    }

    // ====================================
    // HASH NEW PASSWORD
    // ====================================

    const hashedPassword = await bcrypt.hash(
      newPassword,
      BCRYPT_ROUNDS
    )

    // ====================================
    // UPDATE PASSWORD ATOMICALLY
    // ====================================

    const updatedUser = await User.findOneAndUpdate(

      {
        _id: user._id,
        password: user.password,
        tokenVersion: currentTokenVersion,
        isActive: true,
        isVerified: true,
        role: user.role
      },

      {
        $set: {

          password: hashedPassword,

          mustChangePassword: false,

          passwordChangedAt: new Date()

        },

        $inc: {
          tokenVersion: 1
        }
      },

      {
        returnDocument: 'after',
        runValidators: true
      }

    ).select('+tokenVersion')

    // ====================================
    // HANDLE CONCURRENT ACCOUNT CHANGES
    // ====================================

    if (!updatedUser) {

      return res.status(409).json({

        success: false,

        message:
          'Account information changed. Please login again.'

      })

    }

    // ====================================
    // GET MEMBERSHIP INFORMATION
    // ====================================

    const membership =
      await getMembershipInfo(updatedUser)

    // ====================================
    // GENERATE NEW SESSION TOKEN
    // ====================================

    const token = generateToken(
      updatedUser._id,
      updatedUser.tokenVersion
    )

    // ====================================
    // PASSWORD CHANGE RESPONSE
    // ====================================

    return res.status(200).json({

      success: true,

      message: 'Password changed successfully',

      token,

      mustChangePassword: false,

      user: formatUser(
        updatedUser,
        membership,
        trainer
      )

    })

  } catch (error) {

    console.error(
      'Change Password Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Failed to change password'
    })

  }

}