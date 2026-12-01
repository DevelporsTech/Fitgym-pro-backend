import express from 'express'

import {
  getSettings,
  updateSettings,
  resetSettings,
  getPaymentSettings,
  updatePaymentSettings
} from '../controllers/settingsController.js'

import {
  protect
} from '../middleware/authMiddleware.js'

import {
  authorize
} from '../middleware/roleMiddleware.js'

import {
  uploadGymImages
} from '../middleware/uploadMiddleware.js'

const router = express.Router()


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


// Reset Gym Settings - Admin

router.post(
  '/reset',
  protect,
  authorize('admin'),
  resetSettings
)

export default router