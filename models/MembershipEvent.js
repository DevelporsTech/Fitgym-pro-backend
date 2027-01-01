import mongoose from 'mongoose'

const { ObjectId } = mongoose.Schema.Types

// State changes, audit entries and any resulting mail jobs commit together.
const eventSchema = new mongoose.Schema({
  _id: String,
  memberId: { type: ObjectId, ref: 'Member' },
  actorId: { type: ObjectId, ref: 'User' },
  action: { type: String, required: true },
  reason: { type: String, maxlength: 500 },
  at: { type: Date, default: Date.now },
  settings: String
}, { versionKey: false })
eventSchema.index({ memberId: 1, at: -1 })

const mailSchema = new mongoose.Schema({
  _id: String,
  memberId: ObjectId,
  recipientId: { type: ObjectId, required: true },
  role: { type: String, enum: ['admin', 'member'], required: true },
  kind: String,
  title: String,
  message: String,
  reminderAt: Date,
  due: { type: Date, default: Date.now },
  state: { type: String, enum: ['Queued', 'Sending', 'Sent', 'Failed', 'Cancelled'], default: 'Queued' },
  attempts: { type: Number, default: 0 }
}, { timestamps: true })
mailSchema.index({ state: 1, due: 1 })

export const MembershipEvent = mongoose.models.MembershipEvent || mongoose.model('MembershipEvent', eventSchema)
export const MembershipMail = mongoose.models.MembershipMail || mongoose.model('MembershipMail', mailSchema)
