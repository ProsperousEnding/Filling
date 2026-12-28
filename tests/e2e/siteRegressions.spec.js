import { expect, test } from '@playwright/test'
import { GALLERY_IMAGE, sitePath } from './helpers.js'

const articlePath = sitePath('/article/config-site-and-theme')

test.beforeEach(async ({ page }) => {
  await page.route(GALLERY_IMAGE, (route) => route.fulfill({ status: 521, body: '' }))
  await page.route('https://giscus.app/client.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: "document.currentScript.insertAdjacentHTML('afterend', '<iframe class=\"giscus-frame\"></iframe>')"
    })
  )
})

test('recovers from cover errors before or after hydration', async ({ page }) => {
  for (const [path, fallback] of [
    ['/', '.article-feed-card-fallback'],
    ['/articles', '.menu-page-card-cover-placeholder']
  ]) {
    await page.goto(sitePath(path))
    await expect(page.locator(fallback).first()).toBeVisible()
    await expect(page.locator('.theme-content-column a').first().locator('img')).toHaveCount(0)
  }
  await page.goto(articlePath)
  await expect(page.locator('.article-detail-content')).toBeVisible()
  await expect(
    page.locator('.article-detail-page-background, .article-detail-cover-placeholder')
  ).toHaveCount(0)
})

test('mounts one guestbook widget on direct load and refresh', async ({ page }) => {
  await page.goto(sitePath('/guestbook'))
  const widget = page.locator('.article-comment-embed iframe')
  await expect(widget).toHaveCount(1)
  await expect(page.locator('.article-comment-embed script')).toHaveAttribute('data-loading', 'eager')
  await page.reload()
  await expect(widget).toHaveCount(1)
  await page.getByRole('button', { name: '切换主题' }).click()
  await expect(widget).toHaveCount(1)
})

for (const timezoneId of ['Asia/Shanghai', 'America/Los_Angeles']) {
  test.describe(timezoneId, () => {
    test.use({ timezoneId })

    test('keeps publication dates identical to the static page', async ({ page }) => {
      const errors = []
      page.on('console', (message) => {
        if (/hydration/iu.test(message.text())) errors.push(message.text())
      })
      await page.goto(sitePath('/'))
      await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')
      await expect(page.locator('.article-feed-card').first()).toContainText('2026-05-13')
      await page.goto(articlePath)
      await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')
      await expect(page.locator('.article-detail-view')).toContainText('2026年5月13日')
      await expect(page.locator('.article-detail-view')).toContainText('2026年12月14日')
      expect(errors).toEqual([])
    })
  })
}

test('opens search at the top and keeps focus while typing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 })
  await page.goto(sitePath('/articles'))
  const container = page.locator('.theme-main')
  await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')
  await expect(page.locator('.menu-page-card-item')).toHaveCount(5)
  await container.evaluate((el) => {
    el.scrollTop = 500
  })
  await expect(container).toHaveJSProperty('scrollTop', 500)
  await page.locator('header a[aria-label="搜索"]').click()
  const input = page.getByRole('textbox', { name: '搜索内容' })
  await expect(input).toBeInViewport()
  await expect(container).toHaveJSProperty('scrollTop', 0)
  await input.fill('Cloudflare')
  await expect(page.locator('.search-result-list')).toContainText('Cloudflare Worker')
  await expect(input).toBeFocused()
  await page.getByRole('button', { name: '清除搜索' }).click()
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('')
  await input.fill('Vue')
  await input.press('Escape')
  await expect(input).toHaveValue('')
  await expect(page.getByRole('button', { name: '搜索', exact: true })).toBeDisabled()
  await page.goBack()
  await expect(page.locator('.menu-page-card-item')).toHaveCount(5)
  await expect(container).toHaveJSProperty('scrollTop', 500)
})

test('focuses the new page without outlining the entire main region', async ({ page }) => {
  await page.goto(sitePath('/'))
  await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')

  const nav = page.locator('.site-header-nav')
  const main = page.locator('#main-content')
  await nav.getByRole('link', { name: '分类' }).click()
  await expect(main).toBeFocused()
  await expect(main).toHaveCSS('outline-style', 'none')

  await nav.getByRole('link', { name: '标签' }).press('Enter')
  await expect(main).toBeFocused()
  await expect(main).toHaveCSS('outline-style', 'none')
  const tag = main.locator('.taxonomy-tag-pill').first()
  await tag.focus()
  await expect(tag).toBeFocused()
  await expect(tag).toHaveCSS('outline-style', 'solid')
})

