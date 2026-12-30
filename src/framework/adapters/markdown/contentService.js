import contentIndexData from '../../generated/contentIndex.generated.js'
import { resolveArticleCover } from '../../utils/articleCover.js'
import { resolveSiteAssetUrl } from '../../utils/siteAsset.js'
import { selectHomeArticles } from '../../utils/homeArticleSelection.js'
import { useConfigStore } from '../../stores/config'

function safeDecodeURIComponent(input) {
  try {
    return decodeURIComponent(input)
  } catch {
    return input
  }
}

function normalizeArticleLookupId(input) {
  if (input === null || input === undefined) return ''

  return safeDecodeURIComponent(String(input))
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/\.md$/i, '')
}

function toSlugId(input) {
  if (!input || typeof input !== 'string') return ''
  return input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

function normalizeTextValue(input) {
  return String(input || '')
    .replace(/\r\n/g, '\n')
    .replace(/\s+/g, ' ')
    .trim()
}

function buildAllArticles() {
  const articles = Array.isArray(contentIndexData?.articles)
    ? contentIndexData.articles.slice()
    : []

  return articles
    .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
}

function buildAllContentEntries() {
  const entries = Array.isArray(contentIndexData?.entries)
    ? contentIndexData.entries.slice()
    : []

  return entries
    .filter(entry => Boolean(String(entry?.to || '').trim()))
    .sort((a, b) => (
      new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
      || String(a?.title || '').localeCompare(String(b?.title || ''), 'zh-CN')
    ))
}

const allArticles = buildAllArticles()
const allContentEntries = buildAllContentEntries()
const articleIndex = new Map()
const articleAliasIndex = new Map()
const articleDetailCache = new Map()

function serializeConfigCacheKey(config = {}) {
  return JSON.stringify(config || {})
}

function serializeRawContentCacheKey(rawContent = '') {
  const value = String(rawContent || '')
  let hash = 0

  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) - hash + value.charCodeAt(index)) | 0
  }

  return `${value.length}:${hash}`
}

function getRuntimeConfig(context) {
  return typeof context?.getConfig === 'function'
    ? (context.getConfig() || {})
    : useConfigStore()
}

function getRuntimeBaseUrl(context) {
  return String(context?.baseUrl || '/').trim() || '/'
}

function resolveRuntimeCover(sourceValue, seedInput, context) {
  const cover = resolveArticleCover(sourceValue, seedInput, {
    coverConfig: getRuntimeConfig(context).coverConfig
  })

  return resolveSiteAssetUrl(cover, getRuntimeBaseUrl(context))
}

function hydrateArticleCover(article = {}, context) {
  return {
    ...article,
    cover: resolveRuntimeCover(
      article?.coverSource || article?.cover,
      article?.slug || article?.id || article?.title,
      context
    )
  }
}

function hydrateEntryCover(entry = {}, context) {
  return {
    ...entry,
    cover: resolveRuntimeCover(
      entry?.coverSource || entry?.cover,
      entry?.itemId || entry?.id || entry?.sourcePath || entry?.title,
      context
    )
  }
}

function indexArticleKey(index, key, article, override = true) {
  const normalizedKey = normalizeArticleLookupId(key)

  if (!normalizedKey) {
    return
  }

  if (override || !index.has(normalizedKey)) {
    index.set(normalizedKey, article)
  }
}

function buildArticleIndices() {
  allArticles.forEach((article) => {
    indexArticleKey(articleIndex, article.id, article)
    indexArticleKey(articleIndex, article.slug, article)

    indexArticleKey(articleAliasIndex, toSlugId(article.id), article, false)
    indexArticleKey(articleAliasIndex, toSlugId(article.slug), article, false)
    indexArticleKey(articleAliasIndex, article.title, article, false)
    indexArticleKey(articleAliasIndex, toSlugId(article.title), article, false)
  })
}

function resolveArticleRecord(id) {
  const normalizedId = normalizeArticleLookupId(id)

  if (!normalizedId) {
    return null
  }

  return articleIndex.get(normalizedId)
    || articleAliasIndex.get(normalizedId)
    || articleAliasIndex.get(toSlugId(normalizedId))
    || null
}

const categoryIndex = new Map()
const categoryEntriesIndex = new Map()
const tagIndex = new Map()
const tagEntriesIndex = new Map()
const archiveIndex = new Map()
let searchIndexPromise = null

function createCountEntity(id, name, count, description = null) {
  return {
    id,
    name,
    description,
    articleCount: count,
    count
  }
}

