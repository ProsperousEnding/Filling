import assert from 'node:assert/strict'
import test from 'node:test'

import { createDraftStore } from '../src/site/admin/adminDrafts.js'

const KEY = 'draft'

function createStorage(initial) {
  const values = new Map(initial === undefined ? [] : [[KEY, initial]])
  return {
    writes: 0,
    getItem: key => values.get(key) ?? null,
    setItem(key, value) {
      this.writes += 1
      values.set(key, value)
    },
    removeItem: key => values.delete(key)
  }
}

function edit(key, content, extra = {}) {
  return { key, content, originalContent: `${key} original`, conflict: false, ...extra }
}

function snapshot(headOid, ...files) {
  return { headOid, updatedAt: '2026-12-25T00:00:00.000Z', files }
}

function storedFiles(storage) {
  const draft = JSON.parse(storage.getItem(KEY) || 'null')
  return Object.fromEntries((draft?.files || []).map(file => [file.key, file]))
}

test('draft store reads v1 drafts and ignores unusable data', () => {
  const draft = snapshot('a', edit('site', 'one'))
  const result = createDraftStore(createStorage(JSON.stringify(draft)), KEY).read()
  assert.equal(result.headOid, 'a')
  assert.equal(result.updatedAt, draft.updatedAt)
  assert.deepEqual(result.files, [{ ...draft.files[0], headOid: 'a' }])

  for (const source of [undefined, '{broken', 'null', '{"files":1}']) {
    assert.equal(createDraftStore(createStorage(source), KEY).read(), null)
  }
})

test('draft store keeps unrelated edits from other tabs on write and clear', () => {
  const storage = createStorage()
  const first = createDraftStore(storage, KEY)
  const second = createDraftStore(storage, KEY)
  first.read()
  second.read()

  assert.equal(first.write(snapshot('a', edit('links', 'one'))), true)
  assert.equal(second.write(snapshot('b', edit('profile', 'two'))), true)
  assert.equal(second.write(snapshot('b', edit('profile', 'three'))), true)
  assert.equal(storedFiles(storage).links.content, 'one')
  assert.equal(storedFiles(storage).links.headOid, 'a')
  assert.equal(storedFiles(storage).profile.headOid, 'b')

  assert.equal(second.write(snapshot('b')), true)
  assert.deepEqual(Object.keys(storedFiles(storage)), ['links'])
  assert.equal(first.write(snapshot('a')), true)
  assert.equal(storage.getItem(KEY), null)
})

test('draft store rejects conflicting edits until forced', () => {
  const storage = createStorage()
  const first = createDraftStore(storage, KEY)
  const second = createDraftStore(storage, KEY)
  first.write(snapshot('a', edit('site', 'one'), edit('links', 'one')))
  second.read()
  second.write(snapshot('a', edit('site', 'two'), edit('links', 'two')))

  const next = snapshot('a', edit('site', 'three'), edit('links', 'one'))
  const before = storage.getItem(KEY)
  assert.deepEqual(first.conflicts(next), ['site'])
  assert.equal(first.write(next), false)
  assert.equal(first.write(next), false)
  assert.equal(storage.getItem(KEY), before)

  assert.equal(first.write(next, true), true)
  assert.equal(storedFiles(storage).site.content, 'three')
  assert.equal(storedFiles(storage).links.content, 'two')
  assert.deepEqual(first.conflicts(next), [])
})

test('draft store treats removing a file another tab changed as a conflict', () => {
  const storage = createStorage()
  const first = createDraftStore(storage, KEY)
  const second = createDraftStore(storage, KEY)
  first.write(snapshot('a', edit('site', 'one')))
  second.read()
  second.write(snapshot('a', edit('site', 'two')))

  assert.equal(first.write(snapshot('b')), false)
  assert.equal(storedFiles(storage).site.content, 'two')

  first.read()
  assert.equal(first.write(snapshot('b')), true)
  assert.deepEqual(second.conflicts(snapshot('a', edit('site', 'three'))), ['site'])
})

test('draft store accepts matching edits and skips redundant writes', () => {
  const storage = createStorage()
  const first = createDraftStore(storage, KEY)
  const second = createDraftStore(storage, KEY)
  first.write(snapshot('a', edit('site', 'same')))
  assert.equal(second.write(snapshot('b', edit('site', 'same'))), true)
  assert.equal(first.write(snapshot('c', edit('site', 'same'))), true)
  assert.equal(storage.writes, 1)
  assert.equal(storedFiles(storage).site.headOid, 'a')
})

test('draft store reports storage failures separately from conflicts', () => {
  const storage = createStorage()
  const store = createDraftStore(storage, KEY)
  storage.setItem = () => {
    throw new Error('quota')
  }
  assert.throws(() => store.write(snapshot('a', edit('site', 'one'))), /quota/u)

  storage.getItem = () => {
    throw new Error('blocked')
  }
  assert.equal(store.read(), null)
  assert.deepEqual(store.conflicts(snapshot('a', edit('site', 'one'))), [])
})
