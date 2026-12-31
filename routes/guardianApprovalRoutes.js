import express from 'express'
import rateLimit from 'express-rate-limit'

// Import Guardian Approval Controllers

import {

  requestGuardianApproval,

  getGuardianApproval,

  respondGuardianApproval,

  getMyGuardianApproval,

  finalizeGuardianApproval,

  getGuardianApprovals

} from '../controllers/guardianApprovalController.js'

// Import Middleware

import { protect } from '../middleware/authMiddleware.js'

import { authorize } from '../middleware/roleMiddleware.js'

const router = express.Router()

// ========================================
// PREVENT CACHING OF PRIVATE APPROVAL DATA
// ========================================

router.use((req, res, next) => {

  res.set('Cache-Control', 'private, no-store')

  next()

})

// ========================================
// GUARDIAN EMAIL RATE LIMITER
// ========================================

const requestLimiter = rateLimit({

  windowMs: 15 * 60 * 1000,

  limit: 5,

  standardHeaders: 'draft-8',

  legacyHeaders: false,

  message: {

    success: false,

    message: 'Too many approval requests. Please try again later.'

  }

})

// ========================================
// APPROVAL LINK RATE LIMITER
// ========================================

const approvalLimiter = rateLimit({

  windowMs: 15 * 60 * 1000,

  limit: 20,

  standardHeaders: 'draft-8',

  legacyHeaders: false,

  message: {

    success: false,

    message: 'Too many approval attempts. Please try again later.'

  }

})

// ========================================
// GUARDIAN RESPONSE RATE LIMITER
// ========================================

const responseLimiter = rateLimit({

  windowMs: 15 * 60 * 1000,

  limit: 10,

  standardHeaders: 'draft-8',

  legacyHeaders: false,

  message: {

    success: false,

    message: 'Too many approval responses. Please try again later.'

  }

})

// ========================================
// MEMBER ROUTES
// ========================================

// Request Guardian Approval Email

router.post(

  '/request',

  protect,

  authorize('member'),

  requestLimiter,

  requestGuardianApproval

)

// Get Current Member Guardian Approval

router.get(

  '/my-approval',

  protect,

  authorize('member'),

  getMyGuardianApproval

)

// ========================================
// PUBLIC GUARDIAN ROUTES
// ========================================

// Preview Guardian Approval Request

router.post(

  '/details',

  approvalLimiter,

  getGuardianApproval

)

// Submit Guardian Response

router.post(

  '/respond',

  responseLimiter,

  respondGuardianApproval

)

// ========================================
// ADMIN ROUTES
// ========================================

// Get All Guardian Approval Requests

router.get(

  '/admin',

  protect,

  authorize('admin'),

  getGuardianApprovals

)

// Finalize Verified Guardian Approval

router.patch(

  '/:id/finalize',

  protect,

  authorize('admin'),

  finalizeGuardianApproval

)

// ========================================
// EXPORT ROUTER
// ========================================

export default router