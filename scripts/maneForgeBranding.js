import 'dotenv/config'
import mongoose from 'mongoose'
import Settings from '../models/Settings.js'
import { pathToFileURL } from 'node:url'

// Never select by name alone. Only propose changes for the confirmed legacy values.
export function brandingPatch(record) {
  const oldName = record.gymName === 'FitGym Pro'
  if (!oldName && !/^maneforge gym$/i.test(record.gymName)) return {}
  const updates = {}
  if (oldName) updates.gymName = 'ManeForge Gym'
  if (!record.appearance && record.primaryColor?.toLowerCase() === '#f97316') updates.primaryColor = '#C6FF00'
  if (record.splashBackgroundColor?.toLowerCase() === '#090b0e') updates.splashBackgroundColor = '#0A0B08'
  if (record.splashLoadingColor?.toLowerCase() === '#f97316') updates.splashLoadingColor = '#C6FF00'
  if (record.chatbotPrimaryColor?.toLowerCase() === '#f97316') updates.chatbotPrimaryColor = '#C6FF00'
  const oldHero = {
    heroHeading: 'UNLEASH YOUR', heroHighlight: 'INNER LION.',
    heroDescription: 'Modern equipment. Expert coaching.',
    tagline: 'Train Like a Beast. Rise Like a King'
  }
  if (!oldName && Object.keys(oldHero).every(key => record[key] === oldHero[key])) {
    Object.assign(updates, {
      heroHeading: 'BUILD STRENGTH.', heroHighlight: 'STAY FIT.',
      heroDescription: 'Modern equipment. Expert trainers. Flexible plans.',
      tagline: 'Build Strength. Stay Fit.'
    })
  }
  return updates
}

class ReviewError extends Error {}
async function main() {
  const id = process.env.MANEFORGE_SETTINGS_ID
  if (!mongoose.isObjectIdOrHexString(id)) throw new ReviewError('Set MANEFORGE_SETTINGS_ID to the verified gym settings document ID.')
  const apply = process.argv.includes('--apply')
  if (apply && process.env.MIGRATION_BACKUP_CONFIRMED !== 'true') throw new ReviewError('Confirm the target and backup before applying changes.')
  await mongoose.connect(process.env.MONGO_URI, { autoCreate: false, autoIndex: false })
  const filter = { _id: new mongoose.Types.ObjectId(id), key: 'gym-settings' }
  const record = await Settings.findOne(filter)
    .select('gymName primaryColor appearance chatbotPrimaryColor splashBackgroundColor splashLoadingColor heroHeading heroHighlight heroDescription tagline').lean()
  if (!record) throw new ReviewError('No matching gym settings document.')
  const changes = brandingPatch(record)
  console.log(apply ? 'Requested changes' : 'Dry run', changes)
  if (!apply || !Object.keys(changes).length) return
  const expected = { ...filter, gymName: record.gymName, appearance: record.appearance ?? null }
  for (const key of Object.keys(changes)) expected[key] = record[key]
  const result = await Settings.updateOne(expected, { $set: changes }, { runValidators: true })
  if (result.matchedCount !== 1) throw new ReviewError('Record changed since review. Run the preview again.')
  console.log('Updated one gym settings record.')
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error instanceof ReviewError ? error.message : 'Unable to update branding.')
    process.exitCode = 1
  }).finally(() => mongoose.disconnect())
}
