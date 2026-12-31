import { activeMemberFilter, membershipStatusOf } from '../services/membershipService.js'
import mongoose from 'mongoose'

import Attendance from '../models/Attendance.js'
import Member from '../models/Member.js'
import Trainer from '../models/Trainer.js'

import getPakistanDate
  from '../utils/getPakistanDate.js'

import checkMembershipEligibility
  from '../utils/checkMembershipEligibility.js'

// ========================================
// ATTENDANCE CONFIGURATION
// ========================================

const VALID_STATUSES = [
  'Present',
  'Absent'
]

const MAX_BULK_RECORDS = 100

const ATTENDANCE_FIELDS =
  '_id memberId memberName plan date status createdAt updatedAt'

// ========================================
// CREATE ERROR
// ========================================

function createError(message, status = 400) {

  const error = new Error(message)

  error.status = status

  return error

}

// ========================================
// VALIDATE MONGODB ID
// ========================================

function validateId(id, name = 'ID') {

  if (
    typeof id !== 'string' ||
    !mongoose.isObjectIdOrHexString(id)
  ) {

    throw createError(`Invalid ${name}`)

  }

}

// ========================================
// REQUIRE AUTHORIZED ROLE
// ========================================

function requireRole(req, allowedRoles) {

  if (
    !req.user ||
    req.user.isVerified !== true ||
    req.user.isActive !== true ||
    req.user.mustChangePassword === true ||
    !allowedRoles.includes(req.user.role)
  ) {

    throw createError('Access denied', 403)

  }

}

// ========================================
// GET AUTHENTICATED TRAINER
// ========================================

async function getAuthenticatedTrainer(
  req,
  session = null
) {

  requireRole(req, ['trainer'])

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

  const query = Trainer.findOne({

    _id: req.trainer._id,

    userId: req.user._id,

    employmentStatus: 'Active'

  }).select('_id userId employmentStatus')

  if (session) {

    query.session(session)

  }

  const trainer = await query

  if (!trainer) {

    throw createError(
      'Trainer profile not found or inactive',
      403
    )

  }

  return trainer

}

// ========================================
// VALIDATE ATTENDANCE DATE
// ========================================

function validateDate(date) {

  if (
    typeof date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date)
  ) {

    throw createError(
      'Use YYYY-MM-DD date format'
    )

  }

  const parsedDate = new Date(
    `${date}T00:00:00.000Z`
  )

  if (
    !Number.isFinite(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date
  ) {

    throw createError('Invalid attendance date')

  }

  if (date > getPakistanDate()) {

    throw createError(
      'Future attendance is not allowed'
    )

  }

  return date

}

// ========================================
// VALIDATE ATTENDANCE STATUS
// ========================================

function validateStatus(status) {

  if (!VALID_STATUSES.includes(status)) {

    throw createError(
      'Attendance status must be Present or Absent'
    )

  }

  return status

}

// ========================================
// GET MONTHLY DATE RANGE
// ========================================

function getMonthRange(month) {

  if (
    typeof month !== 'string' ||
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)
  ) {

    throw createError(
      'Use YYYY-MM month format'
    )

  }

  const currentMonth =
    getPakistanDate().slice(0, 7)

  if (
    month > currentMonth ||
    Number(month.slice(0, 4)) < 2000
  ) {

    throw createError(
      'Invalid attendance month'
    )

  }

  const [year, monthNumber] =
    month.split('-').map(Number)

  const nextMonth = new Date(
    Date.UTC(year, monthNumber, 1)
  ).toISOString().slice(0, 10)

  return {

    $gte: `${month}-01`,

    $lt: nextMonth,

    $lte: getPakistanDate()

  }

}

// ========================================
// PAGINATION
// ========================================

