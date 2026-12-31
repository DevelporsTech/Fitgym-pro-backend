import { withSupervision } from '../services/fitnessService.js'
import { membershipStatusOf } from '../services/membershipService.js'
import mongoose from 'mongoose'

import Assignment from '../models/Assignment.js'
import Trainer from '../models/Trainer.js'
import Member from '../models/Member.js'
import Exercise from '../models/Exercise.js'
import Workout from '../models/Workout.js'
import DietPlan from '../models/DietPlan.js'
import Notification from '../models/Notification.js'

// ========================================
// CONFIGURATION
// ========================================

const resourceModels = {
  Exercise,
  Workout,
  DietPlan
}

const assignmentTypes = [
  'Exercise',
  'Workout',
  'DietPlan'
]

const assignmentStatuses = [
  'Pending',
  'In Progress',
  'Completed',
  'Cancelled'
]

const resourceFields = {

  Exercise:
    'name category description difficulty equipment instructions safetyTips image videoUrl',

  Workout:
    'name category description difficulty equipment exercises warmUp coolDown safetyTips requiresSupervision image',

  DietPlan:
    'name category description meals nutritionTips allergyNotes image'

}

// ========================================
// ERROR HANDLING
// ========================================

function fail(message, status = 400) {

  throw Object.assign(
    new Error(message),
    { status }
  )

}

function handleError(res, error) {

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
    error.name === 'ValidationError' ||
    error.name === 'CastError'
  ) {

    return res.status(400).json({
      success: false,
      message: 'Invalid assignment information'
    })

  }

  if (
    error.name === 'VersionError' ||
    error.name === 'DocumentNotFoundError' ||
    error.code === 11000
  ) {

    return res.status(409).json({
      success: false,
      message: 'Assignment changed. Refresh and try again.'
    })

  }

  console.error(
    'Assignment Controller Error:',
    error.name
  )

  return res.status(500).json({
    success: false,
    message: 'Unable to process assignment request'
  })

}

// ========================================
// VALIDATE OBJECT ID
// ========================================

function validateId(id, label = 'ID') {

  if (
    typeof id !== 'string' ||
    !mongoose.isObjectIdOrHexString(id)
  ) {

    fail(`Invalid ${label}`)

  }

}

// ========================================
// AUTHORIZATION
// ========================================

function requireRole(req, roles) {

  if (
    !req.user ||
    req.user.isVerified !== true ||
    req.user.isActive !== true ||
    req.user.mustChangePassword === true ||
    !roles.includes(req.user.role)
  ) {

    fail('Access denied', 403)

  }

}

// ========================================
// VALIDATE TEXT
// ========================================

function cleanText(
  value,
  label,
  maxLength,
  required = false
) {

  if (typeof value !== 'string') {

    fail(`${label} must be text`)

  }

  const result = value.trim()

  if (
    result.length > maxLength ||
    (required && !result)
  ) {

    fail(`Invalid ${label}`)

  }

  return result

}

// ========================================
// VALIDATE DATE
// ========================================

function parseDate(value, label) {

  if (
    typeof value !== 'string' ||
    !value.trim()
  ) {

    fail(`Invalid ${label}`)

  }

  const date = new Date(value)

  if (!Number.isFinite(date.getTime())) {

    fail(`Invalid ${label}`)

  }

  return date

}

// ========================================
// MEMBER ELIGIBILITY
// ========================================

function isEligibleMember(member) {
  return membershipStatusOf(member) === 'Active'
}

// ========================================
// GET AUTHENTICATED TRAINER
// ========================================

async function getAuthenticatedTrainer(req) {

  requireRole(req, ['trainer'])

  const trainer = await Trainer.findOne({

    userId: req.user._id,

    employmentStatus: 'Active'

  })

  if (!trainer) {

    fail('Active trainer profile not found', 403)

  }

  return trainer

}

// ========================================
// GET AUTHENTICATED MEMBER
// ========================================

async function getAuthenticatedMember(req) {

  requireRole(req, ['member'])

  const member = await Member.findOne({

    userId: req.user._id

  })

  if (!member) {

    fail('Member profile not found', 404)

  }

  return member

}

// ========================================
// GET ASSIGNABLE MEMBER
// ========================================

async function getAssignableMember(
  req,
  memberId
) {

  validateId(memberId, 'member ID')

  requireRole(req, ['admin', 'trainer'])

  const filter = {
    _id: memberId
  }

  if (req.user.role === 'trainer') {

    const trainer =
      await getAuthenticatedTrainer(req)

    filter.assignedTrainer = trainer._id

  }

  const member = await Member.findOne(filter)

  if (!member) {

    fail('Member not found or access denied', 404)

  }

  if (!isEligibleMember(member)) {

    fail(
      'Member does not have an eligible active membership',
      403
    )

  }

  if (!member.assignedTrainer) {

    fail('Member must have an assigned trainer')

  }

  const trainer = await Trainer.findOne({

    _id: member.assignedTrainer,

    employmentStatus: 'Active'

  })

  if (!trainer) {

    fail('Assigned trainer is inactive', 403)

  }

  return {
    member,
    trainer
  }

}