test('centers desktop navigation independently of the brand and action widths', async ({ page }) => {
  await page.goto(sitePath('/category'))
  await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')

  for (const width of [1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    const nav = await page.locator('.site-header-nav-shell').boundingBox()
    const brand = await page.locator('.site-brand-group').boundingBox()
    const actions = await page.locator('.site-header-actions').boundingBox()
    expect(Math.abs(nav.x + nav.width / 2 - width / 2)).toBeLessThan(1)
    expect(brand.x + brand.width).toBeLessThanOrEqual(nav.x)
    expect(actions.x).toBeGreaterThanOrEqual(nav.x + nav.width)
  }
})

test('loads Markdown from the More menu without a full page navigation', async ({ page }) => {
  await page.goto(sitePath('/'))
  await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')

  const navigations = []
  page.on('request', request => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      navigations.push(request.url())
    }
  })
  await page.getByRole('button', { name: '更多', exact: true }).click()
  await page.getByRole('link', { name: '关于', exact: true }).click()
  await expect(page.locator('.menu-page-context .article-content')).toContainText('你好，我是 Filling。')
  expect(navigations).toEqual([])
})

test('keeps More open across the pointer gap and toggles on consecutive clicks', async ({ page }) => {
  await page.goto(sitePath('/'))
  await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')
  const more = page.getByRole('button', { name: '更多', exact: true })
  const first = page.locator('.site-header-nav-dropdown-link').first()
  await more.hover()
  await expect(first).toBeVisible()
  const trigger = await more.boundingBox()
  const item = await first.boundingBox()
  await page.mouse.move(trigger.x + trigger.width / 2, item.y + item.height / 2, { steps: 24 })
  await expect(more).toHaveAttribute('aria-expanded', 'true')
  await expect.poll(() => first.evaluate(el => el.matches(':hover'))).toBe(true)

  await page.locator('.theme-page-title').click({ position: { x: 5, y: 5 } })
  await expect(first).toBeHidden()
  await more.click()
  await expect(more).toHaveAttribute('aria-expanded', 'true')
  await expect(first).toBeVisible()
  await more.click()
  await expect(more).toHaveAttribute('aria-expanded', 'false')
  await expect(first).toBeHidden()
})

test('navigates More with the keyboard and returns focus on Escape', async ({ page }) => {
  await page.goto(sitePath('/'))
  await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')
  const more = page.getByRole('button', { name: '更多', exact: true })
  const links = page.locator('.site-header-nav-dropdown-link')
  await more.focus()
  await expect(more).toHaveAttribute('aria-expanded', 'false')
  await page.keyboard.press('ArrowDown')
  await expect(links.first()).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(links.nth(1)).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(links.first()).toBeFocused()
  await page.keyboard.press('End')
  await expect(links.last()).toBeFocused()
  await page.keyboard.press('Home')
  await expect(links.first()).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(more).toHaveAttribute('aria-expanded', 'false')
  await expect(more).toBeFocused()
})

test('dismisses mobile navigation and returns focus after closing its sidebar', async ({ page }) => {
  const mobile = { width: 390, height: 844 }
  await page.setViewportSize(mobile)
  await page.goto(sitePath('/'))
  await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')
  const trigger = page.locator('[aria-controls="site-mobile-navigation"]')
  const menu = page.locator('#site-mobile-navigation')
  await trigger.click()
  await expect(menu).toBeVisible()
  await page.mouse.click(5, mobile.height - 8)
  await expect(menu).toBeHidden()

  await trigger.click()
  await expect(menu).toBeVisible()
  await page.setViewportSize({ width: 1024, height: mobile.height })
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await page.setViewportSize(mobile)
  await expect(trigger).toBeVisible()
  await expect(menu).toBeHidden()

  await trigger.press('Enter')
  await menu.locator('.site-mobile-nav-tool').press('Enter')
  const drawer = page.getByRole('dialog')
  await expect(drawer.locator('.sidebar-close-button')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
  await expect(trigger).toBeFocused()
})

test('all mobile links have an href and support keyboard activation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(sitePath('/'))
  await page.getByRole('button', { name: '打开导航菜单' }).click()
  const menu = page.locator('#site-mobile-navigation')
  await expect(menu.locator('a:not([href])')).toHaveCount(0)
  const link = menu.getByRole('link', { name: '留言板' })
  await expect(link).toHaveAttribute('href', sitePath('/guestbook'))
  await link.press('Enter')
  await expect(page.locator('.article-comment-embed iframe')).toHaveCount(1)
})

test('hydrates direct search links without mismatches', async ({ page }) => {
  const errors = []
  page.on('console', (message) => {
    if (/hydration/iu.test(message.text())) errors.push(message.text())
  })
  await page.goto(sitePath('/search') + '?keyword=Cloudflare')
  await expect(page.locator('.search-result-list')).toContainText('Cloudflare Worker')
  expect(errors).toEqual([])
})

test('renders static and unknown 404 routes without hydration mismatches', async ({ page }) => {
  const errors = []
  page.on('console', (message) => {
    if (/hydration/iu.test(message.text())) errors.push(message.text())
  })

  for (const path of ['/404', '/route-that-does-not-exist']) {
    await page.goto(sitePath(path))
    await expect(page.getByRole('heading', { name: '页面未找到' })).toBeVisible()
  }

  expect(errors).toEqual([])
})

