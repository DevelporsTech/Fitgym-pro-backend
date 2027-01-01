import { canReview, evaluateActivation } from '../services/membershipActivation.js'
import { recordEvent, deliverMembershipMail } from '../services/membershipEvents.js'
import crypto from 'node:crypto'
import mongoose from 'mongoose'

import GuardianApproval from '../models/GuardianApproval.js'
import Member from '../models/Member.js'

import sendGuardianApprovalEmail, { guardianApprovalUrl }
  from '../utils/sendGuardianApprovalEmail.js'


// Approval Link Expiry

const TOKEN_EXPIRY = 24 * 60 * 60 * 1000

const EMAIL_COOLDOWN = 60 * 1000


// Generate Approval Token

function generateToken() {

  return crypto.randomBytes(32).toString('hex')

}


// Hash Approval Token

function hashToken(token) {

  return crypto
    .createHash('sha256')
    .update(token)
    .digest('hex')

}


// Validate Token Format

function isValidToken(token) {

  return (
    typeof token === 'string' &&
    /^[a-f0-9]{64}$/.test(token)
  )

}


// Request Guardian Approval

export async function requestGuardianApproval(req, res) {

  try {

    if (
      req.user?.role !== 'member' ||
      req.user?.isVerified !== true
    ) {

      return res.status(403).json({
        success: false,
        message: 'Verified member account required'
      })

    }


    const {
      guardianName,
      guardianEmail,
      relationship
    } = req.body || {}


    // Validate Guardian Name

    if (
      typeof guardianName !== 'string' ||
      guardianName.trim().length < 3 ||
      guardianName.trim().length > 100
    ) {

      return res.status(400).json({
        success: false,
        message: 'Invalid guardian name'
      })

    }


    // Validate Guardian Email

    if (
      typeof guardianEmail !== 'string' ||
      guardianEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        guardianEmail.trim()
      )
    ) {

      return res.status(400).json({
        success: false,
        message: 'Invalid guardian email'
      })

    }

    const normalizedEmail =
      guardianEmail.trim().toLowerCase()


    // Guardian Email Must Be Different

    if (
      normalizedEmail ===
      req.user.email.trim().toLowerCase()
    ) {

      return res.status(400).json({
        success: false,
        message: 'Provide your actual guardian email address'
      })

    }


    // Validate Relationship

    if (
      ![
        'Father',
        'Mother',
        'Legal Guardian'
      ].includes(relationship)
    ) {

      return res.status(400).json({
        success: false,
        message: 'Invalid guardian relationship'
      })

    }


    // Get Membership

    const member = await Member.findOne({

      userId: req.user._id

    }).select('+application')

    if (!member) {

      return res.status(404).json({
        success: false,
        message: 'Membership request not found'
      })

    }


    // Validate Membership State

    if (
      member.application?.decision === 'Rejected' ||
      member.status !== 'Pending' ||
      member.ageCategory === 'Adult' ||
      member.guardianApprovalStatus === 'Approved'
    ) {

      return res.status(409).json({
        success: false,
        message: 'Guardian approval request is unavailable'
      })

    }


    // Check the email destination before expiring or creating requests.
    if (!guardianApprovalUrl()) {
      console.error('Set GUARDIAN_APPROVAL_URL to a valid HTTPS approval page')
      return res.status(503).json({
        success: false,
        message: 'Guardian approval email is temporarily unavailable'
      })
    }

    // Expire Old Requests

    const now = new Date()

    await GuardianApproval.updateMany(

      {
        memberId: member._id,
        status: {
          $in: ['Pending', 'ConsentReceived']
        },
        expiresAt: {
          $lte: now
        }
      },

      {
        $set: {
          status: 'Expired'
        }
      }

    )


    // Prevent Duplicate Active Requests

    const existingRequest =
      await GuardianApproval.findOne({

        memberId: member._id,

        status: {
          $in: ['Pending', 'ConsentReceived']
        }

      })

    if (existingRequest) {

      return res.status(409).json({
        success: false,
        message: 'A guardian approval request already exists'
      })

    }


    // Prevent Frequent Email Requests

    const recentRequest =
      await GuardianApproval.exists({

        memberId: member._id,

        createdAt: {
          $gt: new Date(
            Date.now() - EMAIL_COOLDOWN
          )
        }

      })

    if (recentRequest) {

      return res.status(429).json({
        success: false,
        message: 'Please wait before requesting another email'
      })

    }


    // Daily Request Limit

    const dailyRequests =
      await GuardianApproval.countDocuments({

        memberId: member._id,

        createdAt: {
          $gte: new Date(
            Date.now() - TOKEN_EXPIRY
          )
        }

      })

    if (dailyRequests >= 5) {

      return res.status(429).json({
        success: false,
        message: 'Daily approval request limit reached'
      })

    }


    // Generate Approval Token

    const token = generateToken()

    const tokenHash = hashToken(token)


    // Save Guardian Request

    const approval = await GuardianApproval.create({

      memberId: member._id,

      userId: req.user._id,

      guardianName: guardianName.trim(),

      guardianEmail: normalizedEmail,

      relationship,

      tokenHash,

      expiresAt: new Date(
        Date.now() + TOKEN_EXPIRY
      ),

      status: 'Pending'

    })


    // Send Guardian Email

    try {

      await sendGuardianApprovalEmail({

        guardianName: guardianName.trim(),

        guardianEmail: normalizedEmail,

        token

      })

    } catch (error) {

      await GuardianApproval.updateOne(

        {
          _id: approval._id,
          status: 'Pending',
          tokenUsedAt: null
        },

        {
          $set: {
            status: 'Expired'
          }
        }

      )

      throw error

    }


    // Record Email Delivery Attempt

    await GuardianApproval.updateOne(

      {
        _id: approval._id
      },

      {
        $set: {
          emailSentAt: new Date()
        }
      }

    )


    return res.status(201).json({

      success: true,

      message: 'Guardian approval email sent successfully',

      guardianApproval: {

        id: approval._id,

        status: 'Pending',

        expiresAt: approval.expiresAt

      }

    })

  } catch (error) {

    if (error.code === 11000) {

      return res.status(409).json({
        success: false,
        message: 'A guardian approval request already exists'
      })

    }

    console.error(
      'Guardian Approval Request Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Unable to send guardian approval request'
    })

  }

}