function buildIndices() {
  allContentEntries.forEach((entry) => {
    if (entry.category?.id) {
      const key = entry.category.id
      const existing = categoryIndex.get(key)
        || createCountEntity(entry.category.id, entry.category.name, 0)

      existing.articleCount += 1
      existing.count = existing.articleCount
      categoryIndex.set(key, existing)

      if (!categoryEntriesIndex.has(key)) {
        categoryEntriesIndex.set(key, [])
      }
      categoryEntriesIndex.get(key).push(entry)
    }

    if (Array.isArray(entry.tags)) {
      entry.tags.forEach((tag) => {
        const key = tag.id
        const existing = tagIndex.get(key)
          || createCountEntity(tag.id, tag.name, 0)

        existing.articleCount += 1
        existing.count = existing.articleCount
        tagIndex.set(key, existing)

        if (!tagEntriesIndex.has(key)) {
          tagEntriesIndex.set(key, [])
        }
        tagEntriesIndex.get(key).push(entry)
      })
    }

    const date = entry.createdAt ? new Date(entry.createdAt) : null
    const year = date ? date.getUTCFullYear() : undefined
    if (year) {
      if (!archiveIndex.has(year)) {
        archiveIndex.set(year, [])
      }
      archiveIndex.get(year).push(entry)
    }
  })
}

buildArticleIndices()
buildIndices()

