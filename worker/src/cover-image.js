const ALLOWED_COVER_WIDTHS = Object.freeze([480, 800, 1200])
const ALLOWED_COVER_HOSTS = new Set(['t.alcy.cc', 'tc.alcy.cc'])
const COVER_CACHE_CONTROL = 'public, max-age=86400, stale-while-revalidate=604800'

function parseCoverSource(value) {
  try {
    const url = new URL(String(value || '').trim())

    if (url.protocol !== 'https:' || !ALLOWED_COVER_HOSTS.has(url.hostname)) {
      return null
    }

    return url
  } catch {
    return null
  }
}

function parseCoverWidth(value) {
  const width = Number.parseInt(value, 10)
  return ALLOWED_COVER_WIDTHS.includes(width) ? width : null
}

async function resolveRandomCoverSource(sourceUrl, fetchImpl) {
  if (sourceUrl.hostname !== 't.alcy.cc') {
    return sourceUrl
  }

  const lookupUrl = new URL(sourceUrl)
  lookupUrl.searchParams.set('_filling', crypto.randomUUID())
  const lookupResponse = await fetchImpl(new Request(lookupUrl, {
    headers: { Accept: 'image/*' },
    redirect: 'manual'
  }))
  const location = lookupResponse.headers.get('Location')

  if (!location) {
    return null
  }

  return parseCoverSource(new URL(location, lookupUrl).toString())
}

// A failed upstream cannot serve as its own fallback. Keep this response
// short-lived so recovered sources replace the placeholder promptly.
function fallbackCover(width) {
  const height = Math.round(width * 0.525)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 1200 630">
    <defs><linearGradient id="sky"><stop stop-color="#214574"/><stop offset="1" stop-color="#88cbd4"/></linearGradient></defs>
    <path fill="url(#sky)" d="M0 0h1200v630H0z"/>
    <circle cx="920" cy="180" r="52" fill="#ffefcc"/>
    <path fill="#416a93" d="M0 250Q300 175 850 630H0z"/>
    <path fill="#1d3657" d="M100 630Q700 185 1200 255V630z"/>
  </svg>`
  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
      'X-Filling-Cover': 'fallback'
    }
  })
}

export async function getOptimizedCover(request, env = {}, fetchImpl = fetch) {
  const requestUrl = new URL(request.url)
  const sourceUrl = parseCoverSource(requestUrl.searchParams.get('url'))
  const width = parseCoverWidth(requestUrl.searchParams.get('width'))

  if (!sourceUrl) {
    return new Response('Invalid or disallowed cover URL.', { status: 400 })
  }

  if (!width) {
    return new Response('Cover width must be 480, 800, or 1200.', { status: 400 })
  }

  if (!env.IMAGES || typeof env.IMAGES.input !== 'function') {
    return Response.redirect(sourceUrl.toString(), 307)
  }

  let sourceResponse
  try {
    const resolvedSourceUrl = await resolveRandomCoverSource(sourceUrl, fetchImpl)
    if (!resolvedSourceUrl) return fallbackCover(width)

    sourceResponse = await fetchImpl(new Request(resolvedSourceUrl, {
      headers: {
        Accept: request.headers.get('Accept') || 'image/avif,image/webp,image/*,*/*'
      }
    }))
  } catch {
    return fallbackCover(width)
  }

  if (!sourceResponse.ok || !sourceResponse.body || !sourceResponse.headers.get('Content-Type')?.startsWith('image/')) {
    return fallbackCover(width)
  }

  try {
    const transformedImage = await env.IMAGES
      .input(sourceResponse.body)
      .transform({ fit: 'scale-down', width })
      .output({ format: 'image/webp', quality: 82 })
    const transformedResponse = transformedImage.response()

    if (transformedResponse.ok) {
      const headers = new Headers(transformedResponse.headers)
      headers.set('Cache-Control', COVER_CACHE_CONTROL)

      return new Response(transformedResponse.body, {
        status: transformedResponse.status,
        statusText: transformedResponse.statusText,
        headers
      })
    }
  } catch {
    // The upstream image is available even if transformation fails.
  }

  return Response.redirect(sourceUrl.toString(), 307)
}

export { ALLOWED_COVER_HOSTS, ALLOWED_COVER_WIDTHS }
