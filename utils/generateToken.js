import jwt from 'jsonwebtoken'

// ========================================
// GENERATE AUTHENTICATION TOKEN
// ========================================

function generateToken(userId, tokenVersion = 0) {

  const jwtSecret = process.env.JWT_SECRET

  if (!jwtSecret?.trim()) {

    throw new Error('JWT_SECRET is required')

  }

  if (!userId) {

    throw new Error('User ID is required')

  }

  if (
    !Number.isSafeInteger(tokenVersion) ||
    tokenVersion < 0
  ) {

    throw new Error('Invalid token version')

  }

  // Token expiration

  const expiration =
    process.env.JWT_EXPIRES_IN?.trim() || '1d'

  // Numeric configuration values represent seconds

  const expiresIn = /^\d+$/.test(expiration)
    ? Number(expiration)
    : expiration

  // Generate JWT

  const token = jwt.sign(

    {
      userId: userId.toString(),
      tokenVersion
    },

    jwtSecret,

    {
      expiresIn,
      algorithm: 'HS256',
      issuer: 'fitgym-pro',
      audience: 'fitgym-pro-users'
    }

  )

  // Development debugging

  if (process.env.NODE_ENV === 'development') {

    const payload = jwt.decode(token)

    console.log('===== TOKEN GENERATED =====')

    console.log('Token Version:', tokenVersion)

    console.log(
      'Expires At:',
      new Date(payload.exp * 1000).toISOString()
    )

    console.log('===========================')

  }

  return token

}

export default generateToken