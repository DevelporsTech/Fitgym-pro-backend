
import express from 'express'

import {
  submitComplaint,
  getComplaints,
  getMyComplaints,
  getComplaint,
  updateComplaint
} from '../controllers/complaintController.js'

import {
  protect
} from '../middleware/authMiddleware.js'

import {
  authorize
} from '../middleware/roleMiddleware.js'

const router = express.Router()

router.use(protect)

// Member routes

router.post(
  '/',
  authorize('member'),
  submitComplaint
)

router.get(
  '/my-complaints',
  authorize('member'),
  getMyComplaints
)

// Admin routes

router.get(
  '/',
  authorize('admin'),
  getComplaints
)

router.patch(
  '/:id',
  authorize('admin'),
  updateComplaint
)

// Admin or complaint owner

router.get(
  '/:id',
  authorize('admin', 'member'),
  getComplaint
)

export default router
