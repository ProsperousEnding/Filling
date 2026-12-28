const REQUIRED_COLUMNS = Object.freeze([
  'path',
  'source_name',
  'source_url',
  'source_id',
  'license_status',
  'license_note',
  'reviewed_at'
])

function parseCsvLine(line) {
  const values = []
  let value = ''
  let quoted = false

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index]

    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        value += '"'
        index += 1
      } else {
        quoted = !quoted
      }
      continue
    }

    if (character === ',' && !quoted) {
      values.push(value.trim())
      value = ''
      continue
    }

    value += character
  }

  if (quoted) {
    throw new Error('Image provenance CSV contains an unterminated quoted value.')
  }

  values.push(value.trim())
  return values
}

function normalizePath(value) {
  const normalized = String(value || '')
    .trim()
    .replaceAll('\\', '/')

  if (!normalized.startsWith('/images/') || normalized.includes('?') || normalized.includes('#')) {
    return ''
  }

  return normalized
}

function normalizeUrl(value) {
  const normalized = String(value || '').trim()
  if (!normalized) return ''

  try {
    const url = new URL(normalized)
    return ['http:', 'https:'].includes(url.protocol) ? url.toString() : ''
  } catch {
    return ''
  }
}

function normalizeRecord(headers, values, lineNumber) {
  const record = Object.fromEntries(headers.map((header, index) => [header, values[index] || '']))
  const path = normalizePath(record.path)

  if (!path) {
    throw new Error(`Image provenance row ${lineNumber} has an invalid path.`)
  }

  if (!record.source_name) {
    throw new Error(`Image provenance row ${lineNumber} is missing source_name.`)
  }

  if (record.source_url && !normalizeUrl(record.source_url)) {
    throw new Error(`Image provenance row ${lineNumber} has an invalid source_url.`)
  }

  if (!record.license_status) {
    throw new Error(`Image provenance row ${lineNumber} is missing license_status.`)
  }

  return {
    path,
    sourceName: record.source_name,
    sourceUrl: normalizeUrl(record.source_url),
    sourceId: record.source_id,
    licenseStatus: record.license_status,
    licenseNote: record.license_note,
    reviewedAt: record.reviewed_at
  }
}

export function parseImageProvenance(content) {
  const lines = content.split(/\r?\n/u).filter(line => line.trim())

  if (!lines.length) {
    throw new Error('Image provenance CSV is empty.')
  }

  const headers = parseCsvLine(lines[0])
  if (
    headers.length !== REQUIRED_COLUMNS.length ||
    headers.some((header, index) => header !== REQUIRED_COLUMNS[index])
  ) {
    throw new Error(`Image provenance CSV must use columns: ${REQUIRED_COLUMNS.join(',')}.`)
  }

  const records = lines.slice(1).map((line, index) => {
    const values = parseCsvLine(line)
    if (values.length !== headers.length) {
      throw new Error(
        `Image provenance row ${index + 2} has ${values.length} values, expected ${headers.length}.`
      )
    }
    return normalizeRecord(headers, values, index + 2)
  })

  const byPath = new Map()
  records.forEach(record => {
    if (byPath.has(record.path)) {
      throw new Error(`Image provenance contains duplicate path: ${record.path}`)
    }
    byPath.set(record.path, record)
  })

  return byPath
}

export function validateImageProvenance(imagePaths, records) {
  const expected = new Set(imagePaths)
  const actual = new Set(records.keys())
  const missing = imagePaths.filter(path => !actual.has(path))
  const extra = Array.from(actual).filter(path => !expected.has(path))

  if (missing.length || extra.length) {
    const details = [
      missing.length ? `missing ${missing.join(', ')}` : '',
      extra.length ? `extra ${extra.join(', ')}` : ''
    ]
      .filter(Boolean)
      .join('; ')
    throw new Error(`Image provenance does not match the image pool: ${details}`)
  }
}

export function getImageProvenanceColumns() {
  return REQUIRED_COLUMNS
}

// Keep existing source notes, quoting and line endings intact.
export function updateProvenance(content, removed, added, edited) {
  const newline = content.includes('\r\n') ? '\r\n' : '\n'
  const escape = value => (/[",]/u.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value)
  const lines = content
    .trimEnd()
    .split(/\r?\n/u)
    .filter(line => !removed.has(parseCsvLine(line)[0]))
  if (edited) {
    const index = lines.findIndex(line => parseCsvLine(line)[0] === edited[0])
    if (index < 1) throw new Error('Missing image provenance record')
    lines[index] = edited.map(escape).join(',')
  }
  for (const record of added) lines.push(record.map(escape).join(','))
  return lines.join(newline) + newline
}
