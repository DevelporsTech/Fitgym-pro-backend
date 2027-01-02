import { evaluateActivation, openApplication, allowPayment } from '../services/membershipActivation.js'
import { recordEvent, deliverMembershipMail } from '../services/membershipEvents.js'
import mongoose from 'mongoose'
import cloudinary from '../config/cloudinary.js'

import Payment from '../models/Payment.js'
import Member from '../models/Member.js'
import Plan from '../models/Plan.js'

import calculateExpiry from '../utils/calculateExpiry.js'
import checkMembershipEligibility from '../utils/checkMembershipEligibility.js'

// ========================================
// CREATE ERROR
// ========================================

function createError(message, status) {

  const error = new Error(message)

  error.status = status

  return error

}

// ========================================
// ENSURE MEMBERSHIP ELIGIBILITY
// ========================================

function ensureMembershipEligibility(member) {

  if (!checkMembershipEligibility(member)) {

    throw createError(
      'Membership eligibility or guardian approval is required',
      403
    )

  }

}

// ========================================
// VERIFY PAYMENT AUTHORIZATION
// ========================================

function ensurePaymentSubmissionAuthorized(
  member,
  user,
  confirmation
) {

  ensureMembershipEligibility(member)

  if (

    !user?.isVerified ||

    !['admin', 'member'].includes(user.role)

  ) {

    throw createError(
      'Access denied',
      403
    )

  }

  const verifiedAdult =

    member.ageCategory === 'Adult' &&

    member.guardianApprovalStatus === 'NotRequired' &&

    Boolean(member.eligibilityVerifiedAt) &&

    Boolean(member.eligibilityVerifiedBy)

  // Verified Adult Member

  if (user.role === 'member') {

    if (!verifiedAdult) {

      throw createError(

        'Payment submission is unavailable for this account. Contact the gym administrator.',

        403

      )

    }

    return

  }

  if (verifiedAdult) return

  // Guardian-Managed Membership
  // Only the gym administrator may record
  // independently verified guardian-managed payments.

  const verifiedGuardian =

    member.ageCategory === 'Minor' &&

    member.guardianApprovalStatus === 'Approved' &&

    Boolean(member.eligibilityVerifiedAt) &&

    Boolean(member.eligibilityVerifiedBy) &&

    Boolean(member.guardianApprovedAt) &&

    Boolean(member.guardianApprovedBy)

  if (!verifiedGuardian) {

    throw createError(

      'Membership verification required',

      403

    )

  }

  // Multipart FormData May Contain Strings

  if (

    confirmation !== true &&

    confirmation !== 'true'

  ) {

    throw createError(

      'Confirm that the guardian-managed payment was independently verified',

      400

    )

  }

}

// ========================================
// HANDLE ERRORS
// ========================================

function handleError(res, error) {

  if (error.code === 11000) {

    return res.status(409).json({

      success: false,

      message: 'A pending payment already exists'

    })

  }

  if (

    [400, 403, 404, 409].includes(error.status)

  ) {

    return res.status(error.status).json({

      success: false,

      message: error.message

    })

  }

  console.error(
    'Payment Error:',
    error.name
  )

  return res.status(500).json({

    success: false,

    message: 'Unable to process payment request'

  })

}

// ========================================
// UPLOAD PRIVATE PAYMENT SCREENSHOT
// ========================================

function uploadProof(file) {

  return new Promise((resolve, reject) => {

    const stream =
      cloudinary.uploader.upload_stream(

        {

          folder: 'fitgym-pro/payments/proofs',

          resource_type: 'image',

          type: 'authenticated',

          allowed_formats: [
            'jpg',
            'jpeg',
            'png',
            'webp'
          ],

          overwrite: false

        },

        (error, result) => {

          if (error || !result?.public_id) {

            return reject(

              createError(

                'Unable to upload payment screenshot',

                400

              )

            )

          }

          resolve({

            publicId: result.public_id,

            format: result.format,

            version: result.version,

            uploadedAt: new Date()

          })

        }

      )

    stream.on('error', () => {

      reject(

        createError(

          'Unable to upload payment screenshot',

          400

        )

      )

    })

    stream.end(file.buffer)

  })

}

