const loadContent = () => import('@framework/adapters/markdown/contentService')
const loadMenu = () => import('@framework/adapters/markdown/menuPageSourceService')

const collectionMethods = [
  'getSidebarTaxonomy',
  'getSidebarArticles',
  'getHomeArticleList',
  'getArticleList',
  'getLatestArticles',
  'getArchiveArticles',
  'getCategories',
  'getCategoryDetail',
  'getCategoryArticles',
  'getTags',
  'getTagDetail',
  'getTagArticles'
]

export function createSiteContentAdapter(options = {}) {
  const { baseUrl = '/', service, getConfig, prerenderState = {} } = options
  const responses = prerenderState.collections || {}
  let pendingContent
  let pendingCovers

  function ensureCovers() {
    if (!prerenderState.coverFile || service) return
    return (pendingCovers ||= fetch(baseUrl + prerenderState.coverFile)
      .then(async response => {
        if (!response.ok) throw new Error('封面分配加载失败')
        const { styleUrls, seededStyle } = getConfig().coverConfig
        const entries = await response.json()
        const assignments = new Map(Object.entries(entries))
        styleUrls[seededStyle] = assignments
        return assignments
      })
      .catch(() => {
        // Keep the prerendered subset and render missing covers as placeholders.
        // The next request can retry without reloading the article index.
        pendingCovers = null
      }))
  }

  async function load() {
    pendingContent ||= (options.loadContent || loadContent)().catch(error => {
      pendingContent = null
      throw error
    })
    const [module] = await Promise.all([pendingContent, ensureCovers()])
    return module.default
  }

  const adapter = { baseUrl, rssUrl: baseUrl + 'rss.xml', getConfig, ensureCovers }
  // SSR has a synchronous service. Replay the same calls synchronously during
  // hydration, including sidebar calls that may be repeated by multiple views.
  for (const method of [...collectionMethods, 'getArticleDetail', 'getRelatedArticles', 'searchArticles']) {
    adapter[method] = (...args) => {
      if (collectionMethods.includes(method)) {
        const key = method + JSON.stringify(args)
        if (Object.hasOwn(responses, key)) return responses[key]
        if (service) {
          prerenderState.collections = responses
          return (responses[key] = service[method].apply(adapter, args))
        }
      }
      // Article detail and menu views already serialize their own results.
      if (service) return service[method].apply(adapter, args)
      return load().then(content => content[method].apply(adapter, args))
    }
  }

  for (const method of ['loadMenuPageItemDetail', 'loadMenuPageSource']) {
    adapter[method] = async (...args) => {
      const [menu] = await Promise.all([loadMenu(), ensureCovers()])
      return menu[method].apply(adapter, args)
    }
  }
  return adapter
}

export const siteContentAdapter = createSiteContentAdapter()
export default siteContentAdapter
