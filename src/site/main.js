import '@framework/style.css'

import { createSiteApp } from './createSiteApp'

if (import.meta.hot) {
  import.meta.hot.on('filling:config', ({ valid }) => {
    // The local editor reconciles disk changes in place to keep focus and unsaved input.
    const editing = !import.meta.env.VITE_ADMIN_API_URL && /\/admin\/config\/?$/u.test(location.pathname)
    if (valid && !editing) location.reload()
  })
}

function redirectToCanonicalDirectoryUrl() {
  const { hash, pathname, search } = window.location
  const basePath = new URL(import.meta.env.BASE_URL, window.location.origin).pathname
  const relativePath = pathname.startsWith(basePath)
    ? pathname.slice(basePath.length)
    : pathname.replace(/^\/+/, '')
  const lastSegment = relativePath.split('/').filter(Boolean).at(-1) || ''

  if (!relativePath || pathname.endsWith('/') || lastSegment.includes('.')) {
    return false
  }

  window.location.replace(`${pathname}/${search}${hash}`)
  return true
}

function canHydratePrerenderedRoot(root) {
  // A static directory always serves page one for query-based pagination.
  if (!root || Number.parseInt(new URLSearchParams(location.search).get('page'), 10) > 1) return false

  const canonical = document.head.querySelector('link[rel="canonical"]')
  if (!canonical?.href) return true

  try {
    const current = new URL(window.location.href)
    const canonicalUrl = new URL(canonical.href, current.origin)
    return current.pathname.replace(/\/+$/u, '') === canonicalUrl.pathname.replace(/\/+$/u, '')
  } catch {
    return true
  }
}

async function bootstrap() {
  if (redirectToCanonicalDirectoryUrl()) return

  const staticRoot = document.querySelector('#app[data-vue-prerendered="true"]')
  const prerenderedRoot = canHydratePrerenderedRoot(staticRoot) ? staticRoot : null
  const prerenderState = globalThis.__FILLING_PRERENDER_STATE__ || {}

  const { app } = await createSiteApp({
    hydrate: Boolean(prerenderedRoot),
    prerenderState
  })

  app.mount(prerenderedRoot || '#app')

  staticRoot?.removeAttribute('data-vue-prerendered')

  delete globalThis.__FILLING_PRERENDER_STATE__
}

bootstrap().catch(error => console.error(error))
