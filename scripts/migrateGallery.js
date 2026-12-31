
import dotenv from 'dotenv'
import mongoose from 'mongoose'

import connectDB from '../utils/mongodb.js'
import Gallery from '../models/Gallery.js'

dotenv.config()

// ==============================
// ORIGINAL GALLERY IMAGES
// ==============================

const originalImages = [
  {
    title: 'Modern Equipment',
    description: '',
    image: '/gallery1.jpg',
    altText: 'Modern gym equipment',
    displayOrder: 1,
    status: 'Published'
  },
  {
    title: 'Strength Zone',
    description: '',
    image: '/gallery2.jpg',
    altText: 'Gym strength training zone',
    displayOrder: 2,
    status: 'Published'
  },
  {
    title: 'Cardio Zone',
    description: '',
    image: '/gallery3.jpg',
    altText: 'Gym cardio training zone',
    displayOrder: 3,
    status: 'Published'
  },
  {
    title: 'Training Area',
    description: '',
    image: '/gallery4.jpg',
    altText: 'Gym training area',
    displayOrder: 4,
    status: 'Published'
  },
  {
    title: 'Workout Machines',
    description: '',
    image: '/gallery5.jpg',
    altText: 'Gym workout machines',
    displayOrder: 5,
    status: 'Published'
  },
  {
    title: 'Gym Interior',
    description: '',
    image: '/gallery6.jpg',
    altText: 'Gym interior',
    displayOrder: 6,
    status: 'Published'
  }
]

// ==============================
// MIGRATION IDENTIFIER
// ==============================

const migrationId = 'original-gallery-v1'

// ==============================
// MIGRATE GALLERY
// ==============================

async function migrateGallery() {

  let session

  try {

    console.log('Connecting to MongoDB...')

    if (!process.argv.includes('--apply') || process.argv.includes('--dry-run')) {
      await mongoose.connect(process.env.MONGO_URI, { autoCreate: false, autoIndex: false })
      const count = await Gallery.countDocuments({})
      console.log('Dry run. Existing gallery images', count, 'Seed candidates', originalImages.length)
      return
    }
    if (process.env.MIGRATION_BACKUP_CONFIRMED !== 'true') {
      throw new Error('Confirm a verified backup before applying')
    }
    await connectDB()

    await Gallery.init()

    console.log('MongoDB connected successfully')

    const migrations =
      mongoose.connection.collection('migrations')

    // Create collection before transaction

    try {

      await mongoose.connection.createCollection(
        'migrations'
      )

    } catch (error) {

      if (error.code !== 48) {

        throw error

      }

    }

    session = await mongoose.startSession()

    let migrationCompleted = false

    await session.withTransaction(async () => {

      migrationCompleted = false

      // Check Previous Migration

      const existingMigration =
        await migrations.findOne(
          { _id: migrationId },
          { session }
        )

      if (existingMigration) {

        return

      }

      // Protect Existing Gallery Data

      const existingCount =
        await Gallery.countDocuments({})
          .session(session)

      if (existingCount > 0) {

        throw new Error(
          'Gallery already contains images. Migration stopped to protect existing data.'
        )

      }

      // Register Migration

      await migrations.insertOne(
        {
          _id: migrationId,
          completedAt: new Date(),
          imageCount: originalImages.length
        },
        { session }
      )

      // Insert Original Images

      await Gallery.insertMany(
        originalImages,
        { session }
      )

      migrationCompleted = true

    })

    if (!migrationCompleted) {

      console.log(
        'Gallery migration has already been completed.'
      )

      console.log(
        'No images were added or changed.'
      )

      return

    }

    console.log('==============================')

    console.log('Gallery migration successful')

    console.log('==============================')

    console.log(
      `Total images added: ${originalImages.length}`
    )

    originalImages.forEach(item => {

      console.log(
        `${item.displayOrder}. ${item.title}`
      )

    })

    console.log('==============================')

  } catch (error) {

    console.error(
      'Gallery migration failed:',
      error.message
    )

    process.exitCode = 1

  } finally {

    if (session) {

      await session.endSession()

    }

    await mongoose.disconnect()

    console.log('MongoDB connection closed')

  }

}

migrateGallery()
