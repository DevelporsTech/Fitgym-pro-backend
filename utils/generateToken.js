import jwt from 'jsonwebtoken'

function generateToken(userId, tokenVersion = 0) {

  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is required')
  }

  if (!Number.isSafeInteger(tokenVersion) ||
      tokenVersion < 0) {
    throw new Error('Invalid token version')
  }

  return jwt.sign(

    {
      userId: userId.toString(),
      tokenVersion
    },

    process.env.JWT_SECRET,

    {
      expiresIn: process.env.JWT_EXPIRES_IN || '1d',
      algorithm: 'HS256',
      issuer: 'fitgym-pro',
      audience: 'fitgym-pro-users'
    }

  )

}

export default generateToken