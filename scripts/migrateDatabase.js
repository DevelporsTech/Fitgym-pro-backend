import 'dotenv/config'
import mongoose from 'mongoose'

// ========================================
// MIGRATION CONFIGURATION
// ========================================

const isApply = process.argv.includes('--apply')

const isDryRun = !isApply

const migrationName = 'FitGym Pro Version 2'

const migrationResults = []

// ========================================
// VALIDATE ENVIRONMENT
// ========================================

function validateEnvironment() {

  if (!process.env.MONGO_URI?.trim()) {

    throw new Error(
      'MONGO_URI is missing from .env'
    )

  }

  if (
    isApply &&
    process.env.MIGRATION_BACKUP_CONFIRMED !== 'true'
  ) {

    throw new Error(
      'Create a database backup before applying migration'
    )

  }

}

// ========================================
// CONNECT DATABASE
// ========================================

async function connectDatabase() {

  await mongoose.connect(
    process.env.MONGO_URI,
    {
      autoIndex: false,
      autoCreate: false,
      serverSelectionTimeoutMS: 15000
    }
  )

  console.log('MongoDB Connected Successfully')

  console.log(
    'Database:',
    mongoose.connection.name
  )

}

// ========================================
// GET DATABASE COLLECTION
// ========================================

function getCollection(name) {

  return mongoose.connection.db.collection(name)

}

// ========================================
// REUSABLE MIGRATION FUNCTION
// ========================================

async function migrateField(
  collectionName,
  field,
  value
) {

  const collection =
    getCollection(collectionName)

  const filter = {

    [field]: {
      $exists: false
    }

  }

  const matched =
    await collection.countDocuments(filter)

  let modified = 0

  if (isApply && matched > 0) {

    const result = await collection.updateMany(

      filter,

      {
        $set: {
          [field]: value
        }
      }

    )

    modified = result.modifiedCount

  }

  migrationResults.push({

    collection: collectionName,

    field,

    matched,

    modified

  })

  console.log(

    `${collectionName}.${field}: ${matched} records`

  )

}

// ========================================
// MIGRATE USER RECORDS
// ========================================

async function migrateUsers() {

  console.log('\n--- MIGRATING USERS ---')

  await migrateField(
    'users',
    'isActive',
    true
  )

  await migrateField(
    'users',
    'disabledAt',
    null
  )

  await migrateField(
    'users',
    'disabledBy',
    null
  )

  await migrateField(
    'users',
    'mustChangePassword',
    false
  )

  await migrateField(
    'users',
    'passwordChangedAt',
    null
  )

  await migrateField(
    'users',
    'createdBy',
    null
  )

  await migrateField(
    'users',
    'lastLoginAt',
    null
  )

  await migrateField(
    'users',
    'membershipPromptSeen',
    false
  )

  await migrateField(
    'users',
    'tokenVersion',
    0
  )

}

// ========================================
// MIGRATE TRAINER RECORDS
// ========================================

async function migrateTrainers() {

  console.log('\n--- MIGRATING TRAINERS ---')

  await migrateField(
    'trainers',
    'employmentStatus',
    'Active'
  )

  await migrateField(
    'trainers',
    'bio',
    ''
  )

  await migrateField(
    'trainers',
    'qualifications',
    []
  )

  await migrateField(
    'trainers',
    'joiningDate',
    null
  )

  await migrateField(
    'trainers',
    'createdBy',
    null
  )

  await migrateField(
    'trainers',
    'updatedBy',
    null
  )

}

// ========================================
// MIGRATE MEMBER RECORDS
// ========================================

