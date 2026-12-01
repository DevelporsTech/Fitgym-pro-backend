
import mongoose from 'mongoose'

const complaintSchema = new mongoose.Schema(
  {
    memberId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Member',
      required: true
    },

    memberName: {
      type: String,
      required: true
    },

    subject: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 100
    },

    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 2000
    },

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

    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High'],
      default: 'Medium'
    },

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

    response: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ''
    },

    respondedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },

    respondedAt: {
      type: Date,
      default: null
    },

    date: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: true
  }
)

complaintSchema.index({
  memberId: 1,
  createdAt: -1
})

complaintSchema.index({
  status: 1,
  createdAt: -1
})

const Complaint = mongoose.model(
  'Complaint',
  complaintSchema
)

export default Complaint
