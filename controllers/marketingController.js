import Marketing from '../models/Marketing.js'
import { safeHttps, validOrigin, validShareImage, validText } from '../utils/publicSeo.js'
import { readOnce, sendPublic, imageSources } from '../utils/publicDelivery.js'

const fields = ['businessName', 'seoTitle', 'seoDescription', 'socialShareImage', 'websiteUrl',
  'publicContactEmail', 'publicPhone', 'whatsappNumber', 'socialMediaLinks']
const projection = fields.join(' ') + ' updatedAt -_id'
const filter = { _id: 'software' }


function normalize(key, value) {
  if (!fields.includes(key)) throw new TypeError()
  if (key === 'socialMediaLinks') {
    if (!Array.isArray(value) || value.length > 10 ||
        !value.every(link => typeof link === 'string' && safeHttps(link))) throw new TypeError()
    return [...new Set(value)]
  }
  if (!validText(value)) throw new TypeError()
  value = value.trim()
  if (key === 'websiteUrl' && !validOrigin(value)) throw new TypeError()
  if (key === 'socialShareImage' && !validShareImage(value)) throw new TypeError()
  return value
}

export async function getMarketing(req, res) {
  const record = await readOnce('marketing', () => Marketing.findOne(filter).select(projection).lean().exec())
  const settings = new Marketing().toObject()
  delete settings._id
  for (const field of fields) {
    if (record?.[field] == null) continue
    try { settings[field] = normalize(field, record[field]) } catch { /* Ignore invalid legacy values. */ }
  }
  if (record?.updatedAt instanceof Date) settings.updatedAt = record.updatedAt
  settings.socialShareImageSources = imageSources(settings.socialShareImage)
  return sendPublic(req, res, { settings })
}

export async function updateMarketing(req, res) {
  let changes
  try {
    const entries = Object.entries(req.body)
    if (!entries.length) throw new TypeError()
    changes = Object.fromEntries(entries.map(([key, value]) => [key, normalize(key, value)]))
  } catch {
    return res.status(400).json({ success: false, message: 'Invalid marketing fields or URLs' })
  }
  try {
    const settings = await Marketing.findOneAndUpdate(filter, { $set: changes }, {
      upsert: true, runValidators: true, returnDocument: 'after'
    }).select(projection).lean()
    return res.json({ success: true, settings })
  } catch (error) {
    if (error.name !== 'ValidationError') throw error
    return res.status(400).json({ success: false, message: 'Invalid marketing settings' })
  }
}
