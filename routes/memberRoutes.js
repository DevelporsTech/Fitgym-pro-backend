import express from 'express'

// ========================================
// MEMBER CONTROLLERS
// ========================================

import {

  getMembers,

  getMember,

  addMember,

  updateMember,

  deleteMember,

  getMyMembership,

  requestMembership,

  dismissMembershipPrompt,

  verifyMembershipEligibility

} from '../controllers/memberController.js'

// ========================================
// TRAINER MEMBER CONTROLLER
// ========================================

import {

  getMyTrainer

} from '../controllers/trainerMemberController.js'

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
// PROTECT ALL ROUTES
// ========================================

router.use(protect)

// ========================================
// MEMBER MEMBERSHIP ROUTES
// ========================================

// Get Current User Membership
// GET /api/members/me/membership

router.get(

  '/me/membership',

  authorize('member'),

  getMyMembership

)

// ========================================
// GET MEMBER'S ASSIGNED TRAINER
// ========================================

// GET /api/members/me/trainer

router.get(

  '/me/trainer',

  authorize('member'),

  getMyTrainer

)

// ========================================
// REQUEST GYM MEMBERSHIP
// ========================================

// POST /api/members/join

router.post(

  '/join',

  authorize('member'),

  requestMembership

)

// ========================================
// DISMISS MEMBERSHIP POPUP
// ========================================

// PATCH /api/members/dismiss-prompt

router.patch(

  '/dismiss-prompt',

  authorize('member'),

  dismissMembershipPrompt

)

// ========================================
// ADMIN MEMBER MANAGEMENT ROUTES
// ========================================

// Protect Remaining Admin Routes

router.use(authorize('admin'))

// ========================================
// GET ALL MEMBERS
// ========================================

// GET /api/members

router.get(

  '/',

  getMembers

)

// ========================================
// VERIFY MEMBERSHIP ELIGIBILITY
// ========================================

// PATCH /api/members/:id/eligibility

router.patch(

  '/:id/eligibility',

  verifyMembershipEligibility

)

// ========================================
// ADD MEMBER
// ========================================

// POST /api/members

router.post(

  '/',

  addMember

)

// ========================================
// UPDATE MEMBER
// ========================================

// PUT /api/members/:id

router.put(

  '/:id',

  updateMember

)

// ========================================
// DELETE MEMBER
// ========================================

// DELETE /api/members/:id

router.delete(

  '/:id',

  deleteMember

)

// ========================================
// GET SINGLE MEMBER
// ========================================

// GET /api/members/:id

router.get(

  '/:id',

  getMember

)

// ========================================
// EXPORT ROUTER
// ========================================

export default router