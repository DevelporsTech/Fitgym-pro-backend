import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'

import User from '../models/User.js'
import Trainer from '../models/Trainer.js'

// ========================================
// AUTHENTICATION CONSTANTS
// ========================================

const VALID_ROLES = [
  'admin',
  'member',
  'trainer'
]

const MAX_TOKEN_LENGTH = 4096

const JWT_ISSUER = 'fitgym-pro'

const JWT_AUDIENCE = 'fitgym-pro-users'

// ========================================
// AUTHENTICATION FUNCTION
// ========================================

async function authenticate(
  req,
  res,
  next,
  allowPasswordChange = false
) {

  try {

    const authorization =
      req.headers.authorization

    // ====================================
    // VALIDATE AUTHORIZATION HEADER
    // ====================================

    if (
      typeof authorization !== 'string' ||
      !authorization.trim()
    ) {

      return res.status(401).json({

        success: false,

        code: 'AUTHENTICATION_REQUIRED',

        message: 'Authentication required'

      })

    }

    // ====================================
    // VALIDATE BEARER TOKEN FORMAT
    // ====================================

    const parts =
      authorization.trim().split(/\s+/)

    if (
      parts.length !== 2 ||
      parts[0].toLowerCase() !== 'bearer'
    ) {

      return res.status(401).json({

        success: false,

        code: 'INVALID_AUTHORIZATION_FORMAT',

        message: 'Invalid authorization format'

      })

    }

    const token = parts[1]

    // ====================================
    // VALIDATE TOKEN LENGTH
    // ====================================

    if (
      !token ||
      token.length > MAX_TOKEN_LENGTH
    ) {

      return res.status(401).json({

        success: false,

        code: 'INVALID_TOKEN',

        message: 'Invalid authentication token'

      })

    }

    // ====================================
    // VALIDATE JWT SECRET
    // ====================================

    const jwtSecret = process.env.JWT_SECRET

    if (!jwtSecret?.trim()) {

      throw new Error(
        'JWT_SECRET is required'
      )

    }

    // ====================================
    // VERIFY JWT TOKEN
    // ====================================

    const decoded = jwt.verify(

      token,

      jwtSecret,

      {

        algorithms: ['HS256'],

        issuer: JWT_ISSUER,

        audience: JWT_AUDIENCE

      }

    )

    // ====================================
    // VALIDATE TOKEN PAYLOAD
    // ====================================

    if (

      !decoded ||

      typeof decoded !== 'object' ||

      typeof decoded.userId !== 'string' ||

      !mongoose.isObjectIdOrHexString(
        decoded.userId
      ) ||

      !Number.isSafeInteger(decoded.exp) ||

      !Number.isSafeInteger(
        decoded.tokenVersion
      ) ||

      decoded.tokenVersion < 0

    ) {

      return res.status(401).json({

        success: false,

        code: 'INVALID_TOKEN_PAYLOAD',

        message: 'Invalid authentication token'

      })

    }

    // ====================================
    // FIND AUTHENTICATED USER
    // ====================================

    const user = await User.findById(
      decoded.userId
    )

      .select({

        _id: 1,

        name: 1,

        email: 1,

        role: 1,

        isVerified: 1,

        isActive: 1,

        mustChangePassword: 1,

        membershipPromptSeen: 1,

        tokenVersion: 1

      })

      .exec()

    // ====================================
    // VERIFY ACCOUNT EXISTS
    // ====================================

    if (!user) {

      return res.status(401).json({

        success: false,

        code: 'ACCOUNT_NOT_FOUND',

        message: 'User account not found'

      })

    }

    // ====================================
    // CHECK ACCOUNT ACTIVE STATUS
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

        message: 'Account is not verified'

      })

    }

    // ====================================
    // VALIDATE ACCOUNT ROLE
    // ====================================

    if (!VALID_ROLES.includes(user.role)) {

      return res.status(403).json({

        success: false,

        code: 'INVALID_ACCOUNT_ROLE',

        message: 'Invalid user role'

      })

    }

    // ====================================
    // GET DATABASE TOKEN VERSION
    // ====================================

    const currentTokenVersion =
      user.tokenVersion

    // ====================================
    // DEVELOPMENT DEBUGGING
    // ====================================

    if (
      process.env.NODE_ENV === 'development'
    ) {

      console.log(
        '===================================='
      )

      console.log('AUTHENTICATION CHECK')

      console.log(
        '===================================='
      )

      console.log(
        'Account Role:',
        user.role
      )

      console.log(
        'Account Active:',
        user.isActive
      )

      console.log(
        'Account Verified:',
        user.isVerified
      )

      console.log(
        'JWT Token Version:',
        decoded.tokenVersion
      )

      console.log(
        'Database Token Version:',
        currentTokenVersion
      )

      console.log(
        'Versions Match:',
        decoded.tokenVersion ===
          currentTokenVersion
      )

      console.log(
        'Token Expiry:',
        new Date(
          decoded.exp * 1000
        ).toISOString()
      )

      console.log(
        'Current Time:',
        new Date().toISOString()
      )

      console.log(
        '===================================='
      )

    }

    // ====================================
    // VALIDATE DATABASE TOKEN VERSION
    // ====================================

    if (

      !Number.isSafeInteger(
        currentTokenVersion
      ) ||

      currentTokenVersion < 0

    ) {

      return res.status(401).json({

        success: false,

        code: 'INVALID_ACCOUNT_VERSION',

        message:
          'Account authentication information is incomplete'

      })

    }

    // ====================================
    // COMPARE JWT AND DATABASE VERSIONS
    // ====================================

    if (
      decoded.tokenVersion !==
      currentTokenVersion
    ) {

      return res.status(401).json({

        success: false,

        code: 'SESSION_VERSION_MISMATCH',

        message:
          'Session changed. Please login again'

      })

    }

    // ====================================
    // TRAINER ACCOUNT PROTECTION
    // ====================================

    if (user.role === 'trainer') {

      const trainer = await Trainer.findOne({

        userId: user._id

      })

        .select({

          _id: 1,

          userId: 1,

          name: 1,

          email: 1,

          status: 1,

          employmentStatus: 1

        })

        .exec()

      // Verify Trainer Profile

      if (!trainer) {

        return res.status(403).json({

          success: false,

          code: 'TRAINER_PROFILE_NOT_FOUND',

          message:
            'Trainer profile not found. Contact the administrator.'

        })

      }

      // Verify Trainer Employment Status

      if (
        trainer.employmentStatus !== 'Active'
      ) {

        return res.status(403).json({

          success: false,

          code: 'TRAINER_INACTIVE',

          message:
            'Your trainer account is inactive'

        })

      }

      // Attach Authenticated Trainer

      req.trainer = trainer

    }

    // ====================================
    // MANDATORY PASSWORD CHANGE
    // ====================================

    if (

      user.mustChangePassword === true &&

      !allowPasswordChange

    ) {

      return res.status(403).json({

        success: false,

        code: 'PASSWORD_CHANGE_REQUIRED',

        mustChangePassword: true,

        message:
          'Please change your temporary password before continuing'

      })

    }

    // ====================================
    // ATTACH AUTHENTICATED USER
    // ====================================

    req.user = user

    return next()

  } catch (error) {

    // ====================================
    // EXPIRED JWT TOKEN
    // ====================================

    if (error.name === 'TokenExpiredError') {

      if (
        process.env.NODE_ENV === 'development'
      ) {

        console.error(
          'JWT token has expired'
        )

        console.error(
          'Expired At:',
          error.expiredAt
        )

      }

      return res.status(401).json({

        success: false,

        code: 'SESSION_EXPIRED',

        message:
          'Session expired. Please login again'

      })

    }

    // ====================================
    // INVALID JWT TOKEN
    // ====================================

    if (
      error.name === 'JsonWebTokenError'
    ) {

      if (
        process.env.NODE_ENV === 'development'
      ) {

        console.error(
          'JWT verification failed:',
          error.message
        )

      }

      return res.status(401).json({

        success: false,

        code: 'INVALID_TOKEN',

        message:
          'Invalid authentication token'

      })

    }

    // ====================================
    // TOKEN NOT ACTIVE YET
    // ====================================

    if (
      error.name === 'NotBeforeError'
    ) {

      return res.status(401).json({

        success: false,

        code: 'TOKEN_NOT_ACTIVE',

        message:
          'Authentication token is not active yet'

      })

    }

    // ====================================
    // INTERNAL SERVER ERROR
    // ====================================

    console.error(

      'Authentication error:',

      error.name,

      error.code || ''

    )

    return res.status(500).json({

      success: false,

      code: 'AUTHENTICATION_FAILED',

      message: 'Authentication failed'

    })

  }

}