function getPagination(query) {

  const {
    page = '1',
    limit = '20'
  } = query

  if (
    typeof page !== 'string' ||
    typeof limit !== 'string'
  ) {

    throw createError('Invalid pagination')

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

  return {

    currentPage,

    pageLimit,

    skip: (currentPage - 1) * pageLimit

  }

}

// ========================================
// VERIFY MEMBERSHIP
// ========================================

function verifyMembership(member, date) {

  if (!checkMembershipEligibility(member)) {

    throw createError(
      'Membership eligibility or guardian approval is required',
      403
    )

  }

  if (membershipStatusOf(member) !== 'Active') {
    throw createError(
      'Member does not have an active membership',
      403
    )

  }

  if (
    member.joining &&
    date < getPakistanDate(
      new Date(member.joining)
    )
  ) {

    throw createError(
      'Attendance cannot be recorded before membership joining date'
    )

  }

}

// ========================================
// TRAINER DATE ACCESS FILTER
// ========================================

function trainerDateFilter(date) {

  const endOfDate = new Date(
    `${date}T23:59:59.999+05:00`
  )

  const cutoff = new Date(
    Math.min(
      Date.now(),
      endOfDate.getTime()
    )
  )

  return {

    joining: {
      $lte: cutoff
    },

    trainerAssignedAt: {

      $type: 'date',

      $lte: cutoff

    }

  }

}

// ========================================
// GET ACCESSIBLE MEMBER
// ========================================

async function getAccessibleMember(
  req,
  memberId,
  date,
  session
) {

  requireRole(req, ['admin', 'trainer'])

  const filter = {
    _id: memberId
  }

  // Trainer can only mark assigned members

  if (req.user.role === 'trainer') {

    const trainer =
      await getAuthenticatedTrainer(
        req,
        session
      )

    if (date !== getPakistanDate()) {

      throw createError(
        'Trainers can only mark today’s attendance',
        403
      )

    }

    filter.assignedTrainer = trainer._id

    Object.assign(
      filter,
      trainerDateFilter(date)
    )

  }

  const member = await Member.findOne(filter)

    .populate('plan', 'name')

    .session(session)

  if (!member) {

    throw createError(
      'Member not found or access denied',
      404
    )

  }

  verifyMembership(member, date)

  // Protect against concurrent reassignment

  const result = await Member.updateOne(

    filter,

    {
      $inc: {
        __v: 1
      }
    },

    { session }

  )

  if (result.matchedCount !== 1) {

    throw createError(
      'Member assignment changed. Please refresh.',
      409
    )

  }

  return member

}

// ========================================
// ATTENDANCE ACCESS FILTER
// ========================================

async function getAttendanceAccessFilter(
  req,
  memberId
) {

  requireRole(req, ['admin', 'trainer'])

  // Admin can view all attendance

  if (req.user.role === 'admin') {

    return {}

  }

  const trainer =
    await getAuthenticatedTrainer(req)

  const members = await Member.find({

    ...activeMemberFilter(),

    ...trainerDateFilter(getPakistanDate()),

    assignedTrainer: trainer._id,

    ...(memberId ? { _id: memberId } : {})

  })

    .select('_id joining trainerAssignedAt')

    .lean()

  if (!members.length) {

    return {

      memberId: {
        $in: []
      }

    }

  }

  // Restrict attendance to current assignment

  const groups = new Map()

  for (const member of members) {

    const start = getPakistanDate(

      new Date(

        Math.max(

          new Date(member.joining).getTime(),

          new Date(
            member.trainerAssignedAt
          ).getTime()

        )

      )

    )

    if (!groups.has(start)) {

      groups.set(start, [])

    }

    groups.get(start).push(member._id)

  }

  return {

    memberId: {

      $in: members.map(member => member._id)

    },

    $or: Array.from(

      groups,

      ([start, ids]) => ({

        memberId: {
          $in: ids
        },

        date: {

          $gte: start,

          $lte: getPakistanDate()

        }

      })

    )

  }

}

// ========================================
// APPLY ATTENDANCE FILTERS
// ========================================

function applyAttendanceFilters(filter, query) {

  const {
    date,
    month,
    status
  } = query

  if (
    date !== undefined &&
    month !== undefined
  ) {

    throw createError(
      'Use either date or month, not both'
    )

  }

  if (date !== undefined) {

    filter.date = validateDate(date)

  }

  if (month !== undefined) {

    filter.date = getMonthRange(month)

  }

  if (status !== undefined) {

    filter.status = validateStatus(status)

  }

  return filter

}

// ========================================
// FORMAT ATTENDANCE RESPONSE
// ========================================

function formatAttendance(record) {

  const data = record.toObject
    ? record.toObject()
    : record

  return {

    _id: data._id,

    memberId: data.memberId,

    memberName: data.memberName,

    plan: data.plan,

    date: data.date,

    status: data.status || null,

    createdAt: data.createdAt,

    updatedAt: data.updatedAt

  }

}

// ========================================
// CALCULATE ATTENDANCE SUMMARY
// ========================================

function calculateSummary(attendance) {

  const present = attendance.filter(
    record => record.status === 'Present'
  ).length

  const absent = attendance.filter(
    record => record.status === 'Absent'
  ).length

  const totalRecordedDays =
    present + absent

  const attendancePercentage =
    totalRecordedDays > 0

      ? Number(
          (
            present /
            totalRecordedDays *
            100
          ).toFixed(1)
        )

      : null

  return {

    totalRecordedDays,

    present,

    absent,

    attendancePercentage

  }

}

// ========================================
// ERROR HANDLER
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
    error.code === 11000 ||
    error.name === 'VersionError'
  ) {

    return res.status(409).json({

      success: false,

      message:
        'Attendance already exists or was recently changed. Please refresh.'

    })

  }

  if (
    error.name === 'ValidationError' ||
    error.name === 'CastError'
  ) {

    return res.status(400).json({

      success: false,

      message: 'Invalid attendance information'

    })

  }

  console.error(
    message,
    error.name,
    error.code || ''
  )

  return res.status(500).json({

    success: false,

    message

  })

}