// ========================================
// CHECK RESOURCE APPROVAL
// ========================================

function isApprovedResource(resource) {

  return Boolean(

    resource &&

    resource.approvalStatus === 'Approved' &&
    (resource.status !== 'Published' || (resource.publishedBy && resource.publishedAt)) &&

    ['Draft', 'Published'].includes(
      resource.status
    ) &&

    resource.reviewedBy &&

    resource.reviewedAt &&

    ['AdultsOnly', 'YouthAppropriate'].includes(
      resource.ageSuitability
    )

  )

}

// ========================================
// VERIFY AGE SUITABILITY
// ========================================

function verifyAgeSuitability(
  resource,
  member
) {

  if (
    !['Adult', 'Minor'].includes(
      member.ageCategory
    )
  ) {

    fail(
      'Member age eligibility is not verified',
      403
    )

  }

  if (
    member.ageCategory === 'Minor' &&
    resource.ageSuitability !== 'YouthAppropriate'
  ) {

    fail(
      'This resource is not approved for younger members',
      403
    )

  }

}

// ========================================
// VERIFY RESOURCE OWNERSHIP
// ========================================

function verifyResourceOwnership(
  resource,
  trainer
) {

  const ownResource =

    resource.createdByRole === 'trainer' &&

    String(resource.trainerId) ===
      String(trainer._id) &&

    String(resource.createdBy) ===
      String(trainer.userId)

  const sharedResource =

    resource.status === 'Published' &&

    isApprovedResource(resource)

  if (!ownResource && !sharedResource) {

    fail(
      'You cannot assign another creator’s private resource',
      403
    )

  }

}

// ========================================
// PREPARE EXERCISE DETAILS
// ========================================

function publicExercise(exercise) {

  return {

    _id: exercise._id,

    name: exercise.name,

    category: exercise.category,

    description: exercise.description,

    difficulty: exercise.difficulty,

    equipment: exercise.equipment,

    instructions: exercise.instructions || [],

    safetyTips: exercise.safetyTips,

    image: exercise.image || '',

    videoUrl: exercise.videoUrl || ''

  }

}

// ========================================
// VERIFY AND LOAD WORKOUT EXERCISES
// ========================================

async function loadExercises(workouts, session = null) {
  const ids = new Set()
  for (const workout of workouts) {
    for (const item of workout.exercises ?? []) {
      if (item.exercise) ids.add(String(item.exercise))
    }
  }
  if (!ids.size) return new Map()
  const exercises = await Exercise.find({ _id: { $in: [...ids] } }).session(session).lean()
  return new Map(exercises.map(item => [String(item._id), item]))
}

async function verifyWorkoutExercises(workout, member, verifiedItems, batch) {
  if (!workout.exercises?.length) fail('Workout has no exercises', 409)
  const exerciseMap = batch ?? await loadExercises([workout])

  for (const item of workout.exercises) {

    const step = {

      order: item.order,

      instructions: item.instructions,

      restGuidance: item.restGuidance,

      notes: item.notes

    }

    if (
      Boolean(item.exercise) ===
      Boolean(item.customExercise)
    ) {

      fail(
        'Invalid workout exercise source',
        409
      )

    }

    // Custom Exercise

    if (item.customExercise) {

      const custom = item.customExercise

      if (
        custom.reviewed !== true ||
        !custom.reviewedAt ||
        !custom.reviewedBy ||
        String(custom.reviewedBy) !==
          String(workout.reviewedBy) ||
        !custom.description?.trim() ||
        !custom.instructions?.length ||
        !custom.safetyTips?.trim()
      ) {

        fail(
          'Workout contains an unapproved custom exercise',
          409
        )

      }

      verifiedItems?.push({

        ...step,

        customExercise:
          publicExercise(custom)

      })

      continue

    }

    // Existing Library Exercise

    const exercise = exerciseMap.get(
      String(item.exercise)
    )

    if (!isApprovedResource(exercise)) {

      fail(
        'Workout contains an unavailable exercise',
        409
      )

    }

    verifyAgeSuitability(exercise, member)

    if (
      workout.status === 'Published' &&
      (
        exercise.status !== 'Published' ||
        exercise.ageSuitability !==
          'YouthAppropriate'
      )
    ) {

      fail(
        'A published workout exercise is unavailable',
        409
      )

    }

    if (
      exercise.updatedAt &&
      new Date(exercise.updatedAt) >
        new Date(workout.reviewedAt)
    ) {

      fail(
        'Workout exercises have changed and require another review',
        409
      )

    }

    verifiedItems?.push({

      ...step,

      exercise: publicExercise(exercise)

    })

  }

}

