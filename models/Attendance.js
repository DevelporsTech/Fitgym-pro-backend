import mongoose from 'mongoose'

// ========================================
// ATTENDANCE SCHEMA
// ========================================

const attendanceSchema = new mongoose.Schema({

  // ========================================
  // MEMBER INFORMATION
  // ========================================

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

  // ========================================
  // MEMBERSHIP PLAN
  // ========================================

  plan: {
    type: String,
    trim: true,
    default: ''
  },

  // ========================================
  // ATTENDANCE DATE
  // ========================================

  date: {
    type: String,
    required: true,
    trim: true,

    validate: {
      validator(value) {

        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {

          return false

        }

        const parsedDate = new Date(
          `${value}T00:00:00.000Z`
        )

        return (

          Number.isFinite(parsedDate.getTime()) &&

          parsedDate.toISOString().slice(0, 10) === value

        )

      },

      message: 'Invalid attendance date'
    }
  },

  // ========================================
  // ATTENDANCE STATUS
  // ========================================

  status: {
    type: String,
    enum: ['Present', 'Absent'],
    required: true
  },

  // ========================================
  // ATTENDANCE RECORDED BY
  // ADMIN OR TRAINER
  // ========================================

  recordedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },

  // ========================================
  // ATTENDANCE UPDATED BY
  // ========================================

  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  }

}, {

  timestamps: true,

  optimisticConcurrency: true

})

// ========================================
// PREVENT DUPLICATE DAILY ATTENDANCE
// ========================================

attendanceSchema.index(

  {
    memberId: 1,
    date: 1
  },

  {
    unique: true
  }

)

// ========================================
// IMPROVE DATE-WISE ATTENDANCE QUERIES
// ========================================

attendanceSchema.index({

  date: -1,

  status: 1

})

// ========================================
// IMPROVE MEMBER ATTENDANCE HISTORY
// ========================================

attendanceSchema.index({

  memberId: 1,

  date: -1

})

// ========================================
// IMPROVE ATTENDANCE REPORT QUERIES
// ========================================

attendanceSchema.index({

  memberId: 1,

  status: 1,

  date: -1

})

// ========================================
// CREATE ATTENDANCE MODEL
// ========================================

const Attendance =
  mongoose.models.Attendance ||
  mongoose.model(
    'Attendance',
    attendanceSchema
  )

// ========================================
// EXPORT MODEL
// ========================================

export default Attendance