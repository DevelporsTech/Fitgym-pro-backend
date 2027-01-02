import { evaluateActivation, canReview, openApplication, needsGuardian, conflict } from '../services/membershipActivation.js'
import { recordEvent, deliverMembershipMail, auditKey } from '../services/membershipEvents.js'
import { membershipStatusOf, membershipStatusFilter } from '../services/membershipService.js'
import Assignment from '../models/Assignment.js'
import GuardianApproval from '../models/GuardianApproval.js'
import mongoose from 'mongoose'

import Member from '../models/Member.js'
import User from '../models/User.js'
import Plan from '../models/Plan.js'
import Payment from '../models/Payment.js'
import Attendance from '../models/Attendance.js'
import Complaint from '../models/Complaint.js'

import checkMembershipEligibility
  from '../utils/checkMembershipEligibility.js'

// ========================================
// HELPER FUNCTIONS
// ========================================

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function getMembershipSummary(user, member) {

  const hasMembership = Boolean(member)

  const membershipStatus = membershipStatusOf(member)
  const hasActiveMembership = membershipStatus === 'Active'

  return {
    membershipStatus,
    hasMembership,
    hasActiveMembership,

    membershipPromptSeen:
      Boolean(user.membershipPromptSeen),

    showMembershipPrompt:
      !hasMembership &&
      !user.membershipPromptSeen
  }
}

// ========================================
// GET ALL MEMBERS
// ========================================

export async function getMembers(req, res) {

  try {

    const {
      search = '',
      status = '',
      plan = '',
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
      return res.status(400).json({
        success: false,
        message: 'Invalid pagination values'
      })
    }

    const filter = {}
    const now = new Date()
    const effective = req.query.membershipStatus
    if (effective) {
      if (!['Active', 'Pending', 'Expired'].includes(effective)) {
        return res.status(400).json({ success: false, message: 'Invalid membership status' })
      }
      filter.$and = [membershipStatusFilter(effective, now)]
    }

    // Search Members

    if (
      typeof search !== 'string' ||
      search.length > 100
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid search value'
      })
    }

    if (search.trim()) {

      const searchRegex = new RegExp(
        escapeRegex(search.trim()),
        'i'
      )

      filter.$or = [
        { name: searchRegex },
        { email: searchRegex },
        { phone: searchRegex }
      ]
    }

    // Filter By Status

    if (status) {

      if (
        !['Active', 'Expired', 'Pending'].includes(status)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid member status'
        })
      }

      filter.status = status
    }

    // Filter By Plan

    if (plan) {

      if (
        typeof plan !== 'string' ||
        !mongoose.isObjectIdOrHexString(plan)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid membership plan'
        })
      }

      filter.plan = plan
    }

    const skip =
      (pageNumber - 1) * limitNumber

    const [members, totalMembers] =
      await Promise.all([

        Member.find(filter)
          .populate(
            'plan',
            'name price duration status'
          )
          .sort({
            createdAt: -1,
            _id: -1
          })
          .skip(skip)
          .limit(limitNumber),

        Member.countDocuments(filter)

      ])

    return res.status(200).json({
      success: true,
      totalMembers,
      currentPage: pageNumber,
      totalPages: Math.ceil(
        totalMembers / limitNumber
      ),
      members: members.map(member => ({
        ...member.toObject(),
        membershipStatus: membershipStatusOf(member, now.getTime())
      }))

    })

  } catch (error) {

    console.error(
      'Get Members Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch members'
    })
  }
}

// ========================================
// GET SINGLE MEMBER
// ========================================

export async function getMember(req, res) {

  try {

    const { id } = req.params

    if (!mongoose.isObjectIdOrHexString(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid member ID'
      })
    }

    const member = await Member.findById(id)
      .populate(
        'plan',
        'name price duration features status'
      )

    if (!member) {
      return res.status(404).json({
        success: false,
        message: 'Member not found'
      })
    }

    return res.status(200).json({
      success: true,
      member
    })

  } catch (error) {

    console.error(
      'Get Member Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch member'
    })
  }
}

// ========================================
// ADD MEMBER — ADMIN
// ========================================

