import { membershipStatusOf } from '../services/membershipService.js'
import Member from '../models/Member.js'

import Trainer from '../models/Trainer.js'

import User from '../models/User.js'

import checkMembershipEligibility
  from '../utils/checkMembershipEligibility.js'

// ========================================
// CONFIGURATION
// ========================================

const allowedRoles = [

  'admin',

  'trainer',

  'member'

]

// ========================================
// GET LOGGED-IN USER PROFILE
// ========================================

export async function getMe(req, res) {

  res.set(
    'Cache-Control',
    'private, no-store'
  )

  try {

    const user = req.user

    // ========================================
    // AUTHENTICATION PROTECTION
    // ========================================

    if (!user) {

      return res.status(401).json({

        success: false,

        message: 'Authentication required'

      })

    }

    // ========================================
    // ACCOUNT PROTECTION
    // ========================================

    if (

      user.isVerified !== true ||

      user.isActive !== true ||

      !allowedRoles.includes(user.role)

    ) {

      return res.status(403).json({

        success: false,

        message: 'Account access denied'

      })

    }

    // ========================================
    // PASSWORD CHANGE PROTECTION
    // ========================================

    if (user.mustChangePassword === true) {

      return res.status(403).json({

        success: false,

        message: 'Password change required',

        mustChangePassword: true

      })

    }

    // ========================================
    // DEFAULT MEMBERSHIP INFORMATION
    // ========================================

    let membership = null

    let membershipStatus = null

    let hasMembership = false

    let hasActiveMembership = false

    let showMembershipPrompt = false

    // ========================================
    // DEFAULT ELIGIBILITY INFORMATION
    // ========================================

    let membershipEligible = false

    let canSubmitPayment = false

    let declaredAgeCategory = 'Unknown'

    let ageCategory = 'Unknown'

    let guardianApprovalStatus = null

    let eligibilityStatus = 'NotApplicable'

    let guardianApprovalRequired = false

    let requiresAdultVerification = false

    // ========================================
    // DEFAULT TRAINER INFORMATION
    // ========================================

    let trainerId = null

    let trainerProfile = null

    let assignedTrainer = null

    let hasAssignedTrainer = false

    let trainerAssignedAt = null

    // ========================================
    // MEMBERSHIP PROMPT INFORMATION
    // ========================================

    const membershipPromptSeen =
      Boolean(user.membershipPromptSeen)

    // ========================================
    // GET MEMBER INFORMATION
    // ========================================

    if (user.role === 'member') {

      const member = await Member.findOne({

        userId: user._id

      })

        .select(
          'name phone plan joining expiry status declaredAgeCategory ageDeclaredAt ageCategory guardianApprovalStatus eligibilityVerifiedAt eligibilityVerifiedBy guardianApprovedAt guardianApprovedBy assignedTrainer trainerAssignedAt application'
        )

        .populate(

          'plan',

          'name price duration description features status'

        )

      // Check Existing Membership

      hasMembership = Boolean(member)

      // ========================================
      // FITNESS-ONLY USER
      // ========================================

      if (!member) {

        membershipStatus = 'None'

        eligibilityStatus = 'NotApplicable'

        showMembershipPrompt =
          !membershipPromptSeen

      } else {

        // ========================================
        // MEMBERSHIP DATES
        // ========================================

        const now = Date.now()

        declaredAgeCategory =

          member.declaredAgeCategory ||
          'Unknown'

        ageCategory =

          member.ageCategory ||
          'Unknown'

        guardianApprovalStatus =

          member.guardianApprovalStatus ||
          'NotReviewed'

        // Use Verified Age When Available

        const effectiveAgeCategory =

          ageCategory !== 'Unknown'

            ? ageCategory

            : declaredAgeCategory

        // ========================================
        // MEMBERSHIP ELIGIBILITY
        // ========================================

        membershipEligible = Boolean(

          checkMembershipEligibility(member)

        )

        // ========================================
        // ACTIVE MEMBERSHIP VERIFICATION
        // ========================================

        membershipStatus = membershipStatusOf(member, now)
        hasActiveMembership = membershipStatus === 'Active'

        guardianApprovalRequired =

          effectiveAgeCategory === 'Minor' &&

          !membershipEligible

        // ========================================
        // ADULT VERIFICATION REQUIREMENT
        // ========================================

        requiresAdultVerification =

          effectiveAgeCategory === 'Adult' &&

          !membershipEligible

        // ========================================
        // DETERMINE ELIGIBILITY STATUS
        // ========================================

        if (membershipEligible) {

          eligibilityStatus = 'Eligible'

        } else if (

          effectiveAgeCategory === 'Minor' &&

          guardianApprovalStatus === 'Rejected'

        ) {

          eligibilityStatus = 'GuardianRejected'

        } else if (

          effectiveAgeCategory === 'Minor' &&

          guardianApprovalStatus === 'Pending'

        ) {

          eligibilityStatus = 'GuardianPending'

        } else if (

          effectiveAgeCategory === 'Minor'

        ) {

          eligibilityStatus =
            'GuardianApprovalRequired'

        } else {

          eligibilityStatus = 'ReviewRequired'

        }

        // ========================================
        // AUTHORIZED PAYMENT ACCESS
        // ========================================

        canSubmitPayment =

          user.isVerified === true &&

          user.isActive === true &&

          hasMembership &&

          (!member.application || member.application.activatedAt ||
            (!['NeedsInfo', 'Rejected'].includes(member.application.decision) &&
             !['Paid', 'Pending'].includes(member.application.paymentStatus))) &&

          membershipEligible &&

          ageCategory === 'Adult' &&

          guardianApprovalStatus === 'NotRequired'

        // ========================================
        // MEMBERSHIP PROMPT
        // ========================================

        showMembershipPrompt = false

        // ========================================
        // GET MEMBER'S ASSIGNED TRAINER
        // ========================================

        if (

          hasActiveMembership &&

          member.assignedTrainer

        ) {

          const trainer = await Trainer.findOne({

            _id: member.assignedTrainer,

            employmentStatus: 'Active'

          })

            .select(
              'userId name specialization experience image availability status bio qualifications'
            )

            .lean()

          if (trainer?.userId) {

            // Verify Linked Trainer Account

            const trainerAccount =
              await User.exists({

                _id: trainer.userId,

                role: 'trainer',

                isActive: true,

                isVerified: true,

                mustChangePassword: false

              })

            if (trainerAccount) {

              hasAssignedTrainer = true

              trainerAssignedAt =

                member.trainerAssignedAt ||
                null

              // Only Return Safe Trainer Information

              assignedTrainer = {

                _id: trainer._id,

                name: trainer.name,

                specialization:
                  trainer.specialization,

                experience:
                  trainer.experience,

                image:
                  trainer.image || '',

                availability:
                  trainer.availability,

                status:
                  trainer.status,

                bio:
                  trainer.bio || '',

                qualifications:
                  trainer.qualifications || []

              }

            }

          }

        }

        // ========================================
        // PREPARE MEMBERSHIP RESPONSE
        // ========================================

        membership = {
          application: member.application || null,
          ageVerified: Boolean(member.eligibilityVerifiedBy && member.eligibilityVerifiedAt &&
            new Date(member.eligibilityVerifiedAt).getTime() <= Date.now()),
          _id: member._id,

          name: member.name,

          phone: member.phone,

          plan: member.plan,

          joining: member.joining,

          expiry: member.expiry,

          status: member.status,

          membershipStatus,

          hasActiveMembership,

          // Declared Age Information

          declaredAgeCategory,

          ageDeclaredAt:
            member.ageDeclaredAt || null,

          // Verified Age Information

          ageCategory,

          // Guardian Approval Information

          guardianApprovalStatus,

          guardianApprovalRequired,

          requiresAdultVerification,

          // Eligibility Information

          eligibilityStatus,

          membershipEligible,

          canSubmitPayment,

          // Assigned Trainer Information

          hasAssignedTrainer,

          assignedTrainer,

          trainerAssignedAt

        }

      }

    }

    // ========================================
    // GET TRAINER INFORMATION
    // ========================================

    if (user.role === 'trainer') {

      // Verify Authenticated Trainer Session

      if (

        !req.trainer?._id ||

        String(req.trainer.userId) !==
          String(user._id)

      ) {

        return res.status(403).json({

          success: false,

          message: 'Invalid trainer session'

        })

      }

      // Get Linked Trainer Profile

      const trainer = await Trainer.findOne({

        _id: req.trainer._id,

        userId: user._id,

        employmentStatus: 'Active'

      })

        .select(
          'name email phone specialization experience image availability status bio qualifications joiningDate employmentStatus createdAt updatedAt'
        )

        .lean()

      // ========================================
      // TRAINER ACCOUNT PROTECTION
      // ========================================

      if (!trainer) {

        return res.status(403).json({

          success: false,

          message:
            'Trainer profile is unavailable or inactive'

        })

      }

      trainerId = trainer._id

      // ========================================
      // PREPARE TRAINER PROFILE
      // ========================================

      trainerProfile = {

        _id: trainer._id,

        name: trainer.name,

        email: user.email,

        phone: trainer.phone || '',

        specialization:
          trainer.specialization,

        experience:
          trainer.experience,

        image:
          trainer.image || '',

        availability:
          trainer.availability,

        status:
          trainer.status,

        bio:
          trainer.bio || '',

        qualifications:
          trainer.qualifications || [],

        joiningDate:
          trainer.joiningDate || null,

        employmentStatus:
          trainer.employmentStatus,

        createdAt:
          trainer.createdAt,

        updatedAt:
          trainer.updatedAt

      }

    }

    // ========================================
    // ACCOUNT TYPE
    // ========================================

    const isFitnessOnly =

      user.role === 'member' &&

      !hasMembership

    const isAdmin =
      user.role === 'admin'

    const isTrainer =
      user.role === 'trainer'

    const isMember =
      user.role === 'member'

    // ========================================
    // PREPARE RESPONSE
    // ========================================

    return res.status(200).json({

      success: true,

      user: {

        id: user._id,

        name: user.name,

        email: user.email,

        role: user.role,

        // Account Information

        isVerified: user.isVerified,

        isActive: user.isActive,

        mustChangePassword:
          Boolean(user.mustChangePassword),

        // Account Role Information

        isAdmin,

        isTrainer,

        isMember,

        // Membership Information

        membershipPromptSeen,

        membershipStatus,

        hasMembership,

        hasActiveMembership,

        isFitnessOnly,

        showMembershipPrompt,

        // Age Information

        declaredAgeCategory,

        ageCategory,

        // Guardian Approval Information

        guardianApprovalStatus,

        guardianApprovalRequired,

        requiresAdultVerification,

        // Eligibility Information

        eligibilityStatus,

        membershipEligible,

        canSubmitPayment,

        // Trainer Account Information

        trainerId,

        trainerProfile,

        // Member's Assigned Trainer

        hasAssignedTrainer,

        assignedTrainer,

        trainerAssignedAt

      },

      membership,

      trainerProfile,

      assignedTrainer

    })

  } catch (error) {

    console.error(

      'Profile Error:',

      error.name

    )

    return res.status(500).json({

      success: false,

      message: 'Unable to fetch user profile'

    })

  }

}

// ========================================
// ADMIN ACCESS TEST
// ========================================

export function adminAccess(req, res) {

  res.set(
    'Cache-Control',
    'private, no-store'
  )

  if (

    req.user?.role !== 'admin' ||

    req.user?.isActive !== true ||

    req.user?.isVerified !== true ||

    req.user?.mustChangePassword === true

  ) {

    return res.status(403).json({

      success: false,

      message: 'Admin access required'

    })

  }

  return res.status(200).json({

    success: true,

    message: 'Admin access granted',

    role: req.user.role

  })

}

// ========================================
// MEMBER ACCESS TEST
// ========================================

export function memberAccess(req, res) {

  res.set(
    'Cache-Control',
    'private, no-store'
  )

  if (

    req.user?.role !== 'member' ||

    req.user?.isActive !== true ||

    req.user?.isVerified !== true ||

    req.user?.mustChangePassword === true

  ) {

    return res.status(403).json({

      success: false,

      message: 'Member access required'

    })

  }

  return res.status(200).json({

    success: true,

    message: 'Member access granted',

    role: req.user.role

  })

}