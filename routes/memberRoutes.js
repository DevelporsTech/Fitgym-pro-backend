
import express from 'express'

import {
  getMembers,
  getMember,
  addMember,
  updateMember,
  deleteMember
} from '../controllers/memberController.js'

import { protect } from '../middleware/authMiddleware.js'

import { authorize } from '../middleware/roleMiddleware.js'

const router = express.Router()

// Protect All Member Management Routes

router.use(protect)

router.use(authorize('admin'))

// Get All Members

router.get('/', getMembers)

// Get Single Member

router.get('/:id', getMember)

// Add Member

router.post('/', addMember)

// Update Member

router.put('/:id', updateMember)

// Delete Member

router.delete('/:id', deleteMember)

export default router
