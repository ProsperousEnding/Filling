import ipaddr from 'ipaddr.js'
import { boundedBytes, invalid } from './uploads.js'

export function publicUrl(value, endpoint = false) {
  try {
    const url = new URL(value)
    const host = url.hostname.replace(/\.$/u, '')
    if (
      typeof value !== 'string' ||
      value.length > 2048 ||
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      !host.includes('.') ||
      ipaddr.isValid(host) ||
      /(?:^|\.)(?:localhost|local|internal|lan|home|invalid|test)$/iu.test(host) ||
      (endpoint && (url.hash || url.search))
    )
      throw new Error()
    return url.href
  } catch {
    invalid('请填写公开的 HTTPS 地址，接口地址不能带查询参数或凭据。')
  }
}

export function assertPublicAddresses(addresses) {
  if (
    !addresses.length ||
    addresses.some(address => !ipaddr.isValid(address) || ipaddr.process(address).range() !== 'unicast')
  ) {
    invalid('图床必须解析到公网地址。')
  }
}

export async function workerTransport(request, allowlist, fetchImpl = fetch) {
  const host = new URL(request.url).hostname
  if (
    allowlist &&
    !allowlist
      .split(',')
      .map(name => name.trim().toLowerCase())
      .includes(host)
  ) {
    invalid('图床域名未在允许列表中。')
  }
  const results = await Promise.all(
    ['A', 'AAAA'].map(async type => {
      const response = await fetchImpl(
        'https://cloudflare-dns.com/dns-query?type=' + type + '&name=' + encodeURIComponent(host),
        {
          headers: { Accept: 'application/dns-json' },
          redirect: 'manual',
          signal: request.signal
        }
      )
      if (!response.ok) invalid('图床地址解析失败。')
      const result = await response.json()
      if (result.Status !== 0) invalid('图床地址解析失败。')
      return (result.Answer || []).filter(entry => [1, 28].includes(entry.type)).map(entry => entry.data)
    })
  )
  assertPublicAddresses(results.flat())
  return fetchImpl(request)
}

export function uploadRequest(host, secrets, file) {
  const body = new FormData()
  for (const [key, value] of Object.entries(secrets.fields || {})) body.set(key, value)
  body.set(host.fileField, new Blob([file.content], { type: file.type }), file.name)
  const headers = { Accept: 'application/json' }
  if (host.authHeader) {
    if (!secrets.token) invalid('请先填写图床凭据。')
    headers[host.authHeader] = (host.prefix ? host.prefix + ' ' : '') + secrets.token
  }
  return new Request(publicUrl(host.endpoint, true), {
    method: 'POST',
    headers,
    body,
    redirect: 'manual',
    signal: AbortSignal.timeout(30000)
  })
}

export async function readUpload(response, host, secrets) {
  const body = JSON.parse(new TextDecoder().decode(await boundedBytes(response.body, 256 * 1024)))
  function field(path) {
    if (!path) return ''
    let node = body
    for (const key of path.split('.')) {
      if (!node || !Object.hasOwn(node, key)) return ''
      node = node[key]
    }
    const result = typeof node === 'string' || typeof node === 'number' ? String(node) : ''
    const privateValues = [
      secrets.token,
      ...Object.values(secrets.fields || {}).filter(value => value.length >= 8)
    ]
    if (
      privateValues.some(
        value => value && (result.includes(value) || result.includes(encodeURIComponent(value)))
      )
    )
      invalid()
    return result
  }
  const thumbnail = field(host.thumbnailPath)
  return {
    path: publicUrl(field(host.urlPath)),
    thumbnail: thumbnail ? publicUrl(thumbnail) : '',
    sourceId: field(host.idPath).slice(0, 256)
  }
}
