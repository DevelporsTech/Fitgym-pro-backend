
import mongoose from 'mongoose'

import Member from '../models/Member.js'
import User from '../models/User.js'
import Plan from '../models/Plan.js'
import Payment from '../models/Payment.js'
import Attendance from '../models/Attendance.js'
import Complaint from '../models/Complaint.js'

// Escape Search Characters

function escapeRegex(value) {

  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

}

// Get All Members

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

    // Search Members

    if (typeof search !== 'string' || search.length > 100) {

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

      if (!['Active', 'Expired', 'Pending'].includes(status)) {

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

    // Pagination

    const skip = (pageNumber - 1) * limitNumber

    const [members, totalMembers] = await Promise.all([

      Member.find(filter)
        .populate('plan', 'name price duration status')
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limitNumber),

      Member.countDocuments(filter)

    ])

    return res.status(200).json({
      success: true,
      totalMembers,
      currentPage: pageNumber,
      totalPages: Math.ceil(totalMembers / limitNumber),
      members
    })

  } catch (error) {

    console.error('Get Members Error:', error.name)

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch members'
    })

  }

}

// Get Single Member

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
      .populate('plan', 'name price duration features status')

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

    console.error('Get Member Error:', error.name)

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch member'
    })

  }

}

// Add New Member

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
        value => typeof value !== 'string' || !value.trim()
      )
    ) {

      return res.status(400).json({
        success: false,
        message: 'All fields are required'
      })

    }

    const normalizedName = name.trim()

    const normalizedEmail = email.trim().toLowerCase()

    const normalizedPhone = phone.replace(/[\s-]/g, '')

    if (
      normalizedName.length < 3 ||
      normalizedName.length > 100
    ) {

      return res.status(400).json({
        success: false,
        message: 'Name must contain 3 to 100 characters'
      })

    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {

      return res.status(400).json({
        success: false,
        message: 'Invalid email address'
      })

    }

    if (!/^\+?\d{7,15}$/.test(normalizedPhone)) {

      return res.status(400).json({
        success: false,
        message: 'Invalid phone number'
      })

    }

    if (!mongoose.isObjectIdOrHexString(plan)) {

      return res.status(400).json({
        success: false,
        message: 'Invalid plan ID'
      })

    }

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

    console.error('Add Member Error:', error.name)

    return res.status(500).json({
      success: false,
      message: 'Unable to add member'
    })

  }

}

// Update Member

export async function updateMember(req, res) {

  try {

    const { id } = req.params

    const { name, phone } = req.body || {}

    if (!mongoose.isObjectIdOrHexString(id)) {

      return res.status(400).json({
        success: false,
        message: 'Invalid member ID'
      })

    }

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
        !/^\+?\d{7,15}$/.test(phone.replace(/[\s-]/g, ''))
      ) {

        return res.status(400).json({
          success: false,
          message: 'Invalid phone number'
        })

      }

      updates.phone = phone.replace(/[\s-]/g, '')

    }

    if (Object.keys(updates).length === 0) {

      return res.status(400).json({
        success: false,
        message: 'Provide a valid name or phone number'
      })

    }

    const member = await mongoose.connection.transaction(
      async (session) => {

        const updatedMember = await Member.findByIdAndUpdate(
          id,
          { $set: updates },
          {
            new: true,
            runValidators: true,
            session
          }
        )

        if (!updatedMember) {

          return null

        }

        // Synchronize Linked User Name

        if (updatedMember.userId && updates.name) {

          await User.updateOne(
            { _id: updatedMember.userId },
            { $set: { name: updates.name } },
            { session }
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

    console.error('Update Member Error:', error.name)

    return res.status(500).json({
      success: false,
      message: 'Unable to update member'
    })

  }

}

// Delete Member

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

    // Protect Registered Accounts

    if (member.userId || member.status !== 'Pending') {

      return res.status(409).json({
        success: false,
        message: 'Registered or non-pending members cannot be deleted'
      })

    }

    // Protect Member History

    const [payment, attendance, complaint] = await Promise.all([

      Payment.exists({ memberId: id }),

      Attendance.exists({ memberId: id }),

      Complaint.exists({ memberId: id })

    ])

    if (payment || attendance || complaint) {

      return res.status(409).json({
        success: false,
        message: 'Member has existing records and cannot be deleted'
      })

    }

    const deletedMember = await Member.findOneAndDelete({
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

    console.error('Delete Member Error:', error.name)

    return res.status(500).json({
      success: false,
      message: 'Unable to delete member'
    })

  }

}
