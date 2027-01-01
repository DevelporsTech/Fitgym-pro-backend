import mongoose from 'mongoose'

// ========================================
// NOTIFICATION SCHEMA
// ========================================

const notificationSchema = new mongoose.Schema({

  // ========================================
  // NOTIFICATION RECIPIENT
  // ========================================

  recipientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  recipientRole: {
    type: String,
    enum: ['admin', 'trainer', 'member'],
    required: true
  },

  // ========================================
  // NOTIFICATION SENDER
  // ========================================

  senderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },

  // ========================================
  // NOTIFICATION TYPE
  // ========================================

  type: {
    type: String,
    enum: [
      'TrainerAssigned',
      'TrainerChanged',
      'TrainerRemoved',
      'MemberAssigned',
      'MemberRemoved',
      'AssignmentCreated',
      'AssignmentUpdated',
      'AssignmentCompleted',
      'AssignmentCancelled',
      'AssignmentFeedback',
      'MemberAttendance',
      'AccountCreated',
      'AccountUpdated',
      'Announcement',
      'System'
    ],
    required: true
  },

  // ========================================
  // NOTIFICATION CONTENT
  // ========================================

  title: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 150
  },

  message: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 1000
  },

  // ========================================
  // RELATED RESOURCE
  // ========================================

  referenceModel: {
    type: String,
    enum: [
      'User',
      'Trainer',
      'Member',
      'Assignment',
      'Attendance'
    ],
    default: null
  },

  referenceId: {
    type: mongoose.Schema.Types.ObjectId,
    refPath: 'referenceModel',
    default: null
  },

  // ========================================
  // NOTIFICATION NAVIGATION
  // ========================================

  targetPage: {
    type: String,
    enum: [
      'dashboard',
      'membership-requests',
      'membership',
      'trainers',
      'members',
      'assigned-members',
      'my-trainer',
      'my-assignments',
      'assignments',
      'attendance',
      'profile',
      'notifications'
    ],
    default: 'notifications'
  },

  // ========================================
  // NOTIFICATION PRIORITY
  // ========================================

  priority: {
    type: String,
    enum: ['Normal', 'High'],
    default: 'Normal'
  },

  // ========================================
  // READ STATUS
  // ========================================

  isRead: {
    type: Boolean,
    default: false
  },

  readAt: {
    type: Date,
    default: null
  }

}, {

  timestamps: true,

  optimisticConcurrency: true

})

// ========================================
// NOTIFICATION VALIDATION
// ========================================

notificationSchema.pre('validate', function () {

  // Reference model and ID must exist together

  if (
    Boolean(this.referenceModel) !==
    Boolean(this.referenceId)
  ) {

    this.invalidate(
      'referenceId',
      'Reference model and reference ID must be provided together'
    )

  }

  // Automatically manage read date

  if (this.isRead) {

    if (!this.readAt) {

      this.readAt = new Date()

    }

  } else {

    this.readAt = null

  }

})

// ========================================
// DATABASE INDEXES
// ========================================

// Retrieve recipient notification history

notificationSchema.index({
  recipientId: 1,
  createdAt: -1
})

// Retrieve unread notifications

notificationSchema.index({
  recipientId: 1,
  isRead: 1,
  createdAt: -1
})

// Retrieve related resource notifications

notificationSchema.index({
  referenceModel: 1,
  referenceId: 1
})

// ========================================
// CREATE NOTIFICATION MODEL
// ========================================

const Notification =
  mongoose.models.Notification ||
  mongoose.model(
    'Notification',
    notificationSchema
  )

// ========================================
// EXPORT MODEL
// ========================================

export default Notification