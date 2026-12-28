import assert from 'node:assert/strict'
import { readdir } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { readImageProvenance, validateImageProvenance } from '../scripts/image-provenance.mjs'
import { parseImageProvenance } from '../worker/src/media/provenance.js'

const root = path.dirname(fileURLToPath(import.meta.url))

test('image provenance covers every published image exactly once', async () => {
  const records = await readImageProvenance(path.join(root, '..', 'docs', 'image-provenance.csv'))
  const imageRoot = path.join(root, '..', 'public', 'images')
  const imagePaths = []

  async function visit(directory) {
    const entries = await readdir(directory, { withFileTypes: true })
    for (const entry of entries) {
      const absolute = path.join(directory, entry.name)
      if (entry.isDirectory()) {
        await visit(absolute)
      } else if (/\.(?:avif|gif|jpe?g|png|webp)$/iu.test(entry.name)) {
        imagePaths.push(
          `/${path
            .relative(path.join(root, '..', 'public'), absolute)
            .split(path.sep)
            .join('/')}`
        )
      }
    }
  }

  await visit(imageRoot).catch(error => {
    if (error.code !== 'ENOENT' || error.path !== imageRoot) throw error
  })
  validateImageProvenance(imagePaths, records)
  assert.equal(records.size, imagePaths.length)
})

test('image provenance rejects duplicate and incomplete records', () => {
  const csv = 'path,source_name,source_url,source_id,license_status,license_note,reviewed_at\n'
  const row = '/images/test.webp,Example,,,original,,2026-01-01\n'
  const records = parseImageProvenance(csv + row)
  assert.throws(() => parseImageProvenance(csv + row + row), /duplicate/u)
  assert.throws(() => parseImageProvenance(csv + row.replace('Example', '')), /missing source_name/u)
  assert.throws(() => validateImageProvenance(['/images/missing.webp'], records), /does not match/u)
  assert.throws(() => validateImageProvenance([], records), /extra/u)
})
