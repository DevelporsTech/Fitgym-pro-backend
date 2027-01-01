import { Router } from 'express'
import { timingSafeEqual } from 'node:crypto'
import { protect, authorize } from '../middleware/authMiddleware.js'
import { listRequests, pendingCount, reviewRequest, handle } from '../controllers/membershipRequestController.js'
import { runReminders } from '../services/membershipReminders.js'

const router = Router()
router.get('/reminders', handle(async req => {
  const secret = process.env.CRON_SECRET
  const expected = Buffer.from('Bearer ' + (secret ?? ''))
  const supplied = Buffer.from(req.get('authorization') ?? '')
  if (!secret?.trim() || expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    throw Object.assign(new Error('Unauthorized scheduler'), { status: supplied.length ? 403 : 401 })
  }
  return runReminders()
}))
router.use(protect, authorize('admin'))
router.get('/', listRequests)
router.get('/count', pendingCount)
router.get('/:id', listRequests)
router.patch('/:id', reviewRequest)
export default router
