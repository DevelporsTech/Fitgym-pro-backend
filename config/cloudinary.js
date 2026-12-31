import 'dotenv/config'
import { v2 as cloudinary } from 'cloudinary'

// ========================================
// CLOUDINARY ENVIRONMENT VARIABLES
// ========================================

const cloudName =
  process.env.CLOUDINARY_CLOUD_NAME?.trim()

const apiKey =
  process.env.CLOUDINARY_API_KEY?.trim()

const apiSecret =
  process.env.CLOUDINARY_API_SECRET?.trim()

// ========================================
// VALIDATE CONFIGURATION
// ========================================

const requiredVariables = {

  CLOUDINARY_CLOUD_NAME: cloudName,

  CLOUDINARY_API_KEY: apiKey,

  CLOUDINARY_API_SECRET: apiSecret

}

const missingVariables = Object.entries(
  requiredVariables
)
  .filter(([, value]) => !value)
  .map(([key]) => key)

if (missingVariables.length > 0) {

  throw new Error(

    `Missing Cloudinary configuration: ${missingVariables.join(', ')}`

  )

}

// ========================================
// CONFIGURE CLOUDINARY
// ========================================

cloudinary.config({

  cloud_name: cloudName,

  api_key: apiKey,

  api_secret: apiSecret,

  secure: true

})

// ========================================
// EXPORT CLOUDINARY INSTANCE
// ========================================

export default cloudinary