export async function addMember(req, res) {

  try {

    const {
      name,
      email,
      phone,
      plan
    } = req.body || {}

    if (
      [name, email, phone, plan].some(
        value =>
          typeof value !== 'string' ||
          !value.trim()
      )
    ) {
      return res.status(400).json({
        success: false,
        message: 'All fields are required'
      })
    }

    const normalizedName = name.trim()

    const normalizedEmail =
      email.trim().toLowerCase()

    const normalizedPhone =
      phone.replace(/[\s-]/g, '')

    // Validate Name

    if (
      normalizedName.length < 3 ||
      normalizedName.length > 100
    ) {
      return res.status(400).json({
        success: false,
        message: 'Name must contain 3 to 100 characters'
      })
    }

    // Validate Email

    if (
      normalizedEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        normalizedEmail
      )
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid email address'
      })
    }

    // Validate Phone

    if (
      !/^\+?\d{7,15}$/.test(normalizedPhone)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid phone number'
      })
    }

    // Validate Plan

    if (
      !mongoose.isObjectIdOrHexString(plan)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid plan ID'
      })
    }

    // Prevent Duplicate Accounts

    const existingUser = await User.findOne({
      email: normalizedEmail
    })

    const existingMember = await Member.findOne({
      email: normalizedEmail
    })

    if (existingUser || existingMember) {
      return res.status(409).json({
        success: false,
        message: 'Email already registered'
      })
    }

    // Check Active Membership Plan

    const selectedPlan = await Plan.findOne({
      _id: plan,
      status: 'Active'
    })

    if (!selectedPlan) {
      return res.status(404).json({
        success: false,
        message: 'Active membership plan not found'
      })
    }

    // Create Pending Member

    const member = await Member.create({

      name: normalizedName,

      email: normalizedEmail,

      phone: normalizedPhone,

      plan: selectedPlan._id,

      joining: new Date(),

      expiry: new Date(),

      status: 'Pending'

    })

    await member.populate(
      'plan',
      'name price duration status'
    )

    return res.status(201).json({
      success: true,
      message: 'Member added successfully',
      member
    })

  } catch (error) {

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'Email already registered'
      })
    }

    console.error(
      'Add Member Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Unable to add member'
    })
  }
}

// ========================================
// UPDATE MEMBER
// ========================================

export async function updateMember(req, res) {

  try {

    const { id } = req.params

    const {
      name,
      phone
    } = req.body || {}

    if (!mongoose.isObjectIdOrHexString(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid member ID'
      })
    }

    // Allow Only Safe Fields

    const updates = {}

    if (name !== undefined) {

      if (
        typeof name !== 'string' ||
        name.trim().length < 3 ||
        name.trim().length > 100
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid member name'
        })
      }

      updates.name = name.trim()
    }

    if (phone !== undefined) {

      if (
        typeof phone !== 'string' ||
        !/^\+?\d{7,15}$/.test(
          phone.replace(/[\s-]/g, '')
        )
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid phone number'
        })
      }

      updates.phone =
        phone.replace(/[\s-]/g, '')
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Provide a valid name or phone number'
      })
    }

    // Update Member Transaction

    const member =
      await mongoose.connection.transaction(

        async session => {

          const updatedMember =
            await Member.findByIdAndUpdate(

              id,

              {
                $set: updates
              },

              {
                returnDocument: 'after',
                runValidators: true,
                session
              }

            )

          if (!updatedMember) {
            return null
          }

          // Synchronize User Name

          if (
            updatedMember.userId &&
            updates.name
          ) {

            await User.updateOne(

              {
                _id: updatedMember.userId
              },

              {
                $set: {
                  name: updates.name
                }
              },

              {
                session
              }

            )
          }

          return updatedMember

        }

      )

    if (!member) {
      return res.status(404).json({
        success: false,
        message: 'Member not found'
      })
    }

    await member.populate(
      'plan',
      'name price duration status'
    )

    return res.status(200).json({
      success: true,
      message: 'Member updated successfully',
      member
    })

  } catch (error) {

    console.error(
      'Update Member Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Unable to update member'
    })
  }
}

// ========================================
// DELETE MEMBER
// ========================================

