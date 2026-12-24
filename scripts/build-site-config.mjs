import { mkdir, readdir, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { readFirstTomlConfig } from './read-toml-config.mjs'
import { CONFIG_FILE_DEFINITIONS } from '../src/framework/config/configManifest.js'
import { normalizeBlogRoutePatterns } from '../src/framework/router/routeManifest.js'
import {
  getMenuConfigDiagnostics,
  normalizeMenuConfig,
  resolveMenuPages
} from '../src/framework/utils/menuConfig.js'
import {
  getSidebarLayoutDiagnostics,
  getSidebarMenuLayoutDiagnostics
} from '../src/framework/utils/sidebarLayout.js'
import { resolveFeatureMenuConfig } from '../src/framework/utils/featurePageConfig.js'
import { getConfigDiagnostics } from '../src/framework/utils/configDiagnostics.js'

const ROOT_DIR = fileURLToPath(new URL('..', import.meta.url))
const CONTENT_DIR = path.join(ROOT_DIR, 'blog', 'content')
export const SITE_CONFIG_DIR = path.join(ROOT_DIR, 'blog', 'config')
export const SITE_CONFIG_OUTPUT_FILE = path.join(
  ROOT_DIR,
  'src',
  'framework',
  'generated',
  'siteConfig.generated.js'
)
export const PICDOCK_COVERS_OUTPUT_FILE = path.join(
  ROOT_DIR,
  'public',
  'picdock-covers.js'
)
const MANAGED_CONFIG_PATHS = new Set(
  CONFIG_FILE_DEFINITIONS.map(definition => definition.path)
)

function normalizeRelativePath(filePath, rootDirectory) {
  return path.relative(rootDirectory, filePath).split(path.sep).join('/')
}

export function getUnsupportedConfigPaths(configFiles, rootDirectory = ROOT_DIR) {
  return configFiles
    .map(filePath => normalizeRelativePath(filePath, rootDirectory))
    .filter(filePath => !MANAGED_CONFIG_PATHS.has(filePath))
}

async function collectTomlFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = await Promise.all(entries.map(async (entry) => {
    const entryPath = path.join(directory, entry.name)

    if (entry.isDirectory()) {
      return collectTomlFiles(entryPath)
    }

    return entry.isFile() && entry.name.endsWith('.toml') ? [entryPath] : []
  }))

  return files.flat().sort((left, right) => left.localeCompare(right, 'en'))
}

export async function getMenuPageSourceDiagnostics(
  menus,
  routePatterns,
  contentDirectory = CONTENT_DIR
) {
  const pages = resolveMenuPages(menus, routePatterns).filter(page => !page.builtIn)
  const diagnostics = []

  await Promise.all(pages.map(async (page) => {
    const source = page.component === 'context' ? page.file : page.folder

    if (!source) {
      return
    }

    if (page.component === 'context' && !source.endsWith('.md')) {
      diagnostics.push({
        level: 'error',
        code: 'unsupported-menu-page-source',
        path: `menus.pages.${page.key}.file`,
        message: `Menu page "${page.key}" source blog/content/${source} must be a .md file.`
      })
      return
    }

    const sourcePath = path.join(contentDirectory, source)
    let sourceStats

    try {
      sourceStats = await stat(sourcePath)
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        throw error
      }
    }

    const expectedType = page.component === 'context' ? 'file' : 'directory'
    const validSource = expectedType === 'file' ? sourceStats?.isFile() : sourceStats?.isDirectory()

    if (!validSource) {
      diagnostics.push({
        level: 'error',
        code: 'missing-menu-page-source',
        path: `menus.pages.${page.key}`,
        message: `Menu page "${page.key}" requires ${expectedType} blog/content/${source}.`
      })
      return
    }

    if (expectedType === 'directory') {
      const entries = await readdir(sourcePath, { withFileTypes: true })
      const hasMarkdownFiles = entries.some(entry => (
        entry.isFile() && entry.name.endsWith('.md')
      ))

      if (!hasMarkdownFiles) {
        diagnostics.push({
          level: 'warning',
          code: 'empty-menu-page-source',
          path: `menus.pages.${page.key}.folder`,
          message: `Menu page "${page.key}" source blog/content/${source} contains no Markdown files.`
        })
      }
    }
  }))

  return diagnostics
}

