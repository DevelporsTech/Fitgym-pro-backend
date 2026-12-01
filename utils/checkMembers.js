
import mongoose from 'mongoose'
import connectDB from './mongodb.js'
import User from '../models/User.js'

async function checkMembers() {

  try {

    await connectDB()

    console.log('Database:', mongoose.connection.name)

    const members = await User.find({
      role: 'member'
    }).select('name email role isVerified')

    console.log('Total Members:', members.length)

    console.table(members.map(member => ({
      name: member.name,
      email: member.email,
      role: member.role,
      isVerified: member.isVerified
    })))

  } catch (error) {

    console.error(error.message)

  } finally {

    await mongoose.disconnect()

  }

}

checkMembers()
