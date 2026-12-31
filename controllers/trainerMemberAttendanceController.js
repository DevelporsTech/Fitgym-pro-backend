import {

  getTrainerDailyAttendance,

  markAttendance

} from './attendanceController.js'

// ========================================
// GET DAILY ASSIGNED MEMBER ATTENDANCE
// ========================================

export {

  getTrainerDailyAttendance

}

// ========================================
// MARK TRAINER'S ASSIGNED MEMBER ATTENDANCE
// ========================================

export async function markTrainerMemberAttendance(
  req,
  res
) {

  // Verify Trainer Account

  if (

    !req.user ||

    req.user.role !== 'trainer' ||

    req.user.isActive !== true ||

    req.user.isVerified !== true ||

    req.user.mustChangePassword === true

  ) {

    return res.status(403).json({

      success: false,

      message: 'Trainer access required'

    })

  }

  // Verify Trainer Profile

  if (

    !req.trainer ||

    req.trainer.employmentStatus !== 'Active' ||

    String(req.trainer.userId) !==
      String(req.user._id)

  ) {

    return res.status(403).json({

      success: false,

      message: 'Invalid trainer profile'

    })

  }

  // Use Shared Attendance Controller

  return markAttendance(req, res)

}