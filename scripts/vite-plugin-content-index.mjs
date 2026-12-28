import path from 'node:path'
import {
  CONTENT_INDEX_CONTENT_DIR,
  CONTENT_INDEX_OUTPUT_FILE,
  SEARCH_INDEX_OUTPUT_FILE,
  generateContentIndex
} from './build-content-index.mjs'
import {
  generateSiteConfig,
  COVER_POOLS_OUTPUT_FILE,
  SITE_CONFIG_DIR,
  SITE_CONFIG_OUTPUT_FILE
} from './build-site-config.mjs'

const generatedModules = [
  CONTENT_INDEX_OUTPUT_FILE,
  SEARCH_INDEX_OUTPUT_FILE,
  SITE_CONFIG_OUTPUT_FILE,
  COVER_POOLS_OUTPUT_FILE
]

export function contentIndexPlugin({
  buildConfig = generateSiteConfig,
  buildIndex = generateContentIndex
} = {}) {
  let devServer
  let timer
  let pendingConfig = false
  let pendingContent = false
  let generating = false

  async function generate(configChanged) {
    // Validate the complete configuration before replacing any generated index.
    if (configChanged) await buildConfig()
    await buildIndex()
  }

  async function refresh() {
    if (generating) return
    const configChanged = pendingConfig
    const contentChanged = pendingContent
    pendingConfig = false
    pendingContent = false
    generating = true
    try {
      await generate(configChanged)
      for (const file of generatedModules) {
        const module = devServer.moduleGraph.getModuleById(file)
        if (module) devServer.moduleGraph.invalidateModule(module)
      }
      if (contentChanged) devServer.ws.send({ type: 'full-reload' })
      else devServer.ws.send({ type: 'custom', event: 'filling:config', data: { valid: true } })
    } catch (error) {
      devServer.config.logger.error(error.message)
      if (configChanged)
        devServer.ws.send({ type: 'custom', event: 'filling:config', data: { valid: false } })
    } finally {
      generating = false
      if (pendingConfig || pendingContent) schedule()
    }
  }

  function schedule() {
    clearTimeout(timer)
    timer = setTimeout(refresh, 120)
  }

  function onChange(file) {
    const absolute = path.resolve(file)
    if (absolute.startsWith(SITE_CONFIG_DIR + path.sep) && absolute.endsWith('.toml')) {
      pendingConfig = true
    } else if (absolute.startsWith(CONTENT_INDEX_CONTENT_DIR + path.sep) && absolute.endsWith('.md')) {
      pendingContent = true
    } else return
    schedule()
  }

  return {
    name: 'vue-blog-content-index',
    config() {
      // Only source changes drive refreshes. The generated modules would
      // otherwise each trigger Vite's own reload during the same save.
      return { server: { watch: { ignored: generatedModules } } }
    },
    async buildStart() {
      try {
        await generate(true)
      } catch (error) {
        // Development can use the checked-in indexes while the admin repairs a file.
        // Production builds must still reject invalid configuration.
        if (!devServer) throw error
        devServer.config.logger.error(error.message)
      }
    },
    configureServer(server) {
      devServer = server
      for (const event of ['add', 'change', 'unlink']) server.watcher.on(event, onChange)
    },
    closeBundle() {
      pendingContent = false
      pendingConfig = false
      clearTimeout(timer)
      for (const event of ['add', 'change', 'unlink']) devServer?.watcher.off(event, onChange)
    }
  }
}

export default contentIndexPlugin
