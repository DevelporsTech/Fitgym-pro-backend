
import express from 'express'

import {
  getPublicPlans,
  getPlans,
  getPlan,
  addPlan,
  updatePlan,
  deletePlan
} from '../controllers/planController.js'

import { protect } from '../middleware/authMiddleware.js'

import { authorize } from '../middleware/roleMiddleware.js'

const router = express.Router()

// Public Route

router.get('/', getPublicPlans)

// Protected Admin Routes

router.use(protect)

router.use(authorize('admin'))

router.get('/admin', getPlans)

router.get('/:id', getPlan)

router.post('/', addPlan)

router.put('/:id', updatePlan)

router.delete('/:id', deletePlan)

export default router
