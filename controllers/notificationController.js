import mongoose from 'mongoose'

import Notification from '../models/Notification.js'

// ========================================
// CONFIGURATION
// ========================================

const allowedRoles = [
  'admin',
  'trainer',
  'member'
]

const notificationTypes = [

  'TrainerAssigned',

  'TrainerChanged',

  'TrainerRemoved',

  'MemberAssigned',

  'MemberRemoved',

  'AssignmentCreated',

  'AssignmentUpdated',

  'AssignmentCompleted',

  'AssignmentCancelled',

  'AssignmentFeedback',

  'MemberAttendance',

  'AccountCreated',

  'AccountUpdated',

  'Announcement',

  'System'

]

const notificationFields =
  '_id type title message referenceModel referenceId targetPage priority isRead readAt createdAt updatedAt'

// ========================================
// CREATE ERROR
// ========================================

function fail(message, status = 400) {

  throw Object.assign(

    new Error(message),

    { status }

  )

}

// ========================================
// HANDLE ERRORS
// ========================================

function handleError(res, error) {

  if (
    [400, 401, 403, 404, 409]
      .includes(error.status)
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

      message: 'Invalid notification information'

    })

  }

  if (
    error.name === 'VersionError' ||
    error.name === 'DocumentNotFoundError'
  ) {

    return res.status(409).json({

      success: false,

      message:
        'Notification changed. Please refresh and try again.'

    })

  }

  console.error(

    'Notification Controller Error:',

    error.name

  )

  return res.status(500).json({

    success: false,

    message: 'Unable to process notification request'

  })

}

// ========================================
// VERIFY AUTHENTICATED USER
// ========================================

function requireAuthenticatedUser(req) {

  if (!req.user?._id) {

    fail('Authentication required', 401)

  }

  if (

    req.user.isVerified !== true ||

    req.user.isActive !== true ||

    req.user.mustChangePassword === true ||

    !allowedRoles.includes(req.user.role)

  ) {

    fail('Access denied', 403)

  }

}

// ========================================
// VALIDATE NOTIFICATION ID
// ========================================

function validateId(id) {

  if (

    typeof id !== 'string' ||

    !mongoose.isObjectIdOrHexString(id)

  ) {

    fail('Invalid notification ID')

  }

}

// ========================================
// GET NOTIFICATION OWNERSHIP FILTER
// ========================================

function getOwnershipFilter(req) {

  requireAuthenticatedUser(req)

  return {

    recipientId: req.user._id,

    recipientRole: req.user.role,

    // Exclude Legacy Trainer Attendance
    // Notifications And Unsupported Types

    type: {

      $in: notificationTypes

    }

  }

}

// ========================================
// BUILD NOTIFICATION FILTERS
// ========================================

function buildFilters(req) {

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

  const {

    status = 'All',

    type = 'All',

    priority = 'All',

    search = ''

  } = req.query

  const filter = {}

  // ========================================
  // READ / UNREAD FILTER
  // ========================================

  if (
    !['All', 'Read', 'Unread'].includes(status)
  ) {

    fail('Invalid notification status')

  }

  if (status === 'Read') {

    filter.isRead = true

  }

  if (status === 'Unread') {

    filter.isRead = false

  }

  // ========================================
  // NOTIFICATION TYPE FILTER
  // ========================================

  if (type !== 'All') {

    if (!notificationTypes.includes(type)) {

      fail('Invalid notification type')

    }

    filter.type = type

  }

  // ========================================
  // PRIORITY FILTER
  // ========================================

  if (priority !== 'All') {

    if (
      !['Normal', 'High'].includes(priority)
    ) {

      fail('Invalid notification priority')

    }

    filter.priority = priority

  }

  // ========================================
  // SEARCH VALIDATION
  // ========================================

  if (

    typeof search !== 'string' ||

    search.length > 100

  ) {

    fail('Invalid search')

  }

  // ========================================
  // SEARCH NOTIFICATIONS
  // ========================================

  if (search.trim()) {

    const escaped = search.trim().replace(

      /[.*+?^${}()|[\]\\]/g,

      '\\$&'

    )

    filter.$or = [

      {

        title: {

          $regex: escaped,

          $options: 'i'

        }

      },

      {

        message: {

          $regex: escaped,

          $options: 'i'

        }

      }

    ]

  }

  return {

    filter,

    page,

    limit

  }

}

// ========================================
// GET MY NOTIFICATIONS
// ADMIN, TRAINER AND MEMBER
// ========================================