// ========================================
// CLEANUP FAILED PAYMENT UPLOAD
// ========================================

async function cleanupProof(proof) {

  try {

    await cloudinary.uploader.destroy(

      proof.publicId,

      {

        resource_type: 'image',

        type: 'authenticated',

        invalidate: true

      }

    )

  } catch {

    console.error(
      'Payment proof cleanup failed'
    )

  }

}

// ========================================
// HIDE PRIVATE SCREENSHOT INFORMATION
// ========================================

function serializePayment(payment) {

  const data = payment.toObject()

  data.hasPaymentProof = Boolean(

    data.paymentProof?.publicId

  )

  delete data.paymentProof

  return data

}

// ========================================
// CREATE PAYMENT REQUEST
// ========================================

export async function createPayment(req, res) {

  let proof = null

  let committed = false

  try {

    const allowed = ['memberId', 'planId', 'method', 'transactionReference', 'guardianManagedPaymentConfirmed']
    if (Object.keys(req.body || {}).some(key => !allowed.includes(key))) {
      throw createError('Invalid payment fields', 400)
    }

    const {
      memberId,

      planId,

      method,

      transactionReference = '',

      guardianManagedPaymentConfirmed = false

    } = req.body || {}

    // Validate Payment Method

    const methods = [

      'Cash',

      'JazzCash',

      'EasyPaisa',

      'Bank Transfer'

    ]

    if (!methods.includes(method)) {

      throw createError(
        'Invalid payment method',
        400
      )

    }

    // Validate Plan ID

    if (

      typeof planId !== 'string' ||

      !mongoose.isObjectIdOrHexString(planId)

    ) {

      throw createError(
        'Invalid plan ID',
        400
      )

    }

    // Validate Transaction Reference

    if (

      typeof transactionReference !== 'string' ||

      transactionReference.length > 100

    ) {

      throw createError(
        'Invalid transaction reference',
        400
      )

    }

    // Validate User Role

    if (

      req.user?.isVerified !== true ||

      !['admin', 'member'].includes(req.user.role)

    ) {

      throw createError(
        'Access denied',
        403
      )

    }

    // Screenshot Required For Online Payments

    if (method !== 'Cash' && !req.file) {

      throw createError(
        'Payment screenshot is required',
        400
      )

    }

    // Determine Member Ownership

    let memberFilter

    if (req.user.role === 'admin') {

      if (

        typeof memberId !== 'string' ||

        !mongoose.isObjectIdOrHexString(memberId)

      ) {

        throw createError(
          'Invalid member ID',
          400
        )

      }

      memberFilter = {

        _id: memberId

      }

    } else {

      memberFilter = {

        userId: req.user._id

      }

    }

    // Validate Member Before Uploading

    const candidate = await Member.findOne(

      memberFilter

    ).select(

      '_id plan ageCategory guardianApprovalStatus eligibilityVerifiedAt eligibilityVerifiedBy guardianApprovedAt guardianApprovedBy status +application'

    )

    if (!candidate) {

      throw createError(
        'Member not found',
        404
      )

    }

    // Verify Payment Authorization

    ensurePaymentSubmissionAuthorized(

      candidate,

      req.user,

      guardianManagedPaymentConfirmed

    )

    // Validate Active Plan

    allowPayment(candidate, planId)
    const activePlan = await Plan.exists({

      _id: planId,

      status: 'Active'

    })

    if (!activePlan) {

      throw createError(
        'Active membership plan not found',
        404
      )

    }

    // Prevent Duplicate Pending Payments

    const pendingPayment = await Payment.exists({

      memberId: candidate._id,

      status: 'Pending'

    })

    if (pendingPayment) {

      throw createError(
        'A pending payment already exists',
        409
      )

    }

    // Upload Payment Screenshot

    if (req.file) {

      proof = await uploadProof(req.file)

    }

    // ========================================
    // CREATE PAYMENT TRANSACTION
    // ========================================

    const payment =
      await mongoose.connection.transaction(

        async session => {

          const member = await Member.findOne(memberFilter).select('+application').session(session)

          if (!member) {

            throw createError(
              'Member not found',
              404
            )

          }

          // Recheck Membership Authorization

          ensurePaymentSubmissionAuthorized(

            member,

            req.user,

            guardianManagedPaymentConfirmed

          )

          // Get Active Membership Plan

          allowPayment(member, planId)
          const plan = await Plan.findOne({

            _id: planId,

            status: 'Active'

          }).session(session)

          if (!plan) {

            throw createError(
              'Active membership plan not found',
              404
            )

          }

          // Validate Plan Configuration

          if (

            !Number.isFinite(plan.price) ||

            plan.price <= 0 ||

            !Number.isInteger(plan.duration) ||

            plan.duration < 1 ||

            plan.duration > 3650

          ) {

            throw createError(
              'Invalid plan configuration',
              409
            )

          }

          // Recheck Pending Payments

          const existingPayment =
            await Payment.exists({

              memberId: member._id,

              status: 'Pending'

            }).session(session)

          if (existingPayment) {

            throw createError(
              'A pending payment already exists',
              409
            )

          }

          // Determine Payment Type

          const previousPayment =
            await Payment.exists({

              memberId: member._id,

              status: 'Paid'

            }).session(session)

          // Create Pending Payment

          const [newPayment] =
            await Payment.create(

              [{

                memberId: member._id,

                memberName: member.name,

                amount: plan.price,

                method,

                planId: plan._id,

                requestedPlan: plan.name,

                duration: plan.duration,

                transactionReference:
                  transactionReference.trim(),

                paymentProof: proof,

                status: 'Pending',

                type: previousPayment

                  ? 'Renewal'

                  : 'Regular'

              }],

              {

                session

              }

            )

          const request = openApplication(member)
          if (request) {
            request.paymentId = newPayment._id
            request.paymentStatus = 'Pending'
            request.paymentReason = ''
            await member.save({ session })
            await recordEvent(member, 'payment-submitted', session, {
              key: newPayment._id, actorId: req.user._id, adminText: 'Payment submitted for independent verification.'
            })
          }
          return newPayment

        }

      )

    committed = true
    await deliverMembershipMail(payment.memberId)

    return res.status(201).json({

      success: true,

      message: 'Payment request submitted successfully',

      payment: serializePayment(payment)

    })

  } catch (error) {

    // Avoid Deleting Proof If Transaction
    // Commit Outcome Is Uncertain

    if (

      proof &&

      !committed &&

      !error.hasErrorLabel?.(
        'UnknownTransactionCommitResult'
      ) &&

      (

        [400, 403, 404, 409].includes(error.status) ||

        error.code === 11000

      )

    ) {

      await cleanupProof(proof)

    }

    return handleError(res, error)

  }

}

