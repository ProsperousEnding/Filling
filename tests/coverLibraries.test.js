import { externalCoverPools } from '../src/site/admin/coverPools.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import { stringify } from 'smol-toml'
import { parseToml } from '../src/framework/utils/tomlParser.js'
import { getConfigDiagnostics } from '../src/framework/utils/configDiagnostics.js'
import { normalizeCoverConfig } from '../src/framework/utils/coverConfig.js'
import { createAdminConfigModel, createAdminConfigOverrides } from '../src/site/admin/adminConfigModel.js'
import {
  changeLibrary,
  coverLibraries,
  suggestLibraryKey,
  validateLibrary
} from '../src/site/admin/coverLibraries.js'

const configured = {
  seeded_style: 'one',
  source_urls: { one: ['/images/a.png'], two: ['https://cdn.example.com/b.png'] }
}
const save = (model, original = configured) =>
  parseToml(stringify(createAdminConfigOverrides('cover', model, original)))

test('cover libraries persist names, addresses, selection and removal independently of host configuration', () => {
  const model = createAdminConfigModel('cover', configured)
  const libraries = coverLibraries(model)
  assert.deepEqual(
    libraries.map(item => item.key),
    ['one', 'two']
  )
  const next = { key: 'city_album', label: '城市', urls: ['/images/a.png', 'https://cdn.example.org/b.jpg'] }
  const edited = changeLibrary(model, libraries[0], next)
  assert.equal(edited.seeded_style, next.key)
  assert.equal(coverLibraries(edited).find(item => item.current).label, '城市')
  const persisted = save(edited)
  assert.deepEqual(persisted.source_urls, { two: configured.source_urls.two, city_album: next.urls })
  assert.deepEqual(persisted.labels, { city_album: '城市' })
  assert.deepEqual(getConfigDiagnostics({ cover: persisted }), [])
  const runtime = normalizeCoverConfig(persisted)
  assert.deepEqual(runtime.styleUrls[runtime.seededStyle], next.urls)
  const removed = changeLibrary(
    edited,
    coverLibraries(edited).find(item => item.current),
    null,
    'two'
  )
  const result = save(removed, persisted)
  assert.equal(result.seeded_style, 'two')
  assert.deepEqual(result.source_urls, { two: configured.source_urls.two })
  assert.ok(!result.labels)
  assert.deepEqual(model.source_urls, configured.source_urls)
})

test('inactive empty lists and dynamic templates survive serialization without restoring removed presets', () => {
  const model = createAdminConfigModel('cover', {})
  const [preset] = coverLibraries(model)
  assert.equal(preset.implicit, true)
  const none = changeLibrary(model, preset, null)
  const saved = save(none, {})
  assert.equal(saved.fallback, 'none')
  assert.deepEqual(coverLibraries(createAdminConfigModel('cover', saved)), [])
  const empty = changeLibrary(none, null, { key: 'album', label: '待选图', urls: [] })
  const template = {
    key: 'random',
    label: '随机',
    template: true,
    urls: ['https://cdn.example.com/{seed}.jpg']
  }
  const updated = save(changeLibrary(empty, null, template), saved)
  assert.deepEqual(updated.source_urls, { album: [], random: template.urls[0] })
  assert.deepEqual(
    coverLibraries(createAdminConfigModel('cover', updated)).map(item => item.label),
    ['待选图', '随机']
  )
})

test('cover identifiers avoid duplicate aliases, default names and ambiguous configuration keys', () => {
  const libraries = [
    { key: 'album', label: '旅行' },
    { key: 'day_trip', label: '出行' }
  ]
  assert.equal(suggestLibraryKey('城市', libraries), 'album-2')
  assert.equal(suggestLibraryKey('a'.repeat(39) + ' xxx', libraries), 'a'.repeat(39))
  assert.equal(suggestLibraryKey('photos', libraries), 'photos-2')
  assert.match(validateLibrary(libraries, null, 'day-trip', '其他'), /冲突/u)
  assert.match(validateLibrary(libraries, null, 'new', '出行'), /已存在/u)
  assert.match(validateLibrary(libraries, null, 'photos', '照片'), /别名/u)
  assert.match(validateLibrary(libraries, null, 'constructor', '其他'), /标识/u)
  assert.equal(validateLibrary(libraries, libraries[0], 'album', '旅行'), '')
})

test('legacy sources survive an empty modern table through diagnostics, upload and edit', () => {
  const original = { seeded_style: 'one', style_urls: configured.source_urls, source_urls: {} }
  const model = createAdminConfigModel('cover', original)
  const [first] = coverLibraries(model)
  assert.equal(normalizeCoverConfig(model).seededStyle, 'one')
  assert.deepEqual(externalCoverPools(model).map(pool => pool.key), ['two'])
  const result = save(changeLibrary(model, first, { ...first, urls: ['/images/new.png'] }), original)
  assert.deepEqual(result.style_urls, { one: ['/images/new.png'], two: original.style_urls.two })
  assert.deepEqual(Object.keys(result.source_urls || {}), [])
  assert.deepEqual(getConfigDiagnostics({ cover: result }), [])
  const both = { ...original, source_urls: { modern: ['https://new.example.org/1.jpg'] } }
  assert.ok(getConfigDiagnostics({ cover: both }).some(item => item.code === 'unknown-cover-style'))
  assert.deepEqual(coverLibraries(both).map(pool => pool.key), ['modern'])
})
