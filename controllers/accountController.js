import mongoose from 'mongoose'
import User from '../models/User.js'
import Member from '../models/Member.js'

export async function logout(req, res) {
  const { matchedCount } = await User.updateOne(
    { _id: req.user._id, tokenVersion: req.user.tokenVersion },
    { $inc: { tokenVersion: 1 } }
  )
  if (!matchedCount) {
    return res.status(401).json({ success: false, message: 'Session expired' })
  }
  return res.json({ success: true, message: 'Signed out on all devices' })
}

export async function updateMemberProfile(req, res) {
  const body = req.body ?? {}
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  if (Object.keys(body).length !== 1 || name.length < 2 || name.length > 100 ||
      /[<>\p{Cc}]/u.test(name)) {
    return res.status(400).json({ success: false, message: 'Provide only a valid name (2–100 characters)' })
  }
  const user = await mongoose.connection.transaction(async session => {
    const updated = await User.findOneAndUpdate(
      { _id: req.user._id, role: 'member', isActive: true, tokenVersion: req.user.tokenVersion },
      { $set: { name } },
      { session, returnDocument: 'after', runValidators: true }
    ).select('name email role')
    if (updated) {
      await Member.updateOne({ userId: updated._id }, { $set: { name }, $inc: { __v: 1 } },
        { session, runValidators: true })
    }
    return updated
  })
  if (!user) return res.status(409).json({ success: false, message: 'Account changed' })
  return res.json({ success: true, user })
}

export async function setMemberAccountStatus(req, res) {
  const { isActive } = req.body ?? {}
  if (typeof isActive !== 'boolean' || !mongoose.isObjectIdOrHexString(req.params.userId)) {
    return res.status(400).json({ success: false, message: 'Provide a user ID and boolean isActive' })
  }
  const user = await User.findOneAndUpdate(
    { _id: req.params.userId, role: 'member', isActive: !isActive },
    {
      $set: {
        isActive,
        disabledAt: isActive ? null : new Date(),
        disabledBy: isActive ? null : req.user._id
      },
      $inc: { tokenVersion: 1 }
    },
    { returnDocument: 'after', runValidators: true }
  ).select('name email role isActive')
  if (!user) {
    return res.status(409).json({ success: false, message: 'Member account missing or already in requested state' })
  }
  return res.json({ success: true, user })
}
