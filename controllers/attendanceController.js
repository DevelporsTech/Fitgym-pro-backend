
import mongoose from 'mongoose'
import Attendance from '../models/Attendance.js'
import Member from '../models/Member.js'
import getPakistanDate from '../utils/getPakistanDate.js'

// Check In

export async function checkIn(req, res) {

  try {

    const { memberId } = req.body

    if (
      typeof memberId !== 'string' ||
      !mongoose.isObjectIdOrHexString(memberId)
    ) {

      return res.status(400).json({
        success: false,
        message: 'Invalid member ID'
      })

    }

    const member = await Member.findById(memberId)
      .populate('plan', 'name')

    if (!member) {

      return res.status(404).json({
        success: false,
        message: 'Member not found'
      })

    }

    const now = new Date()

    if (
      member.status !== 'Active' ||
      !member.expiry ||
      member.expiry <= now
    ) {

      return res.status(403).json({
        success: false,
        message: 'Member does not have an active membership'
      })

    }

    const today = getPakistanDate(now)

    const existingAttendance = await Attendance.findOne({
      memberId,
      date: today
    })

    if (existingAttendance) {

      return res.status(409).json({
        success: false,
        message: 'Member already checked in today'
      })

    }

    const attendance = await Attendance.create({

      memberId: member._id,
      memberName: member.name,
      plan: member.plan?.name || '',
      date: today,
      checkIn: now

    })

    return res.status(201).json({
      success: true,
      message: 'Member checked in successfully',
      attendance
    })

  } catch (error) {

    if (error.code === 11000) {

      return res.status(409).json({
        success: false,
        message: 'Member already checked in today'
      })

    }

    console.error('Check In Error:', error.name)

    return res.status(500).json({
      success: false,
      message: 'Unable to check in member'
    })

  }

}


// Check Out

export async function checkOut(req, res) {

  try {

    const { id } = req.params

    if (!mongoose.isObjectIdOrHexString(id)) {

      return res.status(400).json({
        success: false,
        message: 'Invalid attendance ID'
      })

    }

    const attendance = await Attendance.findOneAndUpdate(

      {
        _id: id,
        checkOut: null
      },

      {
        $set: {
          checkOut: new Date()
        }
      },

      {
        new: true,
        runValidators: true
      }

    )

    if (!attendance) {

      return res.status(409).json({
        success: false,
        message: 'Attendance not found or already checked out'
      })

    }

    return res.status(200).json({
      success: true,
      message: 'Member checked out successfully',
      attendance
    })

  } catch (error) {

    console.error('Check Out Error:', error.name)

    return res.status(500).json({
      success: false,
      message: 'Unable to check out member'
    })

  }

}


// Get All Attendance

export async function getAttendance(req, res) {

  try {

    const {
      date,
      memberId,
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
        message: 'Invalid pagination'
      })

    }

    const filter = {}

    if (date !== undefined) {

      if (
        typeof date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date)
      ) {

        return res.status(400).json({
          success: false,
          message: 'Use YYYY-MM-DD date format'
        })

      }

      const parsedDate = new Date(`${date}T00:00:00Z`)

      if (
        Number.isNaN(parsedDate.getTime()) ||
        parsedDate.toISOString().slice(0, 10) !== date
      ) {

        return res.status(400).json({
          success: false,
          message: 'Invalid date'
        })

      }

      filter.date = date

    }

    if (memberId !== undefined) {

      if (
        typeof memberId !== 'string' ||
        !mongoose.isObjectIdOrHexString(memberId)
      ) {

        return res.status(400).json({
          success: false,
          message: 'Invalid member ID'
        })

      }

      filter.memberId = memberId

    }

    const [attendance, totalRecords] = await Promise.all([

      Attendance.find(filter)
        .sort({ checkIn: -1, _id: -1 })
        .skip((currentPage - 1) * pageLimit)
        .limit(pageLimit),

      Attendance.countDocuments(filter)

    ])

    return res.status(200).json({

      success: true,
      totalRecords,
      currentPage,
      totalPages: Math.ceil(totalRecords / pageLimit),
      attendance

    })

  } catch (error) {

    console.error('Attendance Error:', error.name)

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch attendance'
    })

  }

}


// Get Today's Attendance

export async function getTodayAttendance(req, res) {

  try {

    const today = getPakistanDate()

    const attendance = await Attendance.find({
      date: today
    }).sort({
      checkIn: -1
    })

    const checkedIn = attendance.filter(
      record => !record.checkOut
    ).length

    const checkedOut = attendance.filter(
      record => record.checkOut
    ).length

    return res.status(200).json({

      success: true,
      date: today,
      totalAttendance: attendance.length,
      checkedIn,
      checkedOut,
      attendance

    })

  } catch (error) {

    console.error('Today Attendance Error:', error.name)

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch today attendance'
    })

  }

}


// Get Logged In Member Attendance

export async function getMyAttendance(req, res) {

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

    const currentPage = Number(req.query.page ?? 1)
    const pageLimit = Number(req.query.limit ?? 20)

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
        message: 'Invalid pagination'
      })

    }

    const filter = {
      memberId: member._id
    }

    const [attendance, totalVisits] = await Promise.all([

      Attendance.find(filter)
        .sort({ checkIn: -1, _id: -1 })
        .skip((currentPage - 1) * pageLimit)
        .limit(pageLimit),

      Attendance.countDocuments(filter)

    ])

    return res.status(200).json({

      success: true,
      totalVisits,
      currentPage,
      totalPages: Math.ceil(totalVisits / pageLimit),
      attendance

    })

  } catch (error) {

    console.error('Member Attendance Error:', error.name)

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch member attendance'
    })

  }

}
