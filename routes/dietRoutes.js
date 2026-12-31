import express from 'express'

// ========================================
// DIET PLAN CONTROLLERS
// ========================================

import {

  getPublicDietPlans,

  getPublicDietPlan,

  getDietPlans,

  getDietPlan,

  getMyDietPlans,

  getPendingDietPlans,

  getApprovedDietPlans,

  addDietPlan,

  updateDietPlan,

  submitDietPlanForApproval,

  withdrawDietPlanApproval,

  reviewDietPlan,

  updateDietPlanStatus,

  requestDietPlanReview,

  deleteDietPlan

} from '../controllers/dietController.js'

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

  uploadDietImage

} from '../middleware/uploadMiddleware.js'

// ========================================
// CREATE ROUTER
// ========================================

const router = express.Router()

// ========================================
// PUBLIC DIET PLAN ROUTES
// NO LOGIN REQUIRED
// ========================================

// GET /api/diet-plans/public

router.get(

  '/public',

  getPublicDietPlans

)

// GET /api/diet-plans/public/:id

router.get(

  '/public/:id',

  getPublicDietPlan

)

// ========================================
// PROTECT REMAINING ROUTES
// ========================================

router.use(protect)

// ========================================
// ADMIN DIET PLAN ROUTES
// ========================================

// Get All Diet Plans
// GET /api/diet-plans/admin

router.get(

  '/admin',

  authorize('admin'),

  getDietPlans

)

// Get Single Diet Plan - Admin
// GET /api/diet-plans/admin/:id

router.get(

  '/admin/:id',

  authorize('admin'),

  getDietPlan

)

// ========================================
// TRAINER DIET PLAN ROUTES
// ========================================

// Get Trainer's Own Diet Plans
// GET /api/diet-plans/me

router.get(

  '/me',

  authorize('trainer'),

  getMyDietPlans

)

// Get Single Diet Plan - Trainer
// GET /api/diet-plans/me/:id

router.get(

  '/me/:id',

  authorize('trainer'),

  getDietPlan

)

// ========================================
// DIET PLAN APPROVAL ROUTES
// ========================================

// Get Pending Diet Plans
// GET /api/diet-plans/pending

router.get(

  '/pending',

  authorize('admin'),

  getPendingDietPlans

)

// Get Approved Diet Plans
// GET /api/diet-plans/approved

router.get(

  '/approved',

  authorize('admin', 'trainer'),

  getApprovedDietPlans

)

// ========================================
// CREATE DIET PLAN
// ADMIN AND TRAINER
// ========================================

// POST /api/diet-plans

router.post(

  '/',

  authorize('admin', 'trainer'),

  uploadDietImage,

  addDietPlan

)

// ========================================
// UPDATE DIET PLAN
// ADMIN AND OWNER TRAINER
// ========================================

// PUT /api/diet-plans/:id

router.put(

  '/:id',

  authorize('admin', 'trainer'),

  uploadDietImage,

  updateDietPlan

)

// ========================================
// SUBMIT DIET PLAN FOR APPROVAL
// ========================================

// PATCH /api/diet-plans/:id/submit

router.patch(

  '/:id/submit',

  authorize('admin', 'trainer'),

  submitDietPlanForApproval

)

// ========================================
// WITHDRAW DIET PLAN FROM REVIEW
// ========================================

// PATCH /api/diet-plans/:id/withdraw

router.patch(

  '/:id/withdraw',

  authorize('admin', 'trainer'),

  withdrawDietPlanApproval

)

// ========================================
// APPROVE OR REJECT DIET PLAN
// ADMIN ONLY
// ========================================

// PATCH /api/diet-plans/:id/review

router.patch(

  '/:id/review',

  authorize('admin'),

  reviewDietPlan

)

// ========================================
// UPDATE PUBLICATION STATUS
// ADMIN ONLY
// ========================================

// PATCH /api/diet-plans/:id/status

router.patch(

  '/:id/status',

  authorize('admin'),

  updateDietPlanStatus

)

// ========================================
// REQUEST DIET PLAN RE-REVIEW
// ========================================

// PATCH /api/diet-plans/:id/re-review

router.patch(

  '/:id/re-review',

  authorize('admin', 'trainer'),

  requestDietPlanReview

)

// ========================================
// HIDE DIET PLAN
// ADMIN AND OWNER TRAINER
// ========================================

// DELETE /api/diet-plans/:id

router.delete(

  '/:id',

  authorize('admin', 'trainer'),

  deleteDietPlan

)

// ========================================
// GET SINGLE DIET PLAN
// ADMIN AND TRAINER
// ========================================

// GET /api/diet-plans/:id

router.get(

  '/:id',

  authorize('admin', 'trainer'),

  getDietPlan

)

// ========================================
// EXPORT ROUTER
// ========================================

export default router