// ========================================
// GET APPROVED RESOURCE
// ========================================

async function getApprovedResource(
  req,
  assignmentType,
  resourceId,
  member,
  trainer,
  verifiedItems,
  session = null
) {

  if (!assignmentTypes.includes(assignmentType)) {

    fail('Invalid assignment type')

  }

  validateId(resourceId, 'resource ID')

  const Model = resourceModels[assignmentType]

  const resource = await Model.findById(resourceId).session(session)

  if (!resource) {

    fail('Assignment resource not found', 404)

  }

  if (!isApprovedResource(resource)) {

    fail(
      'Only approved resources can be assigned',
      409
    )

  }

  verifyAgeSuitability(resource, member)

  if (req.user.role === 'trainer') {

    verifyResourceOwnership(
      resource,
      trainer
    )

  }

  if (assignmentType === 'Workout') {

    await verifyWorkoutExercises(resource, member, verifiedItems, await loadExercises([resource], session))

  }

  return resource

}

// ========================================
// CREATE NOTIFICATION
// ========================================

async function createNotification({

  recipientId,

  recipientRole,

  senderId,

  type,

  title,

  message,

  assignmentId,

  targetPage,

  session

}) {

  if (!recipientId) return

  await Notification.create([{

    recipientId,

    recipientRole,

    senderId,

    type,

    title,

    message,

    referenceModel: 'Assignment',

    referenceId: assignmentId,

    targetPage,

    priority: 'Normal',

    isRead: false

  }], { session })

}

// ========================================
// ASSIGNMENT WRITE ACCESS
// ========================================

// Write to the same Member record as a transfer. A concurrent reassignment
// will either invalidate the filter or cause the transaction to retry.
async function saveAssignmentChange(req, assignment, member, session, action) {
  const cancelling = action === 'cancel'
  if (!(cancelling && req.user.role === 'admin')) {
    const filter = { _id: assignment.memberId, assignedTrainer: assignment.trainerId }
    if (req.user.role === 'member') filter.userId = req.user._id

    const current = await Member.findOneAndUpdate(
      filter, { $inc: { __v: 1 } },
      { session, returnDocument: 'after', timestamps: false }
    )
    if (!current || String(current.userId) !== String(member?.userId)) {
      fail('Member assignment changed. Please refresh.', 409)
    }
    if (!cancelling && action !== 'memberFeedback') {
      if (!isEligibleMember(current) || current.ageCategory !== member.ageCategory) {
        fail('Member eligibility has changed', 409)
      }
    }
    if (action === 'edit' || action === 'status') {
      const trainer = await Trainer.findOne({
        _id: assignment.trainerId, employmentStatus: 'Active'
      }).session(session)
      if (!trainer || (req.user.role === 'trainer' && String(trainer.userId) !== String(req.user._id))) {
        fail('Assignment trainer is no longer available', 409)
      }
      await getApprovedResource(req, assignment.assignmentType, String(assignment.resourceId),
        current, trainer, undefined, session)
    }
  }

  assignment.$session(session)
  await assignment.save({ session })
}

async function getAccessFilter(req) {

  requireRole(
    req,
    ['admin', 'trainer', 'member']
  )

  if (req.user.role === 'admin') {

    return {}

  }

  if (req.user.role === 'member') {

    const member =
      await getAuthenticatedMember(req)

    return {
      memberId: member._id
    }

  }

  const trainer =
    await getAuthenticatedTrainer(req)

  const members = await Member.find({

    assignedTrainer: trainer._id

  })
    .select('_id')
    .lean()

  return {

    trainerId: trainer._id,

    memberId: {

      $in: members.map(member => member._id)

    }

  }

}

// ========================================
// GET ACCESSIBLE ASSIGNMENT
// ========================================

async function getAccessibleAssignment(req) {

  validateId(
    req.params.id,
    'assignment ID'
  )

  const accessFilter =
    await getAccessFilter(req)

  const assignment = await Assignment.findOne({

    _id: req.params.id,

    ...accessFilter

  })

  if (!assignment) {

    fail(
      'Assignment not found or access denied',
      404
    )

  }

  return assignment

}

// ========================================
// SERIALIZE ASSIGNMENT
// ========================================

function serializeAssignment(assignment) {

  const data =

    typeof assignment.toObject === 'function'

      ? assignment.toObject({
          virtuals: true
        })

      : { ...assignment }

  delete data.__v

  return data

}

// ========================================
// PAGINATION AND FILTERS
// ========================================

