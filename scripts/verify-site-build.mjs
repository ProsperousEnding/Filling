import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { access, readFile, readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import siteConfig from '../src/framework/generated/siteConfig.generated.js'
import { resolveThemePresetAssetPath } from '../src/framework/utils/themeAsset.js'
import content from '../src/framework/generated/contentIndex.generated.js'
import { getArticlePath, getArticlesPagePath, getHomePath } from '../src/framework/router/routeManifest.js'
import { normalizeCoverConfig } from '../src/framework/utils/coverConfig.js'
import { selectHomeArticles } from '../src/framework/utils/homeArticleSelection.js'
import { resolveMenuPageRegistry } from '../src/framework/utils/menuConfig.js'
import {
  normalizeBuiltInPageLayoutsConfig,
  resolveBuiltInPageLayout
} from '../src/framework/utils/pageLayoutConfig.js'
import { encodeAssetPath, listImages } from './admin-images.mjs'
import { buildCollections, createPageRoutes } from './generate-static.mjs'
import { distDir, landingFile, prefix, site, menus, routePatterns } from './site-output.mjs'
import { resolveStaticRouteOutputFile } from './static-route-output.mjs'
import { readImageProvenance } from './image-provenance.mjs'

const rootDir = fileURLToPath(new URL('..', import.meta.url))
const indexHtml = await readFile(landingFile, 'utf8')
const configuredThemeCssFile = resolveThemePresetAssetPath(siteConfig.theme, 'css')
const themeStylesheetMatch = indexHtml.match(
  /<link id="vue-blog-theme-css" rel="stylesheet" href="([^"]+)" \/>/u
)

if (configuredThemeCssFile) {
  assert.ok(themeStylesheetMatch, 'Site index must preload the configured theme stylesheet.')
  assert.equal(
    themeStylesheetMatch[1].endsWith(`/${configuredThemeCssFile}`),
    true,
    `Site index theme stylesheet must match ${configuredThemeCssFile}.`
  )
} else {
  assert.equal(themeStylesheetMatch, null, 'Site index must not inject an unconfigured theme stylesheet.')
}

for (const expectedText of [
  '<link rel="canonical"',
  '<meta property="og:title"',
  '<meta name="twitter:card"',
  '<script type="module"',
  '<link rel="stylesheet"'
]) {
  assert.equal(indexHtml.includes(expectedText), true, `Site index is missing: ${expectedText}`)
}

for (const requiredFile of ['404.html', 'robots.txt', 'rss.xml', 'sitemap.xml', '.nojekyll']) {
  await access(path.join(distDir, requiredFile))
}

const { articles, entries } = content
const pageSize = site.pagination?.page_size || 10
const routes = await createPageRoutes({
  articles,
  ...buildCollections(entries),
  pageSize,
  menus,
  routePatterns,
  site,
  coverItems: []
})
const pages = resolveMenuPageRegistry(menus, routePatterns)
const features = site.features || {}
const sidebar =
  features.sidebar_visible !== false &&
  !['none', 'hidden'].includes(String(features.sidebar_position).trim().toLowerCase())
const cover = normalizeCoverConfig(siteConfig.cover)
const layouts = normalizeBuiltInPageLayoutsConfig(site.page_layouts)
const home = Object.fromEntries(
  Object.entries(site.home_articles || {}).map(([key, value]) => [
    key.replace(/_([a-z])/gu, (_, letter) => letter.toUpperCase()),
    value
  ])
)
const checks = new Map()
if (pages.home) {
  checks.set(getHomePath(), ['home', selectHomeArticles(articles, home).slice(0, home.pageSize || 8)])
}
if (pages.articles) {
  for (let page = 1; page <= Math.max(1, Math.ceil(articles.length / pageSize)); page++) {
    checks.set(getArticlesPagePath(page), [
      'articles',
      articles.slice((page - 1) * pageSize, page * pageSize)
    ])
  }
}

function verifyList(html, key, items) {
  const { defaultLayout } = resolveBuiltInPageLayout(key, pages[key].component, layouts)
  const container = { list: 'list', card: 'card-list', grid: 'grid-list', timeline: 'timeline' }[
    defaultLayout
  ]
  const body = html.split('theme-content-column')[1]?.split('theme-sidebar-column')[0] || ''
  assert.ok(body.includes(`class="menu-page-${container}"`), `Missing ${key} ${defaultLayout} layout`)
  const links = Array.from(body.matchAll(/<a\b[^>]*\bhref="([^"]*)"[^>]*>/gu), match => match[1])
  for (const article of items) {
    const target = prefix + getArticlePath(article).slice(1)
    assert.ok(links.includes(target), `Missing ${key} article link ${target}`)
  }
  if (defaultLayout === 'card' && items.length) assert.ok(body.includes('article-card-shell'))
  if (
    cover.list.showCover &&
    defaultLayout !== 'timeline' &&
    items.length &&
    ((cover.enabled && cover.fallback !== 'none') || items.some(item => item.coverSource))
  ) {
    assert.match(body, /<img[^>]+src="[^"]+"/u)
  }
}

const assets = new Set()
function verifyAsset(url) {
  if (/^(?:https?:|data:|\/\/)/iu.test(url)) return
  const pathname = new URL(url, 'https://dist.local').pathname
  assert.ok(pathname.startsWith(prefix), `Asset outside site base: ${url}`)
  assets.add(decodeURIComponent(pathname.slice(prefix.length)))
}