function buildTaxonomyList(index, entriesIndex) {
  return Array.from(index.values())
    .sort((a, b) => b.count - a.count || String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN'))
    .map(item => ({
      ...item,
      previews: entriesIndex.get(item.id).slice(0, 4).map(({ title, to, createdAt }) => ({
        title, to, createdAt
      }))
    }))
}

const categoryList = buildTaxonomyList(categoryIndex, categoryEntriesIndex)
const tagList = buildTaxonomyList(tagIndex, tagEntriesIndex)
const archiveList = Array.from(archiveIndex.entries())
  .map(([year, entries]) => ({ year, count: entries.length, articles: entries }))
  .sort((a, b) => b.year - a.year)

function getScopedArticles(categoryId, tagId) {
  return allArticles
    .filter((article) => {
      const categoryMatched = !categoryId || article.category?.id === categoryId
      const tagMatched = !tagId || (Array.isArray(article.tags) && article.tags.some(tag => tag.id === tagId))
      return categoryMatched && tagMatched
    })
}

function getArchiveGroups(context) {
  return archiveList.map(group => ({
    ...group,
    articles: Array.isArray(group.articles)
      ? group.articles.map(article => hydrateEntryCover(article, context))
      : []
  }))
}

function getArchiveArticlesByYear(year, context) {
  return (archiveIndex.get(year) || []).map(article => hydrateEntryCover(article, context))
}

async function loadSearchIndex() {
  if (!searchIndexPromise) {
    searchIndexPromise = import('../../generated/searchIndex.generated.js')
      .then(({ default: searchIndexData }) => {
        const entries = Array.isArray(searchIndexData?.entries)
          ? searchIndexData.entries
          : []

        return entries.map(entry => ({
          record: entry,
          titleHaystack: String(entry?.titleHaystack || ''),
          metaHaystack: String(entry?.metaHaystack || '')
        }))
      })
      .catch((error) => {
        searchIndexPromise = null
        throw error
      })
  }

  return searchIndexPromise
}

async function getSearchResults(query, context) {
  if (!query || typeof query !== 'string') return []

  const terms = normalizeTextValue(query).toLowerCase().split(/\s+/).filter(Boolean)
  const searchIndex = await loadSearchIndex()

  return searchIndex
    .map((entry) => {
      const contentHaystack = String(entry.record?.plainText || '').toLowerCase()
      const score = terms.reduce((sum, term) => {
        let next = sum

        if (entry.titleHaystack.includes(term)) {
          next += 5
        }
        if (entry.metaHaystack.includes(term)) {
          next += 3
        }
        if (contentHaystack.includes(term)) {
          next += 1
        }

        return next
      }, 0)

      return {
        record: entry.record,
        score
      }
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => (
      b.score - a.score
      || new Date(b.record.createdAt || 0) - new Date(a.record.createdAt || 0)
    ))
    .map(({ record }) => ({
      ...record,
      cover: resolveSiteAssetUrl(record.cover, getRuntimeBaseUrl(context))
    }))
}

function paginate(list, page = 1, pageSize = 10) {
  const p = Math.max(1, parseInt(page, 10))
  const s = Math.max(1, parseInt(pageSize, 10))
  const start = (p - 1) * s
  const end = start + s
  return {
    data: list.slice(start, end),
    total: list.length,
    page: p,
    pageSize: s
  }
}

function hydratePage(items, page, pageSize, hydrate, context) {
  const result = paginate(items, page, pageSize)
  result.data = result.data.map(item => hydrate(item, context))
  return result
}

async function hydrateArticleDetail(article, context) {
  if (!article?.sourcePath) {
    return null
  }

  const { default: articleFileLoaders } = await import('./articleFiles.js')
  const sourceLoader = articleFileLoaders[article.sourcePath]

  if (typeof sourceLoader !== 'function') {
    return null
  }

  const [{ parseArticleDetail }, rawContent] = await Promise.all([
    import('./articleSourceParser.js'),
    sourceLoader()
  ])
  const configStore = getRuntimeConfig(context)
  const codeBlockConfig = configStore.codeBlockConfig
  const markdownConfig = configStore.markdownConfig
  const coverConfig = configStore.coverConfig
  const cacheKey = [
    article.sourcePath,
    serializeRawContentCacheKey(rawContent),
    serializeConfigCacheKey(codeBlockConfig),
    serializeConfigCacheKey(markdownConfig),
    serializeConfigCacheKey(coverConfig),
    article.coverSource
  ].join('::')

  if (articleDetailCache.has(cacheKey)) {
    return articleDetailCache.get(cacheKey)
  }

  const parsedDetail = parseArticleDetail(rawContent, article.sourcePath, {
    codeBlockConfig,
    markdownConfig,
    coverConfig: Object.hasOwn(article, 'originalCoverSource')
      ? { ...coverConfig, articleCovers: { [article.id]: article.coverSource } }
      : coverConfig
  })
  const detail = {
    ...hydrateArticleCover(article, context),
    ...parsedDetail,
    cover: resolveSiteAssetUrl(parsedDetail.cover, getRuntimeBaseUrl(context)),
    license: (!parsedDetail.license && !parsedDetail.licenseDisabled && article.license)
      ? article.license
      : parsedDetail.license
  }

  articleDetailCache.set(cacheKey, detail)
  return detail
}

const contentService = {
  getArticleList(params = {}) {
    const page = params.page ?? 1
    const pageSize = params.pageSize ?? 10
    const categoryId = params.category ? toSlugId(String(params.category)) : null
    const tagId = params.tag ? toSlugId(String(params.tag)) : null

    const filtered = getScopedArticles(categoryId, tagId)

    return hydratePage(filtered, page, pageSize, hydrateArticleCover, this)
  },

  getHomeArticleList(params = {}) {
    const config = params.config || {}
    const page = params.page ?? 1
    const pageSize = params.pageSize ?? config.pageSize ?? 8
    const filtered = selectHomeArticles(allArticles, config)

    if (config.paginate === false) {
      return {
        data: filtered.slice(0, pageSize).map(article => hydrateArticleCover(article, this)),
        total: Math.min(filtered.length, pageSize),
        page: 1,
        pageSize
      }
    }

    return hydratePage(filtered, page, pageSize, hydrateArticleCover, this)
  },

  async getArticleDetail(id) {
    const article = resolveArticleRecord(id)

    if (!article) {
      return null
    }

    return hydrateArticleDetail(article, this)
  },

  getSidebarTaxonomy(source, limit) {
    const list = source === 'categories' ? categoryList : tagList
    // Include one extra count for the sidebar's "view all" link, without post previews.
    return list.slice(0, limit ? limit + 1 : list.length)
      .map(({ id, name, count }) => ({ id, name, count }))
  },

  getSidebarArticles(limit) {
    return allArticles.slice(0, limit).map(({ id, title, slug, date }) => ({ id, title, slug, date }))
  },

  getLatestArticles(limit = 5) {
    return allArticles.slice(0, limit).map(article => hydrateArticleCover(article, this))
  },

  getRelatedArticles(id, limit = 3) {
    const current = resolveArticleRecord(id)
    if (!current) return []

    const related = allArticles.filter(article => {
      if (article.id === current.id) return false
      const sameCategory = article.category && current.category && article.category.id === current.category.id
      const sharedTag = Array.isArray(article.tags) && Array.isArray(current.tags) && article.tags.some(tag => current.tags.some(ct => ct.id === tag.id))
      return sameCategory || sharedTag
    })

    return related.slice(0, limit).map(article => hydrateArticleCover(article, this))
  },

  getArchiveArticles(year) {
    if (year) {
      const targetYear = parseInt(year, 10)
      return getArchiveArticlesByYear(targetYear, this)
    }

    return getArchiveGroups(this)
  },

  getCategories() {
    return categoryList
  },

  getTags() {
    return tagList
  },

  getCategoryDetail(id) {
    const categoryId = toSlugId(String(id))
    return categoryIndex.get(categoryId) || null
  },

  getCategoryArticles(id, params = { page: 1, pageSize: 10 }) {
    const categoryId = toSlugId(String(id))
    const entries = categoryEntriesIndex.get(categoryId) || []
    return hydratePage(entries, params.page, params.pageSize, hydrateEntryCover, this)
  },

  getTagDetail(id) {
    const tagId = toSlugId(String(id))
    return tagIndex.get(tagId) || null
  },

  getTagArticles(id, params = { page: 1, pageSize: 10 }) {
    const tagId = toSlugId(String(id))
    const entries = tagEntriesIndex.get(tagId) || []
    return hydratePage(entries, params.page, params.pageSize, hydrateEntryCover, this)
  },

  async searchArticles(params = {}) {
    if (typeof params === 'string') {
      return getSearchResults(params, this)
    }

    const keyword = typeof params.keyword === 'string' ? params.keyword : ''
    const page = params.page ?? 1
    const pageSize = params.pageSize ?? 10
    const matches = await getSearchResults(keyword, this)

    return paginate(matches, page, pageSize)
  }
}

export default contentService