// ========================================
// PROTECT PRIVATE ROUTES
// ========================================

export async function protect(
  req,
  res,
  next
) {

  return authenticate(

    req,

    res,

    next,

    false

  )

}

// ========================================
// PROTECT PASSWORD CHANGE ROUTE
// ========================================

export async function protectPasswordChange(
  req,
  res,
  next
) {

  return authenticate(

    req,

    res,

    next,

    true

  )

}

// ========================================
// ROLE AUTHORIZATION MIDDLEWARE
// ========================================

export function authorize(...allowedRoles) {

  // Validate Middleware Configuration

  if (

    allowedRoles.length === 0 ||

    allowedRoles.some(
      role => !VALID_ROLES.includes(role)
    )

  ) {

    throw new Error(
      'Invalid authorization role configuration'
    )

  }

  return function (req, res, next) {

    // ====================================
    // VERIFY AUTHENTICATION
    // ====================================

    if (!req.user) {

      return res.status(401).json({

        success: false,

        code: 'AUTHENTICATION_REQUIRED',

        message: 'Authentication required'

      })

    }

    // ====================================
    // VERIFY ACTIVE ACCOUNT
    // ====================================

    if (req.user.isActive !== true) {

      return res.status(403).json({

        success: false,

        code: 'ACCOUNT_DISABLED',

        message:
          'Your account is disabled'

      })

    }

    // ====================================
    // VERIFY EMAIL
    // ====================================

    if (req.user.isVerified !== true) {

      return res.status(403).json({

        success: false,

        code: 'ACCOUNT_NOT_VERIFIED',

        message:
          'Account is not verified'

      })

    }

    // ====================================
    // VERIFY USER ROLE
    // ====================================

    if (

      !VALID_ROLES.includes(
        req.user.role
      ) ||

      !allowedRoles.includes(
        req.user.role
      )

    ) {

      return res.status(403).json({

        success: false,

        code: 'ACCESS_DENIED',

        message: 'Access denied'

      })

    }

    // ====================================
    // VERIFY PASSWORD CHANGE STATUS
    // ====================================

    if (
      req.user.mustChangePassword === true
    ) {

      return res.status(403).json({

        success: false,

        code: 'PASSWORD_CHANGE_REQUIRED',

        mustChangePassword: true,

        message:
          'Please change your temporary password'

      })

    }

    // ====================================
    // VERIFY TRAINER ACCOUNT
    // ====================================

    if (

      req.user.role === 'trainer' &&

      (

        !req.trainer ||

        req.trainer.employmentStatus !==
          'Active' ||

        String(req.trainer.userId) !==
          String(req.user._id)

      )

    ) {

      return res.status(403).json({

        success: false,

        code: 'INVALID_TRAINER_PROFILE',

        message:
          'Invalid trainer profile'

      })

    }

    // ====================================
    // AUTHORIZATION SUCCESSFUL
    // ====================================

    return next()

  }

}