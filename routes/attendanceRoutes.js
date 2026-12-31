import express from 'express'

// ========================================
// ATTENDANCE CONTROLLERS
// ========================================

import {

  markAttendance,

  markBulkAttendance,

  updateAttendance,

  getAttendance,

  getTodayAttendance,

  getAttendanceMembers,

  getMemberAttendanceReport,

  getMyAttendance,

  getMyAttendanceReport

} from '../controllers/attendanceController.js'

// ========================================
// TRAINER ATTENDANCE CONTROLLERS
// ========================================

import {

  getTrainerDailyAttendance,

  markTrainerMemberAttendance

} from '../controllers/trainerMemberAttendanceController.js'

// ========================================
// AUTHENTICATION MIDDLEWARE
// ========================================

import {

  protect,

  authorize

} from '../middleware/authMiddleware.js'

// ========================================
// CREATE ROUTER
// ========================================

const router = express.Router()

// ========================================
// AUTHENTICATION REQUIRED
// ========================================

router.use(protect)

// ========================================
// MEMBER ATTENDANCE ROUTES
// ========================================

// Get Personal Attendance History
// GET /api/attendance/me

router.get(

  '/me',

  authorize('member'),

  getMyAttendance

)

// Get Personal Monthly Attendance Report
// GET /api/attendance/me/report

router.get(

  '/me/report',

  authorize('member'),

  getMyAttendanceReport

)

// Preserve Existing Member Attendance URL
// GET /api/attendance/my-attendance

router.get(

  '/my-attendance',

  authorize('member'),

  getMyAttendance

)

// ========================================
// TRAINER ASSIGNED MEMBER ATTENDANCE
// ========================================

// Get Daily Assigned Member Attendance
// GET /api/attendance/trainer/daily

router.get(

  '/trainer/daily',

  authorize('trainer'),

  getTrainerDailyAttendance

)

// Mark Assigned Member Present Or Absent
// POST /api/attendance/trainer/mark

router.post(

  '/trainer/mark',

  authorize('trainer'),

  markTrainerMemberAttendance

)

// ========================================
// ADMIN AND TRAINER ATTENDANCE
// ========================================

// Get Today's Attendance
// GET /api/attendance/today

router.get(

  '/today',

  authorize('admin', 'trainer'),

  getTodayAttendance

)

// Get Members For Daily Attendance
// GET /api/attendance/members

router.get(

  '/members',

  authorize('admin', 'trainer'),

  getAttendanceMembers

)

// Get Monthly Member Attendance Report
// GET /api/attendance/report/:memberId

router.get(

  '/report/:memberId',

  authorize('admin', 'trainer'),

  getMemberAttendanceReport

)

// Get Attendance History
// GET /api/attendance

router.get(

  '/',

  authorize('admin', 'trainer'),

  getAttendance

)

// ========================================
// MARK ATTENDANCE
// ========================================

// Mark Individual Attendance
// POST /api/attendance/mark

router.post(

  '/mark',

  authorize('admin', 'trainer'),

  markAttendance

)

// Mark Bulk Attendance
// POST /api/attendance/bulk

router.post(

  '/bulk',

  authorize('admin', 'trainer'),

  markBulkAttendance

)

// ========================================
// ADMIN ATTENDANCE CORRECTION
// ========================================

// Update Existing Attendance
// PUT /api/attendance/:id

router.put(

  '/:id',

  authorize('admin'),

  updateAttendance

)

// ========================================
// EXPORT ROUTER
// ========================================

export default router