const checked = new Set()
const coverFiles = new Map()
for (const route of routes) {
  const file = resolveStaticRouteOutputFile(distDir, route.path)
  assert.ok(!checked.has(file), `Duplicate output for ${route.path}`)
  checked.add(file)
  const html = await readFile(file, 'utf8')
  assert.match(html, /<div id="app" data-vue-prerendered="true">/u, route.path)
  assert.doesNotMatch(html, /data-static-preview="true"|<div id="app"[^>]*>\s*<\/div>/u, route.path)
  assert.ok(html.includes('<link rel="canonical"'), route.path)
  if (route.path === '/admin/config') {
    assert.ok(html.includes('<meta name="robots" content="noindex,nofollow"'))
  } else {
    assert.ok(html.includes('theme-content-column'), route.path)
    assert.equal(
      html.includes('sidebar-container sidebar-container-desktop'),
      sidebar && (!route.isArticlePage || features.show_sidebar_on_articles !== false),
      route.path
    )
    assert.ok(!html.includes('id="not-found-title"'), route.path)
  }
  if (route.isArticlePage) {
    assert.ok(html.includes('<meta property="og:type" content="article"'), route.path)
    assert.ok(html.includes('class="article-detail-shell'), route.path)
  }
  if (checks.has(route.path)) verifyList(html, ...checks.get(route.path))
  for (const [, url] of html.matchAll(
    /<(?:script\b[^>]*?\ssrc|link\b[^>]*?rel="(?:stylesheet|modulepreload|preload|icon)"[^>]*?\shref|img\b[^>]*?\ssrc)="([^"]+)"/gu
  )) {
    if (url.startsWith('/')) verifyAsset(url)
  }
  const state = JSON.parse(html.match(/globalThis\.__FILLING_PRERENDER_STATE__=(.*?)<\/script>/u)[1])
  if (state.coverFile) {
    if (!coverFiles.has(state.coverFile)) {
      const json = await readFile(path.join(distDir, state.coverFile))
      const hash = createHash('sha256').update(json).digest('hex').slice(0, 16)
      assert.equal(state.coverFile, `assets/cover-assignments-${hash}.json`)
      coverFiles.set(state.coverFile, JSON.parse(json))
    }
    const assignments = coverFiles.get(state.coverFile)
    for (const [seed, url] of Object.entries(state.coverAssignments)) assert.equal(url, assignments[seed])
  }
}
for (const route of [
  ...Object.values(pages).map(page => page.path),
  ...checks.keys(),
  ...articles.map(article => getArticlePath(article))
]) {
  assert.ok(checked.has(resolveStaticRouteOutputFile(distDir, route)), `Missing enabled route ${route}`)
}
for (const chunk of Object.values(JSON.parse(await readFile(path.join(distDir, '.vite/manifest.json'))))) {
  for (const file of [chunk.file, ...(chunk.css || []), ...(chunk.assets || [])]) assets.add(file)
}
for (const asset of assets) {
  const info = await stat(path.join(distDir, asset))
  assert.ok(info.isFile() && info.size > 0, `Missing or empty asset ${asset}`)
}
console.log(`Checked ${checked.size} routes, ${articles.length} articles, ${assets.size} assets.`)

const notFoundHtml = await readFile(path.join(distDir, '404.html'), 'utf8')
assert.equal(notFoundHtml.includes('页面未找到'), true)
assert.equal(notFoundHtml.includes('data-vue-prerendered="true"'), true)
assert.equal(notFoundHtml.includes('data-static-preview="true"'), false)

const galleryHtml = await readFile(path.join(distDir, 'images', 'index.html'), 'utf8')
const provenance = await readImageProvenance(path.join(rootDir, 'docs', 'image-provenance.csv'))
assert.equal(galleryHtml.includes('data-gallery-search'), true)
assert.equal(galleryHtml.includes('data-gallery-source'), true)
assert.equal(galleryHtml.includes('data-gallery-license'), true)
assert.equal(galleryHtml.includes('data-page-size="24"'), true)
const galleryData = JSON.parse(galleryHtml.match(/const galleryData = (\[.*\])/u)[1])
assert.equal(galleryData.length, provenance.size)
const catalog = JSON.parse(await readFile(path.join(distDir, 'admin-images.json'), 'utf8'))
const byPath = new Map(catalog.map(image => [image.path, image]))
assert.equal(byPath.size, catalog.length)
const { paths: icons } = await listImages(path.join(rootDir, 'public/icons'), true)
assert.deepEqual(
  catalog.filter(image => image.path.startsWith('icons/')).map(image => image.path),
  icons.map(file => 'icons/' + encodeAssetPath(file))
)
for (const image of catalog) {
  const relative = decodeURIComponent(image.path)
  const original = await readFile(path.join(rootDir, 'public', relative))
  const built = await readFile(path.join(distDir, relative))
  assert.ok(original.length && original.equals(built), 'Damaged image ' + image.path)
}
assert.equal(catalog.filter(image => image.path.startsWith('images/')).length, galleryData.length)
const previews = new Set(await readdir(path.join(distDir, 'gallery-thumbnails')))
for (const item of galleryData) {
  assert.ok(item.url.startsWith('./') && item.thumbnail.startsWith('../gallery-thumbnails/'))
  const image = byPath.get('images/' + item.url.slice(2))
  assert.equal(image.thumbnail, item.thumbnail.slice(3))
  assert.equal(image.source, item.sourceName)
  for (const field of ['sourceUrl', 'sourceId', 'licenseStatus', 'licenseNote']) {
    assert.equal(image[field], item[field])
  }
  assert.ok(
    previews.has(path.posix.basename(item.thumbnail)) &&
      (await stat(path.join(distDir, image.thumbnail))).size,
    'Missing preview for ' + item.label
  )
}
assert.equal((galleryHtml.match(/<article\b/gu) || []).length, 1)

console.log('Static site routes, metadata, and deployment files verified.')
