import express from 'express'
import { logout, updateMemberProfile, setMemberAccountStatus } from '../controllers/accountController.js'
import rateLimit from 'express-rate-limit'

// ========================================
// AUTHENTICATION CONTROLLERS
// ========================================

import {

  register,

  login,

  changePassword

} from '../controllers/authController.js'

// ========================================
// OTP CONTROLLERS
// ========================================

import {

  sendOtp,

  verifyOtp

} from '../controllers/otpController.js'

// ========================================
// PROFILE CONTROLLERS
// ========================================

import {

  getMe,

  adminAccess,

  memberAccess

} from '../controllers/profileController.js'

// ========================================
// AUTHENTICATION AND AUTHORIZATION
// ========================================

import {

  protect,

  protectPasswordChange,

  authorize

} from '../middleware/authMiddleware.js'

// ========================================
// CREATE ROUTER
// ========================================

const router = express.Router()

router.patch('/members/:userId/status', protect, authorize('admin'), setMemberAccountStatus)
router.post('/logout', protectPasswordChange, logout)
router.patch('/me', protect, authorize('member'), updateMemberProfile)

// ========================================
// REGISTRATION RATE LIMITER
// ========================================

const registerLimiter = rateLimit({

  windowMs: 15 * 60 * 1000,

  limit: 10,

  standardHeaders: 'draft-8',

  legacyHeaders: false,

  message: {

    success: false,

    message: 'Too many registration attempts'

  }

})

// ========================================
// LOGIN RATE LIMITER
// ========================================

const loginLimiter = rateLimit({

  windowMs: 15 * 60 * 1000,

  limit: 10,

  standardHeaders: 'draft-8',

  legacyHeaders: false,

  message: {

    success: false,

    message: 'Too many login attempts. Try again later'

  }

})

// ========================================
// OTP RATE LIMITER
// ========================================

const otpLimiter = rateLimit({

  windowMs: 15 * 60 * 1000,

  limit: 5,

  standardHeaders: 'draft-8',

  legacyHeaders: false,

  message: {

    success: false,

    message: 'Too many OTP requests'

  }

})

// ========================================
// OTP VERIFICATION RATE LIMITER
// ========================================

const verifyLimiter = rateLimit({

  windowMs: 15 * 60 * 1000,

  limit: 20,

  standardHeaders: 'draft-8',

  legacyHeaders: false,

  message: {

    success: false,

    message: 'Too many verification attempts'

  }

})

// ========================================
// PASSWORD CHANGE RATE LIMITER
// ========================================

const changePasswordLimiter = rateLimit({

  windowMs: 15 * 60 * 1000,

  limit: 5,

  standardHeaders: 'draft-8',

  legacyHeaders: false,

  message: {

    success: false,

    message:
      'Too many password change attempts. Try again later'

  }

})

// ========================================
// PUBLIC REGISTRATION
// MEMBER ACCOUNTS ONLY
// ========================================

// POST /api/auth/register

router.post(

  '/register',

  registerLimiter,

  register

)

// ========================================
// LOGIN
// ADMIN, TRAINER AND MEMBER
// ========================================

// POST /api/auth/login

router.post(

  '/login',

  loginLimiter,

  login

)

// ========================================
// SEND EMAIL OTP
// ========================================

// POST /api/auth/send-otp

router.post(

  '/send-otp',

  otpLimiter,

  sendOtp

)

// ========================================
// RESEND EMAIL OTP
// ========================================

// POST /api/auth/resend-otp

router.post(

  '/resend-otp',

  otpLimiter,

  sendOtp

)

// ========================================
// VERIFY EMAIL OTP
// ========================================

// POST /api/auth/verify-otp

router.post(

  '/verify-otp',

  verifyLimiter,

  verifyOtp

)

// ========================================
// CHANGE PASSWORD
// ADMIN, TRAINER AND MEMBER
// SUPPORTS FORCED PASSWORD CHANGE
// ========================================

// PATCH /api/auth/change-password

router.patch(

  '/change-password',

  changePasswordLimiter,

  protectPasswordChange,

  changePassword

)

// ========================================
// GET AUTHENTICATED USER PROFILE
// ========================================

// GET /api/auth/me

router.get(

  '/me',

  protect,

  authorize('admin', 'trainer', 'member'),

  getMe

)

// ========================================
// ADMIN ACCESS TEST
// ========================================

// GET /api/auth/admin-test

router.get(

  '/admin-test',

  protect,

  authorize('admin'),

  adminAccess

)

// ========================================
// MEMBER ACCESS TEST
// ========================================

// GET /api/auth/member-test

router.get(

  '/member-test',

  protect,

  authorize('member'),

  memberAccess

)

// ========================================
// TRAINER ACCESS TEST
// ========================================

// GET /api/auth/trainer-test

router.get(

  '/trainer-test',

  protect,

  authorize('trainer'),

  (req, res) => {

    res.set('Cache-Control', 'private, no-store')

    return res.status(200).json({

      success: true,

      message: 'Trainer access granted',

      user: {

        id: req.user._id,

        name: req.user.name,

        role: req.user.role

      },

      trainerId: req.trainer._id

    })

  }

)

// ========================================
// EXPORT ROUTER
// ========================================

export default router
