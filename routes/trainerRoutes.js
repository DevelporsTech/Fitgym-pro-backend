
import express from 'express'

import {
  getPublicTrainers,
  getTrainers,
  getTrainer,
  addTrainer,
  updateTrainer,
  deleteTrainer
} from '../controllers/trainerController.js'

import { protect } from '../middleware/authMiddleware.js'

import { authorize } from '../middleware/roleMiddleware.js'

import { uploadTrainerImage } from '../middleware/uploadMiddleware.js'

const router = express.Router()


// Public Route

router.get('/', getPublicTrainers)


// Protected Admin Routes

router.use(protect)

router.use(authorize('admin'))


// Get All Trainers

router.get('/admin', getTrainers)


// Get Single Trainer

router.get('/:id', getTrainer)


// Add Trainer With Image Upload

router.post(
  '/',
  uploadTrainerImage,
  addTrainer
)


// Update Trainer With Image Upload

router.put(
  '/:id',
  uploadTrainerImage,
  updateTrainer
)


// Delete Trainer

router.delete('/:id', deleteTrainer)

export default router
