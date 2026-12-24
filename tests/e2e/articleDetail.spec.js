import { expect, test } from '@playwright/test'
import { GALLERY_IMAGE, installCoverFixture, sitePath } from './helpers.js'

const ARTICLE_PATH = sitePath('/article/config-site-and-theme')
const COVER_SELECTOR = '.article-detail-page-background-image'
const COVER_FIXTURE = `
  <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <rect width="1200" height="630" fill="#172554" />
    <rect x="600" width="600" height="630" fill="#be123c" />
  </svg>
`
const HIGH_RES_COVER_FIXTURE = `
  <svg xmlns="http://www.w3.org/2000/svg" width="3600" height="1890" viewBox="0 0 3600 1890">
    <rect width="3600" height="1890" fill="#172554" />
    <rect x="1800" width="1800" height="1890" fill="#be123c" />
  </svg>
`

async function openArticleWithCoverFixture(page, fixture = COVER_FIXTURE) {
  const getCoverRequestCount = await installCoverFixture(page, fixture)

  await page.goto(ARTICLE_PATH)
  await expect(page.locator('html')).toHaveAttribute('data-theme', /^(light|dark)$/)
  await expect(page.locator(COVER_SELECTOR)).toBeVisible()

  return getCoverRequestCount
}

test('article page keeps one proportional cover across theme changes', async ({ page }) => {
  const getCoverRequestCount = await openArticleWithCoverFixture(page)
  const cover = page.locator(COVER_SELECTOR)
  const initialSource = await cover.getAttribute('src')
  const initialTheme = await page.locator('html').getAttribute('data-theme')

  await expect(cover).toHaveCount(1)
  await expect(page.locator('.article-detail-cover-probe')).toHaveCount(0)
  await expect(cover).toHaveCSS('object-fit', 'cover')
  const coverDimensions = await cover.evaluate(image => ({
    height: image.naturalHeight,
    width: image.naturalWidth
  }))
  expect(coverDimensions.width).toBeGreaterThan(0)
  expect(coverDimensions.height).toBeGreaterThan(0)
  expect(coverDimensions.width / coverDimensions.height).toBeCloseTo(1200 / 630, 2)
  expect(initialSource).toMatch(GALLERY_IMAGE)
  expect(getCoverRequestCount()).toBe(1)

  await page.getByRole('button', { name: '切换主题' }).click()
  await expect.poll(() => page.locator('html').getAttribute('data-theme')).not.toBe(initialTheme)
  await expect(cover).toHaveAttribute('src', initialSource)
  expect(getCoverRequestCount()).toBe(1)
})