// Get Guardian Approval Details

export async function getGuardianApproval(req, res) {

  try {

    const { token } = req.body || {}

    if (!isValidToken(token)) {

      return res.status(400).json({
        success: false,
        message: 'Invalid approval link'
      })

    }


    const approval = await GuardianApproval.findOne({

      tokenHash: hashToken(token),

      status: 'Pending',

      tokenUsedAt: null,

      expiresAt: {
        $gt: new Date()
      }

    })

    if (!approval) {

      return res.status(404).json({
        success: false,
        message: 'Invalid or expired approval link'
      })

    }


    // Return Limited Request Information

    res.set('Cache-Control', 'private, no-store')

    return res.status(200).json({

      success: true,

      approval: {

        status: approval.status,

        relationship: approval.relationship,

        expiresAt: approval.expiresAt

      }

    })

  } catch {

    return res.status(500).json({
      success: false,
      message: 'Unable to load approval request'
    })

  }

}


// Record Guardian Response

export async function respondGuardianApproval(req, res) {

  try {

    const {
      token,
      decision
    } = req.body || {}

    if (
      !isValidToken(token) ||
      !['approve', 'decline'].includes(decision)
    ) {

      return res.status(400).json({
        success: false,
        message: 'Invalid approval response'
      })

    }

    const now = new Date()

    const approved = decision === 'approve'


    // Atomically Consume Approval Token

    const approval = await mongoose.connection.transaction(async session => {
      const saved = await GuardianApproval.findOneAndUpdate(
        { tokenHash: hashToken(token), status: 'Pending', tokenUsedAt: null, expiresAt: { $gt: now } },
        { $set: {
          status: approved ? 'ConsentReceived' : 'Declined', tokenUsedAt: now,
          consentReceivedAt: approved ? now : null, declinedAt: approved ? null : now
        } },
        { returnDocument: 'after', runValidators: true, session }
      )
      if (!saved) return null
      const member = await Member.findOne({ _id: saved.memberId, userId: saved.userId }).select('+application').session(session)
      if (member?.application) {
        canReview(member)
        member.application.guardianStage = saved.status
        if (!approved) member.guardianApprovalStatus = 'Rejected'
        await member.save({ session })
        await recordEvent(member, approved ? 'guardian-consent' : 'guardian-declined', session, {
          key: saved._id, adminText: approved ? 'Guardian consent received. Verify identity and finalize approval.' : 'Guardian consent was declined.',
          memberText: approved ? 'Guardian consent received. Gym verification is pending.' : 'Guardian consent was declined. Contact the gym.'
        })
      }
      return saved
    })
    if (!approval) {

      return res.status(409).json({
        success: false,
        message: 'Approval link is expired or already used'
      })

    }


    await deliverMembershipMail(approval.memberId)
    return res.status(200).json({

      success: true,

      message: approved
        ? 'Consent received. Guardian identity verification is pending.'
        : 'Membership request declined.',

      status: approval.status

    })

  } catch (error) {
    if (error.status === 409) return res.status(409).json({ success: false, message: error.message })

    console.error(
      'Guardian Response Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Unable to record guardian response'
    })

  }

}


