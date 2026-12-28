import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'

import { resolveCoverSources } from '../src/framework/utils/coverSources.js'
import { splitCoverPools } from '../scripts/build-site-config.mjs'
import { loadAllConfigs } from '../src/framework/config/configLoader.js'
import coverPools from '../src/framework/generated/coverPools.generated.js'
import siteConfig from '../src/framework/generated/siteConfig.generated.js'
import {
  DEFAULT_SEEDED_COVER_STYLE,
  DEFAULT_SEEDED_COVER_URLS,
  DEFERRED_COVER_POOL,
  SEEDED_COVER_STYLES,
  createArticleCoverSrcset,
  createOptimizedArticleCoverUrl,
  createSeededArticleCover,
  resetRuntimeRandomCoverPool,
  resolveDisplayArticleCover
} from '../src/framework/utils/articleCover.js'
import { normalizeCoverConfig } from '../src/framework/utils/coverConfig.js'
import { parseToml } from '../src/framework/utils/tomlParser.js'

const coverFile = resolve(import.meta.dirname, '../blog/config/cover.toml')
const configuredCover = existsSync(coverFile) ? parseToml(readFileSync(coverFile, 'utf8')) : {}

test('built-in cover sources contain only the maintained providers', () => {
  assert.equal(DEFAULT_SEEDED_COVER_STYLE, 'mwm-anime')
  assert.deepEqual(SEEDED_COVER_STYLES, [
    'picsum',
    'cataas',
    'mwm-anime',
    'mwm-scenery',
    'paugram-anime',
    'dmoe-anime',
    'loremflickr',
    'paugram-bing'
  ])
  assert.deepEqual(Object.keys(DEFAULT_SEEDED_COVER_URLS), SEEDED_COVER_STYLES)
})

test('new cover presets resolve to direct image endpoints', () => {
  const options = { width: 1200, height: 630 }

  assert.match(
    createSeededArticleCover('article-one', { ...options, style: 'paugram-anime' }),
    /^https:\/\/api\.paugram\.com\/wallpaper\/\?seed=\d+$/u
  )
  assert.match(
    createSeededArticleCover('article-one', { ...options, style: 'dmoe-anime' }),
    /^https:\/\/www\.dmoe\.cc\/random\.php\?seed=\d+$/u
  )
  assert.match(
    createSeededArticleCover('article-one', { ...options, style: 'loremflickr' }),
    /^https:\/\/loremflickr\.com\/1200\/630\/landscape\?lock=\d+$/u
  )
  assert.match(
    createSeededArticleCover('article-one', { ...options, style: 'paugram-bing' }),
    /^https:\/\/api\.paugram\.com\/bing\/\?seed=\d+$/u
  )
})

test('responsive cover candidates are generated only for size-aware providers', () => {
  assert.equal(
    createArticleCoverSrcset('https://picsum.photos/seed/demo/1200/630.webp', {
      widths: [480, 800, 1200]
    }),
    [
      'https://picsum.photos/seed/demo/480/252.webp 480w',
      'https://picsum.photos/seed/demo/800/420.webp 800w',
      'https://picsum.photos/seed/demo/1200/630.webp 1200w'
    ].join(', ')
  )
  assert.match(
    createArticleCoverSrcset('https://cataas.com/cat?seed=12', {
      widths: [480, 800]
    }),
    /width=480&height=252.*480w, .*width=800&height=420.*800w/u
  )
  assert.equal(
    createArticleCoverSrcset('https://t.alcy.cc/pc/?seed=12'),
    ''
  )
})

test('MWM covers use the configured image proxy and fixed responsive widths', () => {
  const imageProxyUrl = 'https://filling-config-api.initzo.com/image/cover'
  const source = 'https://t.alcy.cc/pc/?seed=12'
  const optimized = createOptimizedArticleCoverUrl(source, {
    imageProxyUrl,
    width: 1200
  })
  const optimizedUrl = new URL(optimized)

  assert.equal(optimizedUrl.origin + optimizedUrl.pathname, imageProxyUrl)
  assert.equal(optimizedUrl.searchParams.get('url'), source)
  assert.equal(optimizedUrl.searchParams.get('width'), '1200')

  const srcset = createArticleCoverSrcset(optimized, { imageProxyUrl })
  assert.match(srcset, /width=480[^,]* 480w/u)
  assert.match(srcset, /width=800[^,]* 800w/u)
  assert.match(srcset, /width=1200[^,]* 1200w/u)
})

