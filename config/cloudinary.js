
import 'dotenv/config'
import { v2 as cloudinary } from 'cloudinary'

// Required Cloudinary Environment Variables

const requiredVariables = [
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET'
]

// Validate Configuration

const missingVariables = requiredVariables.filter(
  variable => !process.env[variable]?.trim()
)

if (missingVariables.length > 0) {

  throw new Error(
    `Missing Cloudinary configuration: ${missingVariables.join(', ')}`
  )

}

// Configure Cloudinary

cloudinary.config({

  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,

  api_key: process.env.CLOUDINARY_API_KEY,

  api_secret: process.env.CLOUDINARY_API_SECRET,

  secure: true

})

export default cloudinary
