import { readOnce, sendPublic, imageSources } from './publicDelivery.js'

export function withSources(item) {
  const sources = imageSources(item.image)
  return sources ? { ...item, imageSources: sources } : item
}

// Only public list/detail queries with the publication and review checks applied.
// Avoid sharing a Mongoose query instance or caching projections for other roles.
export function publicRead(req, load) {
  if (req.originalUrl.length > 2048 || req.user || 'authorization' in req.headers || 'cookie' in req.headers) {
    return load()
  }
  return readOnce('fitness:' + req.originalUrl, load)
}

export async function publicFitnessPage(req, res, query, page, limit, field, totalField) {
  const { rows, total } = await publicRead(req, async () => {
    const offset = (page - 1) * limit
    const rows = await query.skip(offset).limit(limit).lean().exec()
    const total = rows.length < limit && (rows.length || page === 1)
      ? offset + rows.length
      : await query.model.countDocuments(query.getFilter()).exec()
    return { rows, total }
  })
  return sendPublic(req, res, {
    [field]: rows.map(withSources), [totalField]: total,
    currentPage: page, totalPages: Math.ceil(total / limit)
  })
}
