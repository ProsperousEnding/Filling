// Source identifiers are user data. Never camel-case them or merge two tables.
export function resolveCoverSources(model = {}) {
  const keys = ['source_urls', 'sourceUrls', 'style_urls', 'styleUrls']
  const tables = keys.filter(key => {
    const value = model?.[key]
    return value && typeof value === 'object' && !Array.isArray(value)
  })
  const field = tables.find(key => Object.keys(model[key]).length) || tables[0] || 'source_urls'
  return { field, sources: model?.[field] || {} }
}