// ========================================
// SAVE ATTENDANCE RECORD
// ========================================

async function saveAttendanceRecord(
  req,
  memberId,
  date,
  status,
  session
) {

  const member = await getAccessibleMember(

    req,

    memberId,

    date,

    session

  )

  let attendance = await Attendance.findOne({

    memberId: member._id,

    date

  }).session(session)

  const isNew = !attendance

  // Prevent trainer from overwriting attendance

  if (
    attendance &&
    req.user.role === 'trainer'
  ) {

    throw createError(
      'Attendance already recorded. Contact the admin for corrections.',
      409
    )

  }

  // Update existing attendance

  if (attendance) {

    attendance.status = status

    attendance.updatedBy = req.user._id

    await attendance.save({ session })

  } else {

    // Create new attendance

    const [createdAttendance] =
      await Attendance.create(

        [{

          memberId: member._id,

          memberName: member.name,

          plan: member.plan?.name || '',

          date,

          status,

          recordedBy: req.user._id,

          updatedBy: req.user._id

        }],

        { session }

      )

    attendance = createdAttendance

  }

  return {

    attendance,

    isNew

  }

}

// ========================================
// MARK INDIVIDUAL ATTENDANCE
// ========================================

export async function markAttendance(req, res) {

  try {

    requireRole(req, ['admin', 'trainer'])

    const {

      memberId,

      date = getPakistanDate(),

      status

    } = req.body || {}

    validateId(memberId, 'member ID')

    validateDate(date)

    validateStatus(status)

    let result

    await mongoose.connection.transaction(

      async session => {

        result = await saveAttendanceRecord(

          req,

          memberId,

          date,

          status,

          session

        )

      }

    )

    return res.status(
      result.isNew ? 201 : 200
    ).json({

      success: true,

      message: result.isNew

        ? 'Attendance marked successfully'

        : 'Attendance updated successfully',

      attendance: formatAttendance(
        result.attendance
      )

    })

  } catch (error) {

    return handleError(
      res,
      error,
      'Unable to mark attendance'
    )

  }

}

// ========================================
// MARK BULK ATTENDANCE
// ========================================

export async function markBulkAttendance(
  req,
  res
) {

  try {

    requireRole(req, ['admin', 'trainer'])

    const {

      date = getPakistanDate(),

      records

    } = req.body || {}

    validateDate(date)

    if (
      !Array.isArray(records) ||
      records.length < 1 ||
      records.length > MAX_BULK_RECORDS
    ) {

      throw createError(
        'Provide between 1 and 100 attendance records'
      )

    }

    const memberIds = new Set()

    for (const record of records) {

      if (
        !record ||
        typeof record !== 'object' ||
        Array.isArray(record)
      ) {

        throw createError(
          'Invalid attendance record'
        )

      }

      validateId(
        record.memberId,
        'member ID'
      )

      validateStatus(record.status)

      const memberId =
        record.memberId.toLowerCase()

      if (memberIds.has(memberId)) {

        throw createError(
          'Duplicate member in attendance records'
        )

      }

      memberIds.add(memberId)

    }

    let results = []

    let createdCount = 0

    let updatedCount = 0

    await mongoose.connection.transaction(

      async session => {

        results = []

        createdCount = 0

        updatedCount = 0

        for (const record of records) {

          const result =
            await saveAttendanceRecord(

              req,

              record.memberId,

              date,

              record.status,

              session

            )

          if (result.isNew) {

            createdCount++

          } else {

            updatedCount++

          }

          results.push(
            formatAttendance(result.attendance)
          )

        }

      }

    )

    return res.status(200).json({

      success: true,

      message: 'Attendance saved successfully',

      date,

      totalRecords: results.length,

      createdCount,

      updatedCount,

      attendance: results

    })

  } catch (error) {

    return handleError(
      res,
      error,
      'Unable to save attendance'
    )

  }

}

