import mongoose from 'mongoose'
import Member from '../models/Member.js'
import { approvalSettings, recordEvent, deliverMembershipMail } from './membershipEvents.js'

const DAY = 86400000

function due(policy, now) {
  const filters = []
  if (policy.pendingReminders && (policy.requestNotifications || policy.adminEmails)) {
    const cutoff = new Date(now.getTime() - policy.reminderHours * 3600000)
    filters.push({
      status: 'Pending', 'application.submittedAt': { $lte: cutoff },
      'application.activatedAt': null, 'application.decision': { $ne: 'Rejected' },
      $or: [{ 'application.lastReminderAt': null }, { 'application.lastReminderAt': { $lte: cutoff } }]
    })
  }
  if (policy.expiryReminders) {
    const linked = { userId: { $type: 'objectId' } }
    filters.push(
      { ...linked, status: 'Active', expiry: { $gt: now, $lte: new Date(now.getTime() + 3 * DAY) },
        $expr: { $ne: [{ $ifNull: ['$expiryNoticeFor', null] }, '$expiry'] } },
      { ...linked, status: { $in: ['Active', 'Expired'] }, expiry: { $lte: now },
        $expr: { $ne: [{ $ifNull: ['$expiredNoticeFor', null] }, '$expiry'] } }
    )
  }
  return filters
}

export async function runReminders(now = new Date()) {
  const policy = await approvalSettings()
  const filters = due(policy, now)
  let processed = 0
  if (filters.length) {
    const candidates = await Member.find({ $or: filters }).select('_id')
      .sort({ 'application.lastReminderAt': 1, 'application.submittedAt': 1, _id: 1 })
      .limit(100).lean()
    for (const { _id } of candidates) {
      const changed = await mongoose.connection.transaction(async session => {
        const member = await Member.findOne({ _id, $or: filters }).select('+application').session(session)
        if (!member) return false
        if (member.status === 'Pending') {
          member.application.lastReminderAt = now
          await recordEvent(member, 'overdue', session, {
            settings: policy, key: now.getTime(), now,
            adminText: 'A membership request is overdue. Check the waiting list.'
          })
        } else {
          const expired = member.expiry <= now
          member[expired ? 'expiredNoticeFor' : 'expiryNoticeFor'] = member.expiry
          await recordEvent(member, expired ? 'expired' : 'expiring', session, {
            settings: policy, key: member.expiry.getTime(), now,
            memberText: expired ? 'Your membership has expired.' : 'Your membership expires within three days.'
          })
        }
        await member.save({ session, validateModifiedOnly: true })
        return true
      })
      if (changed) processed++
    }
  }
  return { processed, delivered: await deliverMembershipMail(null, 10) }
}
