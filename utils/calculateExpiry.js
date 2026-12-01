
function calculateExpiry(currentExpiry, duration) {

  if (
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 3650
  ) {
    throw new Error('Invalid membership duration')
  }

  const now = new Date()

  const expiry = currentExpiry
    ? new Date(currentExpiry)
    : now

  if (Number.isNaN(expiry.getTime())) {
    throw new Error('Invalid expiry date')
  }

  const startDate = expiry > now
    ? expiry
    : now

  const newExpiry = new Date(startDate)

  newExpiry.setUTCDate(
    newExpiry.getUTCDate() + duration
  )

  return newExpiry

}

export default calculateExpiry
