import { activeMemberFilter, membershipFields, membershipStatusOf } from '../services/membershipService.js'
import mongoose from 'mongoose'

import Trainer from '../models/Trainer.js'
import Member from '../models/Member.js'
import User from '../models/User.js'
import Notification from '../models/Notification.js'

import checkMembershipEligibility
  from '../utils/checkMembershipEligibility.js'

// ========================================
// CONSTANTS
// ========================================

const MAX_ASSIGNMENT_MEMBERS = 100

const MEMBER_FIELDS =
  '_id name plan assignedTrainer trainerAssignedAt ' + membershipFields

const TRAINER_FIELDS =
  '_id name specialization experience image availability status bio qualifications'

// ========================================
// CREATE ERROR
// ========================================

function createError(message, status = 400) {

  const error = new Error(message)

  error.status = status

  return error

}

// ========================================
// VALIDATE USER ROLE
// ========================================

function requireRole(req, role) {

  if (
    !req.user ||
    req.user.role !== role ||
    req.user.isVerified !== true ||
    req.user.isActive !== true ||
    req.user.mustChangePassword === true
  ) {

    throw createError('Access denied', 403)

  }

}

// ========================================
// VALIDATE OBJECT ID
// ========================================

function validateId(id, name = 'ID') {

  if (!mongoose.isObjectIdOrHexString(id)) {

    throw createError(`Invalid ${name}`)

  }

}

// ========================================
// HANDLE ERRORS
// ========================================

function handleError(res, error, message) {

  if (
    [400, 401, 403, 404, 409].includes(
      error.status
    )
  ) {

    return res.status(error.status).json({
      success: false,
      message: error.message
    })

  }

  if (
    error.name === 'VersionError' ||
    error.code === 11000
  ) {

    return res.status(409).json({
      success: false,
      message:
        'Data changed. Please refresh and try again'
    })

  }

  if (
    error.name === 'ValidationError' ||
    error.name === 'CastError'
  ) {

    return res.status(400).json({
      success: false,
      message: 'Invalid assignment information'
    })

  }

  console.error(message, error.name, error.code || '')
  return res.status(500).json({ success: false, message })

}

// ========================================
// CHECK ACTIVE MEMBERSHIP
// ========================================

function hasActiveMembership(member) {
  return membershipStatusOf(member) === 'Active'
}

// ========================================
// CREATE NOTIFICATION
// ========================================

async function notify(
  {
    recipientId,
    recipientRole,
    senderId,
    type,
    title,
    message,
    referenceModel,
    referenceId,
    targetPage
  },
  session
) {

  if (!recipientId) {

    return

  }

  const recipient = await User.exists({

    _id: recipientId,

    role: recipientRole

  }).session(session)

  if (!recipient) {

    return

  }

  await Notification.create(

    [{
      recipientId,

      recipientRole,

      senderId,

      type,

      title,

      message,

      referenceModel,

      referenceId,

      targetPage,

      priority: 'Normal'
    }],

    { session }

  )

}

// ========================================
// GET AUTHENTICATED TRAINER
// ========================================

async function getAuthenticatedTrainer(req) {

  requireRole(req, 'trainer')

  if (
    !req.trainer?._id ||
    String(req.trainer.userId) !==
      String(req.user._id)
  ) {

    throw createError(
      'Invalid trainer session',
      403
    )

  }

  const trainer = await Trainer.findOne({

    _id: req.trainer._id,

    userId: req.user._id,

    employmentStatus: 'Active'

  })

  if (!trainer) {

    throw createError(
      'Trainer profile is unavailable',
      403
    )

  }

  return trainer

}

// ========================================
// GET PAGINATION
// ========================================

