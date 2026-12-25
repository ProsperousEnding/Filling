import { renderToString } from 'vue/server-renderer'
import { createMemoryHistory } from 'vue-router'

import { createSiteApp } from './createSiteApp'

export async function render(url, options = {}) {
  const baseUrl = options.baseUrl || import.meta.env.BASE_URL
  const { app, runtimeContext } = await createSiteApp({
    baseUrl,
    coverPoolSeed: options.coverPoolSeed,
    prerenderState: { picdockCovers: options.picdockCovers },
    history: createMemoryHistory(baseUrl),
    ssr: true,
    url
  })

  const renderContext = {}
  const html = await renderToString(app, renderContext)

  return {
    html,
    modules: Array.from(renderContext.modules || []),
    prerenderState: runtimeContext.prerenderState
  }
}
