
import mongoose from 'mongoose'
import Complaint from '../models/Complaint.js'
import Member from '../models/Member.js'

const categories = [
  'Equipment',
  'Cleanliness',
  'Trainer',
  'Membership',
  'Payment',
  'Staff',
  'Other'
]

const priorities = [
  'Low',
  'Medium',
  'High'
]

const statuses = [
  'Pending',
  'In Progress',
  'Resolved',
  'Rejected'
]

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Submit complaint - Member

export async function submitComplaint(req, res) {
  try {
    const {
      subject,
      description,
      category,
      priority = 'Medium'
    } = req.body || {}

    if (
      typeof subject !== 'string' ||
      subject.trim().length < 3 ||
      subject.trim().length > 100
    ) {
      return res.status(400).json({
        success: false,
        message: 'Subject must contain 3 to 100 characters'
      })
    }

    if (
      typeof description !== 'string' ||
      description.trim().length < 10 ||
      description.trim().length > 2000
    ) {
      return res.status(400).json({
        success: false,
        message: 'Description must contain 10 to 2000 characters'
      })
    }

    if (!categories.includes(category)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid complaint category'
      })
    }

    if (!priorities.includes(priority)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid complaint priority'
      })
    }

    const member = await Member.findOne({
      userId: req.user._id
    })

    if (!member) {
      return res.status(404).json({
        success: false,
        message: 'Member profile not found'
      })
    }

    const complaint = await Complaint.create({
      memberId: member._id,
      memberName: member.name,
      subject: subject.trim(),
      description: description.trim(),
      category,
      priority,
      status: 'Pending'
    })

    return res.status(201).json({
      success: true,
      message: 'Complaint submitted successfully',
      complaint
    })

  } catch (error) {
    console.error(error.name)

    return res.status(500).json({
      success: false,
      message: 'Failed to submit complaint'
    })
  }
}

// Get all complaints - Admin

export async function getComplaints(req, res) {
  try {
    const {
      search = '',
      status = '',
      priority = '',
      category = '',
      page = '1',
      limit = '20'
    } = req.query

    const currentPage = Number(page)
    const pageLimit = Number(limit)

    if (
      !Number.isSafeInteger(currentPage) ||
      currentPage < 1 ||
      currentPage > 100000 ||
      !Number.isInteger(pageLimit) ||
      pageLimit < 1 ||
      pageLimit > 100
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid pagination values'
      })
    }

    const filter = {}

    if (typeof search !== 'string' || search.length > 100) {
      return res.status(400).json({
        success: false,
        message: 'Invalid search value'
      })
    }

    if (search.trim()) {
      const regex = new RegExp(
        escapeRegex(search.trim()),
        'i'
      )

      filter.$or = [
        { memberName: regex },
        { subject: regex },
        { description: regex }
      ]
    }

    if (status !== '') {
      if (!statuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid complaint status'
        })
      }

      filter.status = status
    }

    if (priority !== '') {
      if (!priorities.includes(priority)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid complaint priority'
        })
      }

      filter.priority = priority
    }

    if (category !== '') {
      if (!categories.includes(category)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid complaint category'
        })
      }

      filter.category = category
    }

    const [complaints, totalComplaints] = await Promise.all([
      Complaint.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((currentPage - 1) * pageLimit)
        .limit(pageLimit),

      Complaint.countDocuments(filter)
    ])

    return res.status(200).json({
      success: true,
      totalComplaints,
      currentPage,
      totalPages: Math.ceil(totalComplaints / pageLimit),
      complaints
    })

  } catch (error) {
    console.error(error.name)

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch complaints'
    })
  }
}

// Get own complaints - Member

export async function getMyComplaints(req, res) {
  try {
    const member = await Member.findOne({
      userId: req.user._id
    })

    if (!member) {
      return res.status(404).json({
        success: false,
        message: 'Member profile not found'
      })
    }

    const {
      page = '1',
      limit = '20'
    } = req.query

    const currentPage = Number(page)
    const pageLimit = Number(limit)

    if (
      !Number.isSafeInteger(currentPage) ||
      currentPage < 1 ||
      currentPage > 100000 ||
      !Number.isInteger(pageLimit) ||
      pageLimit < 1 ||
      pageLimit > 100
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid pagination values'
      })
    }

    const filter = {
      memberId: member._id
    }

    const [complaints, totalComplaints] = await Promise.all([
      Complaint.find(filter)
        .select('-respondedBy')
        .sort({ createdAt: -1, _id: -1 })
        .skip((currentPage - 1) * pageLimit)
        .limit(pageLimit),

      Complaint.countDocuments(filter)
    ])

    return res.status(200).json({
      success: true,
      totalComplaints,
      currentPage,
      totalPages: Math.ceil(totalComplaints / pageLimit),
      complaints
    })

  } catch (error) {
    console.error(error.name)

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch your complaints'
    })
  }
}

// Get single complaint - Admin or Owner

export async function getComplaint(req, res) {
  try {
    const { id } = req.params

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid complaint ID'
      })
    }

    const filter = {
      _id: id
    }

    if (req.user.role === 'member') {
      const member = await Member.findOne({
        userId: req.user._id
      })

      if (!member) {
        return res.status(404).json({
          success: false,
          message: 'Member profile not found'
        })
      }

      filter.memberId = member._id
    }

    const query = Complaint.findOne(filter)

    if (req.user.role === 'member') {
      query.select('-respondedBy')
    }

    const complaint = await query

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found'
      })
    }

    return res.status(200).json({
      success: true,
      complaint
    })

  } catch (error) {
    console.error(error.name)

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch complaint'
    })
  }
}

// Update complaint - Admin

export async function updateComplaint(req, res) {
  try {
    const { id } = req.params
    const { status, response } = req.body || {}

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid complaint ID'
      })
    }

    if (!statuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid complaint status'
      })
    }

    if (
      response !== undefined &&
      (
        typeof response !== 'string' ||
        response.trim().length > 2000
      )
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid complaint response'
      })
    }

    const complaint = await Complaint.findById(id)

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found'
      })
    }

    const finalResponse = response === undefined
      ? complaint.response || ''
      : response.trim()

    if (
      ['Resolved', 'Rejected'].includes(status) &&
      !finalResponse
    ) {
      return res.status(400).json({
        success: false,
        message: 'Admin response is required'
      })
    }

    const updatedComplaint = await Complaint.findOneAndUpdate(
      {
        _id: id,
        updatedAt: complaint.updatedAt
      },
      {
        $set: {
          status,
          response: finalResponse,
          respondedBy: req.user._id,
          respondedAt: new Date()
        }
      },
      {
        new: true,
        runValidators: true
      }
    )

    if (!updatedComplaint) {
      return res.status(409).json({
        success: false,
        message: 'Complaint changed. Please refresh and try again'
      })
    }

    return res.status(200).json({
      success: true,
      message: 'Complaint updated successfully',
      complaint: updatedComplaint
    })

  } catch (error) {
    console.error(error.name)

    return res.status(500).json({
      success: false,
      message: 'Failed to update complaint'
    })
  }
}
