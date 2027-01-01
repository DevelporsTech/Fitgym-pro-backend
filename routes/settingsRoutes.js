import { getPolicy, savePolicy } from '../controllers/membershipRequestController.js'
import express from 'express'
import { getMarketing, updateMarketing } from '../controllers/marketingController.js'

import {
  getSettings,
  updateSettings,
  resetSettings,
  resetSplashSettings,
  getPaymentSettings,
  updatePaymentSettings
} from '../controllers/settingsController.js'

import {
  protect
} from '../middleware/authMiddleware.js'

import {
  authorize,
  requireMembership
} from '../middleware/roleMiddleware.js'

import {
  uploadGymImages
} from '../middleware/uploadMiddleware.js'

const router = express.Router()

router.get('/membership-approval', protect, authorize('admin'), getPolicy)
router.put('/membership-approval', protect, authorize('admin'), savePolicy)

router.get('/marketing', getMarketing)
router.put('/marketing', protect, authorize('admin'), updateMarketing)


// Payment Account Access Middleware

function requirePaymentAccountAccess(req, res, next) {

  // Allow Admin Access

  if (req.user?.role === 'admin') {

    return next()

  }


  // Require Gym Membership For Members

  return requireMembership(req, res, next)

}


// Public Gym Settings

router.get(
  '/',
  getSettings
)


// Get Payment Account Details - Admin and Member

router.get(
  '/payment',
  protect,
  authorize('admin', 'member'),
  requirePaymentAccountAccess,
  getPaymentSettings
)


// Update Payment Account Details - Admin Only

router.put(
  '/payment',
  protect,
  authorize('admin'),
  updatePaymentSettings
)


// Update Gym Settings - Admin

router.put(
  '/',
  protect,
  authorize('admin'),
  uploadGymImages,
  updateSettings
)


router.post(
  '/splash/reset',
  protect,
  authorize('admin'),
  resetSplashSettings
)

// Reset Gym Settings - Admin

router.post(
  '/reset',
  protect,
  authorize('admin'),
  resetSettings
)

export default router
