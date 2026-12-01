
import Member from '../models/Member.js'

// Get Logged In User

export async function getMe(req, res) {

  try {

    const user = req.user

    let membership = null

    if (user.role === 'member') {

      membership = await Member.findOne({
        userId: user._id
      })
        .select('name phone plan joining expiry status')
        .populate(
          'plan',
          'name price duration description features status'
        )

    }

    return res.status(200).json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isVerified: user.isVerified
      },
      membership
    })

  } catch (error) {

    console.error('Profile Error:', error.name)

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch user profile'
    })

  }

}

// Admin Access Test

export function adminAccess(req, res) {

  return res.status(200).json({
    success: true,
    message: 'Admin access granted',
    role: req.user.role
  })

}

// Member Access Test

export function memberAccess(req, res) {

  return res.status(200).json({
    success: true,
    message: 'Member access granted',
    role: req.user.role
  })

}
