import { expect, test } from '@playwright/test'
import { installCoverFixture, sitePath } from './helpers.js'

const COVER_FIXTURE = `
  <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <rect width="1200" height="630" fill="#0f766e" />
    <rect x="600" width="600" height="630" fill="#f59e0b" />
  </svg>
`

test.describe('prerendered pages', () => {
  test.use({ javaScriptEnabled: false })

  test('renders the complete Vue homepage without JavaScript', async ({ page }) => {
    await page.goto(sitePath('/'))

    await expect(page.locator('#app[data-vue-prerendered="true"]')).toBeVisible()
    await expect(page.locator('[data-static-preview="true"]')).toHaveCount(0)
    await expect(page.locator('.article-feed-card')).toHaveCount(5)
    await expect(page.locator('.sidebar-container-desktop')).toBeVisible()
    await expect(page.locator('.article-feed-card img[src]')).toHaveCount(5)
    await expect(page.locator('.article-feed-card').first()).toHaveAttribute('href', /\/article\//u)
    await expect(page.locator('.article-feed-card img').first()).toHaveAttribute('loading', 'eager')
    await expect(page.locator('.article-feed-card img').first()).toHaveAttribute('fetchpriority', 'high')
    await expect(page.locator('.article-feed-card img').nth(1)).toHaveAttribute('loading', 'lazy')
  })

  test('keeps the themed article list and article content readable without JavaScript', async ({ page }) => {
    await page.goto(sitePath('/articles'))

    const prerenderedRoot = page.locator('#app[data-vue-prerendered="true"]')
    const articleLinks = prerenderedRoot.locator('a.article-card-shell')

    await expect(prerenderedRoot).toBeVisible()
    await expect(articleLinks).toHaveCount(5)
    await expect(page.locator('link[rel="stylesheet"][href$="/themes/default.css"]')).toHaveCount(1)

    await articleLinks.first().click()

    await expect(page.locator('#app[data-vue-prerendered="true"] .article-detail-shell')).toBeVisible()
    await expect(page.locator('.article-content')).not.toBeEmpty()
  })

  test('links the index pages to content without JavaScript', async ({ page }) => {
    const main = page.locator('.theme-content-column')
    for (const [path, selector] of [['category', '.taxonomy-row'], ['tag', '.taxonomy-tag-pill']]) {
      await page.goto(sitePath(path))
      await expect(main.locator(selector).first()).toHaveAttribute('href', /\S+/u)
      await expect(main.locator('.taxonomy-post').first()).toHaveAttribute('href', /\/article\//u)
    }

    await page.goto(sitePath('archive'))
    const year = main.locator('.archive-year-link').first()
    const count = Number.parseInt(await year.locator('.archive-year-count').innerText(), 10)
    await year.click()
    await expect(main.locator('.archive-year-link')).toHaveCount(0)
    await expect(main.locator('.archive-article-row')).toHaveCount(count)
  })
})

test('places mobile archive dates above the entries and centers dots on the axis', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(sitePath('archive'))
  await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')

  for (const view of ['overview', 'year']) {
    if (view === 'year') {
      await page.locator('.archive-year-link').first().click()
      await expect(page.locator('.archive-year-link')).toHaveCount(0)
    }
    const day = page.locator('.archive-day').first()
    await expect(day).toBeVisible()
    const layout = await day.evaluate(el => {
      const axis = el.closest('.archive-timeline')
      const line = getComputedStyle(axis, '::before')
      const x = axis.getBoundingClientRect().left + parseFloat(line.left) + parseFloat(line.width) / 2
      const dot = el.querySelector('.archive-day-dot').getBoundingClientRect()
      const date = el.querySelector('.archive-day-date').getBoundingClientRect()
      const entry = el.querySelector('.archive-article-row').getBoundingClientRect()
      return { offset: Math.abs(x - dot.left - dot.width / 2), gap: entry.top - date.bottom }
    })
    expect(layout.offset).toBeLessThan(0.5)
    expect(layout.gap).toBeGreaterThanOrEqual(0)
  }
})

test('keeps the same prerendered article list visible while hydration starts', async ({ page }) => {
  let releaseMainScript
  const mainScriptGate = new Promise(resolve => {
    releaseMainScript = resolve
  })

  await page.addInitScript(() => localStorage.setItem('vue-blog-theme', 'dark'))
  await page.route(/\/assets\/index-[^/]+\.js$/u, async (route) => {
    await mainScriptGate
    await route.continue()
  })

  const navigation = page.goto(sitePath('/articles'))
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('#app[data-vue-prerendered="true"]')).toBeVisible()
  await expect(page.locator('.article-card-shell')).toHaveCount(5)

  releaseMainScript()
  await navigation
  await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')
  await expect(page.locator('.article-card-shell')).toHaveCount(5)
})

