import mongoose from 'mongoose'

const guardianApprovalSchema =
  new mongoose.Schema({

    // Membership Reference

    memberId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Member',
      required: true
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },


    // Guardian Information

    guardianName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100
    },

    guardianEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: [
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        'Invalid guardian email address'
      ]
    },

    relationship: {
      type: String,
      enum: [
        'Father',
        'Mother',
        'Legal Guardian'
      ],
      required: true
    },


    // Secure Approval Token

    tokenHash: {
      type: String,
      required: true,
      unique: true,
      select: false
    },

    expiresAt: {
      type: Date,
      required: true
    },

    tokenUsedAt: {
      type: Date,
      default: null
    },


    // Approval Status

    status: {
      type: String,
      enum: [
        'Pending',
        'ConsentReceived',
        'Approved',
        'Declined',
        'Expired'
      ],
      default: 'Pending'
    },


    // Guardian Identity Verification

    guardianVerifiedAt: {
      type: Date,
      default: null
    },

    guardianVerifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },


    // Guardian Response

    consentReceivedAt: {
      type: Date,
      default: null
    },

    approvedAt: {
      type: Date,
      default: null
    },

    declinedAt: {
      type: Date,
      default: null
    },


    // Email Information

    emailSentAt: {
      type: Date,
      default: null
    }

  }, {

    timestamps: true,

    // Prevent Token Hash Exposure

    toJSON: {
      transform(_doc, ret) {

        delete ret.tokenHash

        return ret

      }
    }

  })


// ========================================
// PREVENT MULTIPLE PENDING REQUESTS
// ========================================

guardianApprovalSchema.index(

  {
    memberId: 1
  },

  {

    name: 'guardian_pending_member_unique',

    unique: true,

    partialFilterExpression: {

      status: 'Pending'

    }

  }

)


// ========================================
// IMPROVE APPROVAL HISTORY QUERIES
// ========================================

guardianApprovalSchema.index({

  memberId: 1,

  createdAt: -1

})


// ========================================
// CREATE MODEL
// ========================================

const GuardianApproval =
  mongoose.models.GuardianApproval ||
  mongoose.model(
    'GuardianApproval',
    guardianApprovalSchema
  )

export default GuardianApproval