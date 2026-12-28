import coverPools from '../../src/framework/generated/coverPools.generated.js'

const prefixes = new Set(['/images/'])
for (const urls of Object.values(coverPools)) {
  for (const url of urls) {
    if (/^https?:\/\//iu.test(url)) prefixes.add(url.split(/[?#]/u)[0].replace(/[^/]*$/u, ''))
  }
}
const paths = [...prefixes].map(value => value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'))
export const GALLERY_IMAGE = new RegExp(
  `(?:${paths.join('|')}).+\\.(?:avif|gif|jpe?g|png|webp)(?:[?#].*)?$`, 'iu'
)

const rawBasePath = String(process.env.PLAYWRIGHT_BASE_PATH || process.env.VITE_BASE_PATH || '/').trim()
const normalizedBasePath = rawBasePath === '/'
  ? '/'
  : `/${rawBasePath.replace(/^\/+|\/+$/gu, '')}/`

export function sitePath(path = '/') {
  const normalizedPath = String(path || '/').replace(/^\/+|\/+$/gu, '')

  if (!normalizedPath) {
    return normalizedBasePath
  }

  return `${normalizedBasePath}${normalizedPath}/`.replace(/\/{2,}/gu, '/')
}

export async function installCoverFixture(page, fixture) {
  let requestCount = 0
  const fulfillCover = async (route) => {
    requestCount += 1
    await route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      body: fixture
    })
  }

  await page.route(GALLERY_IMAGE, fulfillCover)
  await page.route('**/image/cover**', fulfillCover)

  return () => requestCount
}
