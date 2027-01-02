import { brandDefaults } from './appearance.js'
import nodemailer from 'nodemailer'
import Settings from '../models/Settings.js'

function escapeHtml(value) {

  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char])

}

async function sendPasswordResetEmail(email, otp) {

  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    throw new Error('Email configuration is missing')
  }

  if (typeof otp !== 'string' || !/^\d{6}$/.test(otp)) {
    throw new Error('Invalid OTP')
  }

  const settings = await Settings.findOne({
    key: 'gym-settings'
  }).lean()

  const gymName = String(
    settings?.gymName || 'ManeForge Gym'
  ).replace(/[\r\n]/g, ' ')

  const safeGymName = escapeHtml(gymName)

  const primaryColor =
    /^#[a-fA-F0-9]{6}$/.test(settings?.primaryColor || '')
      ? brandDefaults(settings).primaryColor
      : '#C6FF00'

  const transporter = nodemailer.createTransport({

    service: 'gmail',

    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    },

    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000

  })

  const mailOptions = {

    from: {
      name: gymName,
      address: process.env.EMAIL_USER
    },

    to: email,

    subject: `${gymName} - Password Reset OTP`,

    text: `
${gymName}

Password Reset Request

Your verification code is: ${otp}

This code expires in 5 minutes.

Do not share this code with anyone.

If you did not request a password reset,
you can safely ignore this email.
    `,

    html: `
<!DOCTYPE html>
<html lang="en">

<head>
  <meta charset="UTF-8">
  <meta name="viewport"
    content="width=device-width, initial-scale=1.0">
</head>

<body style="
  margin:0;
  padding:24px 12px;
  background-color:#0A0B08;
  font-family:Arial,sans-serif;
">

  <div style="
    max-width:520px;
    margin:0 auto;
    background-color:#111827;
    border:1px solid #263244;
    border-radius:16px;
    overflow:hidden;
  ">

    <div style="
      background-color:#080a0d;
      padding:30px 20px;
      text-align:center;
      border-bottom:3px solid ${primaryColor};
    ">

      <h1 style="
        color:${primaryColor};
        font-size:28px;
        margin:0;
      ">
        ${safeGymName}
      </h1>

      <p style="
        color:#9ca3af;
        font-size:13px;
        margin:10px 0 0;
      ">
        ACCOUNT SECURITY
      </p>

    </div>

    <div style="padding:32px 24px;">

      <h2 style="
        color:#ffffff;
        text-align:center;
        margin:0 0 20px;
      ">
        Reset Your Password
      </h2>

      <p style="
        color:#d1d5db;
        font-size:15px;
        line-height:1.7;
      ">
        We received a request to reset your account
        password. Use the verification code below
        to continue.
      </p>

      <div style="
        background-color:#0A0B08;
        border:1px solid ${primaryColor};
        border-radius:12px;
        padding:24px 10px;
        text-align:center;
        margin:28px 0;
      ">

        <p style="
          color:#9ca3af;
          font-size:12px;
          letter-spacing:2px;
          margin:0 0 12px;
        ">
          VERIFICATION CODE
        </p>

        <div style="
          color:${primaryColor};
          font-size:36px;
          font-weight:bold;
          letter-spacing:8px;
        ">
          ${otp}
        </div>

      </div>

      <p style="
        color:#d1d5db;
        font-size:14px;
        text-align:center;
      ">
        This code expires in
        <strong style="color:${primaryColor};">
          5 minutes
        </strong>.
      </p>

      <div style="
        background-color:#1f2937;
        border-radius:8px;
        padding:16px;
        margin-top:24px;
      ">

        <p style="
          color:#fbbf24;
          font-size:14px;
          font-weight:bold;
          margin:0 0 8px;
        ">
          Security Notice
        </p>

        <p style="
          color:#d1d5db;
          font-size:13px;
          line-height:1.6;
          margin:0;
        ">
          Never share your verification code.
          If you did not request a password reset,
          you can safely ignore this email.
        </p>

      </div>

    </div>

    <div style="
      background-color:#080a0d;
      padding:20px;
      text-align:center;
      border-top:1px solid #263244;
    ">

      <p style="
        color:#9ca3af;
        font-size:12px;
        margin:0;
      ">
        &copy; ${new Date().getFullYear()}
        ${safeGymName}. All rights reserved.
      </p>

      <p style="
        color:#6b7280;
        font-size:11px;
        margin:10px 0 0;
      ">
        This is an automated security email.
        Please do not reply.
      </p>

    </div>

  </div>

</body>
</html>
    `

  }

  await transporter.sendMail(mailOptions)

}

export default sendPasswordResetEmail