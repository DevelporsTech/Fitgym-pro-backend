import User from '../models/User.js'
import Plan from '../models/Plan.js'
import Payment from '../models/Payment.js'
import GuardianApproval from '../models/GuardianApproval.js'
import checkEligibility from '../utils/checkMembershipEligibility.js'
import { approvalSettings, recordEvent } from './membershipEvents.js'

export function conflict(message) {
  return Object.assign(new Error(message), { status: 409 })
}

export function openApplication(member) {
  const application = member.application
  return application && !application.activatedAt ? application : null
}

export function allowPayment(member, planId) {
  const request = openApplication(member)
  if (!request) return
  if (member.status !== 'Pending' || ['Rejected', 'NeedsInfo'].includes(request.decision)) {
    throw conflict('The application cannot accept a payment at this time')
  }
  if (String(member.plan) !== String(planId)) throw conflict('Select the requested membership plan')
  if (request.paymentStatus === 'Paid') throw conflict('Payment has already been verified')
}

export function needsGuardian(member) {
  return member.declaredAgeCategory === 'Minor' || member.ageCategory === 'Minor'
}

export function canReview(member) {
  const app = openApplication(member)
  if (!app || member.status !== 'Pending' || app.decision === 'Rejected') {
    throw conflict('This request is already resolved')
  }
  return app
}

// The caller owns the transaction and loads +application. All competing decisions,
// restrictions and payment transitions write the same Member document.
export async function evaluateActivation(member, session, actorId) {
  if (!session?.inTransaction()) throw new Error('Activation requires a transaction')
  const app = openApplication(member)
  if (!app || member.status !== 'Pending' ||
      !['Pending', 'Approved'].includes(app.decision) || !member.userId ||
      app.paymentStatus !== 'Paid' || !app.paymentId || !checkEligibility(member)) return false

  const settings = await approvalSettings(session)
  const manual = app.decision === 'Approved'
  if (!manual && settings.mode !== 'Automatic') return false
  if (needsGuardian(member)) {
    if (member.ageCategory !== 'Minor' || app.guardianStage !== 'Approved') return false
    const guardian = await GuardianApproval.exists({
      memberId: member._id, userId: member.userId, status: 'Approved',
      guardianVerifiedBy: member.guardianApprovedBy, approvedAt: member.guardianApprovedAt,
      consentReceivedAt: { $type: 'date' }, guardianVerifiedAt: { $type: 'date' }
    }).session(session)
    if (!guardian) return false
  }

  const now = new Date()
  const payment = await Payment.findOne({
    _id: app.paymentId, memberId: member._id, planId: member.plan, status: 'Paid',
    approvedAt: { $type: 'date', $lte: now }, approvedBy: { $type: 'objectId' },
    membershipExpiry: null
  }).session(session)
  if (!payment || payment.approvedAt < app.submittedAt || payment.duration < 1 ||
      !Number.isInteger(payment.duration) || payment.duration > 3650 || !(payment.amount > 0)) return false

  // Include the account and plan in the write set so suspension or retirement
  // racing the final decision causes a transactional retry with a fresh snapshot.
  const user = await User.updateOne({
    _id: member.userId, role: 'member', isActive: true, disabledAt: null, isVerified: true,
    mustChangePassword: { $ne: true }
  }, { $inc: { __v: 1 } }, { session, timestamps: false })
  if (!user.matchedCount) throw conflict('The member account is currently restricted')
  const plan = await Plan.updateOne({
    _id: member.plan, status: 'Active', price: payment.amount, duration: payment.duration
  }, { $inc: { __v: 1 } }, { session, timestamps: false })
  if (!plan.matchedCount) throw conflict('Plan or payment terms changed. Review the request before approval.')

  const expiry = new Date(now)
  expiry.setUTCDate(expiry.getUTCDate() + payment.duration)
  member.joining = now
  member.expiry = expiry
  member.status = 'Active'
  app.activatedAt = now
  app.method = manual ? 'Manual' : 'Automatic'
  app.decision = 'Approved'
  payment.membershipExpiry = expiry
  await payment.save({ session })
  await member.save({ session })
  await recordEvent(member, 'activated', session, {
    actorId, settings, now,
    memberText: 'Your gym membership is now active.',
    adminText: manual ? null : 'A verified membership was activated automatically.'
  })
  return true
}
