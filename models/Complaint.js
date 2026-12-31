import mongoose from 'mongoose'

// ========================================
// COMPLAINT SCHEMA
// ========================================

const complaintSchema = new mongoose.Schema(

  {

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

    // Complaint Subject

    subject: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 100
    },

    // Complaint Description

    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 2000
    },

    // Complaint Category

    category: {
      type: String,

      enum: [
        'Equipment',
        'Cleanliness',
        'Trainer',
        'Membership',
        'Payment',
        'Staff',
        'Other'
      ],

      required: true
    },

    // Complaint Priority

    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High'],
      default: 'Medium'
    },

    // Complaint Status

    status: {
      type: String,

      enum: [
        'Pending',
        'In Progress',
        'Resolved',
        'Rejected'
      ],

      default: 'Pending'
    },

    // Administrator Response

    response: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ''
    },

    // Administrator Reference

    respondedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },

    // Response Date

    respondedAt: {
      type: Date,
      default: null
    },

    // Complaint Date

    date: {
      type: Date,
      default: Date.now
    }

  },

  {
    timestamps: true
  }

)

// ========================================
// DATABASE INDEXES
// ========================================

// Member Complaint History

complaintSchema.index({

  memberId: 1,
  createdAt: -1

})

// Admin Complaint Filtering

complaintSchema.index({

  status: 1,
  createdAt: -1

})

// ========================================
// CREATE COMPLAINT MODEL
// ========================================

const Complaint =
  mongoose.models.Complaint ||
  mongoose.model('Complaint', complaintSchema)

export default Complaint