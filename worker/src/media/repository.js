import { parse, stringify } from 'smol-toml'
import { resolveCoverSources } from '../../../src/framework/utils/coverSources.js'
import { HttpError } from '../http.js'
import { parseImageProvenance, updateProvenance, validateImageProvenance } from './provenance.js'
import { coverPath, references } from './references.js'
import { digest, imagePattern, invalid } from './uploads.js'

export const csvPath = 'docs/image-provenance.csv'
export const isImage = path =>
  path.startsWith('public/images/') &&
  imagePattern.test(path) &&
  !path.split('/').some(part => part.startsWith('.'))
const encode = path =>
  path
    .split('/')
    .map(part => encodeURIComponent(part).replaceAll('(', '%28').replaceAll(')', '%29'))
    .join('/')

export function mediaConflict() {
  throw new HttpError(409, 'media-conflict', '文件或引用已变化，请刷新图片库并重新预览。')
}

export function catalog(snapshot) {
  const { paths, texts, version } = snapshot
  const files = paths
    .filter(isImage)
    .sort()
    .map(path => path.slice(6))
  let records
  try {
    records = parseImageProvenance(texts.get(csvPath))
    validateImageProvenance(files, records)
  } catch {
    invalid('来源清单与图片不一致，请检查 docs/image-provenance.csv。')
  }
  const images = files.map(file => {
    const { sourceName, sourceUrl, sourceId, licenseStatus, licenseNote } = records.get(file)
    return {
      path: encode(file.slice(1)),
      source: sourceName,
      sourceUrl,
      sourceId,
      licenseStatus,
      licenseNote
    }
  })
  return { version, images }
}

function updatePool(source, memberships, additions, poolKey) {
  const config = parse(source)
  // Remove from the end so earlier indexes remain valid.
  for (const { field } of memberships.slice().reverse()) {
    const [section, key, index] = field.split('.')
    const pool = config[section][key]
    pool.splice(Number(index), 1)
    if (!pool.length) invalid('请保留至少一张 ' + key + ' 封面。')
  }
  const { sources: pools } = resolveCoverSources(config)
  if (additions.length) {
    if (typeof poolKey !== 'string' || !Object.hasOwn(pools, poolKey) || !Array.isArray(pools[poolKey]))
      invalid('找不到所选封面库，请刷新后选择已保存的图片列表。')
    const pool = pools[poolKey]
    for (const item of additions) if (!pool.includes(item)) pool.push(item)
  }
  // The checked-in pools use multiline arrays. Preserve unrelated TOML and
  // comments when an array can be replaced without changing other values.
  const changed = new Set(memberships.map(item => item.field.split('.')[1]))
  if (additions.length) changed.add(poolKey)
  let content = source
  for (const key of changed) {
    if (!/^[\w-]+$/u.test(key) || !Array.isArray(pools[key])) continue
    const pattern = new RegExp('^' + key + '\\s*=\\s*\\[\\r?\\n(?:[ \\t]+".*",?\\r?\\n)*\\]', 'mu')
    const lines = pools[key].map(url => '  ' + JSON.stringify(url) + ',')
    content = content.replace(pattern, () =>
      [key + ' = [', ...lines, ']'].join(source.includes('\r\n') ? '\r\n' : '\n')
    )
  }
  if (JSON.stringify(parse(content)) !== JSON.stringify(config)) content = stringify(config) + '\n'
  if (new TextEncoder().encode(content).length > 128 * 1024) invalid('封面配置超过 128 KiB。')
  return content
}

export function sourceFields(data) {
  const fields = [
    data.source,
    data.sourceUrl || '',
    data.sourceId ?? '',
    data.licenseStatus,
    data.licenseNote || ''
  ]
  if (
    fields.some(value => typeof value !== 'string' || value.length > 500 || /[\r\n\0]/u.test(value)) ||
    !data.source.trim() ||
    !data.licenseStatus.trim()
  )
    invalid('请填写图片来源和授权状态。')
  if (fields[1] && !/^https?:\/\/[^\s]+$/iu.test(fields[1]))
    invalid('来源地址必须是有效的 HTTP 或 HTTPS 链接。')
  return fields.map(field => field.trim())
}