function getPagination(query) {

  const {
    page = '1',
    limit = '20',
    search = ''
  } = query

  if (
    typeof page !== 'string' ||
    typeof limit !== 'string' ||
    typeof search !== 'string' ||
    search.length > 100
  ) {

    throw createError(
      'Invalid pagination or search'
    )

  }

  const currentPage = Number(page)

  const pageLimit = Number(limit)

  if (
    !Number.isSafeInteger(currentPage) ||
    currentPage < 1 ||
    currentPage > 100000 ||
    !Number.isSafeInteger(pageLimit) ||
    pageLimit < 1 ||
    pageLimit > 100
  ) {

    throw createError('Invalid pagination')

  }

  const safeSearch = search.trim().replace(

    /[.*+?^${}()|[\]\\]/g,

    '\\$&'

  )

  return {

    currentPage,

    pageLimit,

    skip: (currentPage - 1) * pageLimit,

    safeSearch

  }

}

// ========================================
// FORMAT MEMBER RESPONSE
// ========================================

function formatMember(member) {

  return {

    _id: member._id,

    name: member.name,

    plan: member.plan,

    status:
      membershipStatusOf(member),

    joining: member.joining,

    expiry: member.expiry,

    assignedTrainer:
      member.assignedTrainer || null,

    trainerAssignedAt:
      member.trainerAssignedAt || null,

    hasActiveMembership:
      hasActiveMembership(member)

  }

}

// ========================================
// GET MEMBERS AVAILABLE FOR ASSIGNMENT
// ADMIN
// ========================================

export async function getAssignableMembers(
  req,
  res
) {

  try {

    requireRole(req, 'admin')

    const { id } = req.params

    validateId(id, 'trainer ID')

    const trainer = await Trainer.findById(id)

      .select('_id name employmentStatus')

    if (!trainer) {

      throw createError(
        'Trainer not found',
        404
      )

    }

    const {
      currentPage,
      pageLimit,
      skip,
      safeSearch
    } = getPagination(req.query)

    const filter = activeMemberFilter()

    if (safeSearch) {

      filter.name = {

        $regex: safeSearch,

        $options: 'i'

      }

    }

    const [members, totalMembers] =
      await Promise.all([

        Member.find(filter)

          .select(MEMBER_FIELDS)

          .populate(
            'assignedTrainer',
            'name specialization'
          )

          .populate(
            'plan',
            'name'
          )

          .sort({ name: 1, _id: 1 })

          .skip(skip)

          .limit(pageLimit)

          .lean(),

        Member.countDocuments(filter)

      ])

    const formattedMembers = members.map(

      member => ({

        ...formatMember(member),

        isAssignedToThisTrainer:

          String(
            member.assignedTrainer?._id
          ) === String(trainer._id),

        hasAnotherTrainer:

          Boolean(member.assignedTrainer) &&

          String(
            member.assignedTrainer?._id
          ) !== String(trainer._id)

      })

    )

    return res.status(200).json({

      success: true,

      trainer: {
        id: trainer._id,
        name: trainer.name
      },

      totalMembers,

      currentPage,

      totalPages: Math.ceil(
        totalMembers / pageLimit
      ),

      members: formattedMembers

    })

  } catch (error) {

    return handleError(
      res,
      error,
      'Unable to fetch assignable members'
    )

  }

}

// ========================================
// GET TRAINER ASSIGNED MEMBERS
// ADMIN
// ========================================

export async function getTrainerMembers(
  req,
  res
) {

  try {

    requireRole(req, 'admin')

    const { id } = req.params

    validateId(id, 'trainer ID')

    const trainer = await Trainer.findById(id)

      .select(
        '_id name specialization employmentStatus'
      )

      .lean()

    if (!trainer) {

      throw createError(
        'Trainer not found',
        404
      )

    }

    const {
      currentPage,
      pageLimit,
      skip,
      safeSearch
    } = getPagination(req.query)

    const filter = {

      assignedTrainer: trainer._id

    }

    if (safeSearch) {

      filter.name = {

        $regex: safeSearch,

        $options: 'i'

      }

    }

    const [members, totalMembers] =
      await Promise.all([

        Member.find(filter)

          .select(MEMBER_FIELDS)

          .populate('plan', 'name')

          .sort({
            trainerAssignedAt: -1,
            _id: -1
          })

          .skip(skip)

          .limit(pageLimit)

          .lean(),

        Member.countDocuments(filter)

      ])

    return res.status(200).json({

      success: true,

      trainer,

      totalMembers,

      currentPage,

      totalPages: Math.ceil(
        totalMembers / pageLimit
      ),

      members: members.map(formatMember)

    })

  } catch (error) {

    return handleError(
      res,
      error,
      'Unable to fetch trainer members'
    )

  }

}