// Get Logged In Member Guardian Approval Status

export async function getMyGuardianApproval(req, res) {

  try {

    if (
      req.user?.role !== 'member' ||
      req.user?.isVerified !== true
    ) {

      return res.status(403).json({
        success: false,
        message: 'Verified member account required'
      })

    }

    const approval = await GuardianApproval.findOne({

      userId: req.user._id

    })
      .sort({ createdAt: -1 })
      .select(
        'status relationship expiresAt approvedAt declinedAt emailSentAt'
      )
      .lean()

    res.set('Cache-Control', 'private, no-store')

    return res.status(200).json({

      success: true,

      approval: approval || null

    })

  } catch {

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch guardian approval status'
    })

  }

}


// Finalize Verified Guardian Approval - Admin Only

export async function finalizeGuardianApproval(req, res) {

  try {

    const admin = req.user

    if (
      admin?.role !== 'admin' ||
      admin.isVerified !== true
    ) {

      return res.status(403).json({
        success: false,
        message: 'Verified administrator required'
      })

    }

    const { id } = req.params

    if (!mongoose.isObjectIdOrHexString(id)) {

      return res.status(400).json({
        success: false,
        message: 'Invalid approval ID'
      })

    }


    // Confirm Actual Guardian Verification

    if (
      req.body?.guardianIdentityVerified !== true ||
      req.body?.ageCategoryVerified !== true
    ) {

      return res.status(400).json({
        success: false,
        message: 'Guardian identity and age verification required'
      })

    }


    const now = new Date()

    const memberId = await mongoose.connection.transaction(

      async session => {

        const approval =
          await GuardianApproval.findOneAndUpdate(

            {
              _id: id,

              status: 'ConsentReceived',

              expiresAt: {
                $gt: now
              }
            },

            {
              $set: {

                status: 'Approved',

                guardianVerifiedAt: now,

                guardianVerifiedBy: admin._id,

                approvedAt: now

              }
            },

            {
              returnDocument: 'after',
              runValidators: true,
              session
            }

          )

        if (!approval) {

          const error = new Error(
            'No pending consent available'
          )

          error.status = 409

          throw error

        }


        // Record Guardian Approval On Membership

        const member = await Member.findOneAndUpdate(

          {

            _id: approval.memberId,

            userId: approval.userId,

            status: 'Pending',

            ageCategory: {
              $ne: 'Adult'
            },

            guardianApprovalStatus: {
              $ne: 'Approved'
            }

          },

          {

            $set: {

              ageCategory: 'Minor',

              guardianApprovalStatus: 'Approved',

              eligibilityVerifiedAt: now,

              eligibilityVerifiedBy: admin._id,

              guardianApprovedAt: now,

              guardianApprovedBy: admin._id

            }

          },

          {
            returnDocument: 'after',
            runValidators: true,
            session
          }

        ).select('+application')

        if (!member) {

          const error = new Error(
            'Membership is unavailable or has changed'
          )

          error.status = 409

          throw error
        }
        if (member.application) {
          canReview(member)
          member.application.guardianStage = 'Approved'
          await member.save({ session })
          await recordEvent(member, 'guardian-finalized', session, { actorId: admin._id, key: approval._id })
          await recordEvent(member, 'eligible', session, {
            actorId: admin._id, memberText: 'Guardian approval is complete. Your eligibility has been verified.'
          })
          await evaluateActivation(member, session, admin._id)
        }
        return member._id
      }
    )
    await deliverMembershipMail(memberId)
    return res.status(200).json({

      success: true,

      message: 'Guardian approval verified successfully',

      status: 'Approved'

    })

  } catch (error) {

    if (error.status === 409) {

      return res.status(409).json({
        success: false,
        message: error.message
      })

    }

    console.error(
      'Finalize Guardian Approval Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Unable to finalize guardian approval'
    })

  }


}
// ========================================
// GET ALL GUARDIAN APPROVAL REQUESTS
// ADMIN ONLY
// ========================================

