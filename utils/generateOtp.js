
import crypto from 'node:crypto'

export function generateOtp() {

  return crypto.randomInt(100000, 1000000).toString()

}

export function hashOtp(email, otp) {

  if (!process.env.OTP_SECRET) {
    throw new Error('OTP_SECRET is missing')
  }

  return crypto
    .createHmac('sha256', process.env.OTP_SECRET)
    .update(`${email}:${otp}`)
    .digest('hex')

}
