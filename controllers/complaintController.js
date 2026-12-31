import mongoose from 'mongoose'

import Complaint from '../models/Complaint.js'
import Member from '../models/Member.js'

// ========================================
// COMPLAINT CONFIGURATION
// ========================================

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

// ========================================
// ESCAPE REGULAR EXPRESSION
// ========================================

function escapeRegex(value) {

  return value.replace(
    /[.*+?^${}()|[\]\\]/g,
    '\\$&'
  )

}

// ========================================
// SUBMIT COMPLAINT - MEMBER
// ========================================

export async function submitComplaint(req, res) {

  try {

    res.set('Cache-Control', 'private, no-store')

    const {
      subject,
      description,
      category,
      priority = 'Medium'
    } = req.body || {}

    // Validate Subject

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

    // Validate Description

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

    // Validate Category

    if (!categories.includes(category)) {

      return res.status(400).json({
        success: false,
        message: 'Invalid complaint category'
      })

    }

    // Validate Priority

    if (!priorities.includes(priority)) {

      return res.status(400).json({
        success: false,
        message: 'Invalid complaint priority'
      })

    }

    // Find Member Profile

    const member = await Member.findOne({
      userId: req.user._id
    })

    if (!member) {

      return res.status(404).json({
        success: false,
        message: 'Member profile not found'
      })

    }

    // Create Complaint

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

    // Handle Mongoose Validation Errors

    if (error.name === 'ValidationError') {

      return res.status(400).json({
        success: false,
        message: 'Invalid complaint data'
      })

    }

    console.error(
      'Submit Complaint Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Failed to submit complaint'
    })

  }

}


// ========================================
// GET ALL COMPLAINTS - ADMIN
// ========================================

export async function getComplaints(req, res) {

  try {

    res.set('Cache-Control', 'private, no-store')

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

    // Validate Pagination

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

    // Validate Search

    if (
      typeof search !== 'string' ||
      search.length > 100
    ) {

      return res.status(400).json({
        success: false,
        message: 'Invalid search value'
      })

    }

    // Search Complaints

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

    // Filter By Status

    if (status !== '') {

      if (!statuses.includes(status)) {

        return res.status(400).json({
          success: false,
          message: 'Invalid complaint status'
        })

      }

      filter.status = status

    }

    // Filter By Priority

    if (priority !== '') {

      if (!priorities.includes(priority)) {

        return res.status(400).json({
          success: false,
          message: 'Invalid complaint priority'
        })

      }

      filter.priority = priority

    }

    // Filter By Category

    if (category !== '') {

      if (!categories.includes(category)) {

        return res.status(400).json({
          success: false,
          message: 'Invalid complaint category'
        })

      }

      filter.category = category

    }

    // Fetch Complaints And Total Count

    const [complaints, totalComplaints] =
      await Promise.all([

        Complaint.find(filter)

          .sort({
            createdAt: -1,
            _id: -1
          })

          .skip(
            (currentPage - 1) * pageLimit
          )

          .limit(pageLimit),

        Complaint.countDocuments(filter)

      ])

    return res.status(200).json({

      success: true,

      totalComplaints,

      currentPage,

      totalPages: Math.ceil(
        totalComplaints / pageLimit
      ),

      complaints

    })

  } catch (error) {

    console.error(
      'Get Complaints Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch complaints'
    })

  }

}


// ========================================
// GET OWN COMPLAINTS - MEMBER
// ========================================

export async function getMyComplaints(req, res) {

  try {

    res.set('Cache-Control', 'private, no-store')

    // Find Logged-In Member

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

    // Validate Pagination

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

    // Restrict Complaints To Logged-In Member

    const filter = {

      memberId: member._id

    }

    const [complaints, totalComplaints] =
      await Promise.all([

        Complaint.find(filter)

          .select('-respondedBy')

          .sort({
            createdAt: -1,
            _id: -1
          })

          .skip(
            (currentPage - 1) * pageLimit
          )

          .limit(pageLimit),

        Complaint.countDocuments(filter)

      ])

    return res.status(200).json({

      success: true,

      totalComplaints,

      currentPage,

      totalPages: Math.ceil(
        totalComplaints / pageLimit
      ),

      complaints

    })

  } catch (error) {

    console.error(
      'Get My Complaints Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch your complaints'
    })

  }

}


// ========================================
// GET SINGLE COMPLAINT - ADMIN OR OWNER
// ========================================

export async function getComplaint(req, res) {

  try {

    res.set('Cache-Control', 'private, no-store')

    const { id } = req.params

    // Validate Complaint ID

    if (!mongoose.isObjectIdOrHexString(id)) {

      return res.status(400).json({
        success: false,
        message: 'Invalid complaint ID'
      })

    }

    const filter = {

      _id: id

    }

    // Verify Member Ownership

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

    // Find Complaint

    const query = Complaint.findOne(filter)

    // Hide Administrator ID From Members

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

    console.error(
      'Get Complaint Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch complaint'
    })

  }

}


// ========================================
// UPDATE COMPLAINT - ADMIN
// ========================================

export async function updateComplaint(req, res) {

  try {

    res.set('Cache-Control', 'private, no-store')

    const { id } = req.params

    const {

      status,

      response

    } = req.body || {}

    // Validate Complaint ID

    if (!mongoose.isObjectIdOrHexString(id)) {

      return res.status(400).json({
        success: false,
        message: 'Invalid complaint ID'
      })

    }

    // Validate Status

    if (!statuses.includes(status)) {

      return res.status(400).json({
        success: false,
        message: 'Invalid complaint status'
      })

    }

    // Validate Administrator Response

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

    // Find Existing Complaint

    const complaint = await Complaint.findById(id)

    if (!complaint) {

      return res.status(404).json({
        success: false,
        message: 'Complaint not found'
      })

    }

    // Preserve Existing Response If Not Provided

    const finalResponse = response === undefined

      ? complaint.response || ''

      : response.trim()

    // Require Response For Resolved Or Rejected Complaints

    if (
      ['Resolved', 'Rejected'].includes(status) &&
      !finalResponse
    ) {

      return res.status(400).json({
        success: false,
        message: 'Admin response is required'
      })

    }

    // Update Complaint With Concurrent Update Protection

    const updatedComplaint =
      await Complaint.findOneAndUpdate(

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

          returnDocument: 'after',

          runValidators: true

        }

      )

    // Handle Concurrent Update Conflict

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

    // Handle Mongoose Validation Errors

    if (error.name === 'ValidationError') {

      return res.status(400).json({
        success: false,
        message: 'Invalid complaint data'
      })

    }

    console.error(
      'Update Complaint Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Failed to update complaint'
    })

  }

}