test('hydrates the prerendered homepage in place', async ({ page }) => {
  const hydrationMessages = []
  page.on('console', (message) => {
    if (/hydration/iu.test(message.text())) {
      hydrationMessages.push(message.text())
    }
  })

  await page.goto(sitePath('/'))

  await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')
  await expect(page.locator('[data-static-preview="true"]')).toHaveCount(0)
  await expect(page.locator('.article-feed-card')).toHaveCount(5)
  expect(hydrationMessages).toEqual([])
})

test('keeps the transparent navigation surface while content scrolls behind it', async ({ page, browserName }) => {
  await installCoverFixture(page, COVER_FIXTURE)
  await page.goto(sitePath('/'))
  await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')

  const bar = page.locator('.site-header')
  const main = page.locator('.theme-main')
  const first = page.locator('.article-feed-card').first()
  const glass = () => bar.evaluate(async el => {
    await new Promise(resolve => requestAnimationFrame(resolve))
    const pane = getComputedStyle(el, '::before')
    const rim = getComputedStyle(el, '::after')
    return {
      filter: pane.backdropFilter || pane.webkitBackdropFilter,
      color: pane.backgroundColor,
      image: pane.backgroundImage,
      rim: rim.boxShadow,
      fill: rim.backgroundColor
    }
  })
  const start = await glass()
  expect(start.color).toBe('rgba(0, 0, 0, 0)')
  expect(start.image).toBe('none')
  expect(start.fill).toBe('rgba(0, 0, 0, 0)')
  expect(start.rim).toContain('inset')
  expect(start.filter).not.toMatch(/blur|brightness|contrast|saturate/)
  if (browserName === 'chromium') expect(start.filter).toContain('#filling-glass-edge')
  const height = (await bar.boundingBox()).height
  const y = (await first.boundingBox()).y
  expect(y).toBeGreaterThan(height)
  await expect(bar).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(bar).toHaveCSS('backdrop-filter', 'none')
  for (const selector of ['.site-header-leading-title', '.site-brand-description', '.site-header-nav-label']) {
    const label = bar.locator(selector).first()
    await expect(label).toHaveCSS('text-shadow', 'none')
    await expect(label).toHaveCSS('-webkit-text-stroke-width', '0px')
  }
  await expect(bar.locator('.site-header-action svg').first()).toHaveCSS('filter', 'none')
  await expect(bar.locator('.site-header-nav-caret').first()).toHaveCSS('filter', 'none')
  await expect(first.locator('.article-feed-card-overlay')).toHaveCSS('background-image', 'none')
  for (const top of [14, y]) {
    await main.evaluate((el, top) => { el.scrollTop = top }, top)
    expect(await glass()).toEqual(start)
  }
  expect((await bar.boundingBox()).y).toBe(0)
  expect((await main.boundingBox()).y).toBe(0)
  expect((await first.boundingBox()).y).toBeLessThan(height)
  await expect(first.locator('.article-feed-card-content')).not.toHaveCSS('clip-path', 'none')
  await expect(first.locator('.article-feed-card-overlay')).not.toHaveCSS('clip-path', 'none')
  await expect(first.locator('img')).toHaveCSS('clip-path', 'none')
  expect((await page.locator('.theme-sidebar-column').boundingBox()).y).toBeGreaterThanOrEqual(height)
  await main.evaluate(el => { el.scrollTop = 0 })
  expect(await glass()).toEqual(start)
})

