import configs from '../generated/siteConfig.generated.js'
import { applyConfigEnvOverrides } from './configEnvOverrides.js'

const PICDOCK_COVERS_MARKER = '__FILLING_PICDOCK_COVERS__'

function resolveExternalCoverPools(config = {}) {
  const configuredPool = config?.cover?.source_urls?.picdock
  const runtimePool = globalThis.__FILLING_PICDOCK_COVERS__

  if (configuredPool !== PICDOCK_COVERS_MARKER || !Array.isArray(runtimePool)) {
    return config
  }

  return {
    ...config,
    cover: {
      ...config.cover,
      source_urls: {
        ...config.cover.source_urls,
        picdock: runtimePool
      }
    }
  }
}

/**
 * 加载所有配置文件
 */
export function loadAllConfigs() {
  return resolveExternalCoverPools(applyConfigEnvOverrides(configs, import.meta.env))
}
