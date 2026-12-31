import express from 'express'
import mongoose from 'mongoose'

// ========================================
// TRAINER CONTROLLERS
// ========================================

import {

  getPublicTrainers,

  getTrainers,

  getTrainer,

  addTrainer,

  updateTrainer,

  deleteTrainer,

  createTrainerAccount,

  updateTrainerAccountStatus,

  resetTrainerPassword,

  updateTrainerEmploymentStatus,

  getMyTrainerProfile,

  updateMyTrainerProfile

} from '../controllers/trainerController.js'

// ========================================
// TRAINER MEMBER CONTROLLERS
// ========================================

import {

  getAssignableMembers,

  getTrainerMembers,

  assignMembersToTrainer,

  removeMemberFromTrainer,

  getMyAssignedMembers,

  getMyAssignedMember

} from '../controllers/trainerMemberController.js'

// ========================================
// TRAINER DASHBOARD CONTROLLER
// ========================================

import {

  getTrainerDashboard

} from '../controllers/trainerDashboardController.js'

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

  uploadTrainerImage

} from '../middleware/uploadMiddleware.js'

// ========================================
// CREATE ROUTER
// ========================================

const router = express.Router()

// ========================================
// VALIDATE TRAINER ID
// ========================================

function validateTrainerId(req, res, next) {

  const { id } = req.params

  if (!mongoose.isObjectIdOrHexString(id)) {

    return res.status(400).json({

      success: false,

      message: 'Invalid trainer ID'

    })

  }

  next()

}

// ========================================
// VALIDATE MEMBER ID
// ========================================

function validateMemberId(req, res, next) {

  const { memberId } = req.params

  if (
    !mongoose.isObjectIdOrHexString(memberId)
  ) {

    return res.status(400).json({

      success: false,

      message: 'Invalid member ID'

    })

  }

  next()

}

// ========================================
// PUBLIC TRAINER ROUTES
// NO LOGIN REQUIRED
// ========================================

// GET /api/trainers

router.get(

  '/',

  getPublicTrainers

)

// GET /api/trainers/public

router.get(

  '/public',

  getPublicTrainers

)

// ========================================
// PROTECT REMAINING ROUTES
// ========================================

router.use(protect)

// ========================================
// ADMIN - GET ALL TRAINERS
// ========================================

// GET /api/trainers/admin

router.get(

  '/admin',

  authorize('admin'),

  getTrainers

)

// ========================================
// TRAINER DASHBOARD
// ========================================

// GET /api/trainers/me/dashboard

router.get(

  '/me/dashboard',

  authorize('trainer'),

  getTrainerDashboard

)

// ========================================
// GET TRAINER'S OWN PROFILE
// ========================================

// GET /api/trainers/me/profile

router.get(

  '/me/profile',

  authorize('trainer'),

  getMyTrainerProfile

)

// ========================================
// UPDATE TRAINER'S OWN PROFILE
// ========================================

// PUT /api/trainers/me/profile

router.put(

  '/me/profile',

  authorize('trainer'),

  uploadTrainerImage,

  updateMyTrainerProfile

)

// ========================================
// GET TRAINER'S ASSIGNED MEMBERS
// ========================================

// GET /api/trainers/me/members

router.get(

  '/me/members',

  authorize('trainer'),

  getMyAssignedMembers

)

// ========================================
// GET SINGLE ASSIGNED MEMBER
// ========================================

// GET /api/trainers/me/members/:memberId

router.get(

  '/me/members/:memberId',

  authorize('trainer'),

  validateMemberId,

  getMyAssignedMember

)

// ========================================
// ADMIN - ADD TRAINER
// ========================================

// POST /api/trainers

router.post(

  '/',

  authorize('admin'),

  uploadTrainerImage,

  addTrainer

)

// ========================================
// ADMIN - UPDATE TRAINER
// ========================================

// PUT /api/trainers/:id

router.put(

  '/:id',

  authorize('admin'),

  validateTrainerId,

  uploadTrainerImage,

  updateTrainer

)

// ========================================
// ADMIN - CREATE TRAINER LOGIN ACCOUNT
// ========================================

// POST /api/trainers/:id/account

router.post(

  '/:id/account',

  authorize('admin'),

  validateTrainerId,

  createTrainerAccount

)

// ========================================
// ADMIN - ENABLE OR DISABLE TRAINER ACCOUNT
// ========================================

// PATCH /api/trainers/:id/account/status

router.patch(

  '/:id/account/status',

  authorize('admin'),

  validateTrainerId,

  updateTrainerAccountStatus

)

// ========================================
// ADMIN - RESET TRAINER PASSWORD
// ========================================

// PATCH /api/trainers/:id/account/reset-password

router.patch(

  '/:id/account/reset-password',

  authorize('admin'),

  validateTrainerId,

  resetTrainerPassword

)

// ========================================
// ADMIN - UPDATE TRAINER EMPLOYMENT STATUS
// ========================================

// PATCH /api/trainers/:id/employment

router.patch(

  '/:id/employment',

  authorize('admin'),

  validateTrainerId,

  updateTrainerEmploymentStatus

)

// ========================================
// ADMIN - GET ASSIGNABLE MEMBERS
// ========================================

// GET /api/trainers/:id/assignable-members

router.get(

  '/:id/assignable-members',

  authorize('admin'),

  validateTrainerId,

  getAssignableMembers

)

// ========================================
// ADMIN - GET TRAINER'S ASSIGNED MEMBERS
// ========================================

// GET /api/trainers/:id/members

router.get(

  '/:id/members',

  authorize('admin'),

  validateTrainerId,

  getTrainerMembers

)

// ========================================
// ADMIN - ASSIGN MEMBERS TO TRAINER
// ========================================

// PUT /api/trainers/:id/members

router.put(

  '/:id/members',

  authorize('admin'),

  validateTrainerId,

  assignMembersToTrainer

)

// ========================================
// ADMIN - REMOVE MEMBER FROM TRAINER
// ========================================

// DELETE /api/trainers/:id/members/:memberId

router.delete(

  '/:id/members/:memberId',

  authorize('admin'),

  validateTrainerId,

  validateMemberId,

  removeMemberFromTrainer

)

// ========================================
// ADMIN - ARCHIVE TRAINER
// ========================================

// DELETE /api/trainers/:id

router.delete(

  '/:id',

  authorize('admin'),

  validateTrainerId,

  deleteTrainer

)

// ========================================
// ADMIN - GET SINGLE TRAINER
// ========================================

// GET /api/trainers/:id

router.get(

  '/:id',

  authorize('admin'),

  validateTrainerId,

  getTrainer

)

// ========================================
// EXPORT ROUTER
// ========================================

export default router