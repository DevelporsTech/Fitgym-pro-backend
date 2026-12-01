
import nodemailer from 'nodemailer'
import dotenv from 'dotenv'

dotenv.config()

async function sendEmail(email, subject, html) {

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    }
  })

  await transporter.sendMail({
    from: `"FitGym Pro" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: subject,
    html: html
  })

}

export default sendEmail