test('keeps the cover background inside the border and sidebar tags separated', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await installCoverFixture(page, COVER_FIXTURE)
  await page.goto(sitePath('/'))

  const card = page.locator('.article-feed-card-with-cover').first()
  await expect(card).toHaveCSS('background-clip', 'padding-box')
  await expect(card).toHaveCSS('box-shadow', 'none')
  await expect(page.locator('.theme-skip-link')).toHaveCSS('box-shadow', 'none')

  const tags = page.locator('.sidebar-container-desktop .sidebar-nav-item-tag')
  await expect(tags.nth(1)).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const separated = await tags.evaluateAll(links => {
    const boxes = links.map(link => link.getBoundingClientRect())
    return boxes.slice(1).every((box, i) => box.top >= boxes[i].bottom || box.left > boxes[i].right)
  })
  expect(separated).toBe(true)
})

test('hydrates the article list with one prioritized cover and native lazy loading', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 })
  await installCoverFixture(page, COVER_FIXTURE)

  await page.goto(sitePath('/articles'))

  const cards = page.locator('.menu-page-card-list .menu-page-card-item')
  const covers = cards.locator('img')

  await expect(page.locator('[data-static-preview="true"]')).toHaveCount(0)
  await expect(cards).toHaveCount(5)
  await expect(covers).toHaveCount(5)
  await expect(covers.first()).toHaveAttribute('loading', 'eager')
  await expect(covers.first()).toHaveAttribute('fetchpriority', 'high')
  await expect(covers.nth(1)).toHaveAttribute('loading', 'lazy')
  await expect(covers.nth(1)).toHaveAttribute('fetchpriority', 'low')
  await expect(page.locator('.menu-page-card-list .menu-page-card-item img[src]')).toHaveCount(5)
})

test('keeps responsive homepage content stable through mobile hydration', async ({ page }) => {
  let releaseMainScript
  const mainScriptGate = new Promise(resolve => {
    releaseMainScript = resolve
  })
  const hydrationMessages = []

  await page.setViewportSize({ width: 390, height: 844 })
  page.on('console', (message) => {
    if (/hydration/iu.test(message.text())) hydrationMessages.push(message.text())
  })
  await page.route(/\/assets\/index-[^/]+\.js$/u, async (route) => {
    await mainScriptGate
    await route.continue()
  })

  const navigation = page.goto(sitePath('/'))
  await expect(page.locator('#app[data-vue-prerendered="true"]')).toBeVisible()
  const beforeHydration = await page.locator('.article-feed-card').first().evaluate(card => ({
    excerptClass: card.querySelector('.article-feed-excerpt')?.className,
    sidebarCount: document.querySelectorAll('.sidebar-container-desktop').length,
    tagClasses: Array.from(card.querySelectorAll('.article-feed-tag')).map(tag => tag.className),
    tagTexts: Array.from(card.querySelectorAll('.article-feed-tag')).map(tag => tag.textContent.trim())
  }))

  releaseMainScript()
  await navigation
  await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')

  const afterHydration = await page.locator('.article-feed-card').first().evaluate(card => ({
    excerptClass: card.querySelector('.article-feed-excerpt')?.className,
    sidebarCount: document.querySelectorAll('.sidebar-container-desktop').length,
    tagClasses: Array.from(card.querySelectorAll('.article-feed-tag')).map(tag => tag.className),
    tagTexts: Array.from(card.querySelectorAll('.article-feed-tag')).map(tag => tag.textContent.trim())
  }))

  expect(afterHydration).toEqual(beforeHydration)
  expect(hydrationMessages).toEqual([])
})

test('redirects a direct extensionless request to its prerendered directory URL', async ({ page }) => {
  const canonicalUrl = sitePath('/articles')

  await page.goto(canonicalUrl.replace(/\/$/u, ''))

  await expect(page).toHaveURL(new RegExp(`${canonicalUrl.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}$`, 'u'))
  await expect(page.locator('.article-card-shell')).toHaveCount(5)
  await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')
})

test('article list has no horizontal overflow on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await installCoverFixture(page, COVER_FIXTURE)

  await page.goto(sitePath('/articles'))
  await expect(page.locator('.menu-page-card-list')).toBeVisible()
  await expect.poll(async () => page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: window.innerWidth
  }))).toEqual({
    documentWidth: 390,
    viewportWidth: 390
  })
})
