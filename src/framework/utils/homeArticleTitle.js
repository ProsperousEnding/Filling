const HOME_ARTICLE_MODES = new Set(['latest', 'featured', 'sticky', 'mixed'])
const HOME_ARTICLE_MODE_TITLES = Object.freeze({
  latest: '最新文章',
  featured: '精选文章',
  sticky: '置顶文章',
  mixed: '推荐文章'
})

export function normalizeHomeArticleMode(value) {
  const requestedMode = String(value || 'latest')
    .trim()
    .toLowerCase()
  return HOME_ARTICLE_MODES.has(requestedMode) ? requestedMode : 'latest'
}

export function getHomeArticleModeTitle(mode) {
  return HOME_ARTICLE_MODE_TITLES[normalizeHomeArticleMode(mode)]
}

export function resolveHomeArticlePageTitle(mode, menuConfig = {}) {
  const pages = Array.isArray(menuConfig?.pages) ? menuConfig.pages : []
  const override = pages.find(
    page =>
      String(page?.key || '')
        .trim()
        .toLowerCase() === 'home'
  )
  return String(override?.title || '').trim() || getHomeArticleModeTitle(mode)
}
