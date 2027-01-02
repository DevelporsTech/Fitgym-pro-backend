import mongoose from 'mongoose'
import Member from '../models/Member.js'
import Settings, { approvalDefaults } from '../models/Settings.js'
import { MembershipEvent } from '../models/MembershipEvent.js'
import { approvalSettings, recordEvent, auditKey, deliverMembershipMail } from '../services/membershipEvents.js'
import { evaluateActivation, canReview, conflict } from '../services/membershipActivation.js'

function invalid(message) {
  throw Object.assign(new Error(message), { status: 400 })
}
function fields(data, allowed) {
  if (!data || Array.isArray(data) || typeof data !== 'object' ||
      Object.keys(data).some(key => !allowed.includes(key))) invalid('Invalid fields')
}
export function handle(handler) {
  return async (req, res) => {
    try {
      res.set('Cache-Control', 'private, no-store')
      const body = await handler(req)
      res.json({ success: true, ...body })
    } catch (err) {
      const known = [400, 401, 403, 404, 409].includes(err.status)
      if (!known) console.error('Membership workflow error', err.name)
      res.status(known ? err.status : 500).json({
        success: false, message: known ? err.message : 'Unable to process membership request'
      })
    }
  }
}

export const getPolicy = handle(async () => ({ settings: await approvalSettings() }))

export const savePolicy = handle(async req => {
  const keys = Object.keys(approvalDefaults)
  fields(req.body, keys)
  for (const key of keys) {
    const v = req.body[key]
    if (key === 'mode' ? !['Manual', 'Automatic'].includes(v)
      : key === 'reminderHours' ? ![12, 24, 48, 72].includes(v)
      : typeof v !== 'boolean') invalid('Invalid approval setting: ' + key)
  }
  await mongoose.connection.transaction(async session => {
    await Settings.updateOne({ key: 'gym-settings' },
      { $set: { membershipApproval: req.body } }, { session, upsert: true, runValidators: true })
    await MembershipEvent.create([{
      _id: auditKey(), actorId: req.user._id, action: 'settings', settings: JSON.stringify(req.body)
    }], { session })
  })
  return { settings: req.body }
})

const open = { 'application.activatedAt': null, 'application.decision': { $ne: 'Rejected' } }
export const pendingCount = handle(async () => ({
  count: await Member.countDocuments({ 'application.submittedAt': { $exists: true }, ...open })
}))

function date(value) {
  if (!/^\d{4}-\d\d-\d\d$/.test(value)) invalid('Use YYYY-MM-DD')
  const d = new Date(value)
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== value) invalid('Invalid date')
  return d
}