// ========================================
// ASSIGN MEMBERS TO TRAINER
// ADMIN
// ========================================

export async function assignMembersToTrainer(
  req,
  res
) {

  try {

    requireRole(req, 'admin')

    const { id } = req.params

    validateId(id, 'trainer ID')

    const {
      memberIds,
      allowTransfer = false
    } = req.body || {}

    // ====================================
    // VALIDATE MEMBER IDS
    // ====================================

    if (
      !Array.isArray(memberIds) ||
      memberIds.length === 0 ||
      memberIds.length > MAX_ASSIGNMENT_MEMBERS
    ) {

      throw createError(
        'Select between 1 and 100 members'
      )

    }

    if (typeof allowTransfer !== 'boolean') {

      throw createError(
        'Invalid transfer confirmation'
      )

    }

    for (const memberId of memberIds) {

      if (typeof memberId !== 'string') {

        throw createError('Invalid member ID')

      }

      validateId(memberId, 'member ID')

    }

    const uniqueMemberIds = [

      ...new Set(
        memberIds.map(id => id.toLowerCase())
      )

    ]

    let assignedCount = 0

    let transferredCount = 0

    let skippedCount = 0

    // ====================================
    // START DATABASE TRANSACTION
    // ====================================

    await mongoose.connection.transaction(

      async session => {

        assignedCount = 0

        transferredCount = 0

        skippedCount = 0

        // Write to trainer document to
        // coordinate with deactivation.

        const trainer = await Trainer.findOneAndUpdate(

          {
            _id: id,

            employmentStatus: 'Active'
          },

          {
            $set: {
              updatedBy: req.user._id
            },

            $inc: {
              __v: 1
            }
          },

          {
            returnDocument: 'after',
            session
          }

        )

        if (!trainer) {

          throw createError(
            'Active trainer not found',
            404
          )

        }

        if (!trainer.userId) {

          throw createError(
            'Create a trainer login account first',
            409
          )

        }

        // ==================================
        // CHECK TRAINER LOGIN ACCOUNT
        // ==================================

        const trainerAccount = await User.exists({

          _id: trainer.userId,

          role: 'trainer',

          isActive: true,

          isVerified: true

        }).session(session)

        if (!trainerAccount) {

          throw createError(
            'Trainer login account is not active',
            409
          )

        }

        // ==================================
        // FIND SELECTED MEMBERS
        // ==================================

        const members = await Member.find({

          _id: {
            $in: uniqueMemberIds
          }

        }).session(session)

        if (
          members.length !==
          uniqueMemberIds.length
        ) {

          throw createError(
            'One or more members were not found',
            404
          )

        }

        // ==================================
        // VALIDATE ALL SELECTED MEMBERS
        // ==================================

        for (const member of members) {

          if (!checkMembershipEligibility(member)) {

            throw createError(
              `${member.name} has incomplete membership eligibility`,
              409
            )

          }

          if (!hasActiveMembership(member)) {

            throw createError(
              `${member.name} does not have an active membership`,
              409
            )

          }

          const hasAnotherTrainer =

            member.assignedTrainer &&

            String(member.assignedTrainer) !==
              String(trainer._id)

          if (
            hasAnotherTrainer &&
            !allowTransfer
          ) {

            throw createError(
              `${member.name} already has another trainer. Confirm the transfer first.`,
              409
            )

          }

        }

        // ==================================
        // ASSIGN EACH MEMBER
        // ==================================

        for (const member of members) {

          if (

            String(member.assignedTrainer) ===
            String(trainer._id)

          ) {

            skippedCount++

            continue

          }

          const previousTrainerId =
            member.assignedTrainer

          let previousTrainer = null

          if (previousTrainerId) {

            previousTrainer =
              await Trainer.findById(
                previousTrainerId
              ).session(session)

          }

          // ================================
          // UPDATE MEMBER ASSIGNMENT
          // ================================

          member.assignedTrainer =
            trainer._id

          member.trainerAssignedAt =
            new Date()

          member.trainerAssignedBy =
            req.user._id

          await member.save({ session })

          assignedCount++

          if (previousTrainerId) {

            transferredCount++

          }

          // ================================
          // NOTIFY MEMBER
          // ================================

          await notify({

            recipientId: member.userId,

            recipientRole: 'member',

            senderId: req.user._id,

            type: previousTrainerId

              ? 'TrainerChanged'

              : 'TrainerAssigned',

            title: previousTrainerId

              ? 'Your Trainer Has Changed'

              : 'New Trainer Assigned',

            message:
              `${trainer.name} is now your assigned trainer.`,

            referenceModel: 'Trainer',

            referenceId: trainer._id,

            targetPage: 'my-trainer'

          }, session)

          // ================================
          // NOTIFY NEW TRAINER
          // ================================

          await notify({

            recipientId: trainer.userId,

            recipientRole: 'trainer',

            senderId: req.user._id,

            type: 'MemberAssigned',

            title: 'New Member Assigned',

            message:
              `${member.name} has been assigned to you.`,

            referenceModel: 'Member',

            referenceId: member._id,

            targetPage: 'assigned-members'

          }, session)

          // ================================
          // NOTIFY PREVIOUS TRAINER
          // ================================

          if (previousTrainer?.userId) {

            await notify({

              recipientId:
                previousTrainer.userId,

              recipientRole: 'trainer',

              senderId: req.user._id,

              type: 'MemberRemoved',

              title: 'Member Transferred',

              message:
                'A member has been transferred from your assigned members.',

              referenceModel: 'Trainer',

              referenceId: previousTrainer._id,

              targetPage: 'assigned-members'

            }, session)

          }

        }

      }

    )

    return res.status(200).json({

      success: true,

      message:
        'Member assignments updated successfully',

      assignedCount,

      transferredCount,

      skippedCount

    })

  } catch (error) {

    return handleError(
      res,
      error,
      'Unable to assign members'
    )

  }

}