export async function getGuardianApprovals(req, res) {

  try {

    // Verify Administrator

    if (

      req.user?.role !== 'admin' ||

      req.user?.isVerified !== true

    ) {

      return res.status(403).json({

        success: false,

        message: 'Administrator access required'

      })

    }

    const {

      status = '',

      page = '1',

      limit = '20'

    } = req.query

    const pageNumber = Number(page)

    const pageLimit = Number(limit)

    // Validate Pagination

    if (

      !Number.isSafeInteger(pageNumber) ||

      pageNumber < 1 ||

      pageNumber > 100000 ||

      !Number.isInteger(pageLimit) ||

      pageLimit < 1 ||

      pageLimit > 100

    ) {

      return res.status(400).json({

        success: false,

        message: 'Invalid pagination values'

      })

    }

    const filter = {}

    // Filter Guardian Approval Status

    const allowedStatuses = [

      'Pending',

      'ConsentReceived',

      'Approved',

      'Declined',

      'Expired'

    ]

    if (status) {

      if (!allowedStatuses.includes(status)) {

        return res.status(400).json({

          success: false,

          message: 'Invalid approval status'

        })

      }

      filter.status = status

    }

    // Mark Expired Pending Requests

    await GuardianApproval.updateMany(

      {

        status: 'Pending',

        expiresAt: {

          $lte: new Date()

        }

      },

      {

        $set: {

          status: 'Expired'

        }

      }

    )

    // Fetch Guardian Approval Requests

    const [approvals, totalRequests] =
      await Promise.all([

        GuardianApproval.find(filter)

          .select(

            '_id memberId guardianName guardianEmail relationship status expiresAt consentReceivedAt guardianVerifiedAt approvedAt declinedAt emailSentAt createdAt'

          )

          .populate(

            'memberId',

            'name status declaredAgeCategory ageCategory guardianApprovalStatus'

          )

          .sort({

            createdAt: -1,

            _id: -1

          })

          .skip(

            (pageNumber - 1) * pageLimit

          )

          .limit(pageLimit)

          .lean(),

        GuardianApproval.countDocuments(filter)

      ])

    // Prevent Caching Private Information

    res.set(

      'Cache-Control',

      'private, no-store'

    )

    return res.status(200).json({

      success: true,

      totalRequests,

      currentPage: pageNumber,

      totalPages: Math.ceil(

        totalRequests / pageLimit

      ),

      approvals

    })

  } catch (error) {

    console.error(

      'Guardian Approvals Error:',

      error.name

    )

    return res.status(500).json({

      success: false,

      message: 'Unable to fetch guardian approval requests'

    })

  }

}
