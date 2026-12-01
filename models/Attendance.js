
import mongoose from 'mongoose'

const attendanceSchema = new mongoose.Schema({

  memberId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Member',
    required: true
  },

  memberName: {
    type: String,
    required: true
  },

  plan: {
    type: String,
    default: ''
  },

  date: {
    type: String,
    required: true
  },

  checkIn: {
    type: Date,
    default: Date.now
  },

  checkOut: {
    type: Date,
    default: null
  }

}, {
  timestamps: true
})

attendanceSchema.index(
  { memberId: 1, date: 1 },
  { unique: true }
)

attendanceSchema.index({
  date: -1,
  checkIn: -1
})

const Attendance = mongoose.model(
  'Attendance',
  attendanceSchema
)

export default Attendance
