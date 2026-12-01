import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import User from '../models/User.js'


// Authentication Middleware

export async function protect(req, res, next) {

  try {

    const authorization = req.headers.authorization

    if (!authorization) {

      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      })

    }

    const parts = authorization.trim().split(/\s+/)

    if (parts.length !== 2 ||
        parts[0].toLowerCase() !== 'bearer') {

      return res.status(401).json({
        success: false,
        message: 'Invalid authorization format'
      })

    }

    const token = parts[1]

    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET is required')
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET,
      {
        algorithms: ['HS256'],
        issuer: 'fitgym-pro',
        audience: 'fitgym-pro-users'
      }
    )

    if (!decoded ||
        typeof decoded !== 'object' ||
        typeof decoded.userId !== 'string' ||
        !mongoose.isValidObjectId(decoded.userId)) {

      return res.status(401).json({
        success: false,
        message: 'Invalid authentication token'
      })

    }

    const user = await User.findById(decoded.userId)
      .select('_id name email role isVerified tokenVersion')

    if (!user) {

      return res.status(401).json({
        success: false,
        message: 'User account not found'
      })

    }

    if (!user.isVerified) {

      return res.status(403).json({
        success: false,
        message: 'Account is not verified'
      })

    }

    if (!['admin', 'member'].includes(user.role)) {

      return res.status(403).json({
        success: false,
        message: 'Invalid user role'
      })

    }

    // Validate JWT Token Version

    const currentTokenVersion = user.tokenVersion ?? 0

    if (!Number.isSafeInteger(decoded.tokenVersion) ||
        decoded.tokenVersion < 0 ||
        decoded.tokenVersion !== currentTokenVersion) {

      return res.status(401).json({
        success: false,
        message: 'Session expired. Please login again'
      })

    }

    req.user = user

    next()

  } catch (error) {

    if (error.name === 'TokenExpiredError') {

      return res.status(401).json({
        success: false,
        message: 'Session expired. Please login again'
      })

    }

    if (error.name === 'JsonWebTokenError' ||
        error.name === 'NotBeforeError') {

      return res.status(401).json({
        success: false,
        message: 'Invalid authentication token'
      })

    }

    console.error('Authentication error:', error.name)

    return res.status(500).json({
      success: false,
      message: 'Authentication failed'
    })

  }

}


// Role Authorization Middleware

export function authorize(...allowedRoles) {

  return function (req, res, next) {

    if (!req.user) {

      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      })

    }

    if (!req.user.isVerified ||
        !['admin', 'member'].includes(req.user.role) ||
        !allowedRoles.includes(req.user.role)) {

      return res.status(403).json({
        success: false,
        message: 'Access denied'
      })

    }

    next()

  }

}