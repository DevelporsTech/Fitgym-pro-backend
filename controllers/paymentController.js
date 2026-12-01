import mongoose from 'mongoose'
import cloudinary from '../config/cloudinary.js'

import Payment from '../models/Payment.js'
import Member from '../models/Member.js'
import Plan from '../models/Plan.js'

import calculateExpiry from '../utils/calculateExpiry.js'

// Create Error

function createError(message, status) {
  const error = new Error(message)
  error.status = status
  return error
}

// Handle Errors

function handleError(res, error) {

  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: 'A pending payment already exists'
    })
  }

  if ([400, 403, 404, 409].includes(error.status)) {
    return res.status(error.status).json({
      success: false,
      message: error.message
    })
  }

  console.error('Payment Error:', error.name)

  return res.status(500).json({
    success: false,
    message: 'Unable to process payment request'
  })

}

// Upload Private Payment Screenshot

function uploadProof(file) {

  return new Promise((resolve, reject) => {

    const stream = cloudinary.uploader.upload_stream({

      folder: 'fitgym-pro/payments/proofs',
      resource_type: 'image',
      type: 'authenticated',
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
      overwrite: false

    }, (error, result) => {

      if (error || !result?.public_id) {
        return reject(
          createError('Unable to upload payment screenshot', 400)
        )
      }

      resolve({
        publicId: result.public_id,
        format: result.format,
        version: result.version,
        uploadedAt: new Date()
      })

    })

    stream.on('error', () => {
      reject(
        createError('Unable to upload payment screenshot', 400)
      )
    })

    stream.end(file.buffer)

  })

}

// Clean Up Failed Payment Upload

async function cleanupProof(proof) {

  try {

    await cloudinary.uploader.destroy(proof.publicId, {
      resource_type: 'image',
      type: 'authenticated',
      invalidate: true
    })

  } catch {

    console.error('Payment proof cleanup failed')

  }

}

// Hide Private Screenshot Metadata

function serializePayment(payment) {

  const data = payment.toObject()

  data.hasPaymentProof = Boolean(
    data.paymentProof?.publicId
  )

  delete data.paymentProof

  return data

}

// Create Payment Request