// ========================================
// REMOVE MEMBER FROM TRAINER
// ADMIN
// ========================================

export async function removeMemberFromTrainer(
  req,
  res
) {

  try {

    requireRole(req, 'admin')

    const {
      id,
      memberId
    } = req.params

    validateId(id, 'trainer ID')

    validateId(memberId, 'member ID')

    await mongoose.connection.transaction(

      async session => {

        const trainer = await Trainer.findById(id)

          .session(session)

        if (!trainer) {

          throw createError(
            'Trainer not found',
            404
          )

        }

        const member = await Member.findOne({

          _id: memberId,

          assignedTrainer: trainer._id

        }).session(session)

        if (!member) {

          throw createError(
            'Member is not assigned to this trainer',
            404
          )

        }

        // ==================================
        // REMOVE TRAINER ASSIGNMENT
        // ==================================

        member.assignedTrainer = null

        member.trainerAssignedAt = null

        member.trainerAssignedBy = null

        await member.save({ session })

        // ==================================
        // NOTIFY MEMBER
        // ==================================

        await notify({

          recipientId: member.userId,

          recipientRole: 'member',

          senderId: req.user._id,

          type: 'TrainerRemoved',

          title: 'Trainer Assignment Removed',

          message:
            'Your trainer assignment has been removed. Contact the gym administrator for assistance.',

          referenceModel: 'Member',

          referenceId: member._id,

          targetPage: 'my-trainer'

        }, session)

        // ==================================
        // NOTIFY TRAINER
        // ==================================

        await notify({

          recipientId: trainer.userId,

          recipientRole: 'trainer',

          senderId: req.user._id,

          type: 'MemberRemoved',

          title: 'Member Removed',

          message:
            'A member has been removed from your assigned members.',

          referenceModel: 'Trainer',

          referenceId: trainer._id,

          targetPage: 'assigned-members'

        }, session)

      }

    )

    return res.status(200).json({

      success: true,

      message:
        'Member removed from trainer successfully'

    })

  } catch (error) {

    return handleError(
      res,
      error,
      'Unable to remove assigned member'
    )

  }

}

