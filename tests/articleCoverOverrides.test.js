import assert from 'node:assert/strict'
import test from 'node:test'
import { stringify } from 'smol-toml'
import {
  parseArticleDetail,
  parseArticleMetadata
} from '../src/framework/adapters/markdown/articleSourceParser.js'
import { getConfigDiagnostics } from '../src/framework/utils/configDiagnostics.js'
import { normalizeCoverConfig } from '../src/framework/utils/coverConfig.js'
import { parseToml } from '../src/framework/utils/tomlParser.js'
import {
  createAdminConfigModel,
  createAdminConfigOverrides,
  isAdminFieldVisible
} from '../src/site/admin/adminConfigModel.js'

const raw = '---\ntitle: Example\nslug: custom\ncover: images/old.webp\n---\nBody'
const path = '/blog/content/articles/Guide/my_file.md'
const id = 'Guide-my_file'

test('article overrides use the file ID, preserve front matter and allow an explicit automatic cover', () => {
  for (const parse of [parseArticleMetadata, parseArticleDetail]) {
    const render = article_covers =>
      parse(raw, path, {
        coverConfig: normalizeCoverConfig({
          fallback: 'image',
          fallback_image: 'images/auto.webp',
          article_covers
        })
      })
    const custom = render({ [id]: 'images/new.webp', custom: 'images/wrong.webp' })
    assert.equal(custom.id, id)
    assert.equal(custom.coverSource, 'images/new.webp')
    assert.match(custom.cover, /images\/new\.webp$/u)
    assert.equal(custom.originalCoverSource, 'images/old.webp')
    const automatic = render({ [id]: '' })
    assert.equal(automatic.coverSource, '')
    assert.match(automatic.cover, /images\/auto\.webp$/u)
    const original = render({})
    assert.equal(original.coverSource, 'images/old.webp')
    assert.equal(Object.hasOwn(original, 'originalCoverSource'), false)
  }
})

test('editing an override preserves other selections and persists removal across a TOML round trip', () => {
  const original = { article_covers: { [id]: 'images/old.webp', other: 'https://example.org/photo.webp' } }
  const model = createAdminConfigModel('cover', original)
  assert.equal(isAdminFieldVisible('cover.article_covers', model), false)
  delete model.article_covers[id]
  model.article_covers['third.file'] = ''
  const saved = parseToml(stringify(createAdminConfigOverrides('cover', model, original)))
  assert.deepEqual(saved.article_covers, { other: original.article_covers.other, 'third.file': '' })
  assert.deepEqual(getConfigDiagnostics({ cover: saved }), [])
})

test('article cover diagnostics accept gallery paths or HTTPS URLs and catch incorrect types and paths', () => {
  const validate = article_covers => getConfigDiagnostics({ cover: { article_covers } })
  assert.ok(validate([]).some(item => item.code === 'invalid-article-covers'))
  for (const source of [
    'images/a.png',
    '/images/a.webp',
    './icons/logo.svg',
    'https://example.org/p.png',
    ''
  ]) {
    assert.deepEqual(validate({ [id]: source }), [])
  }
  for (const source of [
    false,
    42,
    {},
    'http://example.org/p.png',
    'images/../p.png',
    '.images/a.png',
    'https://'
  ]) {
    assert.ok(validate({ [id]: source }).some(item => item.code === 'invalid-article-cover'))
  }
})