test('unknown cover sources fall back unless a custom URL is configured', () => {
  const staleConfig = normalizeCoverConfig({
    seeded_style: 'xjh-acg'
  })

  assert.equal(staleConfig.seededStyle, 'mwm-anime')

  const customConfig = normalizeCoverConfig({
    seeded_style: 'custom-cover',
    source_urls: {
      'custom-cover': 'https://images.example.com/{seed}.webp'
    }
  })

  assert.equal(customConfig.seededStyle, 'custom-cover')
})

test('cover URL pools choose one stable source from the article seed', () => {
  const pool = [
    'https://images.example.com/one.webp',
    'https://images.example.com/two.webp',
    'https://images.example.com/three.webp'
  ]
  const config = normalizeCoverConfig({
    seeded_style: 'mwm-anime',
    source_urls: {
      'mwm-anime': pool
    }
  })
  const options = {
    style: config.seededStyle,
    fixed: true,
    styleUrls: config.styleUrls
  }
  const firstUrl = createSeededArticleCover('article-one', options)

  assert.deepEqual(config.styleUrls['mwm-anime'], pool)
  assert.equal(createSeededArticleCover('article-one', options), firstUrl)
  assert.ok(pool.includes(firstUrl))
  assert.equal(firstUrl.includes('?seed='), false)
  assert.ok(new Set([
    'article-one',
    'article-two',
    'article-three',
    'article-four'
  ].map(seed => createSeededArticleCover(seed, options))).size > 1)
})

test('random cover mode shuffles the configured pool and keeps an article stable in one build', () => {
  const pool = [
    'https://images.example.com/one.webp',
    'https://images.example.com/two.webp'
  ]
  const config = normalizeCoverConfig({
    seeded_style: 'mwm-anime',
    fixed: false,
    source_urls: {
      'mwm-anime': pool
    }
  })
  const articles = ['article-one', 'article-two'].map(slug => ({
    slug,
    title: slug,
    kind: 'article'
  }))
  const covers = articles.map(article => resolveDisplayArticleCover(article, {
    coverConfig: config
  }))

  assert.equal(config.fixed, false)
  assert.equal(new Set(covers).size, articles.length)
  assert.ok(covers.every(cover => pool.includes(cover)))
  assert.equal(resolveDisplayArticleCover(articles[0], { coverConfig: config }), covers[0])
})

test('random cover pools can be reproduced for prerender hydration', () => {
  const pool = [
    'https://images.example.com/one.webp',
    'https://images.example.com/two.webp',
    'https://images.example.com/three.webp'
  ]
  const options = {
    style: 'mwm-anime',
    randomizePool: true,
    styleUrls: { 'mwm-anime': pool }
  }
  const articleSeeds = ['article-one', 'article-two', 'article-three']

  resetRuntimeRandomCoverPool('hydration-seed')
  const prerenderedCovers = articleSeeds.map(seed => createSeededArticleCover(seed, options))
  resetRuntimeRandomCoverPool('hydration-seed')
  const hydratedCovers = articleSeeds.map(seed => createSeededArticleCover(seed, options))

  assert.deepEqual(hydratedCovers, prerenderedCovers)
  assert.equal(new Set(prerenderedCovers).size, articleSeeds.length)
})

test('fixed selection assigns distinct covers to the sample articles with an eight-image pool', () => {
  const articleSeeds = [
    'config-comments-and-analytics',
    'config-content-and-pages',
    'config-optional-features',
    'config-site-and-theme',
    'deploy-config-worker'
  ]
  const pool = Array.from({ length: 8 }, (_, index) => `/images/${index}.webp`)
  const covers = articleSeeds.map(seed => createSeededArticleCover(seed, {
    style: 'github',
    fixed: true,
    styleUrls: { github: pool }
  }))

  assert.equal(new Set(covers).size, articleSeeds.length)
})

test('generated cover pool restores every configured URL in order, including gaps and padding', () => {
  const original = configuredCover
  assert.deepEqual({ ...resolveCoverSources(siteConfig.cover).sources, ...coverPools }, resolveCoverSources(original).sources)
})