function buildListFilters(req) {

  const page = Number(req.query.page ?? 1)

  const limit = Number(req.query.limit ?? 20)

  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 10000 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100
  ) {

    fail('Invalid pagination')

  }

  const filter = {}

  const {

    status,

    assignmentType,

    memberId,

    trainerId,

    search = ''

  } = req.query

  if (status && status !== 'All') {

    if (!assignmentStatuses.includes(status)) {

      fail('Invalid assignment status')

    }

    filter.status = status

  }

  if (
    assignmentType &&
    assignmentType !== 'All'
  ) {

    if (!assignmentTypes.includes(assignmentType)) {

      fail('Invalid assignment type')

    }

    filter.assignmentType = assignmentType

  }

  if (memberId) {

    validateId(memberId, 'member ID')

    filter.memberId = memberId

  }

  if (trainerId) {

    validateId(trainerId, 'trainer ID')

    filter.trainerId = trainerId

  }

  if (
    typeof search !== 'string' ||
    search.length > 100
  ) {

    fail('Invalid search')

  }

  if (search.trim()) {

    const escaped = search.trim().replace(
      /[.*+?^${}()|[\]\\]/g,
      '\\$&'
    )

    filter.title = {

      $regex: escaped,

      $options: 'i'

    }

  }

  return {
    filter,
    page,
    limit
  }

}

// ========================================
// GET ALL ACCESSIBLE ASSIGNMENTS
// ========================================

