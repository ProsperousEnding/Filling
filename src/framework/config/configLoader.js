import { resolveCoverSources } from '../utils/coverSources.js'
import configs from '../generated/siteConfig.generated.js'
import { DEFERRED_COVER_POOL } from '../utils/articleCover.js'
import { normalizeCoverConfig } from '../utils/coverConfig.js'
import { applyConfigEnvOverrides } from './configEnvOverrides.js'

export async function loadAllConfigs(coverAssignments) {
  const config = applyConfigEnvOverrides(configs, import.meta.env)
  if (coverAssignments) return config

  const cover = normalizeCoverConfig(config.cover)
  if (
    !cover.enabled ||
    cover.fallback !== 'seeded' ||
    cover.styleUrls[cover.seededStyle] !== DEFERRED_COVER_POOL
  ) {
    return config
  }

  // Development and unrendered entries have no build-time assignments.
  const { field, sources } = resolveCoverSources(config.cover)
  const { default: pools } = await import('../generated/coverPools.generated.js')
  return {
    ...config,
    cover: {
      ...config.cover,
      [field]: { ...sources, ...pools }
    }
  }
}
