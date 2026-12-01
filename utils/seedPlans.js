
import mongoose from 'mongoose'
import dotenv from 'dotenv'
import connectDB from './mongodb.js'
import Plan from '../models/Plan.js'

dotenv.config()

const plans = [
  {
    name: 'Basic',
    price: 1500,
    duration: 30,
    description: 'Essential gym membership',
    features: [
      'Gym Access',
      'Standard Equipment',
      'Locker Access'
    ],
    popular: false,
    status: 'Active'
  },
  {
    name: 'Standard',
    price: 2500,
    duration: 30,
    description: 'Complete fitness experience',
    features: [
      'All Basic Features',
      'Trainer Guidance',
      'Cardio Equipment',
      'Flexible Timings'
    ],
    popular: true,
    status: 'Active'
  },
  {
    name: 'Premium',
    price: 4000,
    duration: 30,
    description: 'Premium gym membership',
    features: [
      'All Standard Features',
      'Personal Trainer',
      'Flexible Gym Access',
      'Personalized Training Guidance'
    ],
    popular: false,
    status: 'Active'
  }
]

async function seedPlans() {
  try {

    await connectDB()

    await Plan.init()

    for (const plan of plans) {

      await Plan.updateOne(
        { name: plan.name },
        { $setOnInsert: plan },
        { upsert: true }
      )

    }

    console.log('All membership plans added successfully')

  } catch (error) {

    console.log('Error:', error.message)
    process.exitCode = 1

  } finally {

    await mongoose.disconnect()

  }
}

seedPlans()
