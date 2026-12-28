import { resolveCoverSources } from '../../framework/utils/coverSources.js'
import { DEFAULT_SEEDED_COVER_URLS, normalizeSeededCoverStyle } from '../../framework/utils/articleCover.js'
import { coverSourceName } from './adminConfigModel.js'

const normalize = key => normalizeSeededCoverStyle(key, '')

export function coverLibraries(model) {
  const sources = { ...resolveCoverSources(model).sources }
  const active =
    model.fallback === 'seeded'
      ? normalizeSeededCoverStyle(model.seeded_style)
      : normalize(model.seeded_style)
  // Older configurations can use a preset without declaring it in source_urls.
  const implicit =
    model.fallback === 'seeded' &&
    Object.hasOwn(DEFAULT_SEEDED_COVER_URLS, active) &&
    !Object.keys(sources).some(key => normalize(key) === active)
  if (implicit) sources[active] = DEFAULT_SEEDED_COVER_URLS[active]
  return Object.entries(sources)
    .filter(([, value]) => Array.isArray(value) || typeof value === 'string')
    .map(([key, value]) => ({
      key,
      label: coverSourceName(key, model),
      urls: Array.isArray(value) ? value : [value],
      template: typeof value === 'string',
      implicit: implicit && active === key,
      current: active === normalize(key)
    }))
}

export function suggestLibraryKey(label, libraries) {
  const base =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/gu, '-')
      .slice(0, 40)
      .replace(/^-|-$/gu, '') || 'album'
  const used = new Set(libraries.map(item => normalize(item.key)))
  let candidate = base
  for (
    let i = 2;
    used.has(normalize(candidate)) ||
    Object.hasOwn(Object.prototype, candidate) ||
    candidate === 'prototype' ||
    normalize(candidate) !== candidate;
    i++
  )
    candidate = base + '-' + i
  return candidate
}

export function validateLibrary(libraries, original, key, label) {
  if (!label || /[\r\n\0]/u.test(label)) return '请填写封面库名称。'
  if (
    original?.key !== key &&
    (!/^[a-z0-9][a-z0-9_-]{0,63}$/u.test(key) || Object.hasOwn(Object.prototype, key) || key === 'prototype')
  ) {
    return '标识请使用小写字母、数字、短横线或下划线，以字母或数字开头。'
  }
  for (const other of libraries) {
    if (other.key === original?.key) continue
    if (normalize(other.key) === normalize(key)) return '这个标识与已有封面库冲突。'
    if (other.label.toLowerCase() === label.toLowerCase()) return '封面库名称已存在。'
  }
  if (original?.key !== key && normalize(key) !== key.replaceAll('_', '-'))
    return '该标识是图源别名，请换一个标识。'
  return ''
}

export function changeLibrary(model, original, next, replacement = '') {
  const { field } = resolveCoverSources(model)
  const sources = { ...model[field] }
  const labels = { ...model.labels }
  const result = { ...model, [field]: sources }
  if (original && next?.key !== original.key) {
    delete sources[original.key]
  }
  if (original) delete labels[original.key]
  if (next) {
    const { key, label, urls, template } = next
    sources[key] = template ? urls[0] : urls
    if (label !== coverSourceName(key)) labels[key] = label
    if (original?.current) result.seeded_style = key
  } else if (original.current) {
    result.seeded_style = replacement
    if (!replacement && model.fallback === 'seeded') result.fallback = 'none'
  }
  if (Object.keys(labels).length) result.labels = labels
  else delete result.labels
  return result
}