export async function getAssignments(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    const accessFilter =
      await getAccessFilter(req)

    const {
      filter,
      page,
      limit
    } = buildListFilters(req)

    const finalFilter = {

      $and: [
        accessFilter,
        filter
      ]

    }

    const [assignments, totalAssignments] =
      await Promise.all([

        Assignment.find(finalFilter)

          .select(
            'trainerId memberId assignmentType resourceId title status assignedAt startDate dueDate completedAt createdAt updatedAt'
          )

          .populate(
            'trainerId',
            'name specialization image'
          )

          .populate(
            'memberId',
            'name status'
          )

          .sort({

            assignedAt: -1,

            _id: -1

          })

          .skip((page - 1) * limit)

          .limit(limit),

        Assignment.countDocuments(finalFilter)

      ])

    return res.status(200).json({

      success: true,

      totalAssignments,

      currentPage: page,

      totalPages: Math.ceil(
        totalAssignments / limit
      ),

      assignments:
        assignments.map(serializeAssignment)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET MEMBER ASSIGNMENTS
// ========================================

export async function getMyAssignments(req, res) {

  try {

    requireRole(req, ['member'])

    return await getAssignments(req, res)

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET TRAINER ASSIGNMENTS
// ========================================

export async function getTrainerAssignments(
  req,
  res
) {

  try {

    requireRole(req, ['trainer'])

    return await getAssignments(req, res)

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET SINGLE ASSIGNMENT
// COMPLETE RESOURCE DETAILS
// ========================================

export async function getAssignment(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    const assignment =
      await getAccessibleAssignment(req)

    const [member, trainer] =
      await Promise.all([

        Member.findById(
          assignment.memberId
        ),

        Trainer.findById(
          assignment.trainerId
        )

      ])

    let resource = null

    let resourceAvailable = false

    let resourceUnavailableReason = ''

    try {

      if (
        !member ||
        !isEligibleMember(member) ||
        !trainer ||
        trainer.employmentStatus !== 'Active' ||
        String(member.assignedTrainer) !==
          String(trainer._id) ||
        assignment.status === 'Cancelled'
      ) {

        fail(
          'Assignment resource is unavailable',
          409
        )

      }

      const verifiedItems = []

      const type = assignment.assignmentType

      const approved =
        await getApprovedResource(

          req,

          type,

          String(assignment.resourceId),

          member,

          trainer,

          verifiedItems

        )

      // Return approved display fields only

      resource = {
        _id: approved._id
      }

      for (
        const field of resourceFields[type].split(' ')
      ) {

        resource[field] =

          field === 'exercises'

            ? verifiedItems

            : approved[field]

      }

      if (type === 'Workout') {
        resource = withSupervision({ ...resource, ageSuitability: approved.ageSuitability })
        delete resource.ageSuitability
      }
      resourceAvailable = true

    } catch (error) {

      if (
        ![400, 403, 404, 409].includes(
          error.status
        )
      ) {

        throw error

      }

      resource = null

      resourceUnavailableReason =
        'This resource is currently unavailable. Contact your trainer.'

    }

    await assignment.populate([

      {

        path: 'trainerId',

        select: 'name specialization image'

      },

      {

        path: 'memberId',

        select: 'name status'

      }

    ])

    const data =
      serializeAssignment(assignment)

    if (
      req.user.role === 'member' &&
      (
        !resourceAvailable ||
        member?.ageCategory !== 'Adult' ||
        assignment.assignmentType === 'DietPlan'
      )
    ) {

      delete data.instructions

      delete data.description

      delete data.trainerFeedback

    }

    return res.status(200).json({

      success: true,

      assignment: {

        ...data,

        resource,

        resourceAvailable,

        resourceUnavailableReason

      }

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// CREATE ASSIGNMENT
// ========================================

export async function addAssignment(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    requireRole(req, ['admin', 'trainer'])

    const {

      memberId,

      assignmentType,

      resourceId,

      title,

      description = '',

      instructions = '',

      startDate,

      dueDate

    } = req.body ?? {}

    const { member, trainer } =
      await getAssignableMember(
        req,
        memberId
      )

    const resource =
      await getApprovedResource(

        req,

        assignmentType,

        resourceId,

        member,

        trainer

      )

    const assignmentTitle = cleanText(

      title ?? resource.name,

      'Assignment title',

      150,

      true

    )

    if (assignmentTitle.length < 2) {

      fail(
        'Title must contain at least 2 characters'
      )

    }

    const cleanDescription = cleanText(
      description,
      'Description',
      2000
    )

    const cleanInstructions = cleanText(
      instructions,
      'Instructions',
      2000
    )

    const start = startDate

      ? parseDate(startDate, 'Start date')

      : new Date()

    const due = dueDate

      ? parseDate(dueDate, 'Due date')

      : null

    if (due && due < start) {

      fail('Due date cannot be before start date')

    }

    if (
      (
        assignmentType === 'DietPlan' ||
        member.ageCategory === 'Minor'
      ) &&
      (
        cleanDescription ||
        cleanInstructions
      )
    ) {

      fail(
        'This assignment must use reviewed resource content only'
      )

    }

    const data = {

      trainerId: trainer._id,

      memberId: member._id,

      assignmentType,

      resourceId: resource._id,

      title:
        member.ageCategory === 'Minor' ||
        assignmentType === 'DietPlan'

          ? resource.name

          : assignmentTitle,

      description: cleanDescription,

      instructions: cleanInstructions,

      assignedAt: new Date(),

      startDate: start,

      dueDate: due,

      status: 'Pending',

      assignedBy: req.user._id,

      updatedBy: req.user._id

    }

    let assignment

    await mongoose.connection.transaction(async session => {

      const currentMember =
        await Member.findOne({

          _id: member._id,

          assignedTrainer: trainer._id

        }).session(session)

      if (
        !isEligibleMember(currentMember) ||
        currentMember.ageCategory !== member.ageCategory
      ) {

        fail('Member eligibility has changed', 409)

      }

      const currentTrainer =
        await Trainer.findOne({

          _id: trainer._id,

          employmentStatus: 'Active'

        }).session(session)

      if (!currentTrainer) {

        fail('Trainer is no longer active', 409)

      }

      const memberWrite = await Member.updateOne(

        {

          _id: member._id,

          assignedTrainer: trainer._id

        },

        {

          $inc: {
            __v: 1
          }

        },

        { session }

      )

      if (memberWrite.matchedCount !== 1) {

        fail('Member assignment has changed', 409)

      }

      const currentResource =
        await resourceModels[assignmentType]

          .findOne({

            _id: resource._id,

            __v: resource.__v,

            approvalStatus: 'Approved',

            status: {
              $in: ['Draft', 'Published']
            }

          })

          .session(session)

      if (!isApprovedResource(currentResource)) {

        fail('Resource approval has changed', 409)

      }

      verifyAgeSuitability(currentResource, currentMember)
      if (req.user.role === 'trainer') verifyResourceOwnership(currentResource, currentTrainer)
      if (assignmentType === 'Workout') {
        const dependencies = await loadExercises([currentResource], session)
        await verifyWorkoutExercises(currentResource, currentMember, null, dependencies)
      }

      const created = await Assignment.create(

        [data],

        { session }

      )

      assignment = created[0]

      await createNotification({

        recipientId: currentMember.userId,

        recipientRole: 'member',

        senderId: req.user._id,

        type: 'AssignmentCreated',

        title: 'New Assignment',

        message:
          'A new resource has been assigned to you.',

        assignmentId: assignment._id,

        targetPage: 'my-assignments',

        session

      })

      if (req.user.role === 'admin') {

        await createNotification({

          recipientId: trainer.userId,

          recipientRole: 'trainer',

          senderId: req.user._id,

          type: 'AssignmentCreated',

          title: 'New Member Assignment',

          message:
            'An administrator created an assignment for your member.',

          assignmentId: assignment._id,

          targetPage: 'assignments',

          session

        })

      }

    })

    return res.status(201).json({

      success: true,

      message: 'Assignment created successfully',

      assignment:
        serializeAssignment(assignment)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// UPDATE ASSIGNMENT
// ========================================

export async function updateAssignment(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    requireRole(req, ['admin', 'trainer'])

    const assignment =
      await getAccessibleAssignment(req)

    if (
      ['Completed', 'Cancelled'].includes(
        assignment.status
      )
    ) {

      fail('Closed assignments cannot be edited', 409)

    }

    const { member, trainer } =
      await getAssignableMember(

        req,

        String(assignment.memberId)

      )

    if (
      String(trainer._id) !==
      String(assignment.trainerId)
    ) {

      fail('Member trainer assignment has changed', 409)

    }

    const body = req.body ?? {}

    const allowedFields = [

      'title',

      'description',

      'instructions',

      'startDate',

      'dueDate'

    ]

    if (
      !Object.keys(body).length ||
      Object.keys(body).some(
        key => !allowedFields.includes(key)
      )
    ) {

      fail('Invalid or protected assignment fields')

    }

    const reviewedContentOnly =

      member.ageCategory === 'Minor' ||

      assignment.assignmentType === 'DietPlan'

    if (
      reviewedContentOnly &&
      (
        Object.hasOwn(body, 'title') ||
        Object.hasOwn(body, 'description') ||
        Object.hasOwn(body, 'instructions')
      )
    ) {

      fail(
        'Only assignment dates can be changed for this resource'
      )

    }

    if (Object.hasOwn(body, 'title')) {

      assignment.title = cleanText(
        body.title,
        'Title',
        150,
        true
      )

    }

    if (Object.hasOwn(body, 'description')) {

      assignment.description = cleanText(
        body.description,
        'Description',
        2000
      )

    }

    if (Object.hasOwn(body, 'instructions')) {

      assignment.instructions = cleanText(
        body.instructions,
        'Instructions',
        2000
      )

    }

    if (Object.hasOwn(body, 'startDate')) {

      if (assignment.status !== 'Pending') {

        fail(
          'Cannot change the start date after starting'
        )

      }

      assignment.startDate = parseDate(
        body.startDate,
        'Start date'
      )

    }

    if (Object.hasOwn(body, 'dueDate')) {

      assignment.dueDate = body.dueDate === null

        ? null

        : parseDate(body.dueDate, 'Due date')

    }

    if (
      assignment.dueDate &&
      assignment.dueDate < assignment.startDate
    ) {

      fail('Due date cannot be before start date')

    }

    assignment.updatedBy = req.user._id

    await mongoose.connection.transaction(async session => {

      await saveAssignmentChange(req, assignment, member, session, 'edit')

      await createNotification({

        recipientId: member.userId,

        recipientRole: 'member',

        senderId: req.user._id,

        type: 'AssignmentUpdated',

        title: 'Assignment Updated',

        message: 'Your assignment has been updated.',

        assignmentId: assignment._id,

        targetPage: 'my-assignments',

        session

      })

    })

    return res.status(200).json({

      success: true,

      message: 'Assignment updated successfully',

      assignment:
        serializeAssignment(assignment)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// UPDATE MEMBER ASSIGNMENT STATUS
// ========================================

export async function updateAssignmentStatus(
  req,
  res
) {

  res.set('Cache-Control', 'private, no-store')

  try {

    requireRole(req, ['member'])

    const assignment =
      await getAccessibleAssignment(req)

    const member =
      await getAuthenticatedMember(req)

    if (!isEligibleMember(member)) {

      fail('Eligible active membership required', 403)

    }

    const trainer = await Trainer.findOne({

      _id: assignment.trainerId,

      employmentStatus: 'Active'

    })

    if (
      !trainer ||
      String(member.assignedTrainer) !==
        String(trainer._id)
    ) {

      fail(
        'Assignment trainer is no longer available',
        409
      )

    }

    const { status } = req.body ?? {}

    const transitions = {

      Pending: ['In Progress'],

      'In Progress': ['Completed'],

      Completed: [],

      Cancelled: []

    }

    if (
      !transitions[assignment.status]?.includes(
        status
      )
    ) {

      fail('Invalid assignment status transition', 409)

    }

    if (new Date() < assignment.startDate) {

      fail('Assignment has not started yet', 409)

    }

    assignment.status = status

    assignment.updatedBy = req.user._id

    assignment.completedAt =

      status === 'Completed'

        ? new Date()

        : null

    await mongoose.connection.transaction(async session => {

      await saveAssignmentChange(req, assignment, member, session, 'status')

      if (status === 'Completed') {

        await createNotification({

          recipientId: trainer.userId,

          recipientRole: 'trainer',

          senderId: req.user._id,

          type: 'AssignmentCompleted',

          title: 'Assignment Completed',

          message:
            'A member has completed an assignment.',

          assignmentId: assignment._id,

          targetPage: 'assignments',

          session

        })

      }

    })

    return res.status(200).json({

      success: true,

      message: 'Assignment status updated',

      assignment: {

        _id: assignment._id,

        status: assignment.status,

        completedAt: assignment.completedAt

      }

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// SUBMIT MEMBER FEEDBACK
// ========================================

export async function submitMemberFeedback(
  req,
  res
) {

  res.set('Cache-Control', 'private, no-store')

  try {

    requireRole(req, ['member'])

    const assignment =
      await getAccessibleAssignment(req)

    if (assignment.status === 'Cancelled') {

      fail('Assignment has been cancelled', 409)

    }

    const member =
      await getAuthenticatedMember(req)

    if (
      String(member.assignedTrainer) !==
      String(assignment.trainerId)
    ) {

      fail('Assignment trainer has changed', 409)

    }

    const trainer = await Trainer.findOne({

      _id: assignment.trainerId,

      employmentStatus: 'Active'

    })

    if (!trainer) {

      fail('Trainer is unavailable', 409)

    }

    const feedback = cleanText(

      req.body?.feedback,

      'Feedback',

      1000,

      true

    )

    assignment.memberFeedback = feedback

    assignment.feedbackAt = new Date()

    assignment.updatedBy = req.user._id

    await mongoose.connection.transaction(async session => {

      await saveAssignmentChange(req, assignment, member, session, 'memberFeedback')

      await createNotification({

        recipientId: trainer.userId,

        recipientRole: 'trainer',

        senderId: req.user._id,

        type: 'AssignmentFeedback',

        title: 'New Member Feedback',

        message:
          'A member submitted assignment feedback.',

        assignmentId: assignment._id,

        targetPage: 'assignments',

        session

      })

    })

    return res.status(200).json({

      success: true,

      message: 'Feedback submitted successfully',

      memberFeedback: assignment.memberFeedback,

      feedbackAt: assignment.feedbackAt

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// SUBMIT TRAINER FEEDBACK
// ========================================

export async function submitTrainerFeedback(
  req,
  res
) {

  res.set('Cache-Control', 'private, no-store')

  try {

    requireRole(req, ['admin', 'trainer'])

    const assignment =
      await getAccessibleAssignment(req)

    if (assignment.status === 'Cancelled') {

      fail('Assignment has been cancelled', 409)

    }

    const { member, trainer } =
      await getAssignableMember(

        req,

        String(assignment.memberId)

      )

    if (
      String(trainer._id) !==
      String(assignment.trainerId)
    ) {

      fail('Member trainer assignment has changed', 409)

    }

    if (
      member.ageCategory === 'Minor' ||
      assignment.assignmentType === 'DietPlan'
    ) {

      fail(
        'This assignment supports reviewed resource content only',
        403
      )

    }

    assignment.trainerFeedback = cleanText(

      req.body?.feedback,

      'Trainer feedback',

      1000,

      true

    )

    assignment.updatedBy = req.user._id

    await mongoose.connection.transaction(async session => {

      await saveAssignmentChange(req, assignment, member, session, 'trainerFeedback')

      await createNotification({

        recipientId: member.userId,

        recipientRole: 'member',

        senderId: req.user._id,

        type: 'AssignmentFeedback',

        title: 'New Trainer Feedback',

        message:
          'Feedback has been added to your assignment.',

        assignmentId: assignment._id,

        targetPage: 'my-assignments',

        session

      })

    })

    return res.status(200).json({

      success: true,

      message: 'Trainer feedback submitted successfully',

      trainerFeedback: assignment.trainerFeedback

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// CANCEL ASSIGNMENT
// ========================================

export async function cancelAssignment(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    requireRole(req, ['admin', 'trainer'])

    const assignment =
      await getAccessibleAssignment(req)

    if (
      ['Completed', 'Cancelled'].includes(
        assignment.status
      )
    ) {

      fail('Assignment is already closed', 409)

    }

    const reason = cleanText(

      req.body?.reason ?? '',

      'Cancellation reason',

      500,

      true

    )

    const member = await Member.findById(
      assignment.memberId
    )

    assignment.status = 'Cancelled'

    assignment.cancelledAt = new Date()

    assignment.cancelledBy = req.user._id

    assignment.cancellationReason = reason

    assignment.updatedBy = req.user._id

    await mongoose.connection.transaction(async session => {

      await saveAssignmentChange(req, assignment, member, session, 'cancel')

      await createNotification({

        recipientId: member?.userId,

        recipientRole: 'member',

        senderId: req.user._id,

        type: 'AssignmentCancelled',

        title: 'Assignment Cancelled',

        message: 'An assignment has been cancelled.',

        assignmentId: assignment._id,

        targetPage: 'my-assignments',

        session

      })

    })

    return res.status(200).json({

      success: true,

      message: 'Assignment cancelled successfully',

      assignment:
        serializeAssignment(assignment)

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET SHARED ASSIGNMENT LIBRARY
// ALL APPROVED AND PUBLISHED CREATORS
// ========================================

export async function getAssignmentLibrary(
  req,
  res
) {

  res.set('Cache-Control', 'private, no-store')

  try {

    requireRole(req, ['trainer'])

    const {

      type,

      memberId,

      search = '',

      category = '',

      difficulty = ''

    } = req.query

    if (!assignmentTypes.includes(type)) {

      fail('Invalid assignment type')

    }

    const { member, trainer } =
      await getAssignableMember(
        req,
        memberId
      )

    const Model = resourceModels[type]

    const filter = {

      status: 'Published',

      approvalStatus: 'Approved',

      reviewedAt: {
        $ne: null
      },

      reviewedBy: {
        $ne: null
      },

      ageSuitability:

        member.ageCategory === 'Minor'

          ? 'YouthAppropriate'

          : {
              $in: [
                'YouthAppropriate',
                'AdultsOnly'
              ]
            }

    }

    if (
      typeof search !== 'string' ||
      search.length > 100 ||
      typeof category !== 'string' ||
      category.length > 100 ||
      typeof difficulty !== 'string' ||
      difficulty.length > 50
    ) {

      fail('Invalid library filters')

    }

    if (search.trim()) {

      const escaped = search.trim().replace(
        /[.*+?^${}()|[\]\\]/g,
        '\\$&'
      )

      filter.name = {
        $regex: escaped,
        $options: 'i'
      }

    }

    if (category && category !== 'All') {

      filter.category = category

    }

    if (
      difficulty &&
      difficulty !== 'All' &&
      type !== 'DietPlan'
    ) {

      if (
        !['Beginner', 'Intermediate', 'Advanced']
          .includes(difficulty)
      ) {

        fail('Invalid difficulty')

      }

      filter.difficulty = difficulty

    }

    const page = Number(req.query.page ?? 1)
    const limit = req.query.limit === undefined ? null : Number(req.query.limit)
    if (!Number.isSafeInteger(page) || page < 1 || page > 10000 ||
        (limit !== null && (!Number.isSafeInteger(limit) || limit < 1 || limit > 100))) {
      fail('Invalid pagination')
    }
    const resources = []
    let totalResources = 0
    const start = limit === null ? 0 : (page - 1) * limit
    const cursor = Model.find(filter).sort({ name: 1, _id: 1 }).lean().cursor()
    for await (const items of libraryBatches(cursor)) {
      const batch = type === 'Workout' ? await loadExercises(items) : null
      for (const item of items) {
        if (!isApprovedResource(item)) continue
        try {
          verifyAgeSuitability(item, member)
          verifyResourceOwnership(item, trainer)
          if (batch) await verifyWorkoutExercises(item, member, null, batch)
        } catch (error) {
          if ([403, 409].includes(error.status)) continue
          throw error
        }
        // Count only eligible results, including when a workout dependency was withdrawn.
        const position = totalResources++
        if (limit === null ? page > 1 : position < start || position >= start + limit) continue
        const { _id, name, category, difficulty, description, image, ageSuitability } = item
        resources.push({ _id, name, category, difficulty, description, image, ageSuitability })
      }
    }
    const allowInstructions =

      member.ageCategory === 'Adult' &&

      type !== 'DietPlan'

    return res.status(200).json({

      success: true,

      assignmentType: type,

      allowInstructions,

      totalResources,

      currentPage: page,

      totalPages: Math.ceil(totalResources / (limit ?? Math.max(totalResources, 1))),

      resources

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET ASSIGNMENT STATISTICS
// ========================================

export async function getAssignmentStats(
  req,
  res
) {

  res.set('Cache-Control', 'private, no-store')

  try {

    const filter =
      await getAccessFilter(req)

    const [

      totalAssignments,

      pendingAssignments,

      inProgressAssignments,

      completedAssignments,

      cancelledAssignments,

      overdueAssignments

    ] = await Promise.all([

      Assignment.countDocuments(filter),

      Assignment.countDocuments({

        ...filter,

        status: 'Pending'

      }),

      Assignment.countDocuments({

        ...filter,

        status: 'In Progress'

      }),

      Assignment.countDocuments({

        ...filter,

        status: 'Completed'

      }),

      Assignment.countDocuments({

        ...filter,

        status: 'Cancelled'

      }),

      Assignment.countDocuments({

        ...filter,

        status: {

          $in: [
            'Pending',
            'In Progress'
          ]

        },

        dueDate: {

          $ne: null,

          $lt: new Date()

        }

      })

    ])

    const validAssignments =
      totalAssignments - cancelledAssignments

    const completionRate =

      validAssignments > 0

        ? Math.round(

            completedAssignments /
            validAssignments * 100

          )

        : 0

    return res.status(200).json({

      success: true,

      stats: {

        totalAssignments,

        pendingAssignments,

        inProgressAssignments,

        completedAssignments,

        cancelledAssignments,

        overdueAssignments,

        completionRate

      }

    })

  } catch (error) {

    return handleError(res, error)

  }

}
async function* libraryBatches(cursor) {
  let batch = []
  for await (const item of cursor) {
    batch.push(item)
    if (batch.length === 50) {
      yield batch
      batch = []
    }
  }
  if (batch.length) yield batch
}
