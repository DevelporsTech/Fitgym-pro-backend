import 'dotenv/config'
import mongoose from 'mongoose'

// ========================================
// MIGRATION CONFIGURATION
// ========================================

const isApply = process.argv.includes('--apply')

const isDryRun = !isApply

const validStatuses = [
  'Present',
  'Absent'
]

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
      'Create a verified database backup before migration'
    )

  }

}

// ========================================
// VALIDATE ATTENDANCE DATE
// ========================================

function isValidDate(date) {

  if (
    typeof date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date)
  ) {

    return false

  }

  const parsed = new Date(
    `${date}T00:00:00.000Z`
  )

  return (

    !Number.isNaN(parsed.getTime()) &&

    parsed.toISOString().slice(0, 10) === date

  )

}

// ========================================
// VALIDATE TIMESTAMP
// ========================================

function isValidTimestamp(value) {

  return (

    value instanceof Date &&

    !Number.isNaN(value.getTime())

  )

}

// ========================================
// GET PAKISTAN DATE
// ========================================

function getPakistanDate(timestamp) {

  const parts = new Intl.DateTimeFormat(
    'en-GB',
    {
      timeZone: 'Asia/Karachi',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }
  ).formatToParts(timestamp)

  const year = parts.find(
    part => part.type === 'year'
  ).value

  const month = parts.find(
    part => part.type === 'month'
  ).value

  const day = parts.find(
    part => part.type === 'day'
  ).value

  return `${year}-${month}-${day}`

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

  console.log(
    'MongoDB Connected Successfully'
  )

  console.log(
    'Database:',
    mongoose.connection.name
  )

}

// ========================================
// CHECK DUPLICATE ATTENDANCE
// ========================================

