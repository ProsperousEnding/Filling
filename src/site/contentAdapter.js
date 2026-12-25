import markdownContentService from '@framework/adapters/markdown/contentService'

const loadMenuService = () => import('@framework/adapters/markdown/menuPageSourceService')

export function createSiteContentAdapter(options = {}) {
  return {
    ...markdownContentService,
    baseUrl: options.baseUrl || '/',
    rssUrl: `${options.baseUrl || '/'}rss.xml`,
    getConfig: options.getConfig,
    async loadMenuPageItemDetail(page, itemId) {
      const service = await loadMenuService()
      return service.loadMenuPageItemDetail.call(this, page, itemId)
    },
    async loadMenuPageSource(page, componentKey) {
      const service = await loadMenuService()
      return service.loadMenuPageSource.call(this, page, componentKey)
    }
  }
}

export const siteContentAdapter = createSiteContentAdapter()

export default siteContentAdapter
