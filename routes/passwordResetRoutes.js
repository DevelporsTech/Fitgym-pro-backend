import express from 'express'
import { rateLimit } from 'express-rate-limit'

import {
  forgotPassword,
  verifyResetOtp,
  resetPassword
} from '../controllers/passwordResetController.js'

const router = express.Router()


// Forgot Password Rate Limiter

const forgotPasswordLimiter = rateLimit({

  windowMs: 15 * 60 * 1000,

  limit: 5,

  standardHeaders: 'draft-7',

  legacyHeaders: false,

  message: {
    success: false,
    message: 'Too many password reset requests. Please try again later'
  }

})


// OTP Verification Rate Limiter

const verifyOtpLimiter = rateLimit({

  windowMs: 15 * 60 * 1000,

  limit: 15,

  standardHeaders: 'draft-7',

  legacyHeaders: false,

  message: {
    success: false,
    message: 'Too many verification attempts. Please try again later'
  }

})


// Reset Password Rate Limiter

const resetPasswordLimiter = rateLimit({

  windowMs: 15 * 60 * 1000,

  limit: 5,

  standardHeaders: 'draft-7',

  legacyHeaders: false,

  message: {
    success: false,
    message: 'Too many password reset attempts. Please try again later'
  }

})


// Forgot Password

router.post(
  '/forgot-password',
  forgotPasswordLimiter,
  forgotPassword
)


// Verify OTP

router.post(
  '/verify-reset-otp',
  verifyOtpLimiter,
  verifyResetOtp
)


// Reset Password

router.post(
  '/reset-password',
  resetPasswordLimiter,
  resetPassword
)


export default router