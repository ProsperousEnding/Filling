export function imagePath(value, siteUrl = '', origins = []) {
  if (typeof value !== 'string' || !value.trim()) return ''
  try {
    const site = new URL(siteUrl || 'https://site.invalid')
    const url = new URL(value.trim(), site.origin)
    if (!['https:', 'http:'].includes(url.protocol)) return ''
    if (url.host !== site.host && !origins.includes(url.origin)) return url.href
    const path = decodeURIComponent(url.pathname)
    const start = path.indexOf('/images/')
    return start < 0 ? url.href : path.slice(start).normalize('NFC')
  } catch {
    return ''
  }
}

export function walkImageValues(value, visit, field = '', seen = new WeakSet()) {
  if (typeof value === 'string') {
    visit(value, field)
    for (const match of value.matchAll(
      /(?:url\(|(?:src|href|poster)\s*=\s*|!?\[[^\]]*\]\()\s*["']?([^"')\s]+)/giu
    )) {
      visit(match[1], field)
    }
  } else if (value && typeof value === 'object' && !seen.has(value)) {
    seen.add(value)
    for (const [key, child] of Object.entries(value)) {
      walkImageValues(child, visit, field ? field + '.' + key : key, seen)
    }
  }
}

export function assetUrl(path) {
  return path.startsWith('https://') ? path : import.meta.env.BASE_URL + path
}

export const licenseLabels = Object.freeze({
  original: '本人原创',
  licensed: '已获授权',
  'public-domain': '公有领域',
  unverified: '授权待确认',
  unknown: '授权未知'
})
