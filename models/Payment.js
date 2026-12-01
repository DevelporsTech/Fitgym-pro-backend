
import mongoose from 'mongoose'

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
    required: true
  },

  uploadedAt: {
    type: Date,
    default: Date.now
  }

}, {
  _id: false
})

const paymentSchema = new mongoose.Schema({

  memberId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Member',
    required: true
  },

  memberName: {
    type: String,
    required: true
  },

  amount: {
    type: Number,
    required: true,
    min: 0.01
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

  status: {
    type: String,
    enum: ['Pending', 'Paid', 'Rejected'],
    default: 'Pending'
  },

  type: {
    type: String,
    enum: ['Regular', 'Renewal'],
    default: 'Regular'
  },

  planId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Plan',
    required: true
  },

  requestedPlan: {
    type: String,
    required: true
  },

  duration: {
    type: Number,
    required: true,
    min: 1,
    validate: Number.isInteger
  },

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

  approvedAt: {
    type: Date,
    default: null
  },

  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },

  membershipExpiry: {
    type: Date,
    default: null
  },

  rejectionReason: {
    type: String,
    default: '',
    maxlength: 500
  }

}, {

  timestamps: true

})

// Prevent Multiple Pending Payments

paymentSchema.index(
  { memberId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: 'Pending'
    }
  }
)

// Improve Payment History Queries

paymentSchema.index({
  memberId: 1,
  createdAt: -1
})

const Payment = mongoose.model(
  'Payment',
  paymentSchema
)

export default Payment
