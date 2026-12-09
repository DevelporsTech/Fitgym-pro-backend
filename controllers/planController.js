
import mongoose from 'mongoose'

import Plan from '../models/Plan.js'
import Member from '../models/Member.js'
import Payment from '../models/Payment.js'

// Validate Plan Data

function validatePlan(data) {

  if (
    typeof data.name !== 'string' ||
    data.name.trim().length < 2 ||
    data.name.trim().length > 100
  ) {
    return 'Invalid plan name'
  }

  if (
    typeof data.price !== 'number' ||
    !Number.isFinite(data.price) ||
    data.price <= 0
  ) {
    return 'Price must be greater than zero'
  }

  if (
    !Number.isInteger(data.duration) ||
    data.duration < 1 ||
    data.duration > 3650
  ) {
    return 'Invalid plan duration'
  }

  if (
    typeof data.description !== 'string' ||
    data.description.length > 1000
  ) {
    return 'Invalid description'
  }

  if (
    !Array.isArray(data.features) ||
    data.features.length > 30 ||
    data.features.some(
      feature =>
        typeof feature !== 'string' ||
        !feature.trim() ||
        feature.length > 200
    )
  ) {
    return 'Invalid plan features'
  }

  if (typeof data.popular !== 'boolean') {
    return 'Popular must be true or false'
  }

  if (!['Active', 'Inactive'].includes(data.status)) {
    return 'Invalid plan status'
  }

  if (data.popular && data.status === 'Inactive') {
    return 'An inactive plan cannot be popular'
  }

  return null

}

// Normalize Plan Data

function normalizePlan(data) {

  return {
    ...data,
    name: data.name.trim(),
    description: data.description.trim(),
    features: data.features.map(
      feature => feature.trim()
    )
  }

}

// Get Public Plans

export async function getPublicPlans(req, res) {

  try {

    const plans = await Plan.find({
      status: 'Active'
    })
      .sort({ price: 1 })
      .lean()
      .exec()

    return res.status(200).json({
      success: true,
      plans
    })

  } catch (error) {

    console.error(
      'Public Plans Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch plans'
    })

  }

}

// Get All Plans For Admin

export async function getPlans(req, res) {

  try {

    const plans = await Plan.find()
      .sort({ price: 1 })
      .lean()
      .exec()

    return res.status(200).json({
      success: true,
      totalPlans: plans.length,
      plans
    })

  } catch (error) {

    console.error(
      'Get Plans Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch plans'
    })

  }

}

// Get Single Plan

export async function getPlan(req, res) {

  try {

    const { id } = req.params

    if (!mongoose.isObjectIdOrHexString(id)) {

      return res.status(400).json({
        success: false,
        message: 'Invalid plan ID'
      })

    }

    const plan = await Plan.findById(id)
      .lean()
      .exec()

    if (!plan) {

      return res.status(404).json({
        success: false,
        message: 'Plan not found'
      })

    }

    return res.status(200).json({
      success: true,
      plan
    })

  } catch (error) {

    console.error(
      'Get Plan Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch plan'
    })

  }

}

// Create Membership Plan

export async function addPlan(req, res) {

  try {

    const {
      name,
      price,
      duration,
      description = '',
      features = [],
      popular = false,
      status = 'Active'
    } = req.body || {}

    const data = {
      name,
      price,
      duration,
      description,
      features,
      popular,
      status
    }

    const validationError = validatePlan(data)

    if (validationError) {

      return res.status(400).json({
        success: false,
        message: validationError
      })

    }

    const normalizedData = normalizePlan(data)

    const plan = await mongoose.connection.transaction(
      async (session) => {

        if (normalizedData.popular) {

          await Plan.updateMany(
            { popular: true },
            { $set: { popular: false } },
            { session }
          )

        }

        const [newPlan] = await Plan.create(
          [normalizedData],
          { session }
        )

        return newPlan

      }
    )

    return res.status(201).json({
      success: true,
      message: 'Plan created successfully',
      plan
    })

  } catch (error) {

    if (error.code === 11000) {

      return res.status(409).json({
        success: false,
        message: 'Plan name or popular plan conflict'
      })

    }

    console.error(
      'Add Plan Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Unable to create plan'
    })

  }

}

// Update Membership Plan

