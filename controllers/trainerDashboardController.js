import { activeMemberFilter } from '../services/membershipService.js'
import Trainer from '../models/Trainer.js'
import Member from '../models/Member.js'
import Assignment from '../models/Assignment.js'
import Notification from '../models/Notification.js'
import Attendance from '../models/Attendance.js'

import getPakistanDate from '../utils/getPakistanDate.js'

// ========================================
// CONSTANTS
// ========================================

const TIME_ZONE = 'Asia/Karachi'

const RECENT_LIMIT = 5

// ========================================
// CREATE ERROR
// ========================================

function createError(message, status = 400) {

  const error = new Error(message)

  error.status = status

  return error

}

// ========================================
// GET AUTHENTICATED TRAINER
// ========================================

async function getAuthenticatedTrainer(req) {

  if (
    !req.user ||
    req.user.role !== 'trainer' ||
    req.user.isVerified !== true ||
    req.user.isActive !== true ||
    req.user.mustChangePassword === true
  ) {

    throw createError(
      'Access denied',
      403
    )

  }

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

    .select(
      '_id name email phone specialization experience image availability status employmentStatus joiningDate bio qualifications'
    )

    .lean()

  if (!trainer) {

    throw createError(
      'Trainer profile not found or inactive',
      403
    )

  }

  return trainer

}

// ========================================
// ACTIVE ASSIGNED MEMBERS FILTER
// ========================================

function getActiveMemberFilter(trainerId) {
  return { assignedTrainer: trainerId, ...activeMemberFilter() }
}

// ========================================
// FORMAT ASSIGNMENT STATISTICS
// ========================================

function formatAssignmentStats(
  statusCounts,
  overdueAssignments
) {

  const getCount = status =>

    statusCounts.find(
      item => item._id === status
    )?.count || 0

  const pendingAssignments =
    getCount('Pending')

  const inProgressAssignments =
    getCount('In Progress')

  const completedAssignments =
    getCount('Completed')

  const cancelledAssignments =
    getCount('Cancelled')

  const totalAssignments =

    pendingAssignments +

    inProgressAssignments +

    completedAssignments +

    cancelledAssignments

  const validAssignments =

    totalAssignments -
    cancelledAssignments

  const completionRate =

    validAssignments > 0

      ? Number(

          (
            completedAssignments /
            validAssignments *
            100
          ).toFixed(1)

        )

      : 0

  return {

    totalAssignments,

    pendingAssignments,

    inProgressAssignments,

    completedAssignments,

    cancelledAssignments,

    overdueAssignments,

    completionRate

  }

}

// ========================================
// FORMAT ASSIGNMENT TYPES
// ========================================

function formatAssignmentTypes(typeCounts) {

  const getCount = type =>

    typeCounts.find(
      item => item._id === type
    )?.count || 0

  return {

    exerciseAssignments:
      getCount('Exercise'),

    workoutAssignments:
      getCount('Workout'),

    dietAssignments:
      getCount('DietPlan')

  }

}

// ========================================
// FORMAT MEMBER ATTENDANCE STATISTICS
// ========================================

function formatAttendanceStats(
  attendanceCounts,
  totalMembers
) {

  const presentMembers =

    attendanceCounts.find(

      item => item._id === 'Present'

    )?.count || 0

  const absentMembers =

    attendanceCounts.find(

      item => item._id === 'Absent'

    )?.count || 0

  const recordedMembers =

    presentMembers + absentMembers

  const notRecordedMembers = Math.max(

    0,

    totalMembers - recordedMembers

  )

  const attendancePercentage =

    recordedMembers > 0

      ? Number(

          (
            presentMembers /
            recordedMembers *
            100
          ).toFixed(1)

        )

      : null

  return {

    totalMembers,

    presentMembers,

    absentMembers,

    recordedMembers,

    notRecordedMembers,

    attendancePercentage

  }

}

// ========================================
// GET TRAINER DASHBOARD
// ========================================