export async function deleteMember(req, res) {

  try {

    const { id } = req.params

    if (!mongoose.isObjectIdOrHexString(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid member ID'
      })
    }

    const member = await Member.findById(id)

    if (!member) {
      return res.status(404).json({
        success: false,
        message: 'Member not found'
      })
    }

    // Protect Registered Members

    if (
      member.userId ||
      member.status !== 'Pending'
    ) {
      return res.status(409).json({
        success: false,
        message: 'Registered or non-pending members cannot be deleted'
      })
    }

    // Protect Member History

    const [payment, attendance, complaint, assignment, guardian] = await Promise.all([

      Payment.exists({
        memberId: id
      }),

      Attendance.exists({
        memberId: id
      }),

      Complaint.exists({ memberId: id }),
      Assignment.exists({ memberId: id }),
      GuardianApproval.exists({ memberId: id })

    ])

    if (payment || attendance || complaint || assignment || guardian) {
      return res.status(409).json({
        success: false,
        message: 'Member has existing records and cannot be deleted'
      })
    }

    // Delete Only Unregistered Pending Members

    const deletedMember =
      await Member.findOneAndDelete({

        _id: id,

        userId: null,

        status: 'Pending'

      })

    if (!deletedMember) {
      return res.status(409).json({
        success: false,
        message: 'Member record has changed'
      })
    }

    return res.status(200).json({
      success: true,
      message: 'Member deleted successfully'
    })

  } catch (error) {

    console.error(
      'Delete Member Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Unable to delete member'
    })
  }
}

// ========================================
// GET MY MEMBERSHIP
// ========================================

export async function getMyMembership(req, res) {

  try {

    const userId = req.user?._id

    if (
      !userId ||
      !mongoose.isObjectIdOrHexString(userId)
    ) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      })
    }

    const user = await User.findOne({

      _id: userId,

      role: 'member',

      isVerified: true

    })

    if (!user) {
      return res.status(403).json({
        success: false,
        message: 'Verified member account required'
      })
    }

    const member = await Member.findOne({

      userId: user._id

    }).select('+application -eligibilityVerifiedBy -guardianApprovedBy -trainerAssignedBy').populate(
      'plan',
      'name price duration features status'
    )

    return res.status(200).json({

      success: true,

      ...getMembershipSummary(user, member),

      member: member || null

    })

  } catch (error) {

    console.error(
      'Get My Membership Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch membership'
    })
  }
}

// ========================================
// REQUEST GYM MEMBERSHIP
// ========================================

