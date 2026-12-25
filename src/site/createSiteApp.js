import { createApp, createSSRApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import { createSiteRouter } from './router'
import { loadAllConfigs, needsPicdockPool } from '@framework/config/configLoader'
import { installBlogRuntimeContext } from '@framework/runtime/runtimeContext'
import { useConfigStore } from '@framework/stores/config'
import contentIndex from '@framework/generated/contentIndex.generated.js'
import { resetRuntimeRandomCoverPool } from '@framework/utils/articleCover'
import { createSiteContentAdapter } from './contentAdapter'

export async function createSiteApp(options = {}) {
  const baseUrl = options.baseUrl || import.meta.env.BASE_URL
  const covers = options.prerenderState?.picdockCovers
  if (!options.ssr && !covers && needsPicdockPool()) {
    // Development and unrendered entries have no build-time assignments.
    await new Promise(resolve => {
      const script = document.createElement('script')
      script.src = baseUrl + 'picdock-covers.js'
      script.onload = script.onerror = resolve
      document.head.appendChild(script)
    })
  }
  resetRuntimeRandomCoverPool(options.coverPoolSeed, contentIndex.articles)
  const app = options.ssr || options.hydrate ? createSSRApp(App) : createApp(App)
  const pinia = createPinia()
  let configStore = null
  const contentAdapter = createSiteContentAdapter({
    baseUrl,
    getConfig: () => configStore
  })

  const runtimeContext = installBlogRuntimeContext(app, pinia, {
    baseUrl,
    contentAdapter,
    configProvider: loadAllConfigs,
    prerenderState: options.prerenderState
  })
  app.use(pinia)

  configStore = useConfigStore(pinia)
  await configStore.bootstrapConfig({
    loadStoredTheme: !options.hydrate
  })

  if (covers) {
    configStore.coverConfig.styleUrls.picdock = new Map(Object.entries(covers))
  }

  const router = createSiteRouter({
    base: baseUrl,
    history: options.history,
    routePatterns: configStore.routePatterns,
    menuConfig: configStore.menus
  })

  app.use(router)

  if (options.url) {
    await router.push(options.url)
  }

  await router.isReady()

  return {
    app,
    configStore,
    pinia,
    router,
    runtimeContext
  }
}
