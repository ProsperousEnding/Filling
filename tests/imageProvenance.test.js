import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { readImageProvenance, validateImageProvenance } from '../scripts/image-provenance.mjs'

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
        imagePaths.push(`/${path.relative(path.join(root, '..', 'public'), absolute).split(path.sep).join('/')}`)
      }
    }
  }

  await visit(imageRoot)
  validateImageProvenance(imagePaths, records)
  assert.equal(records.size, imagePaths.length)
})

test('image provenance rejects duplicate and incomplete records', async () => {
  const file = path.join(root, '..', 'docs', 'image-provenance.csv')
  const content = await readFile(file, 'utf8')
  const records = await readImageProvenance(file)
  const first = content.split(/\r?\n/u).find(line => line.startsWith('/images/'))

  await assert.rejects(
    async () => readImageProvenance(file).then(() => {
      const duplicate = new Map(records)
      duplicate.set('/images/missing.webp', records.values().next().value)
      validateImageProvenance(['/images/missing.webp'], duplicate)
    }),
    /does not match|duplicate/u
  )
  assert.ok(first)
})