// ========================================
// UPDATE ATTENDANCE - ADMIN ONLY
// ========================================

export async function updateAttendance(
  req,
  res
) {

  try {

    requireRole(req, ['admin'])

    const { id } = req.params

    const { status } = req.body || {}

    validateId(id, 'attendance ID')

    validateStatus(status)

    let result

    await mongoose.connection.transaction(

      async session => {

        const attendance =
          await Attendance.findById(id)
            .session(session)

        if (!attendance) {

          throw createError(
            'Attendance record not found',
            404
          )

        }

        attendance.status = status

        attendance.updatedBy = req.user._id

        await attendance.save({ session })

        result = formatAttendance(attendance)

      }

    )

    return res.status(200).json({

      success: true,

      message: 'Attendance updated successfully',

      attendance: result

    })

  } catch (error) {

    return handleError(
      res,
      error,
      'Unable to update attendance'
    )

  }

}

// ========================================
// GET ATTENDANCE HISTORY
// ========================================

export async function getAttendance(req, res) {

  try {

    requireRole(req, ['admin', 'trainer'])

    res.set('Cache-Control', 'private, no-store')

    const {

      currentPage,

      pageLimit,

      skip

    } = getPagination(req.query)

    const { memberId } = req.query

    if (memberId !== undefined) {

      validateId(memberId, 'member ID')

    }

    const filter =
      await getAttendanceAccessFilter(
        req,
        memberId
      )

    if (memberId !== undefined) {

      if (
        req.user.role === 'trainer' &&
        !filter.memberId.$in.length
      ) {

        throw createError(
          'Member not found or access denied',
          404
        )

      }

      filter.memberId = memberId

    }

    applyAttendanceFilters(filter, req.query)

    const [attendance, totalRecords] =
      await Promise.all([

        Attendance.find(filter)

          .select(ATTENDANCE_FIELDS)

          .sort({
            date: -1,
            _id: -1
          })

          .skip(skip)

          .limit(pageLimit)

          .lean(),

        Attendance.countDocuments(filter)

      ])

    return res.status(200).json({

      success: true,

      totalRecords,

      currentPage,

      totalPages: Math.ceil(
        totalRecords / pageLimit
      ),

      attendance

    })

  } catch (error) {

    return handleError(
      res,
      error,
      'Unable to fetch attendance'
    )

  }

}

// ========================================
// GET MEMBERS FOR DAILY ATTENDANCE
// ========================================

