import mongoose from 'mongoose'

function checkMembershipEligibility(member, now = Date.now()) {

  if (!member) {
    return false
  }

  const isValidDate = value =>
    Boolean(value) &&
    Number.isFinite(new Date(value).getTime()) &&
    new Date(value).getTime() <= now

  const eligibilityVerified =
    isValidDate(member.eligibilityVerifiedAt) &&
    mongoose.isObjectIdOrHexString(
      member.eligibilityVerifiedBy
    )

  if (!eligibilityVerified) {
    return false
  }

  if (member.ageCategory === 'Adult') {

    return member.guardianApprovalStatus === 'NotRequired'

  }

  if (member.ageCategory === 'Minor') {

    return (
      member.guardianApprovalStatus === 'Approved' &&
      isValidDate(member.guardianApprovedAt) &&
      mongoose.isObjectIdOrHexString(
        member.guardianApprovedBy
      )
    )

  }

  return false

}

export default checkMembershipEligibility