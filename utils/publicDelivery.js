let pending = new Map()

export function invalidateReads() { pending = new Map() }

// Share concurrent reads only. Sequential revalidations always see current data.
export function readOnce(key, load) {
  if (!pending.has(key)) {
    if (pending.size >= 128) return Promise.resolve().then(load)
    const current = pending
    const request = Promise.resolve().then(load).finally(() => current.delete(key))
    pending.set(key, request)
  }
  return pending.get(key)
}

export function sendPublic(req, res, body) {
  res.vary('Authorization').vary('Cookie')
  if (!('authorization' in req.headers || 'cookie' in req.headers) && !req.user) {
    res.set('Cache-Control', 'public, no-cache, must-revalidate')
  }
  return res.json({ success: true, ...body })
}

export function imageSources(image) {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME?.trim()
  const prefix = `https://res.cloudinary.com/${cloud}/image/upload/`
  if (!cloud || typeof image !== 'string' || !image.startsWith(prefix)) return
  const path = image.slice(prefix.length)
  if (!/^v\d+\/[\w/-]+\.(jpg|jpeg|png|webp|avif)$/i.test(path)) return
  return [320, 640, 960, 1440].map(width => ({
    width, url: `${prefix}f_auto,q_auto:good,c_limit,w_${width}/${path}`
  }))
}

export async function publicList(req, res, field, query, countField) {
  const { page = '1', limit = '20' } = req.query
  const paged = req.query.page !== undefined || req.query.limit !== undefined
  if (![page, limit].every(v => typeof v === 'string' && /^[1-9]\d{0,4}$/.test(v))
      || +limit > 100 || (+page - 1) * limit > 10000) {
    return res.status(400).json({ success: false, message: 'Invalid pagination' })
  }
  if (paged) query.skip((page - 1) * limit).limit(+limit + 1)
  const rows = await readOnce(paged ? `${field}/${page}/${limit}` : field, () => query.lean().exec())
  const items = (paged ? rows.slice(0, +limit) : rows).map(row =>
    row.image ? { ...row, imageSources: imageSources(row.image) } : row)
  const body = { [field]: items }
  if (countField) body[countField] = items.length
  if (paged) body.pagination = { page: +page, limit: +limit, hasMore: rows.length > limit }
  return sendPublic(req, res, body)
}
