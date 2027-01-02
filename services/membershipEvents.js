import mongoose from 'mongoose'
import Member from '../models/Member.js'
import User from '../models/User.js'
import Notification from '../models/Notification.js'
import Settings, { approvalDefaults } from '../models/Settings.js'
import { MembershipEvent, MembershipMail } from '../models/MembershipEvent.js'
import sendEmail from '../utils/sendEmail.js'

export async function approvalSettings(session) {
  const gym = await Settings.findOne({ key: 'gym-settings' })
    .select('membershipApproval').session(session ?? null).lean()
  return { ...approvalDefaults, ...gym?.membershipApproval }
}

// Called only in the transaction that made the corresponding state transition.
// The unique event key also deduplicates notifications after a retry or a reread.
export async function recordEvent(member, action, session, options = {}) {
  const { actorId, reason, memberText, adminText, key, settings, now = new Date() } = options
  const id = [member._id, action, key ?? 'once'].join(':')
  if (await MembershipEvent.exists({ _id: id }).session(session)) return
  await MembershipEvent.create([{ _id: id, memberId: member._id, actorId, action, reason, at: now }], { session })
  const policy = settings ?? await approvalSettings(session)
  const recipients = []
  if (adminText && (policy.requestNotifications || policy.adminEmails)) {
    const admins = await User.find({ role: 'admin', isActive: true, isVerified: true }).select('_id').session(session).lean()
    for (const admin of admins) recipients.push({
      recipientId: admin._id, role: 'admin', text: adminText,
      notify: policy.requestNotifications, email: policy.adminEmails
    })
  }
  if (memberText && member.userId) recipients.push({
    recipientId: member.userId, role: 'member', text: memberText, notify: true,
    email: action === 'activated' && policy.activationEmails
  })
  const notices = []
  const jobs = []
  for (const { recipientId, role, text, notify, email } of recipients) {
    const title = role === 'member' ? 'Your membership' : 'Membership requests'
    if (notify) notices.push({
      type: 'System', recipientRole: role, recipientId, title, message: text,
      referenceModel: 'Member', referenceId: member._id,
      targetPage: role === 'admin' ? 'membership-requests' : 'membership'
    })
    if (email) jobs.push({
      _id: id + ':' + recipientId, memberId: member._id, recipientId, role,
      kind: action, title, message: text, due: now, reminderAt: now
    })
  }
  if (notices.length) await Notification.insertMany(notices, { session, ordered: true })
  if (jobs.length) await MembershipMail.insertMany(jobs, { session, ordered: true })
}

export function auditKey() {
  return new mongoose.Types.ObjectId().toString()
}

// Atomically claim jobs. Never automatically replay ambiguous SMTP outcomes.
// Definitive temporary SMTP rejections can safely be retried on a later tick.
export async function deliverMembershipMail(memberId, limit = 4) {
  let delivered = 0
  try {
    for (let i = 0; i < limit; i++) {
      const job = await MembershipMail.findOneAndUpdate({
        ...(memberId ? { memberId } : {}), state: 'Queued', due: { $lte: new Date() }
      }, { $set: { state: 'Sending' }, $inc: { attempts: 1 } }, { sort: { due: 1 }, returnDocument: 'after' })
      if (!job) break
      const policy = await approvalSettings()
      const enabled = job.role === 'admin' ? policy.adminEmails : policy.activationEmails
      const user = enabled && await User.findOne({
        _id: job.recipientId, isActive: true, isVerified: true, role: job.role
      }).select('email').lean()
      const pending = job.kind !== 'overdue' || (policy.pendingReminders && await Member.exists({
        _id: job.memberId, status: 'Pending', 'application.decision': { $ne: 'Rejected' },
        'application.activatedAt': null, 'application.lastReminderAt': job.reminderAt
      }))
      if (!user || !pending) {
        job.state = 'Cancelled'
      } else {
        try {
          // Message text is from the fixed templates below, never an admin note.
          const safe = job.message.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
          await sendEmail(user.email, job.title, '<p>' + safe + '</p><p>Sign in to ManeForge Gym for details.</p>')
          job.state = 'Sent'
          delivered++
        } catch (err) {
          const retry = err.responseCode >= 400 && err.responseCode < 500 && job.attempts < 3
          job.state = retry ? 'Queued' : 'Failed'
          if (retry) job.due = new Date(Date.now() + 3600000 * job.attempts)
        }
      }
      await job.save()
    }
  } catch (err) {
    console.error('Membership mail queue unavailable', err.name)
  }
  return delivered
}