test('article glass keeps the cover visible in both themes', async ({ page, browserName }) => {
  await openArticleWithCoverFixture(page)
  const article = page.locator('.article-detail-view-page-background-glass')
  const theme = page.locator('html')
  const initialTheme = await theme.getAttribute('data-theme')
  const toc = article.locator('.article-toc')
  const body = article.locator('.article-detail-content')

  // Refraction belongs on small backdrops only, never on a full article or its text.
  await expect(body).toHaveCSS('filter', 'none')
  await expect(body).not.toHaveCSS('backdrop-filter', /url\(/)
  await expect(toc).toHaveCSS('filter', 'none')
  if (browserName === 'chromium') {
    await expect(page.locator('#filling-glass-edge feDisplacementMap')).toHaveCount(1)
    await expect(toc).toHaveCSS('backdrop-filter', /#filling-glass-edge/)
    const edge = await article.locator('.article-reading-pane').evaluate(element => {
      const style = getComputedStyle(element, '::before')
      return { height: parseFloat(style.height), backdrop: style.backdropFilter }
    })
    expect(edge.backdrop).toContain('#filling-glass-edge')
    expect(edge.height).toBeLessThanOrEqual(48)
  } else if (browserName === 'webkit') {
    await expect(toc).not.toHaveCSS('backdrop-filter', /url\(/)
  }

  const checkGlass = async () => {
    await expect(page.locator('.site-header-nav-link').first()).toHaveCSS('color', 'rgb(255, 255, 255)')
    await expect(page.locator('.site-header-nav-link').first()).toHaveCSS('text-shadow', 'none')
    for (const selector of ['.article-toc', '.article-detail-content', '.article-detail-license']) {
      const surface = article.locator(selector)
      await expect(surface).toHaveCSS('background-image', /linear-gradient/)
      await expect(surface).toHaveCSS('backdrop-filter', /blur\((?:[12](?:\.\d+)?|3)px\)/)
      const alpha = await surface.evaluate(element => {
        const color = getComputedStyle(element).backgroundColor
        return color.startsWith('rgba(') ? Number(color.slice(5, -1).split(',')[3]) : 1
      })
      expect(alpha).toBeGreaterThan(0)
      expect(alpha).toBeLessThanOrEqual(0.2)
    }
  }

  await checkGlass()
  await page.getByRole('button', { name: '切换主题' }).click()
  await expect(theme).toHaveAttribute('data-theme', initialTheme === 'light' ? 'dark' : 'light')
  await checkGlass()
})

test('low-resolution article page background keeps the fixed cover behavior', async ({ page }) => {
  await openArticleWithCoverFixture(page)

  const cover = page.locator(COVER_SELECTOR)
  await expect(page.locator('.article-detail-view')).not.toHaveClass(/article-detail-view-page-background-high-quality/)
  const initialTop = await cover.evaluate(image => image.getBoundingClientRect().top)

  await page.locator('.theme-main').evaluate(element => { element.scrollTop = 180 })
  await expect.poll(async () => cover.evaluate(image => image.getBoundingClientRect().top)).toBeCloseTo(initialTop, 0)
})

test('high-resolution article page background follows the internal scroll without cropping the cover', async ({ page }) => {
  await openArticleWithCoverFixture(page, HIGH_RES_COVER_FIXTURE)

  const cover = page.locator(COVER_SELECTOR)
  await expect(page.locator('.article-detail-view')).toHaveClass(/article-detail-view-page-background-high-quality/)
  await expect(cover).toHaveCSS('object-fit', 'contain')
  const before = await cover.evaluate(image => {
    const rect = image.getBoundingClientRect()
    return {
      ratio: rect.width / rect.height,
      top: rect.top,
      width: rect.width,
      viewport: window.innerWidth
    }
  })

  expect(before.ratio).toBeCloseTo(1200 / 630, 2)
  expect(before.width).toBeLessThanOrEqual(before.viewport)

  await page.locator('.theme-main').evaluate(element => { element.scrollTop = 180 })
  await expect.poll(() => cover.evaluate(image => image.getBoundingClientRect().top)).toBeLessThan(before.top)
})

test('the same cover falls back to fixed fill on a 4K viewport when its pixels are insufficient', async ({ page }) => {
  await page.setViewportSize({ width: 3840, height: 2160 })
  await openArticleWithCoverFixture(page, HIGH_RES_COVER_FIXTURE)

  const cover = page.locator(COVER_SELECTOR)
  await expect(page.locator('.article-detail-view')).not.toHaveClass(/article-detail-view-page-background-high-quality/)
  await expect(cover).toHaveCSS('object-fit', 'cover')
  await expect.poll(async () => cover.evaluate(image => {
    const rect = image.getBoundingClientRect()
    return { width: Math.round(rect.width), height: Math.round(rect.height) }
  })).toEqual({ width: 3840, height: 2160 })
})

test('article tables remain readable over a page cover', async ({ page }) => {
  await openArticleWithCoverFixture(page)

  const table = page.locator('.article-detail-content table').first()
  const header = table.locator('th').first()
  const cell = table.locator('td').first()
  const inlineCode = table.locator('code').first()

  if (await page.locator('html').getAttribute('data-theme') === 'dark') {
    await page.getByRole('button', { name: '切换主题' }).click()
  }

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(table).toHaveCSS('background-color', 'rgba(248, 250, 252, 0.88)')
  await expect(header).toHaveCSS('background-color', 'rgba(226, 232, 240, 0.92)')
  await expect(header).toHaveCSS('color', 'rgb(15, 23, 42)')
  await expect(cell).toHaveCSS('text-shadow', 'none')
  await expect(inlineCode).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(inlineCode).toHaveCSS('border-top-style', 'none')
  expect(await inlineCode.evaluate(el => ({
    before: getComputedStyle(el, '::before').content,
    after: getComputedStyle(el, '::after').content
  }))).toEqual({ before: 'none', after: 'none' })

  await page.getByRole('button', { name: '切换主题' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(table).toHaveCSS('background-color', 'rgba(15, 23, 42, 0.68)')
  await expect(header).toHaveCSS('background-color', 'rgba(30, 41, 59, 0.88)')
  await expect(header).toHaveCSS('color', 'rgb(255, 255, 255)')
  await expect(inlineCode).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
})

test('article page has no horizontal overflow on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openArticleWithCoverFixture(page)

  await expect(page.locator(COVER_SELECTOR)).toHaveCSS('object-fit', 'cover')
  await expect.poll(async () => page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: window.innerWidth
  }))).toEqual({
    documentWidth: 390,
    viewportWidth: 390
  })
})

test('article cover loads directly from the configured pool without an image proxy', async ({ page }) => {
  let proxyRequestCount = 0
  await page.route('**/image/cover**', route => {
    proxyRequestCount += 1
    return route.fulfill({ status: 404 })
  })
  await page.route(GALLERY_IMAGE, route => route.fulfill({
    status: 200,
    contentType: 'image/svg+xml',
    body: COVER_FIXTURE
  }))

  await page.goto(ARTICLE_PATH)

  const cover = page.locator(COVER_SELECTOR)
  await expect(cover).toBeVisible()
  await expect(cover).toHaveAttribute('src', GALLERY_IMAGE)
  await expect(cover).toHaveJSProperty('complete', true)
  expect(proxyRequestCount).toBe(0)
})
