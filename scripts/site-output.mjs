import path from 'node:path'
import siteConfig from '../src/framework/generated/siteConfig.generated.js'
import { configureBlogRoutePatterns, getBlogPathPatterns } from '../src/framework/router/routeManifest.js'
import { normalizeMenuConfig, resolvePrimaryMenuPage } from '../src/framework/utils/menuConfig.js'
import { resolveFeatureMenuConfig } from '../src/framework/utils/featurePageConfig.js'
import { resolveStaticRouteOutputFile } from './static-route-output.mjs'

export const distDir = path.resolve(import.meta.dirname, '../dist')
export const base = '/' + (process.env.VITE_BASE_PATH || '').trim().split('/').filter(Boolean).join('/')
export const prefix = base === '/' ? base : base + '/'
export const site = siteConfig.site
configureBlogRoutePatterns(site.routing)
export const routePatterns = getBlogPathPatterns()
export const menus = normalizeMenuConfig(resolveFeatureMenuConfig(site.menus, siteConfig))
export const landingPath = resolvePrimaryMenuPage(menus, routePatterns)?.path || '/'
export const landingFile = resolveStaticRouteOutputFile(distDir, landingPath)
