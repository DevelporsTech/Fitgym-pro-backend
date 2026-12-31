import { membershipFields, membershipStatusOf } from '../services/membershipService.js'
import mongoose from 'mongoose'
import Member from '../models/Member.js'


// Role Authorization Middleware

export function authorize(...allowedRoles) {

  return function (req, res, next) {

    if (!req.user) {

      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      })

    }

    if (
      !req.user.isVerified ||
      !['admin', 'member'].includes(req.user.role) ||
      !allowedRoles.includes(req.user.role)
    ) {

      return res.status(403).json({
        success: false,
        message: 'You do not have permission to access this resource'
      })

    }

    return next()

  }

}


// Membership Authorization Helper

function membershipAuthorization(activeOnly = false) {

  return async function (req, res, next) {

    try {

      const userId = req.user?._id

      if (
        !userId ||
        !mongoose.isObjectIdOrHexString(userId)
      ) {

        return res.status(401).json({
          success: false,
          message: 'Authentication required'
        })

      }


      // Verify Account Role

      if (
        !req.user.isVerified ||
        req.user.role !== 'member'
      ) {

        return res.status(403).json({
          success: false,
          message: 'Verified member account required'
        })

      }


      // Find Current Membership

      const member = await Member.findOne({
        userId
      }).select(
        '_id userId name email phone plan ' + membershipFields
      )


      // Fitness-Only Account

      if (!member) {

        return res.status(403).json({

          success: false,

          code: 'MEMBERSHIP_REQUIRED',

          message: 'Gym membership is required',

          membershipStatus: 'None',

          hasMembership: false,

          hasActiveMembership: false

        })

      }


      // Check Membership Expiry

      const membershipStatus = membershipStatusOf(member)
      const hasActiveMembership = membershipStatus === 'Active'


      // Require Active Membership

      if (activeOnly && !hasActiveMembership) {

        const message =
          membershipStatus === 'Pending'
            ? 'Your membership is awaiting approval'
            : membershipStatus === 'Expired'
              ? 'Your membership has expired'
              : 'Active gym membership is required'

        return res.status(403).json({

          success: false,

          code: 'ACTIVE_MEMBERSHIP_REQUIRED',

          message,

          membershipStatus,

          hasMembership: true,

          hasActiveMembership: false

        })

      }


      // Attach Membership Information

      req.member = member

      req.membership = {

        membershipStatus,

        hasMembership: true,

        hasActiveMembership

      }

      return next()

    } catch (error) {

      console.error(
        'Membership Authorization Error:',
        error.name
      )

      return res.status(500).json({
        success: false,
        message: 'Unable to verify gym membership'
      })

    }

  }

}


// Require Existing Membership

export const requireMembership =
  membershipAuthorization(false)


// Require Active Membership

export const requireActiveMembership =
  membershipAuthorization(true)