export async function getAttendanceMembers(
  req,
  res
) {

  try {

    requireRole(req, ['admin', 'trainer'])

    res.set('Cache-Control', 'private, no-store')

    const date = validateDate(
      req.query.date ?? getPakistanDate()
    )

    const {

      currentPage,

      pageLimit,

      skip

    } = getPagination(req.query)

    const search = req.query.search ?? ''

    if (
      typeof search !== 'string' ||
      search.length > 100
    ) {

      throw createError('Invalid search')

    }

    const filter = activeMemberFilter()

    if (req.user.role === 'trainer') {

      const trainer =
        await getAuthenticatedTrainer(req)

      filter.assignedTrainer = trainer._id

      Object.assign(
        filter,
        trainerDateFilter(date)
      )

    } else {

      filter.joining = { $lte: new Date(Math.min(Date.now(), new Date(
          `${date}T23:59:59.999+05:00`
        ).getTime())) }

    }

    // Search Members

    if (search.trim()) {

      const safeSearch = search.trim().replace(
        /[.*+?^${}()|[\]\\]/g,
        '\\$&'
      )

      filter.name = {

        $regex: safeSearch,

        $options: 'i'

      }

    }

    const [members, totalMembers, allMemberIds] =
      await Promise.all([

        Member.find(filter)

          .select('_id name plan status')

          .populate('plan', 'name')

          .sort({
            name: 1,
            _id: 1
          })

          .skip(skip)

          .limit(pageLimit)

          .lean(),

        Member.countDocuments(filter),

        Member.distinct('_id', filter)

      ])

    const memberIds = members.map(
      member => member._id
    )

    const [attendance, statusCounts] =
      await Promise.all([

        Attendance.find({

          memberId: {
            $in: memberIds
          },

          date

        })

          .select(ATTENDANCE_FIELDS)

          .lean(),

        Attendance.aggregate([

          {

            $match: {

              memberId: {
                $in: allMemberIds
              },

              date

            }

          },

          {

            $group: {

              _id: '$status',

              count: {
                $sum: 1
              }

            }

          }

        ])

      ])

    const attendanceMap = new Map(

      attendance.map(record => [

        String(record.memberId),

        record

      ])

    )

    const result = members.map(member => {

      const record = attendanceMap.get(
        String(member._id)
      )

      return {

        _id: member._id,

        name: member.name,

        plan: member.plan,

        membershipStatus: member.status,

        attendanceId: record?._id || null,

        attendanceStatus: record?.status || null,

        isRecorded: VALID_STATUSES.includes(
          record?.status
        )

      }

    })

    const present = statusCounts.find(
      item => item._id === 'Present'
    )?.count || 0

    const absent = statusCounts.find(
      item => item._id === 'Absent'
    )?.count || 0

    return res.status(200).json({

      success: true,

      date,

      totalMembers,

      currentPage,

      totalPages: Math.ceil(
        totalMembers / pageLimit
      ),

      summary: {

        totalMembers,

        present,

        absent,

        notRecorded: Math.max(
          0,
          totalMembers - present - absent
        )

      },

      members: result

    })

  } catch (error) {

    return handleError(
      res,
      error,
      'Unable to fetch attendance members'
    )

  }

}

// ========================================
// GET TODAY'S ATTENDANCE
// ========================================

export async function getTodayAttendance(
  req,
  res
) {

  try {

    requireRole(req, ['admin', 'trainer'])

    res.set('Cache-Control', 'private, no-store')

    const today = getPakistanDate()

    const accessFilter =
      await getAttendanceAccessFilter(req)

    const attendance = await Attendance.find({

      ...accessFilter,

      date: today

    })

      .select(ATTENDANCE_FIELDS)

      .sort({
        memberName: 1,
        _id: 1
      })

      .lean()

    const summary =
      calculateSummary(attendance)

    return res.status(200).json({

      success: true,

      date: today,

      totalAttendance:
        summary.totalRecordedDays,

      present: summary.present,

      absent: summary.absent,

      attendance

    })

  } catch (error) {

    return handleError(
      res,
      error,
      'Unable to fetch today attendance'
    )

  }

}

// ========================================
// GET MEMBER MONTHLY ATTENDANCE REPORT
// ADMIN AND ASSIGNED TRAINER
// ========================================

export async function getMemberAttendanceReport(
  req,
  res
) {

  try {

    requireRole(req, ['admin', 'trainer'])

    res.set('Cache-Control', 'private, no-store')

    const { memberId } = req.params

    validateId(memberId, 'member ID')

    const month = req.query.month ??
      getPakistanDate().slice(0, 7)

    const dateFilter = getMonthRange(month)

    const access =
      await getAttendanceAccessFilter(
        req,
        memberId
      )

    if (
      req.user.role === 'trainer' &&
      !access.memberId.$in.length
    ) {

      throw createError(
        'Member not found or access denied',
        404
      )

    }

    const memberFilter = {
      _id: memberId
    }

    if (req.user.role === 'trainer') {

      const trainer =
        await getAuthenticatedTrainer(req)

      Object.assign(

        memberFilter,

        activeMemberFilter(),

        {
          assignedTrainer: trainer._id
        }

      )

    }

    const member = await Member.findOne(
      memberFilter
    )

      .select('_id name plan status')

      .populate('plan', 'name')

      .lean()

    if (!member) {

      throw createError(
        'Member not found or access denied',
        404
      )

    }

    const attendance = await Attendance.find({

      ...access,

      memberId: member._id,

      date: dateFilter

    })

      .select(ATTENDANCE_FIELDS)

      .sort({ date: 1 })

      .lean()

    return res.status(200).json({

      success: true,

      member,

      month,

      summary: calculateSummary(attendance),

      attendance

    })

  } catch (error) {

    return handleError(
      res,
      error,
      'Unable to fetch attendance report'
    )

  }

}