export async function requestMembership(req, res) {

  try {

    const userId = req.user?._id

    if (
      !userId ||
      !mongoose.isObjectIdOrHexString(userId)
    ) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      })
    }

    if (Object.keys(req.body || {}).some(key => !['age', 'phone', 'plan'].includes(key))) {
      return res.status(400).json({ success: false, message: 'Invalid membership request fields' })
    }

    const {
      phone,
      plan,
      age
    } = req.body || {}

    // Validate Required Fields

    if (
      typeof phone !== 'string' ||
      typeof plan !== 'string'
    ) {
      return res.status(400).json({
        success: false,
        message: 'Phone and membership plan are required'
      })
    }

    // Validate Declared Age

    if (
      !Number.isInteger(age) ||
      age < 1 ||
      age > 120
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid age in years'
      })
    }

    // Declared Age Category

    const declaredAgeCategory =
      age >= 18
        ? 'Adult'
        : 'Minor'

    // Normalize Phone And Plan

    const normalizedPhone =
      phone.replace(/[\s-]/g, '')

    const normalizedPlan =
      plan.trim()

    if (
      !/^\+?\d{7,15}$/.test(normalizedPhone)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid phone number'
      })
    }

    if (
      !mongoose.isObjectIdOrHexString(
        normalizedPlan
      )
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid membership plan'
      })
    }

    // Create Membership Transaction

    const member =
      await mongoose.connection.transaction(

        async session => {

          const user = await User.findOne({

            _id: userId,

            role: 'member', isActive: true, disabledAt: null, mustChangePassword: { $ne: true },

            isVerified: true

          }).session(session)

          if (!user) {

            const error = new Error(
              'Verified member account required'
            )

            error.status = 403

            throw error
          }

          // Prevent Duplicate Membership

          const existingMember =
            await Member.findOne({

              $or: [
                {
                  userId: user._id
                },
                {
                  email: user.email
                }
              ]

            }).session(session)

          if (existingMember) {

            const error = new Error(
              'A membership record already exists'
            )

            error.status = 409

            throw error
          }

          // Validate Membership Plan

          const selectedPlan =
            await Plan.findOne({

              _id: normalizedPlan,

              status: 'Active'

            }).session(session)

          if (!selectedPlan) {

            const error = new Error(
              'Membership plan is not available'
            )

            error.status = 404

            throw error
          }

          const now = new Date()

          // Create Pending Membership

          const [newMember] =
            await Member.create(

              [{

                userId: user._id,

                name: user.name,

                email: user.email,

                phone: normalizedPhone,

                plan: selectedPlan._id,

                application: { submittedAt: now },

              joining: now,

                expiry: now,

                status: 'Pending',

                // Declared Age Information

                declaredAgeCategory,

                ageDeclaredAt: now,

                // Verified Age Information
                // Remains Unknown Until Reviewed

                ageCategory: 'Unknown',

                // Guardian Approval Status

                guardianApprovalStatus:
                  declaredAgeCategory === 'Minor'
                    ? 'Pending'
                    : 'NotReviewed',

                // Verification Tracking

                eligibilityVerifiedAt: null,

                eligibilityVerifiedBy: null,

                guardianApprovedAt: null,

                guardianApprovedBy: null

              }],

              {
                session
              }

            )

          // Disable Membership Prompt

          await User.updateOne(

            {
              _id: user._id
            },

            {
              $set: {
                membershipPromptSeen: true
              }
            },

            {
              session
            }

          )

          await recordEvent(newMember, 'submitted', session, {
            actorId: userId, memberText: 'Your membership request was received.',
            adminText: 'A new membership request is awaiting eligibility verification.'
          })
          await evaluateActivation(newMember, session, userId)
          return newMember

        }

      )

    await deliverMembershipMail(member._id)
    return res.status(201).json({

      success: true,

      message:
        declaredAgeCategory === 'Minor'
          ? 'Membership request submitted. Guardian consent and gym review are required.'
          : 'Membership request submitted. Gym review is required.',

      membershipStatus: 'Pending',

      hasMembership: true,

      hasActiveMembership: false,

      membershipPromptSeen: true,

      showMembershipPrompt: false,

      declaredAgeCategory,

      guardianApprovalRequired:
        declaredAgeCategory === 'Minor',

      membershipEligible: false,

      canSubmitPayment: false,

      member

    })

  } catch (error) {

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'A membership record already exists'
      })
    }

    if (
      [403, 404, 409].includes(error.status)
    ) {
      return res.status(error.status).json({
        success: false,
        message: error.message
      })
    }

    console.error(
      'Request Membership Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Unable to submit membership request'
    })
  }
}

// ========================================
// DISMISS MEMBERSHIP PROMPT
// ========================================

export async function dismissMembershipPrompt(req, res) {

  try {

    const userId = req.user?._id

    if (
      !userId ||
      !mongoose.isObjectIdOrHexString(userId)
    ) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      })
    }

    const user = await User.findOneAndUpdate(

      {

        _id: userId,

        role: 'member',

        isVerified: true

      },

      {

        $set: {

          membershipPromptSeen: true

        }

      },

      {

        returnDocument: 'after',

        runValidators: true

      }

    )

    if (!user) {
      return res.status(403).json({
        success: false,
        message: 'Verified member account required'
      })
    }

    const member = await Member.findOne({

      userId: user._id

    }).select('status expiry')

    return res.status(200).json({

      success: true,

      message: 'Membership preference saved',

      ...getMembershipSummary(user, member)

    })

  } catch (error) {

    console.error(
      'Dismiss Membership Prompt Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Unable to save membership preference'
    })
  }
}

// ========================================
// VERIFY MEMBERSHIP ELIGIBILITY
// ADMIN ONLY
// ========================================

