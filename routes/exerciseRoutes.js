import { requestExerciseReview } from '../controllers/exerciseController.js'
import express from 'express'

// ========================================
// EXERCISE CONTROLLERS
// ========================================

import {

  getPublicExercises,

  getExercises,

  getExercise,

  getMyExercises,

  getPendingExercises,

  getApprovedExercises,

  addExercise,

  updateExercise,

  submitExerciseForApproval,

  withdrawExerciseApproval,

  reviewExercise,

  updateExerciseStatus,

  deleteExercise

} from '../controllers/exerciseController.js'

// ========================================
// AUTHENTICATION AND AUTHORIZATION
// ========================================

import {

  protect,

  authorize

} from '../middleware/authMiddleware.js'

// ========================================
// IMAGE UPLOAD MIDDLEWARE
// ========================================

import {

  uploadExerciseImage

} from '../middleware/uploadMiddleware.js'

// ========================================
// CREATE ROUTER
// ========================================

const router = express.Router()

// ========================================
// PUBLIC EXERCISE ROUTES
// ========================================

// GET Published Exercises
// GET /api/exercises

router.get(

  '/',

  getPublicExercises

)

// GET Published Exercises
// GET /api/exercises/public

router.get(

  '/public',

  getPublicExercises

)

// GET Single Published Exercise
// GET /api/exercises/public/:id

router.get(

  '/public/:id',

  getExercise

)

// ========================================
// ADMIN EXERCISE ROUTES
// ========================================

// GET All Exercises
// GET /api/exercises/admin

router.get(

  '/admin',

  protect,

  authorize('admin'),

  getExercises

)

// GET Single Exercise - Admin
// GET /api/exercises/admin/:id

router.get(

  '/admin/:id',

  protect,

  authorize('admin'),

  getExercise

)

// ========================================
// TRAINER EXERCISE ROUTES
// ========================================

// GET Trainer's Own Exercises
// GET /api/exercises/me

router.get(

  '/me',

  protect,

  authorize('trainer'),

  getMyExercises

)

// GET Single Exercise - Trainer
// GET /api/exercises/me/:id

router.get(

  '/me/:id',

  protect,

  authorize('trainer'),

  getExercise

)

// ========================================
// EXERCISE APPROVAL ROUTES
// ========================================

// GET Exercises Pending Admin Approval
// GET /api/exercises/pending

router.get(

  '/pending',

  protect,

  authorize('admin'),

  getPendingExercises

)

// GET Approved Exercises
// GET /api/exercises/approved

router.get(

  '/approved',

  protect,

  authorize('admin', 'trainer'),

  getApprovedExercises

)

// ========================================
// GET SINGLE PUBLIC EXERCISE
// ========================================

// GET /api/exercises/:id

router.get(

  '/:id',

  getExercise

)

// ========================================
// CREATE EXERCISE
// ========================================

// POST /api/exercises

router.post(

  '/',

  protect,

  authorize('admin', 'trainer'),

  uploadExerciseImage,

  addExercise

)

// ========================================
// UPDATE EXERCISE
// ========================================

// PUT /api/exercises/:id

router.put(

  '/:id',

  protect,

  authorize('admin', 'trainer'),

  uploadExerciseImage,

  updateExercise

)

// ========================================
// SUBMIT EXERCISE FOR APPROVAL
// ========================================

// PATCH /api/exercises/:id/submit

router.patch(

  '/:id/submit',

  protect,

  authorize('admin', 'trainer'),

  submitExerciseForApproval

)

// ========================================
// WITHDRAW EXERCISE FROM APPROVAL
// ========================================

// PATCH /api/exercises/:id/withdraw

router.patch(

  '/:id/withdraw',

  protect,

  authorize('admin', 'trainer'),

  withdrawExerciseApproval

)

// ========================================
// APPROVE OR REJECT EXERCISE
// ========================================

// PATCH /api/exercises/:id/review

router.patch(

  '/:id/review',

  protect,

  authorize('admin'),

  reviewExercise

)

// ========================================
// UPDATE EXERCISE PUBLICATION STATUS
// ========================================

// PATCH /api/exercises/:id/status

router.patch(

  '/:id/status',

  protect,

  authorize('admin'),

  updateExerciseStatus

)

// ========================================
// HIDE EXERCISE - SOFT DELETE
// ========================================

// DELETE /api/exercises/:id

router.delete(

  '/:id',

  protect,

  authorize('admin', 'trainer'),

  deleteExercise

)

// ========================================
// EXPORT ROUTER
// ========================================

export default router
router.patch('/:id/re-review', protect, authorize('admin', 'trainer'), requestExerciseReview)