async function checkDuplicates(collection) {

  const result = await collection.aggregate([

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

  return result[0]?.total || 0

}

// ========================================
// INSPECT ATTENDANCE RECORDS
// ========================================

async function inspectAttendance(collection) {

  const members =
    mongoose.connection.db.collection('members')

  const records = collection.find({})

  const operations = []

  const blockers = []

  let totalRecords = 0

  let alreadyMigrated = 0

  let presentConversions = 0

  for await (const record of records) {

    totalRecords++

    const recordId = String(record._id)

    // ========================================
    // VALIDATE MEMBER REFERENCE
    // ========================================

    if (
      !(record.memberId instanceof mongoose.Types.ObjectId)
    ) {

      blockers.push({

        recordId,

        reason: 'Invalid member reference'

      })

      continue

    }

    const member = await members.findOne(

      {
        _id: record.memberId
      },

      {
        projection: {
          _id: 1
        }
      }

    )

    if (!member) {

      blockers.push({

        recordId,

        reason: 'Referenced member does not exist'

      })

      continue

    }

    // ========================================
    // VALIDATE ATTENDANCE DATE
    // ========================================

    if (!isValidDate(record.date)) {

      blockers.push({

        recordId,

        reason: 'Invalid attendance date'

      })

      continue

    }

    if (
      record.date > getPakistanDate(new Date())
    ) {

      blockers.push({

        recordId,

        reason: 'Attendance date is in the future'

      })

      continue

    }

    const updates = {}

    // ========================================
    // PRESERVE EXISTING VALID STATUS
    // ========================================

    if (validStatuses.includes(record.status)) {

      alreadyMigrated++

      if (
        record.status === 'Absent' &&
        record.checkIn != null
      ) {

        blockers.push({

          recordId,

          reason: 'Absent status conflicts with check-in'

        })

        continue

      }

    } else {

      // ========================================
      // DO NOT OVERWRITE UNKNOWN STATUS
      // ========================================

      if (
        record.status !== undefined &&
        record.status !== null &&
        record.status !== ''
      ) {

        blockers.push({

          recordId,

          reason: 'Unknown attendance status'

        })

        continue

      }

      // ========================================
      // REQUIRE VALID CHECK-IN
      // ========================================

      if (!isValidTimestamp(record.checkIn)) {

        blockers.push({

          recordId,

          reason: 'No valid check-in timestamp'

        })

        continue

      }

      // ========================================
      // VERIFY CHECK-IN DATE
      // ========================================

      if (
        getPakistanDate(record.checkIn) !==
        record.date
      ) {

        blockers.push({

          recordId,

          reason: 'Check-in and attendance date mismatch'

        })

        continue

      }

      // ========================================
      // VALIDATE OPTIONAL CHECK-OUT
      // ========================================

      if (record.checkOut != null) {

        if (
          !isValidTimestamp(record.checkOut) ||
          record.checkOut < record.checkIn
        ) {

          blockers.push({

            recordId,

            reason: 'Invalid check-out timestamp'

          })

          continue

        }

      }

      // ========================================
      // CONVERT LEGACY ATTENDANCE
      // ========================================

      updates.status = 'Present'

      presentConversions++

    }

    // ========================================
    // ADD AUDIT FIELDS
    // ========================================

    if (record.recordedBy === undefined) {

      updates.recordedBy = null

    }

    if (record.updatedBy === undefined) {

      updates.updatedBy = null

    }

    if (Object.keys(updates).length === 0) {

      continue

    }

    // ========================================
    // PROTECT AGAINST CONCURRENT CHANGES
    // ========================================

    const filter = {

      _id: record._id,

      memberId: record.memberId,

      date: record.date

    }

    const protectedFields = [

      'status',

      'checkIn',

      'checkOut',

      'recordedBy',

      'updatedBy',

      'updatedAt',

      '__v'

    ]

    for (const field of protectedFields) {

      filter[field] =
        record[field] === undefined

          ? { $exists: false }

          : {
              $exists: true,
              $eq: record[field]
            }

    }

    operations.push({

      updateOne: {

        filter,

        update: {

          $set: updates,

          $inc: {
            __v: 1
          }

        }

      }

    })

  }

  return {

    totalRecords,

    alreadyMigrated,

    presentConversions,

    operations,

    blockers

  }

}

// ========================================
// PRINT MIGRATION REPORT
// ========================================

function printReport(report, duplicateGroups) {

  console.log('\n====================================')

  console.log('ATTENDANCE MIGRATION REPORT')

  console.log('====================================')

  console.table({

    totalRecords:
      report.totalRecords,

    alreadyMigrated:
      report.alreadyMigrated,

    presentConversions:
      report.presentConversions,

    recordsToUpdate:
      report.operations.length,

    duplicateGroups,

    blockers:
      report.blockers.length

  })

  if (report.blockers.length > 0) {

    console.log('\nRecords requiring manual review:')

    console.table(report.blockers)

  }

}

// ========================================
// RUN MIGRATION
// ========================================

async function runMigration() {

  let session = null

  try {

    validateEnvironment()

    console.log('====================================')

    console.log('FitGym Pro Attendance Migration')

    console.log('====================================')

    console.log(

      'Migration Mode:',

      isDryRun
        ? 'DRY RUN'
        : 'APPLY'

    )

    await connectDatabase()

    const collection =
      mongoose.connection.db.collection(
        'attendances'
      )

    // ========================================
    // PREFLIGHT CHECKS
    // ========================================

    const duplicateGroups =
      await checkDuplicates(collection)

    const report =
      await inspectAttendance(collection)

    printReport(
      report,
      duplicateGroups
    )

    // ========================================
    // BLOCK UNSAFE MIGRATION
    // ========================================

    if (
      duplicateGroups > 0 ||
      report.blockers.length > 0
    ) {

      console.log(
        '\nMigration blocked. Manual review required.'
      )

      process.exitCode = 1

      return

    }

    // ========================================
    // DRY RUN MODE
    // ========================================

    if (isDryRun) {

      console.log(
        '\nDry run completed successfully.'
      )

      console.log(
        'No database records modified.'
      )

      return

    }

    // ========================================
    // NOTHING TO MIGRATE
    // ========================================

    if (report.operations.length === 0) {

      console.log(
        'No attendance updates required.'
      )

      return

    }

    // ========================================
    // START DATABASE TRANSACTION
    // ========================================

    session = await mongoose.startSession()

    let modifiedCount = 0

    await session.withTransaction(async () => {

      const result = await collection.bulkWrite(

        report.operations,

        {

          ordered: true,

          session

        }

      )

      if (
        result.matchedCount !==
        report.operations.length
      ) {

        throw new Error(
          'Attendance records changed during migration. Run dry-run again.'
        )

      }

      modifiedCount = result.modifiedCount

    })

    // ========================================
    // VERIFY MIGRATION
    // ========================================

    const remainingLegacyRecords =
      await collection.countDocuments({

        status: {

          $nin: validStatuses

        }

      })

    console.log('\n====================================')

    console.log('MIGRATION RESULT')

    console.log('====================================')

    console.log(

      'Modified records:',

      modifiedCount

    )

    console.log(

      'Remaining legacy records:',

      remainingLegacyRecords

    )

    if (remainingLegacyRecords > 0) {

      console.log(
        'Additional attendance review required.'
      )

      process.exitCode = 1

    } else {

      console.log(
        'Attendance migration completed successfully.'
      )

    }

  } catch (error) {

    console.error(

      'Migration failed:',

      error.message

    )

    process.exitCode = 1

  } finally {

    if (session) {

      await session.endSession()

    }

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