
import express from 'express'

import {
  createPayment,
  getPayments,
  getMyPayments,
  getPayment,
  approvePayment,
  rejectPayment,
  getReceipt,
  getPaymentProof
} from '../controllers/paymentController.js'

import {
  protect,
  authorize
} from '../middleware/authMiddleware.js'

import {
  uploadPaymentProof
} from '../middleware/uploadMiddleware.js'

const router = express.Router()

// Protect All Payment Routes

router.use(protect)

// Get All Payments - Admin Only

router.get(
  '/',
  authorize('admin'),
  getPayments
)

// Get Member Payment History

router.get(
  '/my-payments',
  authorize('member'),
  getMyPayments
)

// Create Payment With Optional Image Upload

router.post(
  '/',
  authorize('admin', 'member'),
  uploadPaymentProof,
  createPayment
)

// View Private Payment Screenshot

router.get(
  '/:id/proof',
  authorize('admin', 'member'),
  getPaymentProof
)

// Get Payment Receipt

router.get(
  '/:id/receipt',
  authorize('admin', 'member'),
  getReceipt
)

// Get Single Payment

router.get(
  '/:id',
  authorize('admin', 'member'),
  getPayment
)

// Approve Payment - Admin Only

router.patch(
  '/:id/approve',
  authorize('admin'),
  approvePayment
)

// Reject Payment - Admin Only

router.patch(
  '/:id/reject',
  authorize('admin'),
  rejectPayment
)

export default router