async function migrateMembers() {

  console.log('\n--- MIGRATING MEMBERS ---')

  await migrateField(
    'members',
    'assignedTrainer',
    null
  )

  await migrateField(
    'members',
    'trainerAssignedAt',
    null
  )

  await migrateField(
    'members',
    'trainerAssignedBy',
    null
  )

  await migrateField(
    'members',
    'declaredAgeCategory',
    'Unknown'
  )

  await migrateField(
    'members',
    'ageDeclaredAt',
    null
  )

  await migrateField(
    'members',
    'ageCategory',
    'Unknown'
  )

  await migrateField(
    'members',
    'guardianApprovalStatus',
    'NotReviewed'
  )

  await migrateField(
    'members',
    'eligibilityVerifiedAt',
    null
  )

  await migrateField(
    'members',
    'eligibilityVerifiedBy',
    null
  )

  await migrateField(
    'members',
    'guardianApprovedAt',
    null
  )

  await migrateField(
    'members',
    'guardianApprovedBy',
    null
  )

}

// ========================================
// MIGRATE RESOURCE APPROVAL SYSTEM
// ========================================

async function migrateResource(collectionName) {

  console.log(
    `\n--- MIGRATING ${collectionName.toUpperCase()} ---`
  )

  const collection =
    getCollection(collectionName)

  // ========================================
  // FIND LEGACY UNREVIEWED RESOURCES
  // ========================================

  const legacyFilter = {

    approvalStatus: {
      $exists: false
    }

  }

  const legacyCount =
    await collection.countDocuments(
      legacyFilter
    )

  let modified = 0

  // ========================================
  // RESET LEGACY PUBLICATION STATUS
  // ========================================

  if (isApply && legacyCount > 0) {

    const result =
      await collection.updateMany(

        legacyFilter,

        {

          $set: {

            status: 'Draft',

            approvalStatus: 'Draft',

            submittedAt: null,

            reviewedBy: null,

            reviewedAt: null,

            reviewNotes: '',

            ageSuitability: 'NotReviewed',

            publishedAt: null,

            publishedBy: null

          }

        }

      )

    modified = result.modifiedCount

  }

  migrationResults.push({

    collection: collectionName,

    field: 'Legacy approval migration',

    matched: legacyCount,

    modified

  })

  console.log(

    `${legacyCount} legacy resources require review`

  )

  // ========================================
  // ADD OWNERSHIP FIELDS
  // ========================================

  await migrateField(
    collectionName,
    'createdByRole',
    null
  )

  await migrateField(
    collectionName,
    'trainerId',
    null
  )

  await migrateField(
    collectionName,
    'updatedBy',
    null
  )

  await migrateField(
    collectionName,
    'submittedAt',
    null
  )

  await migrateField(
    collectionName,
    'reviewedBy',
    null
  )

  await migrateField(
    collectionName,
    'reviewedAt',
    null
  )

  await migrateField(
    collectionName,
    'reviewNotes',
    ''
  )

  await migrateField(
    collectionName,
    'ageSuitability',
    'NotReviewed'
  )

  await migrateField(
    collectionName,
    'publishedAt',
    null
  )

  await migrateField(
    collectionName,
    'publishedBy',
    null
  )

}

// ========================================
// INSPECT EXISTING ATTENDANCE RECORDS
// ========================================

async function inspectAttendance() {

  console.log('\n--- CHECKING ATTENDANCE ---')

  const collection =
    getCollection('attendances')

  const totalRecords =
    await collection.countDocuments()

  const legacyRecords =
    await collection.countDocuments({

      $or: [

        {
          date: {
            $exists: false
          }
        },

        {
          date: {
            $not: /^\d{4}-\d{2}-\d{2}$/
          }
        },

        {
          memberId: {
            $not: {
              $type: 'objectId'
            }
          }
        },

        {
          status: {
            $nin: [
              'Present',
              'Absent'
            ]
          }
        }

      ]

    })

  // ========================================
  // CHECK DUPLICATE MEMBER / DATE RECORDS
  // ========================================

  const duplicateRecords =
    await collection.aggregate([

      {

        $group: {

          _id: {

            memberId: '$memberId',

            date: '$date'

          },

          count: {
            $sum: 1
          }

        }

      },

      {

        $match: {

          count: {
            $gt: 1
          }

        }

      },

      {
        $count: 'total'
      }

    ]).toArray()

  const duplicateGroups =
    duplicateRecords[0]?.total || 0

  console.log(
    'Total attendance records:',
    totalRecords
  )

  console.log(
    'Legacy attendance records:',
    legacyRecords
  )

  console.log(
    'Duplicate attendance groups:',
    duplicateGroups
  )

  return {

    totalRecords,

    legacyRecords,

    duplicateGroups

  }

}