// ========================================
// GET LOGGED-IN MEMBER ATTENDANCE
// ========================================

export async function getMyAttendance(req, res) {

  try {

    requireRole(req, ['member'])

    res.set('Cache-Control', 'private, no-store')

    const member = await Member.findOne({

      userId: req.user._id

    }).select('_id')

    if (!member) {

      throw createError(
        'Member profile not found',
        404
      )

    }

    const {

      currentPage,

      pageLimit,

      skip

    } = getPagination(req.query)

    const filter = {

      memberId: member._id

    }

    applyAttendanceFilters(filter, req.query)

    const [
      attendance,
      totalRecords,
      totalVisits
    ] = await Promise.all([

      Attendance.find(filter)

        .select(ATTENDANCE_FIELDS)

        .sort({
          date: -1,
          _id: -1
        })

        .skip(skip)

        .limit(pageLimit)

        .lean(),

      Attendance.countDocuments(filter),

      Attendance.countDocuments({

        ...filter,

        $and: [
          { status: 'Present' }
        ]

      })

    ])

    return res.status(200).json({

      success: true,

      totalRecords,

      totalVisits,

      currentPage,

      totalPages: Math.ceil(
        totalRecords / pageLimit
      ),

      attendance

    })

  } catch (error) {

    return handleError(
      res,
      error,
      'Unable to fetch member attendance'
    )

  }

}

// ========================================
// GET MY MONTHLY ATTENDANCE REPORT
// ========================================

export async function getMyAttendanceReport(
  req,
  res
) {

  try {

    requireRole(req, ['member'])

    res.set('Cache-Control', 'private, no-store')

    const member = await Member.findOne({

      userId: req.user._id

    }).select('_id name')

    if (!member) {

      throw createError(
        'Member profile not found',
        404
      )

    }

    const month = req.query.month ??
      getPakistanDate().slice(0, 7)

    const dateFilter = getMonthRange(month)

    const attendance = await Attendance.find({

      memberId: member._id,

      date: dateFilter

    })

      .select(ATTENDANCE_FIELDS)

      .sort({ date: 1 })

      .lean()

    return res.status(200).json({

      success: true,

      month,

      member,

      summary: calculateSummary(attendance),

      attendance

    })

  } catch (error) {

    return handleError(
      res,
      error,
      'Unable to fetch monthly attendance report'
    )

  }

}

// ========================================
// TRAINER DAILY ASSIGNED MEMBER ATTENDANCE
// ========================================

export async function getTrainerDailyAttendance(
  req,
  res
) {

  try {

    res.set('Cache-Control', 'private, no-store')

    const trainer =
      await getAuthenticatedTrainer(req)

    const today = getPakistanDate()

    const date = validateDate(
      req.query.date ?? today
    )

    // Get Eligible Assigned Members

    const roster = await Member.find({

      ...activeMemberFilter(),

      ...trainerDateFilter(date),

      assignedTrainer: trainer._id

    })

      .select('_id name plan')

      .populate('plan', 'name')

      .sort({
        name: 1,
        _id: 1
      })

      .lean()

    // Find Attendance For Selected Date

    const records = await Attendance.find({

      date,

      memberId: {

        $in: roster.map(
          member => member._id
        )

      }

    })

      .select('memberId status')

      .lean()

    const attendanceMap = new Map(

      records.map(record => [

        String(record.memberId),

        record

      ])

    )

    // Prepare Trainer Dashboard Data

    const members = roster.map(member => {

      const record = attendanceMap.get(
        String(member._id)
      )

      return {

        memberId: member._id,

        name: member.name,

        plan: member.plan?.name || '',

        status: record

          ? record.status || 'Unknown'

          : 'Unmarked',

        canMark:

          date === today &&

          !record

      }

    })

    // Calculate Statistics

    const { present, absent } =
      calculateSummary(records)

    const unmarked = members.filter(
      member => member.status === 'Unmarked'
    ).length

    return res.status(200).json({

      success: true,

      date,

      totalMembers: members.length,

      present,

      absent,

      unmarked,

      members

    })

  } catch (error) {

    return handleError(
      res,
      error,
      'Unable to load assigned member attendance'
    )

  }

}