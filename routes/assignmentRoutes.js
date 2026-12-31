import express from 'express'

// ========================================
// ASSIGNMENT CONTROLLERS
// ========================================

import {

  getAssignments,

  getMyAssignments,

  getTrainerAssignments,

  getAssignment,

  getAssignmentStats,

  getAssignmentLibrary,

  addAssignment,

  updateAssignment,

  updateAssignmentStatus,

  submitMemberFeedback,

  submitTrainerFeedback,

  cancelAssignment

} from '../controllers/assignmentController.js'

// ========================================
// AUTHENTICATION AND AUTHORIZATION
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
// SHARED ASSIGNMENT LIBRARY
// TRAINER ONLY
// ========================================

// GET /api/assignments/library

router.get(

  '/library',

  authorize('trainer'),

  getAssignmentLibrary

)

// ========================================
// MEMBER ASSIGNMENTS
// ========================================

// GET /api/assignments/me

router.get(

  '/me',

  authorize('member'),

  getMyAssignments

)

// ========================================
// TRAINER ASSIGNMENTS
// ========================================

// GET /api/assignments/trainer

router.get(

  '/trainer',

  authorize('trainer'),

  getTrainerAssignments

)

// ========================================
// ASSIGNMENT STATISTICS
// ========================================

// GET /api/assignments/stats

router.get(

  '/stats',

  authorize('admin', 'trainer', 'member'),

  getAssignmentStats

)

// ========================================
// GET ACCESSIBLE ASSIGNMENTS
// ========================================

// GET /api/assignments

router.get(

  '/',

  authorize('admin', 'trainer', 'member'),

  getAssignments

)

// ========================================
// CREATE ASSIGNMENT
// ========================================

// POST /api/assignments

router.post(

  '/',

  authorize('admin', 'trainer'),

  addAssignment

)

// ========================================
// UPDATE ASSIGNMENT
// ========================================

// PUT /api/assignments/:id

router.put(

  '/:id',

  authorize('admin', 'trainer'),

  updateAssignment

)

// ========================================
// UPDATE ASSIGNMENT STATUS
// MEMBER ONLY
// ========================================

// PATCH /api/assignments/:id/status

router.patch(

  '/:id/status',

  authorize('member'),

  updateAssignmentStatus

)

// ========================================
// MEMBER FEEDBACK
// ========================================

// PATCH /api/assignments/:id/member-feedback

router.patch(

  '/:id/member-feedback',

  authorize('member'),

  submitMemberFeedback

)

// ========================================
// TRAINER FEEDBACK
// ========================================

// PATCH /api/assignments/:id/trainer-feedback

router.patch(

  '/:id/trainer-feedback',

  authorize('admin', 'trainer'),

  submitTrainerFeedback

)

// ========================================
// CANCEL ASSIGNMENT
// ========================================

// PATCH /api/assignments/:id/cancel

router.patch(

  '/:id/cancel',

  authorize('admin', 'trainer'),

  cancelAssignment

)

// ========================================
// GET SINGLE ASSIGNMENT
// COMPLETE RESOURCE DETAILS
// ========================================

// GET /api/assignments/:id

router.get(

  '/:id',

  authorize('admin', 'trainer', 'member'),

  getAssignment

)

// ========================================
// EXPORT ROUTER
// ========================================

export default router