const DEFAULT_ADMIN_API_URL = 'https://filling-config-api.initzo.com'

export const localAdmin = import.meta.env.DEV && !import.meta.env.VITE_ADMIN_API_URL

export const ADMIN_API_URL = localAdmin
  ? import.meta.env.BASE_URL + '__filling_admin'
  : String(import.meta.env.VITE_ADMIN_API_URL ?? DEFAULT_ADMIN_API_URL)
      .trim()
      .replace(/\/+$/u, '')

async function parseApiResponse(response) {
  const contentType = response.headers.get('Content-Type') || ''
  const body = contentType.includes('application/json')
    ? await response.json()
    : { message: await response.text() }

  if (!response.ok) {
    const error = new Error(body?.message || `管理接口请求失败（${response.status}）。`)
    error.status = response.status
    error.code = body?.error || 'api-error'
    error.diagnostics = Array.isArray(body?.diagnostics) ? body.diagnostics : []
    throw error
  }

  return body
}

export async function adminApiRequest(path, options = {}) {
  const headers = new Headers(options.headers)
  if (localAdmin) headers.set('X-Filling-Local', '1')
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  // Fetch does not expose upload progress. Use the same response parser and
  // credential rules for multipart transfers that display a progress bar.
  if (options.onProgress) {
    return new Promise((resolve, reject) => {
      const transfer = new XMLHttpRequest()
      transfer.upload.onprogress = event => {
        if (event.lengthComputable) options.onProgress(event.loaded / event.total)
      }
      transfer.onload = () =>
        resolve(
          parseApiResponse(
            new Response(transfer.responseText, {
              status: transfer.status,
              headers: { 'Content-Type': transfer.getResponseHeader('Content-Type') || '' }
            })
          )
        )
      transfer.onerror = transfer.ontimeout = () => reject(new Error('传输中断，请刷新并核对操作结果。'))
      transfer.open(options.method, ADMIN_API_URL + path)
      transfer.timeout = 120000
      transfer.withCredentials = !localAdmin
      headers.forEach((value, key) => transfer.setRequestHeader(key, value))
      transfer.send(options.body)
    })
  }
  const response = await fetch(`${ADMIN_API_URL}${path}`, {
    ...options,
    headers,
    credentials: localAdmin ? 'omit' : 'include'
  })

  return parseApiResponse(response)
}

export function getAdminLoginUrl(section) {
  if (!ADMIN_API_URL) return ''
  const query = section && section !== 'overview' ? '?section=' + encodeURIComponent(section) : ''
  return ADMIN_API_URL + '/auth/github' + query
}

export function getAdminSession(signal) {
  if (!ADMIN_API_URL) return Promise.resolve({ authenticated: false, user: null })
  return adminApiRequest('/auth/session', { signal })
}

export function logoutAdmin() {
  return adminApiRequest('/auth/logout', { method: 'POST' })
}

export function getAdminConfigs(signal) {
  return adminApiRequest('/api/config', { signal })
}

export function validateAdminConfigs(files, signal) {
  return adminApiRequest('/api/config/validate', {
    method: 'POST',
    signal,
    body: JSON.stringify({ files })
  })
}

export function publishAdminConfigs(expectedHeadOid, files) {
  return adminApiRequest('/api/config', {
    method: 'PUT',
    body: JSON.stringify({ expectedHeadOid, files })
  })
}

export function getAdminDeployments(signal) {
  return adminApiRequest('/api/deployments', { signal })
}
