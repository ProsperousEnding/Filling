import { test, expect } from '@playwright/test'
import { mockImages, openAdmin } from './adminFixture.js'
import { sitePath } from './helpers.js'

const hosts = [
  {
    id: 'travel',
    name: '旅行相册',
    enabled: true,
    verified: true,
    endpoint: 'https://album.example.org/upload'
  },
  { id: 'daily', name: '日常图片', endpoint: 'https://photos.example.org/upload' }
]
const selectors = {
  overview: '.admin-metrics',
  articles: '.articles-filters',
  theme: '#admin-field-theme-current_preset',
  menus: '.admin-menu-navigation-list',
  layout: '.admin-structure-list',
  plugins: '.admin-plugins',
  gallery: '.gallery-card',
  profile: '.admin-profile-preview',
  cover: '.cover-source',
  imageHosts: '.host-profile'
}
const heights = width => (width < 500 ? 844 : 900)

async function setup(page, width, theme) {
  await page.setViewportSize({ width, height: heights(width) })
  await page.addInitScript(theme => localStorage.setItem('vue-blog-theme', theme), theme)
  await mockImages(page)
  await page.route('https://images.example.org/**', route =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#163445"/><path d="M0 200L210 45L370 200L520 95L640 190V360H0Z" fill="#36878b"/><circle cx="480" cy="58" r="30" fill="#faf6dc"/></svg>'
    })
  )
  const state = await openAdmin(page, true)
  state.media = (request, respond) =>
    request.url().endsWith('/image-hosts')
      ? respond({ hosts, images: [], attempts: [], defaultId: 'travel' })
      : respond({ images: [{ path: 'images/sample.webp', source: '本地图片' }], version: 'v1' })
}

async function visit(page, id) {
  if (id !== 'overview') await page.goto(sitePath('/admin/config') + '?section=' + id)
  await expect(page.locator(selectors[id]).first()).toBeVisible()
  if (id === 'cover')
    await expect(page.locator('.article-covers > [role=status]')).toContainText('当前已发布')
  await page.evaluate(() => document.fonts.ready)
}

for (const width of [320, 360, 390, 768, 820, 1024, 1440]) {
  test(`admin layout and hit areas at ${width}`, async ({ page }) => {
    test.setTimeout(60_000)
    await setup(page, width, width === 360 || width === 820 ? 'dark' : 'light')
    for (const id of Object.keys(selectors)) {
      await visit(page, id)
      const problems = await page.evaluate(width => {
        const issues = []
        if (document.documentElement.scrollWidth > width) issues.push('page overflow')
        for (const select of document.querySelectorAll('select.admin-control')) {
          if (select.offsetHeight && select.offsetHeight < (width <= 1024 ? 44 : 38))
            issues.push('short select ' + select.id)
        }
        const boxes = Array.from(
          document.querySelectorAll(
            '.admin-topbar button, .admin-visit, .admin-editor-header button, .admin-editor-header a, ' +
              '.admin-menu-navigation-row button, .admin-menu-navigation-row select, [role=switch], ' +
              '.admin-menu-order-controls button, .media-icon, .admin-editor-content summary, .admin-plugin-settings'
          )
        )
          .map(item => ({
            label: item.getAttribute('aria-label') || item.className,
            box: item.getBoundingClientRect()
          }))
          .filter(({ box }) => box.width && box.height)
        for (const [i, { label, box }] of boxes.entries()) {
          if (width <= 1024 && (box.height < 43.9 || box.width < 43.9))
            issues.push(`${label} ${box.width}x${box.height}`)
          if (box.left < 0 || box.right > width) issues.push(`${label} outside viewport`)
          for (const other of boxes.slice(i + 1)) {
            const b = other.box
            if (box.right > b.left && b.right > box.left && box.top < b.bottom && b.top < box.bottom)
              issues.push(`${label} overlaps ${other.label}`)
          }
        }
        for (const row of document.querySelectorAll('.admin-menu-navigation-row')) {
          const center = selector => {
            const box = row.querySelector(selector).getBoundingClientRect()
            return Math.round(box.top + box.height / 2)
          }
          const top = center('.admin-menu-edit')
          const bottom = center('select')
          // At the sidebar breakpoint WebKit can show mobile navigation and a full-width list.
          const narrow = row.clientWidth <= 540
          if (
            Math.abs(center('.admin-menu-page-identity') - top) > 1 ||
            top !== center('.admin-menu-order-controls') ||
            bottom !== center('[role=switch]') ||
            bottom !== center('.admin-menu-enable-command') ||
            (narrow ? bottom - top < 44 || row.offsetHeight > 114 : top !== bottom)
          )
            issues.push('misaligned menu controls at ' + row.clientWidth)
        }
        const cards = document.querySelectorAll('.cover-source')
        if (cards.length && cards[0].offsetTop !== cards[1].offsetTop) issues.push('covers must share a row')
        const tabs = document.querySelector('.admin-sections')
        if (tabs) {
          const tab = tabs.querySelector('[aria-pressed=true]').getBoundingClientRect()
          const bounds = tabs.getBoundingClientRect()
          if (tab.left < bounds.left - 1 || tab.right > bounds.right + 1) issues.push('active tab clipped')
        }
        return issues
      }, width)
      expect(problems, id).toEqual([])
    }
  })
}

for (const [id, width, theme] of [
  ['overview', 1440, 'light'],
  ['articles', 360, 'light'],
  ['menus', 320, 'light'],
  ['menus', 360, 'dark'],
  ['cover', 768, 'light'],
  ['profile', 390, 'light'],
  ['gallery', 390, 'dark'],
  ['plugins', 1024, 'light'],
  ['imageHosts', 390, 'light'],
  ['layout', 320, 'dark']
]) {
  test(`admin ${id} ${width} ${theme} @visual`, async ({ page }) => {
    await setup(page, width, theme)
    await visit(page, id)
    if (id === 'menus')
      await page
        .locator('.admin-menu-navigation-list')
        .evaluate(el =>
          window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 82, behavior: 'instant' })
        )
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    await expect(page).toHaveScreenshot(`admin-${id}-${width}-${theme}.png`, {
      animations: 'disabled',
      maxDiffPixelRatio: 0.01
    })
  })
}
