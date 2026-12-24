import configs from '../generated/siteConfig.generated.js'
import { applyConfigEnvOverrides } from './configEnvOverrides.js'

/**
 * 加载所有配置文件
 */
export function loadAllConfigs() {
  const config = applyConfigEnvOverrides(configs, import.meta.env)
  if (config?.cover?.source_urls?.picdock === '__PICDOCK_POOL__'
    && Array.isArray(globalThis.__PICDOCK_POOL__)) {
    config.cover.source_urls.picdock = globalThis.__PICDOCK_POOL__
  }
  return config
}