export async function verifyMembershipEligibility(req, res) {

  try {

    const admin = req.user

    // Verify Administrator

    if (
      !admin ||
      admin.role !== 'admin' ||
      admin.isVerified !== true ||
      !mongoose.isObjectIdOrHexString(admin._id)
    ) {
      return res.status(403).json({
        success: false,
        message: 'Verified admin access required'
      })
    }

    const { id } = req.params

    if (!mongoose.isObjectIdOrHexString(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid member ID'
      })
    }

    const allowed = ['ageCategory', 'guardianApprovalStatus', 'eligibilityConfirmed', 'guardianConsentConfirmed']
    if (Object.keys(req.body || {}).some(key => !allowed.includes(key))) {
      return res.status(400).json({ success: false, message: 'Invalid verification fields' })
    }
    const {
      ageCategory,
      guardianApprovalStatus,

      eligibilityConfirmed,

      guardianConsentConfirmed

    } = req.body || {}

    // Validate Verified Age Category

    if (
      !['Adult', 'Minor'].includes(ageCategory)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid age category'
      })
    }

    // Admin Must Independently Verify Age

    if (eligibilityConfirmed !== true) {
      return res.status(400).json({
        success: false,
        message: 'Eligibility verification is required'
      })
    }

    const now = new Date()

    const updates = {

      ageCategory,

      eligibilityVerifiedAt: now,

      eligibilityVerifiedBy: admin._id,

      guardianApprovedAt: null,

      guardianApprovedBy: null

    }

    // Verified Adult Membership

    if (ageCategory === 'Adult') {

      updates.guardianApprovalStatus =
        'NotRequired'

    } else {

      // Minor Membership

      if (
        ![
          'Pending',
          'Approved',
          'Rejected'
        ].includes(guardianApprovalStatus)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid guardian approval status'
        })
      }

      // Actual Guardian Consent Must Be Verified

      if (
        guardianApprovalStatus === 'Approved' &&
        guardianConsentConfirmed !== true
      ) {
        return res.status(400).json({
          success: false,
          message: 'Verified guardian consent is required'
        })
      }

      updates.guardianApprovalStatus =
        guardianApprovalStatus

      if (guardianApprovalStatus === 'Approved') {

        updates.guardianApprovedAt = now

        updates.guardianApprovedBy = admin._id

      }
    }

    // Update Membership Verification

    const member = await mongoose.connection.transaction(async session => {
      const found = await Member.findById(id).select('+application').session(session)
      if (!found) return null
      const app = openApplication(found)
      if (app) canReview(found)
      if (found.application) {
        if (ageCategory === 'Adult' && (needsGuardian(found) ||
            await GuardianApproval.exists({ memberId: found._id }).session(session))) {
          throw conflict('A guardian review cannot be bypassed')
        }
        if (ageCategory === 'Minor' && guardianApprovalStatus === 'Approved') {
          throw conflict('Use the guardian approval finalization workflow')
        }
        if (app?.paymentStatus === 'Paid' && ageCategory !== found.ageCategory) {
          throw conflict('Review the verified payment before changing eligibility')
        }
      }
      Object.assign(found, updates)
      await found.save({ session })
      if (found.application) {
        await recordEvent(found, 'eligibility-review', session, {
          key: auditKey(), actorId: admin._id, reason: ageCategory + ' / ' + updates.guardianApprovalStatus
        })
        if (checkMembershipEligibility(found)) {
          await recordEvent(found, 'eligible', session, {
            actorId: admin._id, memberText: 'Your membership eligibility has been verified.'
          })
        }
        await evaluateActivation(found, session, admin._id)
      }
      return found
    })

    if (!member) {
      return res.status(404).json({
        success: false,
        message: 'Member not found'
      })
    }

    // Determine Verified Membership Eligibility
    // Use Centralized Eligibility Utility

    await deliverMembershipMail(id)
    await member.populate('plan', 'name price duration status')
    const membershipEligible =
      checkMembershipEligibility(member)

    return res.status(200).json({

      success: true,

      message: 'Membership eligibility updated successfully',

      membershipEligible,

      member

    })

  } catch (error) {
    if (error.status === 409) return res.status(409).json({ success: false, message: error.message })

    console.error(
      'Membership Eligibility Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Unable to verify membership eligibility'
    })
  }
}