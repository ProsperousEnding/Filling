function isPlainObject(value) {
  return Object.prototype.toString.call(value) === '[object Object]'
}

function appendPath(path, key, arrayIndex = false) {
  if (arrayIndex) return `${path}[${key}]`
  return path ? `${path}.${key}` : String(key)
}

// Fields that identify a list item, strongest first. Names only identify an item while they are unique.
const IDENTITY_FIELDS = ['key', 'id', 'url', 'path', 'src']
const NAME_FIELDS = ['name', 'title', 'label', 'family']

function identityOf(item, field) {
  const value = item[field]
  if (typeof value !== 'string' && typeof value !== 'number') return ''
  const text = String(value).trim()
  return field === 'url' ? text.replace(/\/+$/u, '') : text
}

const isIdentifiable = item => [...IDENTITY_FIELDS, ...NAME_FIELDS].some(field => identityOf(item, field))

export function getAdminItemName(item) {
  const field = [...NAME_FIELDS, 'key', 'url', 'path', 'id', 'src'].find(name => identityOf(item, name))
  return field ? String(item[field]).trim() : ''
}

// Only used to pair items; every pair is still compared field by field.
function fingerprint(value) {
  return JSON.stringify(value, (_key, entry) => {
    if (typeof entry === 'bigint') return String(entry)
    if (!isPlainObject(entry)) return entry
    return Object.fromEntries(Object.entries(entry).sort(([a], [b]) => (a < b ? -1 : 1)))
  })
}

function similarity(before, after) {
  return Object.keys(before).filter(
    key => key in after && fingerprint(before[key]) === fingerprint(after[key])
  ).length
}

// Longest common subsequence of unchanged items, so removing one of two copies is not reported as a move.
function pairUnchanged(before, after, pair) {
  const lengths = Array.from({ length: before.length + 1 }, () => new Array(after.length + 1).fill(0))
  for (let i = before.length - 1; i >= 0; i -= 1) {
    for (let j = after.length - 1; j >= 0; j -= 1) {
      lengths[i][j] =
        before[i] === after[j] ? lengths[i + 1][j + 1] + 1 : Math.max(lengths[i + 1][j], lengths[i][j + 1])
    }
  }
  let i = 0
  let j = 0
  while (i < before.length && j < after.length) {
    if (before[i] === after[j]) pair(i++, j++)
    else if (lengths[i + 1][j] >= lengths[i][j + 1]) i += 1
    else j += 1
  }
}

// Returns the previous index of every current item, or -1 for a new one.
function matchItems(before, after) {
  const sources = new Array(after.length).fill(-1)
  const used = new Set()
  const pair = (from, to) => {
    sources[to] = from
    used.add(from)
  }
  const freeBefore = () => [...before.keys()].filter(index => !used.has(index))
  const freeAfter = () => [...after.keys()].filter(index => sources[index] < 0)

  const beforePrints = before.map(fingerprint)
  const afterPrints = after.map(fingerprint)
  // Most lists have no identical records. Only ambiguous copies need sequence alignment.
  if (new Set(beforePrints).size < before.length || new Set(afterPrints).size < after.length) {
    pairUnchanged(beforePrints, afterPrints, pair)
  }
  const byContent = new Map()
  for (const index of freeBefore().reverse()) {
    const key = beforePrints[index]
    if (!byContent.has(key)) byContent.set(key, [])
    byContent.get(key).push(index)
  }
  for (const to of freeAfter()) {
    const from = byContent.get(afterPrints[to])?.pop()
    if (from !== undefined) pair(from, to)
  }

  for (const field of IDENTITY_FIELDS) {
    const candidates = []
    for (const to of freeAfter()) {
      const identity = identityOf(after[to], field)
      if (!identity) continue
      for (const from of freeBefore()) {
        if (identityOf(before[from], field) !== identity) continue
        candidates.push({ from, to, score: similarity(before[from], after[to]) })
      }
    }
    candidates
      .sort((a, b) => b.score - a.score || Math.abs(a.from - a.to) - Math.abs(b.from - b.to))
      .forEach(({ from, to }) => {
        if (!used.has(from) && sources[to] < 0) pair(from, to)
      })
  }

  for (const field of NAME_FIELDS) {
    const oldItems = freeBefore()
    const newItems = freeAfter()
    for (const to of newItems) {
      const identity = identityOf(after[to], field)
      if (!identity) continue
      const from = oldItems.filter(index => identityOf(before[index], field) === identity)
      const same = newItems.filter(index => identityOf(after[index], field) === identity)
      if (from.length === 1 && same.length === 1) pair(from[0], to)
    }
  }

  // Unnamed items have nothing but their position.
  for (const to of freeAfter()) {
    if (to < before.length && !used.has(to) && !isIdentifiable(before[to]) && !isIdentifiable(after[to])) {
      pair(to, to)
    }
  }
  return sources
}

