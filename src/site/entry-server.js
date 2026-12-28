import { markRaw } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createMemoryHistory } from 'vue-router'

import contentService from '@framework/adapters/markdown/contentService'
import { createSiteApp } from './createSiteApp'

// A route-local map records just the lookups actually performed by the renderer.
// The complete map is shared read-only by concurrent renders.
class RenderCovers extends Map {
  constructor(assignments, used) {
    super()
    this.assignments = assignments
    this.used = used
  }

  get(seed) {
    if (Object.hasOwn(this.assignments, seed)) {
      return (this.used[seed] = this.assignments[seed])
    }
  }
}

export async function render(url, options = {}) {
  const baseUrl = options.baseUrl || import.meta.env.BASE_URL
  const prerenderState = {}
  let covers
  if (options.coverAssignments) {
    prerenderState.coverFile = options.coverFile
    prerenderState.coverAssignments = Object.create(null)
    covers = markRaw(new RenderCovers(options.coverAssignments, prerenderState.coverAssignments))
  }
  const { app } = await createSiteApp({
    baseUrl,
    covers,
    prerenderState,
    service: contentService,
    history: createMemoryHistory(baseUrl),
    ssr: true,
    url
  })

  const renderContext = {}
  const html = await renderToString(app, renderContext)

  return {
    html,
    modules: Array.from(renderContext.modules || []),
    prerenderState
  }
}