// ========================================
// INSPECT EXISTING USER ACCOUNTS
// ========================================

async function inspectUsers() {

  console.log('\n--- CHECKING USER ACCOUNTS ---')

  const collection =
    getCollection('users')

  const invalidRoles =
    await collection.countDocuments({

      role: {

        $nin: [

          'admin',

          'trainer',

          'member'

        ]

      }

    })

  const invalidAccountStatus =
    await collection.countDocuments({

      isActive: {

        $exists: true,

        $not: {
          $type: 'bool'
        }

      }

    })

  console.log(
    'Invalid user roles:',
    invalidRoles
  )

  console.log(
    'Invalid account status:',
    invalidAccountStatus
  )

  return {

    invalidRoles,

    invalidAccountStatus

  }

}

// ========================================
// MIGRATION SUMMARY
// ========================================

function printSummary() {

  console.log('\n====================================')

  console.log('MIGRATION SUMMARY')

  console.log('====================================')

  console.table(migrationResults)

  const totalMatched =
    migrationResults.reduce(

      (total, result) =>

        total + result.matched,

      0

    )

  const totalModified =
    migrationResults.reduce(

      (total, result) =>

        total + result.modified,

      0

    )

  console.log(
    'Total matched operations:',
    totalMatched
  )

  console.log(
    'Total modified operations:',
    totalModified
  )

  if (isDryRun) {

    console.log(
      'Dry run completed. No database records modified.'
    )

  } else {

    console.log(
      'Field migration completed successfully.'
    )

  }

}

// ========================================
// RUN DATABASE MIGRATION
// ========================================

async function runMigration() {

  try {

    validateEnvironment()

    console.log('====================================')

    console.log(migrationName)

    console.log('====================================')

    console.log(

      'Migration Mode:',

      isDryRun
        ? 'DRY RUN'
        : 'APPLY'

    )

    await connectDatabase()

    // ========================================
    // PREFLIGHT DATABASE CHECKS
    // ========================================

    const attendanceReport =
      await inspectAttendance()

    const userReport =
      await inspectUsers()

    const blockers = []

    if (attendanceReport.legacyRecords > 0) {

      blockers.push(
        'Legacy attendance records require conversion'
      )

    }

    if (attendanceReport.duplicateGroups > 0) {

      blockers.push(
        'Duplicate attendance records require review'
      )

    }

    if (userReport.invalidRoles > 0) {

      blockers.push(
        'Invalid user roles require review'
      )

    }

    if (userReport.invalidAccountStatus > 0) {

      blockers.push(
        'Invalid account status requires review'
      )

    }

    if (blockers.length > 0) {

      console.log('\n--- MIGRATION BLOCKERS ---')

      blockers.forEach(blocker => {

        console.log(`WARNING: ${blocker}`)

      })

      if (isApply) {

        throw new Error(
          'Resolve migration blockers before applying changes'
        )

      }

    }

    // ========================================
    // MIGRATE EXISTING RECORDS
    // ========================================

    await migrateUsers()

    await migrateTrainers()

    await migrateMembers()

    await migrateResource('exercises')

    await migrateResource('workouts')

    await migrateResource('dietplans')

    // ========================================
    // PRINT MIGRATION SUMMARY
    // ========================================

    printSummary()

    if (blockers.length > 0) {

      console.log(
        '\nAdditional migration work is required.'
      )

    }

  } catch (error) {

    console.error(

      'Migration failed:',

      error.message

    )

    process.exitCode = 1

  } finally {

    await mongoose.disconnect()

    console.log(
      '\nMongoDB Connection Closed'
    )

  }

}

// ========================================
// START MIGRATION
// ========================================

runMigration()