async function validateSiteNavigation(configs = {}) {
  const site = configs.site || {}
  const routePatterns = normalizeBlogRoutePatterns(site.routing)
  const effectiveMenus = resolveFeatureMenuConfig(site.menus, configs)
  const normalizedMenus = normalizeMenuConfig(effectiveMenus)
  const diagnostics = [
    ...getConfigDiagnostics(configs),
    ...getMenuConfigDiagnostics(effectiveMenus, routePatterns),
    ...getSidebarLayoutDiagnostics(site.sidebar),
    ...getSidebarMenuLayoutDiagnostics(site.sidebar, normalizedMenus),
    ...await getMenuPageSourceDiagnostics(normalizedMenus, routePatterns)
  ]

  diagnostics
    .filter(diagnostic => diagnostic.level === 'warning')
    .forEach((diagnostic) => {
      console.warn(`[config:${diagnostic.code}] ${diagnostic.path}: ${diagnostic.message}`)
    })

  const errors = diagnostics.filter(diagnostic => diagnostic.level === 'error')
  if (errors.length > 0) {
    throw new Error([
      'Invalid site configuration:',
      ...errors.map(diagnostic => `- ${diagnostic.path}: ${diagnostic.message}`)
    ].join('\n'))
  }
}

// Keep cover.toml editable one URL at a time. Only the generated client module
// packs consecutive, zero-padded local filenames into [directory, first, count].
function serializeSiteConfig(configs) {
  const sources = configs.cover?.source_urls
  const picdockPool = sources?.picdock
  const configForSerialization = Array.isArray(picdockPool)
    ? {
        ...configs,
        cover: {
          ...configs.cover,
          source_urls: {
            ...sources,
            picdock: picdockPool.length > 0 ? '__PICDOCK_POOL__' : []
          }
        }
      }
    : configs
  const serializedSources = configForSerialization.cover?.source_urls
  const pool = serializedSources?.github
  const serialize = value => `const siteConfig = ${JSON.stringify(value, null, 2)}`
  if (!Array.isArray(pool) || !pool.every(url => typeof url === 'string')) {
    return serialize(configForSerialization)
  }

  const packed = []
  for (let i = 0; i < pool.length;) {
    const match = pool[i].match(/^(\/images\/.+\/)(\d{1,8})\.webp$/u)
    if (!match) {
      packed.push(pool[i++])
      continue
    }

    const [, directory, first] = match
    let count = 1
    while (i + count < pool.length) {
      const next = String(Number(first) + count).padStart(first.length, '0')
      if (pool[i + count] !== `${directory}${next}.webp`) break
      count++
    }
    if (count >= 4) packed.push([directory, first, count])
    else packed.push(...pool.slice(i, i + count))
    i += count
  }

  if (packed.length === pool.length) return serialize(configForSerialization)
  const cover = {
    ...configForSerialization.cover,
    source_urls: { ...serializedSources, github: packed }
  }
  return [
    serialize({ ...configForSerialization, cover }),
    '',
    'const sources = siteConfig.cover.source_urls',
    'sources.github = sources.github.flatMap(entry => {',
    '  if (typeof entry === "string") return entry',
    '  const [directory, first, count] = entry',
    '  return Array.from({ length: count }, (_, index) =>',
    '    directory + String(Number(first) + index).padStart(first.length, "0") + ".webp"',
    '  )',
    '})'
  ].join('\n')
}

export async function generateSiteConfig() {
  const configFiles = await collectTomlFiles(SITE_CONFIG_DIR)
  const unsupportedConfigPaths = getUnsupportedConfigPaths(configFiles)

  if (unsupportedConfigPaths.length > 0) {
    throw new Error([
      'Unsupported TOML configuration files:',
      ...unsupportedConfigPaths.map(filePath => `- ${filePath}`),
      'Add supported configuration through src/framework/config/configManifest.js.'
    ].join('\n'))
  }

  const configs = {}
  const sourceByName = new Map()

  for (const filePath of configFiles) {
    const configName = path.basename(filePath, '.toml')

    if (sourceByName.has(configName)) {
      throw new Error(
        `Duplicate TOML config ${configName}.toml: ${sourceByName.get(configName)} and ${filePath}`
      )
    }

    sourceByName.set(configName, filePath)
    configs[configName] = await readFirstTomlConfig([filePath])
  }

  await validateSiteNavigation(configs)

  const picdockPool = configs.cover?.source_urls?.picdock
  if (Array.isArray(picdockPool)) {
    await writeFile(
      PICDOCK_COVERS_OUTPUT_FILE,
      `globalThis.__PICDOCK_POOL__=${JSON.stringify(picdockPool)}\n`,
      'utf8'
    )
  }

  const output = [
    '// This file is generated by scripts/build-site-config.mjs.',
    serializeSiteConfig(configs),
    '',
    'export default siteConfig',
    ''
  ].join('\n')

  await mkdir(path.dirname(SITE_CONFIG_OUTPUT_FILE), { recursive: true })
  await writeFile(SITE_CONFIG_OUTPUT_FILE, output, 'utf8')
  return configs
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await generateSiteConfig()
}