export async function getNotifications(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    const ownershipFilter =
      getOwnershipFilter(req)

    const {

      filter,

      page,

      limit

    } = buildFilters(req)

    // Prevent User Filters From
    // Overriding Notification Ownership

    const finalFilter = {

      $and: [

        ownershipFilter,

        filter

      ]

    }

    const [

      notifications,

      totalNotifications,

      unreadCount

    ] = await Promise.all([

      Notification.find(finalFilter)

        .select(notificationFields)

        .sort({

          createdAt: -1,

          _id: -1

        })

        .skip((page - 1) * limit)

        .limit(limit)

        .lean(),

      Notification.countDocuments(
        finalFilter
      ),

      Notification.countDocuments({

        ...ownershipFilter,

        isRead: false

      })

    ])

    return res.status(200).json({

      success: true,

      totalNotifications,

      unreadCount,

      currentPage: page,

      totalPages:

        Math.ceil(totalNotifications / limit),

      notifications

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET UNREAD NOTIFICATION COUNT
// ========================================

export async function getUnreadCount(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    const ownershipFilter =
      getOwnershipFilter(req)

    const unreadCount =
      await Notification.countDocuments({

        ...ownershipFilter,

        isRead: false

      })

    return res.status(200).json({

      success: true,

      unreadCount

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// GET SINGLE NOTIFICATION
// ========================================

export async function getNotification(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    validateId(req.params.id)

    const ownershipFilter =
      getOwnershipFilter(req)

    const notification =
      await Notification.findOne({

        _id: req.params.id,

        ...ownershipFilter

      })

        .select(notificationFields)

        .lean()

    if (!notification) {

      fail('Notification not found', 404)

    }

    return res.status(200).json({

      success: true,

      notification

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// MARK SINGLE NOTIFICATION AS READ
// ========================================

export async function markNotificationAsRead(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    validateId(req.params.id)

    const ownershipFilter =
      getOwnershipFilter(req)

    // Atomic Update
    // Preserve Original Read Date

    let notification =
      await Notification.findOneAndUpdate(

        {

          _id: req.params.id,

          ...ownershipFilter,

          isRead: false

        },

        {

          $set: {

            isRead: true,

            readAt: new Date()

          },

          $inc: {

            __v: 1

          }

        },

        {

          returnDocument: 'after',

          runValidators: true

        }

      )

        .select(notificationFields)

        .lean()

    // Already Read Notifications
    // Return Successfully Without Changing Read Date

    if (!notification) {

      notification =
        await Notification.findOne({

          _id: req.params.id,

          ...ownershipFilter

        })

          .select(notificationFields)

          .lean()

    }

    if (!notification) {

      fail('Notification not found', 404)

    }

    const unreadCount =
      await Notification.countDocuments({

        ...ownershipFilter,

        isRead: false

      })

    return res.status(200).json({

      success: true,

      message: 'Notification marked as read',

      unreadCount,

      notification

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// MARK ALL NOTIFICATIONS AS READ
// ========================================

export async function markAllNotificationsAsRead(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    const ownershipFilter =
      getOwnershipFilter(req)

    const result = await Notification.updateMany(

      {

        ...ownershipFilter,

        isRead: false

      },

      {

        $set: {

          isRead: true,

          readAt: new Date()

        },

        $inc: {

          __v: 1

        }

      },

      {

        runValidators: true

      }

    )

    // Count Again In Case A New Notification
    // Arrived During The Update

    const unreadCount =
      await Notification.countDocuments({

        ...ownershipFilter,

        isRead: false

      })

    return res.status(200).json({

      success: true,

      message: 'Notifications marked as read',

      updatedCount: result.modifiedCount,

      unreadCount

    })

  } catch (error) {

    return handleError(res, error)

  }

}

// ========================================
// DELETE SINGLE NOTIFICATION
// ========================================

export async function deleteNotification(req, res) {

  res.set('Cache-Control', 'private, no-store')

  try {

    validateId(req.params.id)

    const ownershipFilter =
      getOwnershipFilter(req)

    const notification =
      await Notification.findOneAndDelete({

        _id: req.params.id,

        ...ownershipFilter

      })

        .select('_id')

    if (!notification) {

      fail('Notification not found', 404)

    }

    const unreadCount =
      await Notification.countDocuments({

        ...ownershipFilter,

        isRead: false

      })

    return res.status(200).json({

      success: true,

      message: 'Notification deleted successfully',

      notificationId: notification._id,

      unreadCount

    })

  } catch (error) {

    return handleError(res, error)

  }

}