export async function createPayment(req, res) {

  let proof = null
  let committed = false

  try {

    const {
      memberId,
      planId,
      method,
      transactionReference = ''
    } = req.body || {}

    const methods = [
      'Cash',
      'JazzCash',
      'EasyPaisa',
      'Bank Transfer'
    ]

    if (!methods.includes(method)) {
      throw createError('Invalid payment method', 400)
    }

    if (
      typeof planId !== 'string' ||
      !mongoose.isObjectIdOrHexString(planId)
    ) {
      throw createError('Invalid plan ID', 400)
    }

    if (
      typeof transactionReference !== 'string' ||
      transactionReference.length > 100
    ) {
      throw createError('Invalid transaction reference', 400)
    }

    if (!['admin', 'member'].includes(req.user.role)) {
      throw createError('Access denied', 403)
    }

    // Screenshot Required For Online Payments

    if (method !== 'Cash' && !req.file) {
      throw createError('Payment screenshot is required', 400)
    }

    let memberFilter

    if (req.user.role === 'admin') {

      if (
        typeof memberId !== 'string' ||
        !mongoose.isObjectIdOrHexString(memberId)
      ) {
        throw createError('Invalid member ID', 400)
      }

      memberFilter = {
        _id: memberId
      }

    } else {

      memberFilter = {
        userId: req.user._id
      }

    }

    // Validate Before Uploading

    const candidate = await Member.findOne(
      memberFilter
    ).select('_id')

    if (!candidate) {
      throw createError('Member not found', 404)
    }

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

    // Upload Outside MongoDB Transaction

    if (req.file) {
      proof = await uploadProof(req.file)
    }

    const payment = await mongoose.connection.transaction(
      async (session) => {

        const member = await Member.findOne(
          memberFilter
        ).session(session)

        if (!member) {
          throw createError('Member not found', 404)
        }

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

        const existingPayment = await Payment.exists({
          memberId: member._id,
          status: 'Pending'
        }).session(session)

        if (existingPayment) {
          throw createError(
            'A pending payment already exists',
            409
          )
        }

        const previousPayment = await Payment.exists({
          memberId: member._id,
          status: 'Paid'
        }).session(session)

        const [newPayment] = await Payment.create([{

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

        }], { session })

        return newPayment

      }
    )

    committed = true

    return res.status(201).json({
      success: true,
      message: 'Payment request submitted successfully',
      payment: serializePayment(payment)
    })

  } catch (error) {

    // Avoid Deleting Images When Commit Outcome Is Uncertain

    if (
      proof &&
      !committed &&
      !error.hasErrorLabel?.('UnknownTransactionCommitResult') &&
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

// Get All Payments - Admin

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

    if (
      !Number.isSafeInteger(pageNumber) ||
      pageNumber < 1 ||
      pageNumber > 100000 ||
      !Number.isInteger(limitNumber) ||
      limitNumber < 1 ||
      limitNumber > 100
    ) {
      throw createError('Invalid pagination', 400)
    }

    const filter = {}

    if (status) {

      if (
        !['Pending', 'Paid', 'Rejected'].includes(status)
      ) {
        throw createError('Invalid status', 400)
      }

      filter.status = status

    }

    if (method) {

      if (
        ![
          'Cash',
          'JazzCash',
          'EasyPaisa',
          'Bank Transfer'
        ].includes(method)
      ) {
        throw createError('Invalid payment method', 400)
      }

      filter.method = method

    }

    const [payments, totalPayments] = await Promise.all([

      Payment.find(filter)
        .select('+paymentProof')
        .sort({ createdAt: -1, _id: -1 })
        .skip((pageNumber - 1) * limitNumber)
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

// Get Logged-in Member Payment History

export async function getMyPayments(req, res) {

  try {

    const member = await Member.findOne({
      userId: req.user._id
    })

    if (!member) {
      throw createError('Member not found', 404)
    }

    const payments = await Payment.find({
      memberId: member._id
    })
      .select('+paymentProof')
      .sort({ createdAt: -1 })

    return res.status(200).json({
      success: true,
      totalPayments: payments.length,
      payments: payments.map(serializePayment)
    })

  } catch (error) {

    return handleError(res, error)

  }

}

// Get Single Payment

export async function getPayment(req, res) {

  try {

    const { id } = req.params

    if (!mongoose.isObjectIdOrHexString(id)) {
      throw createError('Invalid payment ID', 400)
    }

    const filter = {
      _id: id
    }

    if (req.user.role === 'member') {

      const member = await Member.findOne({
        userId: req.user._id
      })

      if (!member) {
        throw createError('Member not found', 404)
      }

      filter.memberId = member._id

    } else if (req.user.role !== 'admin') {

      throw createError('Access denied', 403)

    }

    const payment = await Payment.findOne(
      filter
    ).select('+paymentProof')

    if (!payment) {
      throw createError('Payment not found', 404)
    }

    return res.status(200).json({
      success: true,
      payment: serializePayment(payment)
    })

  } catch (error) {

    return handleError(res, error)

  }

}

// Approve Payment - Admin Only

export async function approvePayment(req, res) {

  try {

    const { id } = req.params

    if (!mongoose.isObjectIdOrHexString(id)) {
      throw createError('Invalid payment ID', 400)
    }

    const result = await mongoose.connection.transaction(
      async (session) => {

        const payment = await Payment.findById(id)
          .select('+paymentProof')
          .session(session)

        if (!payment) {
          throw createError('Payment not found', 404)
        }

        if (payment.status !== 'Pending') {
          throw createError(
            'Only pending payments can be approved',
            409
          )
        }

        const member = await Member.findById(
          payment.memberId
        ).session(session)

        if (!member) {
          throw createError('Member not found', 404)
        }

        const plan = await Plan.findById(
          payment.planId
        ).session(session)

        if (!plan) {
          throw createError('Payment plan not found', 404)
        }

        const currentExpiry =
          member.status === 'Pending'
            ? null
            : member.expiry

        const newExpiry = calculateExpiry(
          currentExpiry,
          payment.duration
        )

        member.plan = payment.planId

        member.expiry = newExpiry

        member.status = 'Active'

        await member.save({ session })

        payment.status = 'Paid'

        payment.approvedAt = new Date()

        payment.approvedBy = req.user._id

        payment.membershipExpiry = newExpiry

        await payment.save({ session })

        return {
          payment,
          member
        }

      }
    )

    return res.status(200).json({
      success: true,
      message: 'Payment approved and membership activated',
      payment: serializePayment(result.payment),
      member: result.member
    })

  } catch (error) {

    return handleError(res, error)

  }

}

// Reject Payment - Admin Only

export async function rejectPayment(req, res) {

  try {

    const { id } = req.params

    const { reason } = req.body || {}

    if (!mongoose.isObjectIdOrHexString(id)) {
      throw createError('Invalid payment ID', 400)
    }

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

    const payment = await Payment.findOneAndUpdate(
      {
        _id: id,
        status: 'Pending'
      },
      {
        $set: {
          status: 'Rejected',
          rejectionReason: reason.trim()
        }
      },
      {
        new: true,
        runValidators: true
      }
    ).select('+paymentProof')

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

// Get Payment Receipt

export async function getReceipt(req, res) {

  try {

    const { id } = req.params

    if (!mongoose.isObjectIdOrHexString(id)) {
      throw createError('Invalid payment ID', 400)
    }

    const filter = {
      _id: id,
      status: 'Paid'
    }

    if (req.user.role === 'member') {

      const member = await Member.findOne({
        userId: req.user._id
      })

      if (!member) {
        throw createError('Member not found', 404)
      }

      filter.memberId = member._id

    } else if (req.user.role !== 'admin') {

      throw createError('Access denied', 403)

    }

    const payment = await Payment.findOne(filter)

    if (!payment) {
      throw createError('Paid receipt not found', 404)
    }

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

// Securely View Payment Screenshot

export async function getPaymentProof(req, res) {

  try {

    const { id } = req.params

    if (!mongoose.isObjectIdOrHexString(id)) {
      throw createError('Invalid payment ID', 400)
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
        throw createError('Member not found', 404)
      }

      filter.memberId = member._id

    } else if (req.user.role !== 'admin') {

      throw createError('Access denied', 403)

    }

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

    const url = cloudinary.url(proof.publicId, {

      secure: true,

      resource_type: 'image',

      type: 'authenticated',

      sign_url: true,

      version: proof.version,

      format: proof.format

    })

    // Fetch Screenshot Through Backend

    const response = await fetch(url, {

      redirect: 'error',

      signal: AbortSignal.timeout(15000)

    })

    if (!response.ok || !response.body) {
      throw new Error('Payment screenshot unavailable')
    }

    const chunks = []

    let size = 0

    for await (const chunk of response.body) {

      size += chunk.byteLength

      if (size > 5 * 1024 * 1024) {
        throw new Error('Screenshot exceeds size limit')
      }

      chunks.push(Buffer.from(chunk))

    }

    res.set({

      'Content-Type': mime,

      'Cache-Control': 'private, no-store',

      'X-Content-Type-Options': 'nosniff',

      'Content-Disposition': 'inline'

    })

    return res.send(Buffer.concat(chunks))

  } catch (error) {

    return handleError(res, error)

  }

}