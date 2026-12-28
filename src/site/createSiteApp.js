import { createApp, createSSRApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import { createSiteRouter } from './router'
import { loadAllConfigs } from '@framework/config/configLoader'
import { installBlogRuntimeContext } from '@framework/runtime/runtimeContext'
import { useConfigStore } from '@framework/stores/config'
import { resetRuntimeRandomCoverPool } from '@framework/utils/articleCover'
import { createSiteContentAdapter } from './contentAdapter'

export async function createSiteApp(options = {}) {
  const baseUrl = options.baseUrl || import.meta.env.BASE_URL
  const covers = options.prerenderState?.coverAssignments
  if (!options.ssr && !covers && !options.hydrate) {
    const { default: index } = await import('@framework/generated/contentIndex.generated.js')
    resetRuntimeRandomCoverPool(options.coverPoolSeed, index.articles)
  }
  const app = options.ssr || options.hydrate ? createSSRApp(App) : createApp(App)
  const pinia = createPinia()
  let configStore = null
  const contentAdapter = createSiteContentAdapter({
    baseUrl,
    service: options.service,
    prerenderState: options.prerenderState,
    getConfig: () => configStore
  })

  const runtimeContext = installBlogRuntimeContext(app, pinia, {
    baseUrl,
    contentAdapter,
    configProvider: () => loadAllConfigs(covers),
    prerenderState: options.prerenderState
  })
  app.use(pinia)

  configStore = useConfigStore(pinia)
  await configStore.bootstrapConfig({
    loadStoredTheme: !options.hydrate
  })

  if (covers) {
    const { styleUrls, seededStyle } = configStore.coverConfig
    styleUrls[seededStyle] = options.covers || new Map(Object.entries(covers))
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
