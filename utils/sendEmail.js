import nodemailer from 'nodemailer'
import 'dotenv/config'

// Validate Email Configuration

if (
  !process.env.EMAIL_USER?.trim() ||
  !process.env.EMAIL_PASS?.trim()
) {

  throw new Error(
    'Email configuration is missing'
  )

}


// Create Reusable Email Transporter

const transporter = nodemailer.createTransport({

  host: 'smtp.gmail.com',

  port: 465,

  secure: true,

  auth: {

    user: process.env.EMAIL_USER.trim(),

    pass: process.env.EMAIL_PASS.trim()

  },

  connectionTimeout: 10000,

  greetingTimeout: 10000,

  socketTimeout: 15000,

  tls: {

    minVersion: 'TLSv1.2',

    rejectUnauthorized: true

  }

})


// Send Email

async function sendEmail(email, subject, html) {

  if (
    typeof email !== 'string' ||
    email.trim().length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
      email.trim()
    )
  ) {

    throw new Error('Invalid recipient email')

  }

  if (
    typeof subject !== 'string' ||
    !subject.trim() ||
    typeof html !== 'string' ||
    !html.trim()
  ) {

    throw new Error('Invalid email content')

  }

  const info = await transporter.sendMail({

    from: `"ManeForge Gym" <${process.env.EMAIL_USER.trim()}>`,

    to: email.trim(),

    subject,

    html

  })

  return info

}

export default sendEmail