export async function planImages(snapshot, { data, uploads }, apply) {
  const { version, paths, texts, origins, fingerprints = {} } = snapshot
  if (data.version !== version) mediaConflict()
  const { images } = catalog(snapshot)
  const existing = new Map(images.map(image => [image.path, decodeURIComponent('/' + image.path)]))
  const removed = new Set()
  const additions = []
  const changes = []
  // Existing clients sent only a checkbox for the repository's original GitHub pool.
  const poolKey = data.addToPool === true ? (data.poolKey ?? 'github') : null
  if (data.addToPool === true && (typeof poolKey !== 'string' || !poolKey)) invalid('请选择封面库。')
  let edited
  let blocked = [],
    pools = []
  if (data.action === 'edit') {
    if (!Array.isArray(data.paths) || data.paths.length !== 1 || uploads.length > 1)
      invalid('每次只能编辑一张仓库图片。')
    const file = existing.get(data.paths[0])
    if (!file) invalid('所选文件无效或已移除。')
    const original = images.find(image => image.path === data.paths[0])
    const fields = sourceFields({ ...original, ...data })
    if (uploads.length) {
      const upload = uploads[0]
      const format = path => path.split('.').pop().toLowerCase().replace('jpeg', 'jpg')
      if (format(upload.name) !== format(file)) invalid('请使用与原图相同格式的替换文件。')
      changes.push({ path: 'public' + file, content: upload.content, replace: true })
    } else if (JSON.stringify(fields) === JSON.stringify(sourceFields(original))) {
      invalid('图片信息没有变化。')
    }
    edited = [file, ...fields, new Date().toISOString().slice(0, 10)]
  } else if (data.action === 'delete' && !uploads.length) {
    if (!Array.isArray(data.paths) || !data.paths.length || data.paths.length > 100)
      invalid('每批可删除 1 至 100 张图片。')
    for (const selected of data.paths) {
      const file = existing.get(selected)
      if (!file || removed.has(file)) invalid('所选文件无效或已移除。')
      removed.add(file)
      changes.push({ path: 'public' + file, remove: true })
    }
    const result = references(texts, removed, origins)
    blocked = result.blocked
    pools = result.pools
  } else if (data.action === 'upload' && uploads.length) {
    const fields = sourceFields(data)
    const poolField = poolKey ? resolveCoverSources(parse(texts.get(coverPath))).field : ''
    const names = new Set(paths.map(value => value.normalize('NFC').toLowerCase()))
    for (const { name, content } of uploads) {
      const file = '/images/uploads/' + name
      const path = 'public' + file
      if (names.has(path.toLowerCase())) invalid('文件已存在，请更名后上传。' + name)
      names.add(path.toLowerCase())
      changes.push({ path, content })
      additions.push([file, ...fields, new Date().toISOString().slice(0, 10)])
      if (poolKey) pools.push({ path: file, file: coverPath, field: poolField + '.' + poolKey })
    }
  } else invalid('请选择需要操作的图片。')

  const files = edited ? [edited[0]] : changes.map(change => change.path.slice(6))
  const hashes = await Promise.all(
    changes.map(item => (item.remove ? fingerprints[item.path] : digest(item.content)))
  )
  const csv = updateProvenance(texts.get(csvPath), removed, additions, edited)
  try {
    validateImageProvenance(
      [...existing.values()].filter(path => !removed.has(path)).concat(additions.map(row => row[0])),
      parseImageProvenance(csv)
    )
  } catch {
    invalid('来源信息无效，请检查来源地址和授权说明。')
  }
  changes.push({ path: csvPath, content: csv })
  if (pools.length) {
    const content = updatePool(
      texts.get(coverPath),
      removed.size ? pools : [],
      additions.map(row => encode(row[0])),
      poolKey
    )
    changes.push({ path: coverPath, content })
  }
  const token = await digest(
    JSON.stringify([
      version,
      data.action,
      files,
      hashes,
      pools,
      additions.map(row => row.slice(0, -1)),
      edited?.slice(0, -1),
      edited && fingerprints['public' + edited[0]]
    ])
  )
  if (apply && data.token !== token) mediaConflict()
  if (apply && blocked.length) invalid('图片仍被引用，不能删除。')
  const preview = { files, pools, blocked, token }
  if (additions.length) preview.firstAdded = encode(additions[0][0].slice(1))
  return { preview, changes }
}