// ========================================
// GET ALL PAYMENTS - ADMIN
// ========================================

export async function getPayments(req, res) {

  try {

    const {

      status = '',

      method = '',

      page = '1',

      limit = '10'

    } = req.query

    const pageNumber = Number(page)

    const limitNumber = Number(limit)

    // Validate Pagination

    if (

      !Number.isSafeInteger(pageNumber) ||

      pageNumber < 1 ||

      pageNumber > 100000 ||

      !Number.isInteger(limitNumber) ||

      limitNumber < 1 ||

      limitNumber > 100

    ) {

      throw createError(
        'Invalid pagination',
        400
      )

    }

    const filter = {}

    // Filter By Payment Status

    if (status) {

      if (

        ['Pending', 'Paid', 'Rejected']
          .includes(status) === false

      ) {

        throw createError(
          'Invalid status',
          400
        )

      }

      filter.status = status

    }

    // Filter By Payment Method

    if (method) {

      if (

        ![

          'Cash',

          'JazzCash',

          'EasyPaisa',

          'Bank Transfer'

        ].includes(method)

      ) {

        throw createError(
          'Invalid payment method',
          400
        )

      }

      filter.method = method

    }

    // Fetch Payments

    const [payments, totalPayments] =
      await Promise.all([

        Payment.find(filter)

          .select('+paymentProof')

          .sort({

            createdAt: -1,

            _id: -1

          })

          .skip(

            (pageNumber - 1) * limitNumber

          )

          .limit(limitNumber),

        Payment.countDocuments(filter)

      ])

    return res.status(200).json({

      success: true,

      totalPayments,

      currentPage: pageNumber,

      totalPages: Math.ceil(

        totalPayments / limitNumber

      ),

      payments: payments.map(serializePayment)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET LOGGED-IN MEMBER PAYMENT HISTORY
// ========================================

export async function getMyPayments(req, res) {

  try {

    const member = await Member.findOne({

      userId: req.user._id

    })

    if (!member) {

      throw createError(
        'Member not found',
        404
      )

    }

    const filter = { memberId: member._id }
    const paginated = req.query.page !== undefined || req.query.limit !== undefined
    const { page = '1', limit = '10' } = req.query
    const currentPage = Number(page)
    const pageSize = Number(limit)

    if (typeof page !== 'string' || typeof limit !== 'string' ||
        !Number.isSafeInteger(currentPage) || currentPage < 1 || currentPage > 100000 ||
        !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100) {
      throw createError('Invalid pagination', 400)
    }

    // Preserve the full history for older clients that send no pagination parameters.
    const query = Payment.find(filter).select('+paymentProof').sort({ createdAt: -1, _id: -1 })
    if (paginated) query.skip((currentPage - 1) * pageSize).limit(pageSize)
    const [payments, total] = await Promise.all([
      query,
      paginated ? Payment.countDocuments(filter) : null
    ])

    return res.status(200).json({
      success: true,
      totalPayments: total ?? payments.length,
      ...(paginated && { currentPage, totalPages: Math.ceil(total / pageSize) }),
      payments: payments.map(serializePayment)
    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET SINGLE PAYMENT
// ========================================

export async function getPayment(req, res) {

  try {

    const { id } = req.params

    if (!mongoose.isObjectIdOrHexString(id)) {

      throw createError(
        'Invalid payment ID',
        400
      )

    }

    const filter = {

      _id: id

    }

    // Verify Payment Ownership

    if (req.user.role === 'member') {

      const member = await Member.findOne({

        userId: req.user._id

      })

      if (!member) {

        throw createError(
          'Member not found',
          404
        )

      }

      filter.memberId = member._id

    } else if (req.user.role !== 'admin') {

      throw createError(
        'Access denied',
        403
      )

    }

    // Fetch Payment

    const payment = await Payment.findOne(

      filter

    ).select('+paymentProof')

    if (!payment) {

      throw createError(
        'Payment not found',
        404
      )

    }

    return res.status(200).json({

      success: true,

      payment: serializePayment(payment)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// APPROVE PAYMENT - ADMIN ONLY
// ========================================

export async function approvePayment(req, res) {

  try {

    const { id } = req.params

    // Validate Admin Access

    if (

      req.user?.role !== 'admin' ||

      req.user.isVerified !== true ||

      !mongoose.isObjectIdOrHexString(req.user._id)

    ) {

      throw createError(
        'Access denied',
        403
      )

    }

    // Require Actual Payment Verification

    if (Object.keys(req.body || {}).some(key => !['paymentReceivedConfirmed', 'guardianManagedPaymentConfirmed'].includes(key))) {
      throw createError('Invalid approval fields', 400)
    }
    if (req.body?.paymentReceivedConfirmed !== true) {

      throw createError(

        'Confirm that actual payment was independently verified before approval',

        400

      )

    }

    // Validate Payment ID

    if (!mongoose.isObjectIdOrHexString(id)) {

      throw createError(
        'Invalid payment ID',
        400
      )

    }

    // ========================================
    // APPROVE PAYMENT TRANSACTION
    // ========================================

    const result =
      await mongoose.connection.transaction(

        async session => {

          const payment = await Payment.findById(id)

            .select('+paymentProof')

            .session(session)

          if (!payment) {

            throw createError(
              'Payment not found',
              404
            )

          }

          // Approve Pending Payments Only

          if (payment.status !== 'Pending') {

            throw createError(

              'Only pending payments can be approved',

              409

            )

          }

          // Get Membership Record

          const member = await Member.findById(payment.memberId).select('+application').session(session)

          if (!member) {

            throw createError(
              'Member not found',
              404
            )

          }

          // Verify Membership Authorization
          // Before Activation

          ensurePaymentSubmissionAuthorized(

            member,

            req.user,

            req.body?.guardianManagedPaymentConfirmed

          )

          // Validate Payment Plan

          const plan = await Plan.findById(

            payment.planId

          ).session(session)

          if (!plan) {

            throw createError(
              'Payment plan not found',
              404
            )

          }

          // ========================================
          // CALCULATE MEMBERSHIP EXPIRY
          // ========================================

          const application = openApplication(member)
          if (application) {
            allowPayment(member, payment.planId)
            if (String(application.paymentId) !== String(payment._id) ||
                application.paymentStatus !== 'Pending' || plan.status !== 'Active' ||
                plan.duration !== payment.duration || plan.price !== payment.amount) {
              throw createError('Application or payment terms changed. Review the payment again.', 409)
            }
            payment.status = 'Paid'
            payment.approvedAt = new Date()
            payment.approvedBy = req.user._id
            await payment.save({ session })
            application.paymentStatus = 'Paid'
            await member.save({ session })
            await recordEvent(member, 'payment-approved', session, {
              key: payment._id, actorId: req.user._id, memberText: 'Your payment was independently verified.'
            })
            const activated = await evaluateActivation(member, session, req.user._id)
            if (activated) payment.membershipExpiry = member.expiry
            return { payment, member, activated }
          }

          // Historical records and subsequent renewals keep the existing explicit
          // administrator payment approval and unused-day carryover behavior.
          const currentExpiry =

            member.status === 'Pending'

              ? null

              : member.expiry

          const newExpiry = calculateExpiry(

            currentExpiry,

            payment.duration

          )

          // ========================================
          // ACTIVATE OR RENEW MEMBERSHIP
          // ========================================

          member.plan = payment.planId

          member.expiry = newExpiry

          member.status = 'Active'

          await member.save({

            session

          })

          // ========================================
          // UPDATE PAYMENT STATUS
          // ========================================

          payment.status = 'Paid'

          payment.approvedAt = new Date()

          payment.approvedBy = req.user._id

          payment.membershipExpiry = newExpiry

          await payment.save({

            session

          })

          await recordEvent(member, 'payment-renewed', session, {
            actorId: req.user._id, key: payment._id,
            memberText: 'Payment approved. Your membership is active.'
          })
          return { payment, member, activated: true }

        }

      )

    // Return Success Response

    await deliverMembershipMail(result.member._id)
    return res.status(200).json({
      success: true,
      activated: result.activated,
      message: result.activated ? 'Payment approved and membership activated'
        : 'Payment verified. Membership approval is still required.',

      payment: serializePayment(result.payment),

      member: result.member

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// REJECT PAYMENT - ADMIN ONLY
// ========================================

export async function rejectPayment(req, res) {

  try {

    const { id } = req.params

    if (Object.keys(req.body || {}).some(key => key !== 'reason')) {
      throw createError('Invalid rejection fields', 400)
    }
    const { reason } = req.body || {}

    if (!mongoose.isObjectIdOrHexString(id)) {

      throw createError(
        'Invalid payment ID',
        400
      )

    }

    // Validate Rejection Reason

    if (

      typeof reason !== 'string' ||

      !reason.trim() ||

      reason.length > 500

    ) {

      throw createError(

        'A valid rejection reason is required',

        400

      )

    }

    // Reject Pending Payment

    const payment = await mongoose.connection.transaction(async session => {
      const rejected = await Payment.findOneAndUpdate(
        { _id: id, status: 'Pending' },
        { $set: { status: 'Rejected', rejectionReason: reason.trim() } },
        { returnDocument: 'after', runValidators: true, session }
      ).select('+paymentProof')
      if (!rejected) return null
      const member = await Member.findById(rejected.memberId).select('+application').session(session)
      if (member) {
        const app = openApplication(member)
        if (app && String(app.paymentId) === id) {
          app.paymentStatus = 'Rejected'
          app.paymentReason = reason.trim()
          await member.save({ session })
        }
        await recordEvent(member, 'payment-rejected', session, {
          actorId: req.user._id, key: id, reason: reason.trim(), memberText: 'Your payment was rejected. Check your payment history.'
        })
      }
      return rejected
    })

    if (!payment) {

      throw createError(
        'Pending payment not found',
        409
      )

    }

    return res.status(200).json({

      success: true,

      message: 'Payment rejected successfully',

      payment: serializePayment(payment)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET PAYMENT RECEIPT
// ========================================

export async function getReceipt(req, res) {

  try {

    const { id } = req.params

    if (!mongoose.isObjectIdOrHexString(id)) {

      throw createError(
        'Invalid payment ID',
        400
      )

    }

    const filter = {

      _id: id,

      status: 'Paid'

    }

    // Verify Receipt Ownership

    if (req.user.role === 'member') {

      const member = await Member.findOne({

        userId: req.user._id

      })

      if (!member) {

        throw createError(
          'Member not found',
          404
        )

      }

      filter.memberId = member._id

    } else if (req.user.role !== 'admin') {

      throw createError(
        'Access denied',
        403
      )

    }

    // Get Paid Payment

    const payment = await Payment.findOne(filter)

    if (!payment) {

      throw createError(
        'Paid receipt not found',
        404
      )

    }

    // Return Payment Receipt

    return res.status(200).json({

      success: true,

      receipt: {

        receiptNumber: `PAY-${payment._id}`,

        memberName: payment.memberName,

        plan: payment.requestedPlan,

        amount: payment.amount,

        currency: 'PKR',

        method: payment.method,

        duration: payment.duration,

        date: payment.approvedAt,

        expiry: payment.membershipExpiry,

        status: payment.status

      }

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// SECURELY VIEW PAYMENT SCREENSHOT
// ========================================

export async function getPaymentProof(req, res) {

  try {

    const { id } = req.params

    if (!mongoose.isObjectIdOrHexString(id)) {

      throw createError(
        'Invalid payment ID',
        400
      )

    }

    const filter = {

      _id: id

    }

    // Members Can Only View Their Own Screenshots

    if (req.user.role === 'member') {

      const member = await Member.findOne({

        userId: req.user._id

      }).select('_id')

      if (!member) {

        throw createError(
          'Member not found',
          404
        )

      }

      filter.memberId = member._id

    } else if (req.user.role !== 'admin') {

      throw createError(
        'Access denied',
        403
      )

    }

    // Fetch Private Payment Proof

    const payment = await Payment.findOne(

      filter

    ).select('+paymentProof')

    const proof = payment?.paymentProof

    if (!proof?.publicId) {

      throw createError(
        'Payment screenshot not found',
        404
      )

    }

    // Validate Screenshot Format

    const mimeTypes = {

      jpg: 'image/jpeg',

      jpeg: 'image/jpeg',

      png: 'image/png',

      webp: 'image/webp'

    }

    const mime = mimeTypes[proof.format]

    if (!mime) {

      throw createError(
        'Invalid screenshot format',
        409
      )

    }

    // Generate Private Signed Cloudinary URL

    const url = cloudinary.url(

      proof.publicId,

      {

        secure: true,

        resource_type: 'image',

        type: 'authenticated',

        sign_url: true,

        version: proof.version,

        format: proof.format

      }

    )

    // Fetch Screenshot Through Backend

    const response = await fetch(url, {

      redirect: 'error',

      signal: AbortSignal.timeout(15000)

    })

    if (!response.ok || !response.body) {

      throw new Error(

        'Payment screenshot unavailable'

      )

    }

    // Validate Screenshot Size

    const chunks = []

    let size = 0

    for await (const chunk of response.body) {

      size += chunk.byteLength

      if (size > 5 * 1024 * 1024) {

        throw new Error(

          'Screenshot exceeds size limit'

        )

      }

      chunks.push(Buffer.from(chunk))

    }

    // Secure Response Headers

    res.set({

      'Content-Type': mime,

      'Cache-Control': 'private, no-store',

      'X-Content-Type-Options': 'nosniff',

      'Content-Disposition': 'inline'

    })

    // Stream large proofs after checking the full size, without allocating a second copy.
    for (const chunk of chunks) res.write(chunk)
    return res.end()

  } catch (error) {

    return handleError(res, error)

  }

}