test('local and external lists are deferred regardless of their names or active source', () => {
  const sources = {
    album_travel: ['/images/local.png', 'https://a.example.org/1.jpg', 'https://b.example.org/2.jpg'],
    backup: ['https://other.example.org/share/one.webp'],
    picdock: ['/images/local.png'],
    template: 'https://example.org/{seed}.jpg',
    empty: []
  }
  const cover = { seeded_style: 'album_travel', source_urls: sources }
  const { config, pools } = splitCoverPools({ cover })
  assert.deepEqual(pools, { album_travel: sources.album_travel, backup: sources.backup, picdock: sources.picdock })
  assert.deepEqual(config.cover.source_urls, {
    ...sources,
    album_travel: DEFERRED_COVER_POOL,
    backup: DEFERRED_COVER_POOL,
    picdock: DEFERRED_COVER_POOL
  })
  const normalized = normalizeCoverConfig(cover)
  assert.equal(normalized.seededStyle, 'album-travel')
  assert.deepEqual(normalized.styleUrls[normalized.seededStyle], sources.album_travel)
  assert.deepEqual(normalized.styleUrls.backup, sources.backup)
})

test('unrendered entries restore the active pool and prerendered pages use the supplied assignments', async () => {
  const original = configuredCover
  const active = normalizeCoverConfig(original)
  const loaded = normalizeCoverConfig((await loadAllConfigs()).cover)
  if (active.enabled && active.fallback === 'seeded') {
    assert.deepEqual(loaded.styleUrls[active.seededStyle], active.styleUrls[active.seededStyle])
  } else {
    assert.equal(loaded.enabled, active.enabled)
    assert.equal(loaded.fallback, active.fallback)
  }
  const prerendered = await loadAllConfigs({ article: 'https://example.org/image.webp' })
  assert.deepEqual(prerendered.cover, siteConfig.cover)
})

test('all configured repository cover images exist regardless of library name', () => {
  const root = resolve(import.meta.dirname, '..')
  const cover = configuredCover
  for (const pool of Object.values(resolveCoverSources(cover).sources)) {
    if (!Array.isArray(pool)) continue
    for (const source of pool) {
      if (!/^\.?\/?images\//u.test(source)) continue
      const file = decodeURIComponent(source.replace(/^\.?\//u, '').split(/[?#]/u)[0])
      assert.ok(readFileSync(resolve(root, 'public', file)).length)
    }
  }
})

test('renamed lists resolve in random and fixed modes', () => {
  const pool = Array.from({ length: 60 }, (_, index) => `/images/gallery/${index}.webp`)
  const config = normalizeCoverConfig({ seeded_style: 'gallery_set', source_urls: { gallery_set: pool } })
  const articles = pool.map((_, index) => ({ slug: `test-${index}` }))
  resetRuntimeRandomCoverPool('gallery', articles)
  const random = articles.map(article => resolveDisplayArticleCover(article, { coverConfig: config }))
  assert.deepEqual(new Set(random), new Set(pool))

  const fixed = { style: config.seededStyle, fixed: true, styleUrls: config.styleUrls }
  const cover = createSeededArticleCover('test-1', fixed)
  assert.ok(pool.includes(cover))
  assert.equal(cover, createSeededArticleCover('test-1', fixed))
})

test('cover normalization exposes no visitor-specific source state', () => {
  const config = normalizeCoverConfig({
    seeded_style: 'mwm-anime',
    source_switch: {
      enabled: true,
      sources: ['mwm-scenery']
    }
  })

  assert.equal(config.seededStyle, 'mwm-anime')
  assert.equal(config.fixed, false)
  assert.equal('seededSource' in config, false)
  assert.equal('sourceSwitch' in config, false)
  assert.equal('styleSwitch' in config, false)
})

test('cover normalization exposes only an explicit image optimization endpoint', () => {
  const config = normalizeCoverConfig({
    image_proxy_url: 'https://images.example.com/image/cover'
  })

  assert.equal(config.imageProxyUrl, 'https://images.example.com/image/cover')
})

test('prerendered covers preserve menu item seeds, fixed covers and explicit overrides', () => {
  const item = { kind: 'entry', itemId: 'Notes', title: 'Notes' }
  const coverConfig = {
    seededStyle: 'picdock',
    styleUrls: { picdock: new Map([['notes', 'https://example.org/a.webp']]) }
  }
  for (const fixed of [true, false]) {
    const options = { coverConfig: { ...coverConfig, fixed } }
    assert.equal(resolveDisplayArticleCover(item, options), 'https://example.org/a.webp')
    assert.equal(resolveDisplayArticleCover({ ...item, cover: '/override.jpg' }, options), '/override.jpg')
    assert.equal(resolveDisplayArticleCover({ ...item, itemId: 'missing' }, options), '')
  }
})
