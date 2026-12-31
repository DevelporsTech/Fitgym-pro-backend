import 'dotenv/config'
import mongoose from 'mongoose'
import { readdirSync } from 'node:fs'

const create = process.argv.includes('--create')
if (create && process.env.MIGRATION_BACKUP_CONFIRMED !== 'true') {
  throw new Error('Confirm a verified backup before creating indexes')
}
mongoose.set('autoIndex', false)
mongoose.set('autoCreate', false)
try {
  for (const file of readdirSync(new URL('../models/', import.meta.url))) {
    if (file.endsWith('.js')) await import('../models/' + file)
  }
  await mongoose.connect(process.env.MONGO_URI)
  for (const model of Object.values(mongoose.models)) {
    const { toCreate, toDrop } = await model.diffIndexes()
    console.log(model.modelName, { missing: toCreate, reviewOnly: toDrop })
    // Never drop or replace an existing index.
    if (create && toCreate.length) await model.createIndexes()
  }
} catch (error) {
  console.error('Index check failed', error.name, error.code)
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
}
