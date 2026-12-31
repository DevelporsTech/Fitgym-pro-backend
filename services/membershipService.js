import checkMembershipEligibility from '../utils/checkMembershipEligibility.js'

export const membershipFields = [
  'status', 'joining', 'expiry', 'ageCategory', 'guardianApprovalStatus',
  'eligibilityVerifiedAt', 'eligibilityVerifiedBy', 'guardianApprovedAt', 'guardianApprovedBy'
].join(' ')

// A payment may be pending even after eligibility has been verified.
// Only a paid, current membership with valid evidence grants active access.
export function membershipStatusOf(member, now = Date.now()) {
  if (!member) return 'None'
  if (member.status !== 'Active') return member.status === 'Expired' ? 'Expired' : 'Pending'

  const expiry = member.expiry ? new Date(member.expiry).getTime() : NaN
  if (expiry <= now) return 'Expired'
  if (!Number.isFinite(expiry) || !member.joining ||
      !(new Date(member.joining).getTime() <= now) ||
      !checkMembershipEligibility(member, now)) {
    return 'Pending'
  }
  return 'Active'
}

// Match membershipStatusOf in the database before counting or paginating.
export function activeMemberFilter(now = new Date()) {
  return {
    status: 'Active',
    joining: { $type: 'date', $lte: now },
    expiry: { $type: 'date', $gt: now },
    eligibilityVerifiedAt: { $type: 'date', $lte: now },
    eligibilityVerifiedBy: { $type: 'objectId' },
    $or: [
      { ageCategory: 'Adult', guardianApprovalStatus: 'NotRequired' },
      {
        ageCategory: 'Minor',
        guardianApprovalStatus: 'Approved',
        guardianApprovedAt: { $type: 'date', $lte: now },
        guardianApprovedBy: { $type: 'objectId' }
      }
    ]
  }
}

export function membershipStatusFilter(status, now) {
  const expired = {
    $or: [
      { status: 'Expired' },
      { status: 'Active', expiry: { $type: 'date', $lte: now } }
    ]
  }
  if (status === 'Expired') return expired
  if (status === 'Active') return activeMemberFilter(now)
  if (status === 'Pending') return { $nor: [expired, activeMemberFilter(now)] }
  throw new TypeError('Invalid membership status')
}
