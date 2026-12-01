
import express from 'express'
import rateLimit from 'express-rate-limit'

import {
  register,
  login
} from '../controllers/authController.js'

import {
  sendOtp,
  verifyOtp
} from '../controllers/otpController.js'

import {
  getMe,
  adminAccess,
  memberAccess
} from '../controllers/profileController.js'

import { protect } from '../middleware/authMiddleware.js'
import { authorize } from '../middleware/roleMiddleware.js'

const router = express.Router()

// Registration Rate Limiter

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

// Login Rate Limiter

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

// OTP Rate Limiter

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

// Verification Rate Limiter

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

// Public Routes

router.post('/register', registerLimiter, register)

router.post('/login', loginLimiter, login)

router.post('/send-otp', otpLimiter, sendOtp)

router.post('/resend-otp', otpLimiter, sendOtp)

router.post('/verify-otp', verifyLimiter, verifyOtp)

// Protected Profile Route

router.get('/me', protect, getMe)

// Admin Only Route

router.get(
  '/admin-test',
  protect,
  authorize('admin'),
  adminAccess
)

// Member Only Route

router.get(
  '/member-test',
  protect,
  authorize('member'),
  memberAccess
)

export default router
