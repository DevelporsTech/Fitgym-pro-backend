import express from 'express'

// ========================================
// WORKOUT CONTROLLERS
// ========================================

import {

  getPublicWorkoutPreviews,

  getPublicWorkoutDetail,

  getPublicWorkouts,

  getWorkouts,

  getWorkout,

  getMyWorkouts,

  getPendingWorkouts,

  getApprovedWorkouts,

  addWorkout,

  updateWorkout,

  submitWorkoutForApproval,

  withdrawWorkoutApproval,

  reviewWorkout,

  updateWorkoutStatus,

  requestWorkoutReview,

  deleteWorkout

} from '../controllers/workoutController.js'

// ========================================
// WORKOUT IMAGE CONTROLLER
// ========================================

import {

  updateWorkoutImage

} from '../controllers/workoutImageController.js'

// ========================================
// AUTHENTICATION AND AUTHORIZATION
// ========================================

import {

  protect,

  authorize

} from '../middleware/authMiddleware.js'

// ========================================
// WORKOUT IMAGE UPLOAD MIDDLEWARE
// ========================================

import {

  uploadWorkoutImage

} from '../middleware/workoutUploadMiddleware.js'

// ========================================
// CREATE ROUTER
// ========================================

const router = express.Router()

// ========================================
// PUBLIC WORKOUT ROUTES
// NO LOGIN REQUIRED
// ========================================

// GET /api/workouts/public

router.get(

  '/public',

  getPublicWorkoutPreviews

)

// GET /api/workouts/public/:id

router.get(

  '/public/:id',

  getPublicWorkoutDetail

)

// ========================================
// PROTECT REMAINING ROUTES
// ========================================

router.use(protect)

// ========================================
// MEMBER WORKOUT ROUTES
// ========================================

// Get Published Workouts
// GET /api/workouts

router.get(

  '/',

  authorize('admin', 'member', 'trainer'),

  getPublicWorkouts

)

// ========================================
// ADMIN WORKOUT ROUTES
// ========================================

// Get All Workouts
// GET /api/workouts/admin

router.get(

  '/admin',

  authorize('admin'),

  getWorkouts

)

// Get Single Workout - Admin
// GET /api/workouts/admin/:id

router.get(

  '/admin/:id',

  authorize('admin'),

  getWorkout

)

// ========================================
// TRAINER WORKOUT ROUTES
// ========================================

// Get Trainer's Own Workouts
// GET /api/workouts/me

router.get(

  '/me',

  authorize('trainer'),

  getMyWorkouts

)

// Get Single Workout - Trainer
// GET /api/workouts/me/:id

router.get(

  '/me/:id',

  authorize('trainer'),

  getWorkout

)

// ========================================
// WORKOUT APPROVAL ROUTES
// ========================================

// Get Pending Workouts
// GET /api/workouts/pending

router.get(

  '/pending',

  authorize('admin'),

  getPendingWorkouts

)

// Get Approved Workouts
// GET /api/workouts/approved

router.get(

  '/approved',

  authorize('admin', 'trainer'),

  getApprovedWorkouts

)

// ========================================
// CREATE WORKOUT
// ========================================

// POST /api/workouts

router.post(

  '/',

  authorize('admin', 'trainer'),

  addWorkout

)

// ========================================
// UPLOAD OR REPLACE WORKOUT IMAGE
// ========================================

// PATCH /api/workouts/:id/image

router.patch(

  '/:id/image',

  authorize('admin'),

  uploadWorkoutImage,

  updateWorkoutImage

)

// ========================================
// UPDATE WORKOUT
// ========================================

// PUT /api/workouts/:id

router.put(

  '/:id',

  authorize('admin', 'trainer'),

  updateWorkout

)

// ========================================
// SUBMIT WORKOUT FOR APPROVAL
// ========================================

// PATCH /api/workouts/:id/submit

router.patch(

  '/:id/submit',

  authorize('admin', 'trainer'),

  submitWorkoutForApproval

)

// ========================================
// WITHDRAW WORKOUT FROM APPROVAL
// ========================================

// PATCH /api/workouts/:id/withdraw

router.patch(

  '/:id/withdraw',

  authorize('admin', 'trainer'),

  withdrawWorkoutApproval

)

// ========================================
// APPROVE OR REJECT WORKOUT
// ========================================

// PATCH /api/workouts/:id/review

router.patch(

  '/:id/review',

  authorize('admin'),

  reviewWorkout

)

// ========================================
// UPDATE WORKOUT PUBLICATION STATUS
// ========================================

// PATCH /api/workouts/:id/status

router.patch(

  '/:id/status',

  authorize('admin'),

  updateWorkoutStatus

)

// ========================================
// REQUEST WORKOUT RE-REVIEW
// ========================================

// PATCH /api/workouts/:id/re-review

router.patch(

  '/:id/re-review',

  authorize('admin', 'trainer'),

  requestWorkoutReview

)

// ========================================
// HIDE WORKOUT - SOFT DELETE
// ========================================

// DELETE /api/workouts/:id

router.delete(

  '/:id',

  authorize('admin', 'trainer'),

  deleteWorkout

)

// ========================================
// GET SINGLE WORKOUT
// ========================================

// GET /api/workouts/:id

router.get(

  '/:id',

  authorize('admin', 'member', 'trainer'),

  getWorkout

)

// ========================================
// EXPORT ROUTER
// ========================================

export default router