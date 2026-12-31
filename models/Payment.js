import mongoose from 'mongoose'

// ========================================
// PRIVATE PAYMENT PROOF SCHEMA
// ========================================

const paymentProofSchema = new mongoose.Schema({

  publicId: {
    type: String,
    required: true,
    trim: true,
    maxlength: 500
  },

  format: {
    type: String,
    enum: ['jpg', 'jpeg', 'png', 'webp'],
    required: true
  },

  version: {
    type: Number,
    required: true,
    min: 1,
    validate: Number.isSafeInteger
  },

  uploadedAt: {
    type: Date,
    default: Date.now
  }

}, {
  _id: false
})

// ========================================
// PAYMENT SCHEMA
// ========================================

const paymentSchema = new mongoose.Schema({

  // Member Information

  memberId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Member',
    required: true
  },

  memberName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },

  // Payment Information

  amount: {
    type: Number,
    required: true,
    min: 0.01,
    validate: {
      validator: Number.isFinite,
      message: 'Invalid payment amount'
    }
  },

  method: {
    type: String,
    enum: [
      'Cash',
      'JazzCash',
      'EasyPaisa',
      'Bank Transfer'
    ],
    required: true
  },

  date: {
    type: Date,
    default: Date.now
  },

  // Payment Status

  status: {
    type: String,
    enum: ['Pending', 'Paid', 'Rejected'],
    default: 'Pending'
  },

  // Payment Type

  type: {
    type: String,
    enum: ['Regular', 'Renewal'],
    default: 'Regular'
  },

  // Membership Plan Information

  planId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Plan',
    required: true
  },

  requestedPlan: {
    type: String,
    required: true,
    trim: true
  },

  duration: {
    type: Number,
    required: true,
    min: 1,
    validate: Number.isSafeInteger
  },

  // Transaction Reference

  transactionReference: {
    type: String,
    trim: true,
    maxlength: 100,
    default: ''
  },

  // Private Payment Screenshot

  paymentProof: {
    type: paymentProofSchema,
    default: null,
    select: false
  },

  // Administrator Approval

  approvedAt: {
    type: Date,
    default: null
  },

  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },

  // Membership Expiration

  membershipExpiry: {
    type: Date,
    default: null
  },

  // Payment Rejection

  rejectionReason: {
    type: String,
    trim: true,
    default: '',
    maxlength: 500
  }

}, {

  timestamps: true,

  // Prevent Private Payment Proof Exposure

  toJSON: {
    transform(_doc, ret) {

      delete ret.paymentProof

      return ret

    }
  }

})

// ========================================
// PREVENT MULTIPLE PENDING PAYMENTS
// ========================================

paymentSchema.index(

  {
    memberId: 1
  },

  {

    unique: true,

    partialFilterExpression: {
      status: 'Pending'
    }

  }

)

// ========================================
// IMPROVE PAYMENT HISTORY QUERIES
// ========================================

paymentSchema.index({

  memberId: 1,

  createdAt: -1

})

// ========================================
// CREATE PAYMENT MODEL
// ========================================

const Payment =
  mongoose.models.Payment ||
  mongoose.model(
    'Payment',
    paymentSchema
  )

export default Payment