test('uses the same cover for list, static metadata and the hydrated article', async ({ page }) => {
  const problems = []
  page.on('console', message => {
    if (/hydration/iu.test(message.text())) problems.push(message.text())
  })
  await page.route(/\/coverPools\.generated(?:-[\w-]+)?\.js(?:\?.*)?$/u, route => {
    problems.push('unexpected blocking cover pool request')
    return route.fulfill({ status: 404 })
  })
  await page.route(GALLERY_IMAGE, (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"/>'
    })
  )
  await page.goto(sitePath('/'))
  const card = page.locator('.article-feed-card').nth(1)
  const path = await card.getAttribute('href')
  const cover = await card.locator('img').getAttribute('src')
  const response = await page.goto(path)
  const html = await response.text()
  const sharedImage = new URL(cover, html.match(/<link rel="canonical" href="([^"]+)"/u)[1]).href
  expect(html).toContain(`property="og:image" content="${sharedImage}"`)
  expect(html).toContain(`name="twitter:image" content="${sharedImage}"`)
  await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')
  await expect(page.locator('.article-detail-page-background-image')).toHaveAttribute('src', cover)
  await expect(page.locator('[property="og:image"]')).toHaveAttribute('content', sharedImage)
  expect(problems).toEqual([])
})

test('supports article anchors, progress and returning to the top', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(articlePath)
  await page.locator('.article-toc summary').click()
  const toc = page.getByRole('navigation', { name: '文章目录' })
  const link = toc.getByRole('link', { name: '文章封面' })
  await link.click()
  const heading = page.getByRole('heading', { name: '文章封面', exact: true })
  await expect(heading).toBeInViewport()
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', /^[1-9]\d?$/u)
  await page.reload()
  await expect(heading).toBeInViewport()
  await page.getByRole('button', { name: '返回顶部' }).click()
  await expect(page.locator('.theme-main')).toHaveJSProperty('scrollTop', 0)
  await expect(page).toHaveURL((url) => !url.hash)
})

test('links the footer and autodiscovery to the generated feed', async ({ page }) => {
  await page.goto(sitePath('/'))
  const feed = sitePath('/') + 'rss.xml'
  await expect(page.locator('head link[type="application/rss+xml"]')).toHaveAttribute('href', feed)
  await expect(page.getByRole('link', { name: 'RSS 订阅' })).toHaveAttribute('href', feed)
  const response = await page.request.get(feed)
  expect(response.ok()).toBe(true)
  expect(await response.text()).toContain('<item>')
})

test('gallery serves real images and copies working Markdown links', async ({ page }) => {
  await page.unroute(GALLERY_IMAGE)
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.copiedImage = text
        }
      }
    })
  })
  await page.goto(sitePath('/images'))
  await expect(page.getByRole('link', { name: '进入后台管理图片' })).toHaveAttribute(
    'href',
    '../admin/config/?section=gallery'
  )
  await expect(page.locator('a[href*="github.com/"][href*="/upload/"]')).toHaveCount(0)
  const card = page.locator('article').first()
  const link = await card.locator('a:has(img)').evaluate((el) => el.href)
  await expect.poll(() => card.locator('img').evaluate((image) => image.naturalWidth)).toBeGreaterThan(0)
  await expect(card.locator('img')).toHaveAttribute('src', /gallery-thumbnails\/.+\.webp$/u)
  expect(await card.locator('img').evaluate(image => image.naturalWidth)).toBeLessThanOrEqual(480)
  expect(link).toContain(sitePath('/images'))
  await card.getByRole('button', { name: '复制直链' }).click()
  expect(await page.evaluate(() => window.copiedImage)).toBe(link)
  await card.getByRole('button', { name: '复制 Markdown' }).click()
  expect(await page.evaluate(() => window.copiedImage)).toBe(`![](${link})`)
})

test('defers article comments and retries a blocked provider once on demand', async ({ page }) => {
  let attempts = 0
  await page.route('https://giscus.app/client.js', route => {
    attempts += 1
    if (attempts === 1) return route.abort()
    return route.fallback()
  })
  await page.goto(articlePath)
  await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')
  await expect(page.locator('.article-comment-embed')).toBeAttached()
  expect(attempts).toBe(0)
  await page.locator('.article-comment-embed').scrollIntoViewIfNeeded()
  await page.getByRole('button', { name: '重新加载评论' }).click()
  await expect(page.locator('.article-comment-embed iframe')).toHaveCount(1)
  await page.getByRole('button', { name: '切换主题' }).click()
  await expect(page.locator('.article-comment-embed iframe')).toHaveCount(1)
  expect(attempts).toBe(2)
})

test('loads the comment sign-in callback before the article is scrolled', async ({ page }) => {
  await page.goto(articlePath + '?giscus=test')
  await expect(page.locator('.article-comment-embed iframe')).toHaveCount(1)
})

test('friend links render on direct navigation without horizontal scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(sitePath('/friends'))
  await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')
  await expect(page.locator('.friend-link-card').first()).toBeVisible()
  expect(await page.locator('.friend-links-page').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
})
