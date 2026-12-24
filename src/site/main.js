import '@framework/style.css'

import { createSiteApp } from './createSiteApp'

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
  if (!root) return false

  const canonical = document.head.querySelector('link[rel="canonical"]')
  if (!canonical?.href) return true

  try {
    const current = new URL(window.location.href)
    const canonicalUrl = new URL(canonical.href, current.origin)
    return current.pathname === canonicalUrl.pathname
  } catch {
    return true
  }
}

async function loadPicdockCoverPool() {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}picdock-covers.json`, {
      cache: 'force-cache'
    })
    const pool = response.ok ? await response.json() : []
    globalThis.__FILLING_PICDOCK_COVERS__ = Array.isArray(pool) ? pool : []
  } catch {
    globalThis.__FILLING_PICDOCK_COVERS__ = []
  }
}

async function bootstrap() {
  if (redirectToCanonicalDirectoryUrl()) return

  await loadPicdockCoverPool()

  const staticRoot = document.querySelector('#app[data-vue-prerendered="true"]')
  const prerenderedRoot = canHydratePrerenderedRoot(staticRoot) ? staticRoot : null
  const prerenderState = globalThis.__FILLING_PRERENDER_STATE__ || {}

  const { app } = await createSiteApp({
    hydrate: Boolean(prerenderedRoot),
    prerenderState
  })

  app.mount(prerenderedRoot || '#app')

  if (prerenderedRoot) {
    prerenderedRoot.removeAttribute('data-vue-prerendered')
  }

  delete globalThis.__FILLING_PRERENDER_STATE__
}

bootstrap().catch(error => console.error(error))