const stages = ['Pending', 'Eligibility', 'Guardian', 'Payment', 'Automatic', 'Manual', 'Rejected', 'Overdue', 'NeedsInfo', 'Review']
export const listRequests = handle(async req => {
  const { search = '', from, to, status = '', page = '1', limit = '20' } = req.query
  fields(req.query, ['search', 'from', 'to', 'status', 'page', 'limit'])
  if (Object.values(req.query).some(v => typeof v !== 'string') || search.length > 100 ||
      !/^[1-9]\d{0,5}$/.test(page) || !/^[1-9]\d?$/.test(limit) || +limit > 50 ||
      (status && !stages.includes(status))) invalid('Invalid request filter')
  const policy = await approvalSettings()
  const submitted = { $type: 'date' }
  if (from) submitted.$gte = date(from)
  if (to) submitted.$lt = new Date(date(to).getTime() + 86400000)
  if (submitted.$gte >= submitted.$lt) invalid('Invalid date range')
  const match = { 'application.submittedAt': submitted }
  if (search.trim()) {
    const pattern = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
    match.$or = [{ name: pattern }, { email: pattern }]
  }
  if (req.params.id) {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) invalid('Invalid member ID')
    match._id = new mongoose.Types.ObjectId(req.params.id)
  }
  const cutoff = new Date(Date.now() - policy.reminderHours * 3600000)
  const stage = { $switch: { branches: [
    { case: '$application.activatedAt', then: '$application.method' },
    { case: { $eq: ['$application.decision', 'Rejected'] }, then: 'Rejected' },
    { case: { $eq: ['$application.decision', 'NeedsInfo'] }, then: 'NeedsInfo' },
    { case: { $and: [
      { $or: [{ $eq: ['$ageCategory', 'Minor'] }, { $eq: ['$declaredAgeCategory', 'Minor'] }] },
      { $ne: ['$guardianApprovalStatus', 'Approved'] }
    ] }, then: 'Guardian' },
    { case: { $not: ['$eligibilityVerifiedAt'] }, then: 'Eligibility' },
    { case: { $ne: ['$application.paymentStatus', 'Paid'] }, then: 'Payment' }
  ], default: 'Review' } }
  const filters = { Pending: { pending: true }, Overdue: { overdue: true } }
  const filter = status ? filters[status] ?? { stage: status } : {}
  const counts = Object.fromEntries(stages.map(key => [key, { $sum: {
    $cond: [key === 'Pending' ? '$pending' : key === 'Overdue' ? '$overdue' : { $eq: ['$stage', key] }, 1, 0]
  } }]))
  const [result] = await Member.aggregate([
    { $match: match }, { $sort: { 'application.submittedAt': -1, _id: -1 } },
    { $set: { stage } },
    { $set: { pending: { $not: [{ $in: ['$stage', ['Rejected', 'Automatic', 'Manual']] }] } } },
    { $set: { overdue: { $and: ['$pending', { $lte: ['$application.submittedAt', cutoff] }] } } },
    { $facet: {
      summary: [{ $group: { _id: null, total: { $sum: 1 }, ...counts } }],
      total: [{ $match: filter }, { $count: 'count' }],
      items: [
        { $match: filter }, { $skip: (+page - 1) * +limit }, { $limit: +limit },
        { $lookup: { from: 'plans', localField: 'plan', foreignField: '_id', as: 'plans',
          pipeline: [{ $project: { name: 1, price: 1, duration: 1, status: 1 } }] } },
        { $project: {
          name: 1, email: 1, status: 1, declaredAgeCategory: 1, ageCategory: 1,
          guardianApprovalStatus: 1, eligibilityVerifiedAt: 1, application: 1,
          stage: 1, overdue: 1, pending: 1, plan: { $first: '$plans' }
        } }
      ]
    } }
  ])
  if (req.params.id) {
    if (!result.items[0]) throw Object.assign(new Error('Request not found'), { status: 404 })
    return { request: result.items[0] }
  }
  const total = result.total[0]?.count ?? 0
  return { items: result.items, page: +page, total, pages: Math.ceil(total / +limit),
    summary: result.summary[0] ?? { total: 0 }, reminderHours: policy.reminderHours }
})

export const reviewRequest = handle(async req => {
  const { id } = req.params
  if (!mongoose.isObjectIdOrHexString(id)) invalid('Invalid member ID')
  fields(req.body, ['action', 'reason', 'reviewedAt'])
  const { action, reason = '' } = req.body
  if (!['approve', 'reject', 'request-info'].includes(action) || typeof reason !== 'string' ||
      reason.length > 500 || (action !== 'approve' && !reason.trim())) invalid('Provide a valid decision and reason')
  let expectedReview = req.body.reviewedAt
  if (expectedReview != null && (typeof expectedReview !== 'string' ||
      !Number.isFinite(Date.parse(expectedReview)) ||
      new Date(expectedReview).toISOString() !== expectedReview)) invalid('Invalid review date')
  const actorId = req.user._id
  const result = await mongoose.connection.transaction(async session => {
    const member = await Member.findById(id).select('+application').session(session)
    if (!member?.application) throw Object.assign(new Error('Request not found'), { status: 404 })
    const app = canReview(member)
    // Keep the original decision on a transaction retry, even for older API clients.
    const currentReview = app.reviewedAt?.toISOString() ?? null
    if (expectedReview === undefined) expectedReview = currentReview
    if (expectedReview !== currentReview) throw conflict('Another administrator reviewed this request. Refresh and try again.')
    const decision = { approve: 'Approved', reject: 'Rejected', 'request-info': 'NeedsInfo' }[action]
    if (app.decision === decision) throw conflict('This decision was already recorded')
    if (action === 'reject' && ['Pending', 'Paid'].includes(app.paymentStatus)) {
      throw conflict('Resolve the submitted payment before rejecting membership')
    }
    app.decision = decision
    app.reason = action === 'approve' ? '' : reason.trim()
    app.reviewedAt = new Date()
    await member.save({ session })
    await recordEvent(member, 'review-' + action, session, {
      actorId, reason: app.reason, key: auditKey(),
      memberText: {
        approve: 'Membership approved. All required checks must pass before activation.',
        reject: 'Membership rejected. View the reason on My Membership.',
        'request-info': 'More information is required. Check My Membership and contact the gym.'
      }[action]
    })
    const activated = action === 'approve' && await evaluateActivation(member, session, actorId)
    return { decision, activated }
  })
  await deliverMembershipMail(id)
  return result
})