export async function getTrainerDashboard(
  req,
  res
) {

  try {

    res.set('Cache-Control', 'no-store')

    // ========================================
    // VERIFY TRAINER
    // ========================================

    const trainer =
      await getAuthenticatedTrainer(req)

    const now = new Date()

    const today = getPakistanDate(now)

    // ========================================
    // GET ACTIVE ASSIGNED MEMBERS
    // ========================================

    const activeMemberFilter =
      getActiveMemberFilter(trainer._id)

    const activeMemberIds =
      await Member.distinct(

        '_id',

        activeMemberFilter

      )

    const activeMembers =
      activeMemberIds.length

    // ========================================
    // ASSIGNMENT FILTER
    // ========================================

    const assignmentFilter = {

      trainerId: trainer._id,

      memberId: {
        $in: activeMemberIds
      }

    }

    // ========================================
    // MEMBER ATTENDANCE FILTER
    // ========================================

    const attendanceFilter = {

      memberId: {
        $in: activeMemberIds
      },

      date: today,

      status: {
        $in: ['Present', 'Absent']
      }

    }

    // ========================================
    // NOTIFICATION FILTER
    // ========================================

    const notificationFilter = {

      recipientId: req.user._id,

      recipientRole: 'trainer',

      type: {
        $ne: 'TrainerAttendance'
      }

    }

    // ========================================
    // FETCH DASHBOARD DATA
    // ========================================

    const [

      totalAssignedMembers,

      assignmentStatusCounts,

      assignmentTypeCounts,

      overdueAssignments,

      attendanceCounts,

      recentMembers,

      recentAssignments,

      recentAttendance,

      recentNotifications,

      unreadNotifications

    ] = await Promise.all([

      // ========================================
      // TOTAL ASSIGNED MEMBERS
      // ========================================

      Member.countDocuments({

        assignedTrainer: trainer._id

      }),

      // ========================================
      // ASSIGNMENT STATUS COUNTS
      // ========================================

      Assignment.aggregate([

        {

          $match: assignmentFilter

        },

        {

          $group: {

            _id: '$status',

            count: {
              $sum: 1
            }

          }

        }

      ]),

      // ========================================
      // ASSIGNMENT TYPE COUNTS
      // ========================================

      Assignment.aggregate([

        {

          $match: {

            ...assignmentFilter,

            status: {
              $ne: 'Cancelled'
            }

          }

        },

        {

          $group: {

            _id: '$assignmentType',

            count: {
              $sum: 1
            }

          }

        }

      ]),

      // ========================================
      // OVERDUE ASSIGNMENTS
      // ========================================

      Assignment.countDocuments({

        ...assignmentFilter,

        status: {
          $in: ['Pending', 'In Progress']
        },

        dueDate: {

          $ne: null,

          $lt: now

        }

      }),

      // ========================================
      // TODAY'S MEMBER ATTENDANCE COUNTS
      // ========================================

      Attendance.aggregate([

        {

          $match: attendanceFilter

        },

        {

          $group: {

            _id: '$status',

            count: {
              $sum: 1
            }

          }

        }

      ]),

      // ========================================
      // RECENT ASSIGNED MEMBERS
      // ========================================

      Member.find(activeMemberFilter)

        .select(
          '_id name plan status joining expiry trainerAssignedAt'
        )

        .populate('plan', 'name')

        .sort({

          trainerAssignedAt: -1,

          _id: -1

        })

        .limit(RECENT_LIMIT)

        .lean(),

      // ========================================
      // RECENT ASSIGNMENTS
      // ========================================

      Assignment.find(assignmentFilter)

        .select(
          '_id memberId title assignmentType status assignedAt startDate dueDate completedAt'
        )

        .populate({

          path: 'memberId',

          match: activeMemberFilter,

          select: '_id name'

        })

        .sort({

          assignedAt: -1,

          _id: -1

        })

        .limit(RECENT_LIMIT)

        .lean(),

      // ========================================
      // RECENT MEMBER ATTENDANCE
      // ========================================

      Attendance.find(attendanceFilter)

        .select(
          '_id memberId memberName plan date status updatedAt'
        )

        .sort({

          updatedAt: -1,

          _id: -1

        })

        .limit(RECENT_LIMIT)

        .lean(),

      // ========================================
      // RECENT NOTIFICATIONS
      // ========================================

      Notification.find(notificationFilter)

        .select(
          '_id type title message targetPage priority isRead createdAt'
        )

        .sort({

          createdAt: -1,

          _id: -1

        })

        .limit(RECENT_LIMIT)

        .lean(),

      // ========================================
      // UNREAD NOTIFICATIONS
      // ========================================

      Notification.countDocuments({

        ...notificationFilter,

        isRead: false

      })

    ])

    // ========================================
    // FORMAT ASSIGNMENT STATISTICS
    // ========================================

    const assignmentStats =
      formatAssignmentStats(

        assignmentStatusCounts,

        overdueAssignments

      )

    const assignmentTypes =
      formatAssignmentTypes(

        assignmentTypeCounts

      )

    // ========================================
    // FORMAT ATTENDANCE STATISTICS
    // ========================================

    const attendanceStats =
      formatAttendanceStats(

        attendanceCounts,

        activeMembers

      )

    // ========================================
    // FORMAT RECENT ASSIGNMENTS
    // ========================================

    const formattedAssignments =
      recentAssignments

        .filter(
          assignment => assignment.memberId
        )

        .map(assignment => ({

          ...assignment,

          isOverdue: Boolean(

            assignment.dueDate &&

            new Date(assignment.dueDate) < now &&

            ['Pending', 'In Progress'].includes(
              assignment.status
            )

          )

        }))

    // ========================================
    // RETURN TRAINER DASHBOARD
    // ========================================

    return res.status(200).json({

      success: true,

      message:
        'Trainer dashboard fetched successfully',

      dashboard: {

        trainer,

        date: today,

        timeZone: TIME_ZONE,

        // ========================================
        // DASHBOARD STATISTICS
        // ========================================

        stats: {

          totalAssignedMembers,

          activeMembers,

          inactiveOrIneligibleMembers:

            Math.max(

              0,

              totalAssignedMembers -
              activeMembers

            ),

          ...assignmentStats,

          ...assignmentTypes,

          unreadNotifications

        },

        // ========================================
        // MEMBER ATTENDANCE STATISTICS
        // ========================================

        attendance: {

          date: today,

          ...attendanceStats

        },

        // ========================================
        // RECENT DASHBOARD ACTIVITY
        // ========================================

        recentMembers,

        recentAssignments:
          formattedAssignments,

        recentAttendance,

        recentNotifications

      },

      timestamp: now.toISOString()

    })

  } catch (error) {

    if (
      [400, 401, 403, 404].includes(
        error.status
      )
    ) {

      return res.status(error.status).json({

        success: false,

        message: error.message

      })

    }

    console.error(

      'Trainer Dashboard Error:',

      error.name,

      error.code || ''

    )

    return res.status(500).json({

      success: false,

      message:
        'Unable to fetch trainer dashboard'

    })

  }

}