
import express from 'express'

import {
  checkIn,
  checkOut,
  getAttendance,
  getTodayAttendance,
  getMyAttendance
} from '../controllers/attendanceController.js'

import { protect } from '../middleware/authMiddleware.js'

import { authorize } from '../middleware/roleMiddleware.js'

const router = express.Router()

router.use(protect)

router.get(
  '/my-attendance',
  authorize('member'),
  getMyAttendance
)

router.get(
  '/today',
  authorize('admin'),
  getTodayAttendance
)

router.get(
  '/',
  authorize('admin'),
  getAttendance
)

router.post(
  '/check-in',
  authorize('admin'),
  checkIn
)

router.patch(
  '/:id/check-out',
  authorize('admin'),
  checkOut
)

export default router
