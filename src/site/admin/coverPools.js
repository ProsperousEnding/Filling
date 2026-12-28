import { resolveCoverSources } from '../../framework/utils/coverSources.js'

// A cover source is a public list of URLs. Its key is independent of private upload profiles.
export function externalCoverPools(model) {
  const pools = []
  for (const [key, urls] of Object.entries(resolveCoverSources(model).sources)) {
    if (!key || !Array.isArray(urls)) continue
    const links = new Map()
    for (const url of urls) {
      const link = publicLink(url)
      if (link && !/[{}]/u.test(url)) links.set(link.href, link.origin)
    }
    if (links.size) pools.push({ key, links })
  }
  return pools
}

export function coverPrefixes(urls) {
  const counts = new Map()
  for (const value of urls) {
    if (typeof value !== 'string' || !/^https?:\/\//iu.test(value)) continue
    const path = value.split(/[?#]/u)[0]
    const prefix = path.slice(0, path.lastIndexOf('/') + 1)
    if (!/^https?:\/\/[^/]+\//iu.test(prefix)) continue
    counts.set(prefix, (counts.get(prefix) || 0) + 1)
  }
  return [...counts].sort((a, b) => b[1] - a[1])
}

function publicLink(value) {
  if (typeof value !== 'string' || !/^https:\/\//iu.test(value) || /[\s\\]/u.test(value)) return null
  try {
    const url = new URL(value)
    return url.username || url.password ? null : url
  } catch {
    return null
  }
}

export function editCoverUrls(raw, from, to) {
  const urls = raw
    .split(/\r?\n/u)
    .map(line => line.trim())
    .filter(Boolean)
  const target = to.trim()
  const rewrite = Boolean(from && target !== from)
  if (rewrite && (!publicLink(target) || /[?#]/u.test(target))) {
    return { error: '新前缀需要公开的 HTTPS 地址，不能包含凭据、查询参数或片段。' }
  }
  const prefix = target.endsWith('/') ? target : target + '/'
  let count = 0
  let sample
  const result = urls.map(value => {
    if (!rewrite || !value.startsWith(from)) return value
    const updated = prefix + value.slice(from.length)
    sample ||= updated
    count++
    return updated
  })
  if (!result.length) return { error: '请保留至少一条封面地址。' }
  for (const value of result) {
    if (/^\.?\/?images\/[^/]/u.test(value)) continue
    if (!publicLink(value)) return { error: '请使用 HTTPS 图片链接或仓库图片路径。' }
  }
  return { urls: result, count, sample }
}