// Items outside the longest run that kept its order are the ones that moved.
function findMoved(sources) {
  const kept = [...sources.keys()].filter(index => sources[index] >= 0)
  const tails = []
  const previous = []
  for (const index of kept) {
    let low = 0
    let high = tails.length
    while (low < high) {
      const mid = Math.floor((low + high) / 2)
      if (sources[tails[mid]] < sources[index]) low = mid + 1
      else high = mid
    }
    previous[index] = tails[low - 1]
    tails[low] = index
  }
  const moved = new Set(kept)
  for (let index = tails.at(-1); index !== undefined; index = previous[index]) moved.delete(index)
  return moved
}

function nameCounts(list) {
  const counts = new Map()
  list.forEach(item => {
    const name = getAdminItemName(item)
    counts.set(name, (counts.get(name) || 0) + 1)
  })
  return counts
}

function describeItem(item, index, counts, path, fallback = item) {
  const name = getAdminItemName(item) || getAdminItemName(fallback)
  return {
    path,
    index,
    name,
    duplicate: Boolean(name) && counts.get(name) > 1
  }
}

function collectListDiff(before, after, path, changes, trail) {
  const sources = matchItems(before, after)
  const moved = findMoved(sources)
  const kept = new Set(sources)
  const oldNames = nameCounts(before)
  const newNames = nameCounts(after)

  before.forEach((item, index) => {
    if (kept.has(index)) return
    const itemPath = appendPath(path, index, true)
    changes.push({
      path: itemPath,
      before: item,
      after: undefined,
      kind: 'removed',
      items: [...trail, describeItem(item, index, oldNames, itemPath)],
      listItem: true,
      // The index belongs to the published list, where another item may live now.
      editPath: null
    })
  })

  after.forEach((item, index) => {
    const from = sources[index]
    const itemPath = appendPath(path, index, true)
    const items = [...trail, describeItem(item, index, newNames, itemPath, before[from])]
    if (from < 0 || moved.has(index)) {
      const field = [...NAME_FIELDS, ...IDENTITY_FIELDS].find(key => key in item)
      changes.push({
        path: itemPath,
        before: before[from],
        after: item,
        kind: from < 0 ? 'added' : 'moved',
        items,
        listItem: true,
        editPath: field ? appendPath(itemPath, field) : itemPath,
        ...(from < 0 ? {} : { previous: index ? describeItem(after[index - 1], index - 1, newNames) : null })
      })
    }
    if (from >= 0) collectDiff(before[from], item, itemPath, changes, items)
  })
}

function isIdentifiableList(before, after) {
  if (!Array.isArray(before ?? after) || !Array.isArray(after ?? before)) return false
  const items = [...(before || []), ...(after || [])]
  return items.length > 0 && items.every(isPlainObject) && items.some(isIdentifiable)
}

function collectDiff(before, after, path, changes, trail) {
  if (Object.is(before, after)) return
  // TomlDate preserves local dates, times and authored offsets in its ISO form.
  if (before instanceof Date && after instanceof Date && before.toISOString() === after.toISOString()) return

  if (isIdentifiableList(before, after)) {
    collectListDiff(before || [], after || [], path, changes, trail)
    return
  }

  if (Array.isArray(before) && Array.isArray(after)) {
    const length = Math.max(before.length, after.length)
    for (let index = 0; index < length; index += 1) {
      collectDiff(before[index], after[index], appendPath(path, index, true), changes, trail)
    }
    return
  }

  // An optional TOML section can first appear when a single default is changed.
  if (!path.endsWith(']')) {
    if (before === undefined && isPlainObject(after) && Object.keys(after).length) before = {}
    if (after === undefined && isPlainObject(before) && Object.keys(before).length) after = {}
  }
  if (isPlainObject(before) && isPlainObject(after)) {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)])
    keys.forEach(key => {
      collectDiff(before[key], after[key], appendPath(path, key), changes, trail)
    })
    return
  }

  changes.push({
    path: path || '配置',
    before,
    after,
    kind: before === undefined ? 'added' : after === undefined ? 'removed' : 'changed',
    items: trail,
    editPath: after === undefined && isPlainObject(before) && path.endsWith(']') ? null : path || '配置'
  })
}

// `path` locates a change for section routing. `editPath` is the live field to open, or null when it is gone.
export function createAdminConfigDiff(before = {}, after = {}) {
  const changes = []
  collectDiff(before, after, '', changes, [])
  return changes
}

export function formatAdminDiffValue(value, maxLength = 80) {
  if (value instanceof Date) return value.toISOString()
  if (value === undefined) return '未设置'
  if (value === '') return '空值'
  if (typeof value === 'boolean') return value ? '开启' : '关闭'

  if (Array.isArray(value)) return '共 ' + value.length + ' 项'
  const text = isPlainObject(value)
    ? [value.name || value.title || value.label || value.key, value.url || value.path]
        .filter(Boolean)
        .join(' · ') || '共 ' + Object.keys(value).length + ' 个字段'
    : String(value)
  if (!text) return String(value)
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text
}