export async function updatePlan(req, res) {

  try {

    const { id } = req.params

    if (!mongoose.isObjectIdOrHexString(id)) {

      return res.status(400).json({
        success: false,
        message: 'Invalid plan ID'
      })

    }

    const allowedFields = [
      'name',
      'price',
      'duration',
      'description',
      'features',
      'popular',
      'status'
    ]

    const updates = {}

    for (const field of allowedFields) {

      if (req.body?.[field] !== undefined) {

        updates[field] = req.body[field]

      }

    }

    if (Object.keys(updates).length === 0) {

      return res.status(400).json({
        success: false,
        message: 'No valid fields provided'
      })

    }

    const plan = await mongoose.connection.transaction(
      async (session) => {

        const existingPlan = await Plan.findById(id)
          .session(session)

        if (!existingPlan) {

          const error = new Error('Plan not found')

          error.status = 404

          throw error

        }

        const data = {
          name: existingPlan.name,
          price: existingPlan.price,
          duration: existingPlan.duration,
          description: existingPlan.description,
          features: existingPlan.features,
          popular: existingPlan.popular,
          status: existingPlan.status,
          ...updates
        }

        if (data.status === 'Inactive') {

          data.popular = false

        }

        const validationError = validatePlan(data)

        if (validationError) {

          const error = new Error(validationError)

          error.status = 400

          throw error

        }

        const normalizedData = normalizePlan(data)

        // Protect Existing Membership Records

        if (normalizedData.name !== existingPlan.name) {

          const assignedMember = await Member.exists({
            plan: id
          }).session(session)

          if (assignedMember) {

            const error = new Error(
              'Cannot rename a plan with existing records'
            )

            error.status = 409

            throw error

          }

          const payment = await Payment.exists({
            planId: id
          }).session(session)

          if (payment) {

            const error = new Error(
              'Cannot rename a plan with existing records'
            )

            error.status = 409

            throw error

          }

        }

        // Maintain Only One Popular Plan

        if (
          normalizedData.popular &&
          !existingPlan.popular
        ) {

          await Plan.updateMany(
            {
              _id: { $ne: id },
              popular: true
            },
            { $set: { popular: false } },
            { session }
          )

        }

        existingPlan.set(normalizedData)

        if (existingPlan.isModified()) {

          await existingPlan.save({ session })

        }

        return existingPlan

      }
    )

    return res.status(200).json({
      success: true,
      message: 'Plan updated successfully',
      plan
    })

  } catch (error) {

    if (error.code === 11000) {

      return res.status(409).json({
        success: false,
        message: 'Plan name or popular plan conflict'
      })

    }

    if ([400, 404, 409].includes(error.status)) {

      return res.status(error.status).json({
        success: false,
        message: error.message
      })

    }

    console.error(
      'Update Plan Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Unable to update plan'
    })

  }

}

// Delete Membership Plan

export async function deletePlan(req, res) {

  try {

    const { id } = req.params

    if (!mongoose.isObjectIdOrHexString(id)) {

      return res.status(400).json({
        success: false,
        message: 'Invalid plan ID'
      })

    }

    const plan = await Plan.findById(id)
      .select('_id status')
      .lean()
      .exec()

    if (!plan) {

      return res.status(404).json({
        success: false,
        message: 'Plan not found'
      })

    }

    if (plan.status === 'Active') {

      return res.status(409).json({
        success: false,
        message: 'Deactivate the plan before deleting it'
      })

    }

    const [assignedMember, payment] = await Promise.all([

      Member.exists({ plan: id }),

      Payment.exists({ planId: id })

    ])

    if (assignedMember || payment) {

      return res.status(409).json({
        success: false,
        message: 'Plan has existing records and cannot be deleted'
      })

    }

    const deletedPlan = await Plan.findOneAndDelete({
      _id: id,
      status: 'Inactive'
    })

    if (!deletedPlan) {

      return res.status(409).json({
        success: false,
        message: 'Plan has changed'
      })

    }

    return res.status(200).json({
      success: true,
      message: 'Plan deleted successfully'
    })

  } catch (error) {

    console.error(
      'Delete Plan Error:',
      error.name
    )

    return res.status(500).json({
      success: false,
      message: 'Unable to delete plan'
    })

  }

}
