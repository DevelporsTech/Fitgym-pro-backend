
import express from 'express'

import {

  getPublicGallery,
  getGallery,
  getGalleryImage,
  addGalleryImage,
  updateGalleryImage,
  deleteGalleryImage

} from '../controllers/galleryController.js'

import {

  protect,
  authorize

} from '../middleware/authMiddleware.js'

import {

  uploadGalleryImage

} from '../middleware/uploadMiddleware.js'

const router = express.Router()

// PUBLIC ROUTES

// Get Published Gallery Images

router.get(
  '/',
  getPublicGallery
)

// PROTECTED ADMIN ROUTES

router.use(protect)

router.use(authorize('admin'))

// Get All Gallery Images

router.get(
  '/admin',
  getGallery
)

// Get Single Gallery Image

router.get(
  '/:id',
  getGalleryImage
)

// Add Gallery Image

router.post(
  '/',
  uploadGalleryImage,
  addGalleryImage
)

// Update Gallery Image and Text

router.put(
  '/:id',
  uploadGalleryImage,
  updateGalleryImage
)

// Delete Gallery Image

router.delete(
  '/:id',
  deleteGalleryImage
)

export default router
