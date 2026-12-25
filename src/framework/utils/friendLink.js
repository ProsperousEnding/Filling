export function normalizeFriendLinkUrl(value) {
  if (typeof value !== 'string') return ''
  const raw = value.trim()
  if (!raw || /[\s\\]/u.test(raw) || /^[/?#]/u.test(raw)) return ''
  const hasScheme = /^[a-z][a-z\d+.-]*:/iu.test(raw)
  if (hasScheme && !/^https?:\/\/[^/]/iu.test(raw)) return ''
  const url = hasScheme ? raw : 'https://' + raw
  try {
    const parsed = new URL(url)
    return parsed.hostname && !parsed.username && !parsed.password ? url : ''
  } catch {
    return ''
  }
}