// ========================================
// GET MY ASSIGNED MEMBERS
// TRAINER
// ========================================

export async function getMyAssignedMembers(
  req,
  res
) {

  try {

    const trainer =
      await getAuthenticatedTrainer(req)

    const {
      currentPage,
      pageLimit,
      skip,
      safeSearch
    } = getPagination(req.query)

    const filter = { ...activeMemberFilter(), assignedTrainer: trainer._id }

    if (safeSearch) {

      filter.name = {

        $regex: safeSearch,

        $options: 'i'

      }

    }

    const [members, totalMembers] =
      await Promise.all([

        Member.find(filter)

          .select(MEMBER_FIELDS)

          .populate('plan', 'name')

          .sort({ name: 1, _id: 1 })

          .skip(skip)

          .limit(pageLimit)

          .lean(),

        Member.countDocuments(filter)

      ])

    return res.status(200).json({

      success: true,

      totalMembers,

      currentPage,

      totalPages: Math.ceil(
        totalMembers / pageLimit
      ),

      members: members.map(formatMember)

    })

  } catch (error) {

    return handleError(
      res,
      error,
      'Unable to fetch assigned members'
    )

  }

}

// ========================================
// GET SINGLE ASSIGNED MEMBER
// TRAINER
// ========================================

export async function getMyAssignedMember(
  req,
  res
) {

  try {

    const trainer =
      await getAuthenticatedTrainer(req)

    const { memberId } = req.params

    validateId(memberId, 'member ID')

    // ====================================
    // VERIFY MEMBER OWNERSHIP
    // ====================================

    const member = await Member.findOne({

      _id: memberId,

      assignedTrainer: trainer._id

    })

      .populate('plan', 'name')

      .lean()

    if (
      !member ||
      !hasActiveMembership(member)
    ) {

      throw createError(
        'Assigned member not found or unavailable',
        404
      )

    }

    return res.status(200).json({

      success: true,

      member: formatMember(member)

    })

  } catch (error) {

    return handleError(
      res,
      error,
      'Unable to fetch assigned member'
    )

  }

}

// ========================================
// GET MY TRAINER
// MEMBER
// ========================================

export async function getMyTrainer(req, res) {

  try {

    requireRole(req, 'member')

    const member = await Member.findOne({

      userId: req.user._id

    }).lean()

    if (!member) {

      return res.status(200).json({

        success: true,

        hasTrainer: false,

        trainer: null,

        message:
          'You do not have a gym membership'

      })

    }

    if (
      !hasActiveMembership(member)
    ) {

      return res.status(200).json({

        success: true,

        hasTrainer: false,

        trainer: null,

        message:
          'An active and eligible membership is required'

      })

    }

    if (!member.assignedTrainer) {

      return res.status(200).json({

        success: true,

        hasTrainer: false,

        trainer: null,

        message:
          'No trainer has been assigned to you yet'

      })

    }

    const trainer = await Trainer.findOne({

      _id: member.assignedTrainer,

      employmentStatus: 'Active'

    })

      .select(`${TRAINER_FIELDS} userId`)

      .lean()

    if (!trainer) {

      return res.status(200).json({

        success: true,

        hasTrainer: false,

        trainer: null,

        message:
          'Your assigned trainer is currently unavailable'

      })

    }

    const trainerAccount = await User.exists({

      _id: trainer.userId,

      role: 'trainer',

      isActive: true,

      isVerified: true

    })

    if (!trainerAccount) {

      return res.status(200).json({

        success: true,

        hasTrainer: false,

        trainer: null,

        message:
          'Your assigned trainer is currently unavailable'

      })

    }

    // Do not expose the trainer login user ID.

    delete trainer.userId

    return res.status(200).json({

      success: true,

      hasTrainer: true,

      assignedAt:
        member.trainerAssignedAt,

      trainer

    })

  } catch (error) {

    return handleError(
      res,
      error,
      'Unable to fetch your trainer'
    )

  }

}