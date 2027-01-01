import mongoose from 'mongoose'

// ========================================
// MEMBER SCHEMA
// ========================================

// Absent on pre-existing members. Only the request workflow may set these fields.
const applicationSchema = new mongoose.Schema({
  submittedAt: { type: Date, required: true },
  decision: { type: String, enum: ['Pending', 'Approved', 'NeedsInfo', 'Rejected'], default: 'Pending' },
  reason: { type: String, maxlength: 500, default: '' },
  reviewedAt: Date,
  paymentStatus: { type: String, enum: ['None', 'Pending', 'Paid', 'Rejected'], default: 'None' },
  paymentId: mongoose.Schema.Types.ObjectId,
  paymentReason: { type: String, maxlength: 500 },
  guardianStage: { type: String, enum: ['ConsentReceived', 'Declined', 'Approved', 'Pending'] },
  activatedAt: Date,
  method: { type: String, enum: ['Manual', 'Automatic'] },
  lastReminderAt: Date
}, { _id: false })

const memberSchema = new mongoose.Schema({
  application: { type: applicationSchema, select: false, default: undefined },
  expiryNoticeFor: { type: Date, select: false },
  expiredNoticeFor: { type: Date, select: false },


  // ========================================
  // USER ACCOUNT REFERENCE
  // ========================================

  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    unique: true,
    sparse: true
  },

  // ========================================
  // PERSONAL INFORMATION
  // ========================================

  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 100
  },

  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    maxlength: 254,
    match: [
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
      'Invalid email address'
    ]
  },

  phone: {
    type: String,
    default: '',
    trim: true,
    validate: {
      validator: value =>
        value === '' || /^\+?\d{7,15}$/.test(value),

      message: 'Invalid phone number'
    }
  },

  // ========================================
  // MEMBERSHIP PLAN
  // ========================================

  plan: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Plan',
    required: true
  },

  // ========================================
  // MEMBERSHIP DATES
  // ========================================

  joining: {
    type: Date,
    default: Date.now
  },

  expiry: {
    type: Date,
    required: true
  },

  // ========================================
  // MEMBERSHIP STATUS
  // ========================================

  status: {
    type: String,
    enum: [
      'Active',
      'Expired',
      'Pending'
    ],
    default: 'Pending'
  },

  // ========================================
  // ASSIGNED TRAINER
  // ========================================

  assignedTrainer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Trainer',
    default: null
  },

  trainerAssignedAt: {
    type: Date,
    default: null
  },

  trainerAssignedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },

  // ========================================
  // AGE CATEGORY DECLARED BY MEMBER
  // ========================================

  declaredAgeCategory: {
    type: String,
    enum: [
      'Unknown',
      'Minor',
      'Adult'
    ],
    default: 'Unknown'
  },

  ageDeclaredAt: {
    type: Date,
    default: null
  },

  // ========================================
  // VERIFIED MEMBERSHIP AGE CATEGORY
  // ========================================

  ageCategory: {
    type: String,
    enum: [
      'Unknown',
      'Minor',
      'Adult'
    ],
    default: 'Unknown'
  },

  // ========================================
  // GUARDIAN APPROVAL STATUS
  // ========================================

  guardianApprovalStatus: {
    type: String,
    enum: [
      'NotReviewed',
      'NotRequired',
      'Pending',
      'Approved',
      'Rejected'
    ],
    default: 'NotReviewed'
  },

  // ========================================
  // ELIGIBILITY VERIFICATION
  // ========================================

  eligibilityVerifiedAt: {
    type: Date,
    default: null
  },

  eligibilityVerifiedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },

  // ========================================
  // GUARDIAN APPROVAL TRACKING
  // ========================================

  guardianApprovedAt: {
    type: Date,
    default: null
  },

  guardianApprovedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  }

}, {

  timestamps: true

})

// ========================================
// DATABASE INDEXES
// ========================================

// Find members assigned to a trainer

memberSchema.index({
  assignedTrainer: 1,
  status: 1
})

// Sort assigned members by assignment date

memberSchema.index({
  assignedTrainer: 1,
  trainerAssignedAt: -1
})

// ========================================
// CREATE MEMBER MODEL
// ========================================

memberSchema.index({ 'application.submittedAt': -1, _id: -1 }, {
  partialFilterExpression: { 'application.submittedAt': { $exists: true } }
})
memberSchema.index({ status: 1, expiry: 1 })

const Member =
  mongoose.models.Member ||
  mongoose.model('Member', memberSchema)

// ========================================
// EXPORT MEMBER MODEL
// ========================================

export default Member