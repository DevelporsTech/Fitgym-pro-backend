import express from 'express'

// ========================================
// NOTIFICATION CONTROLLERS
// ========================================

import {

  getNotifications,

  getUnreadCount,

  getNotification,

  markNotificationAsRead,

  markAllNotificationsAsRead,

  deleteNotification

} from '../controllers/notificationController.js'

// ========================================
// AUTHENTICATION AND AUTHORIZATION
// ========================================

import {

  protect,

  authorize

} from '../middleware/authMiddleware.js'

// ========================================
// CREATE ROUTER
// ========================================

const router = express.Router()

// ========================================
// PROTECT ALL NOTIFICATION ROUTES
// ========================================

router.use(protect)

// ========================================
// ALLOW ALL AUTHENTICATED ROLES
// ========================================

router.use(
  authorize('admin', 'trainer', 'member')
)

// ========================================
// GET MY NOTIFICATIONS
// ========================================

// GET /api/notifications

router.get(

  '/',

  getNotifications

)

// ========================================
// GET UNREAD NOTIFICATION COUNT
// ========================================

// GET /api/notifications/unread-count

router.get(

  '/unread-count',

  getUnreadCount

)

// ========================================
// MARK ALL NOTIFICATIONS AS READ
// ========================================

// PATCH /api/notifications/read-all

router.patch(

  '/read-all',

  markAllNotificationsAsRead

)

// ========================================
// MARK SINGLE NOTIFICATION AS READ
// ========================================

// PATCH /api/notifications/:id/read

router.patch(

  '/:id/read',

  markNotificationAsRead

)

// ========================================
// DELETE SINGLE NOTIFICATION
// ========================================

// DELETE /api/notifications/:id

router.delete(

  '/:id',

  deleteNotification

)

// ========================================
// GET SINGLE NOTIFICATION
// ========================================

// GET /api/notifications/:id

router.get(

  '/:id',

  getNotification

)

// ========================================
// EXPORT ROUTER
// ========================================

export default router