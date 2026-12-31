import { isIP } from 'node:net'

// These names are accepted on writes and read from the existing gym fields.
export const contactAliases = {
  businessName: 'gymName', publicContactEmail: 'email', publicPhone: 'phone'
}

const socialHosts = {
  facebook: ['facebook.com', 'fb.com'],
  instagram: ['instagram.com'],
  youtube: ['youtube.com', 'youtu.be'],
  linkedin: ['linkedin.com'],
  tiktok: ['tiktok.com'],
  x: ['x.com', 'twitter.com'],
  twitter: ['twitter.com', 'x.com'],
  threads: ['threads.net', 'threads.com'],
  pinterest: ['pinterest.com']
}

export function safeHttps(value) {
  if (typeof value !== 'string' || value.length > 2048 || !/^https:\/\/[^/]/i.test(value) ||
      /[\s\\<>"\p{Cc}]|%(?:0[ad]|00)/iu.test(value)) return false
  const url = URL.parse(value)
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port ||
      value.split('/')[2].includes('@')) return false
  const host = url.hostname
  return !isIP(host) && host.includes('.') && !/\.(?:local|localhost|internal|lan|home)$/i.test(host) &&
    host.split('.').every(part => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part))
}

export function validOrigin(value) {
  if (value === '') return true
  if (!safeHttps(value)) return false
  const url = new URL(value)
  return url.href === url.origin + '/' && !value.replace(/^https:\/\//i, '').replace(/\/$/, '').includes('/')
}

export function validShareImage(value) {
  return value === '' || (safeHttps(value) && !/[?#]/.test(value))
}

export function validText(value) {
  return typeof value === 'string' && !/[<>\p{Cc}]/u.test(value)
}

export function validSocialLinks(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  return Object.entries(value).every(([key, link]) => {
    if (!Object.hasOwn(socialHosts, key) || !safeHttps(link)) return false
    const host = new URL(link).hostname.replace(/^www\./, '')
    return socialHosts[key].includes(host)
  })
}

export function validateSeo(data) {
  for (const key of ['seoTitle', 'seoDescription', 'gymName', 'email', 'phone']) {
    if (Object.hasOwn(data, key) && !validText(data[key])) return key + ' must be plain text'
  }
  if (data.websiteUrl !== undefined && !validOrigin(data.websiteUrl)) {
    return 'Use an HTTPS website origin without credentials, path, query or fragment'
  }
  if (data.socialShareImage !== undefined && !validShareImage(data.socialShareImage)) {
    return 'Use a permanent HTTPS image URL without credentials, query or fragment'
  }
  if (data.whatsappNumber && !/^\+?[1-9]\d{6,14}$/.test(data.whatsappNumber)) {
    return 'Use an international WhatsApp number with 7 to 15 digits'
  }
  if (Object.hasOwn(data, 'socialMediaLinks') && !validSocialLinks(data.socialMediaLinks)) {
    return 'Use an object of supported social networks and their HTTPS profile URLs'
  }
  return null
}

export function publicSeo(settings) {
  const result = {}
  for (const [alias, key] of Object.entries(contactAliases)) {
    result[alias] = validText(settings[key]) ? settings[key] : ''
  }
  for (const key of ['seoTitle', 'seoDescription']) {
    result[key] = validText(settings[key]) ? settings[key] : ''
  }
  result.websiteUrl = validOrigin(settings.websiteUrl) ? settings.websiteUrl : ''
  result.socialShareImage = validShareImage(settings.socialShareImage) ? settings.socialShareImage : ''
  result.whatsappNumber = typeof settings.whatsappNumber === 'string' &&
    /^\+?[1-9]\d{6,14}$/.test(settings.whatsappNumber) ? settings.whatsappNumber : ''
  result.socialMediaLinks = validSocialLinks(settings.socialMediaLinks) ? settings.socialMediaLinks : {}
  return result
}

// Only the homepage has a stable public browser URL in the current frontend.
export function homepageUrls(websiteUrl) {
  const origins = [...new Set((process.env.FRONTEND_URL || '').split(',')
    .map(value => value.trim().replace(/\/$/, '')).filter(value => value && validOrigin(value)))]
  const chosen = websiteUrl && validOrigin(websiteUrl) ? new URL(websiteUrl).origin : ''
  const origin = chosen || (origins.length === 1 ? origins[0] : '')
  return origins.includes(origin) ? [{ loc: origin + '/' }] : []
}
