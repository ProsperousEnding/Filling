import assert from 'node:assert/strict'
import { cp, mkdtemp, readdir, readFile, rename, rm, symlink, unlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { localAdminPlugin } from '../scripts/vite-plugin-local-admin.mjs'

async function localProject(t, options, mounted = false) {
  const root = await mkdtemp(path.join(tmpdir(), 'filling-local-admin-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await cp('tests/fixtures/blog', path.join(root, 'blog'), { recursive: true })
  let runtime = root
  if (mounted) {
    runtime = await mkdtemp(path.join(root, 'runtime-'))
    await symlink(path.join(root, 'blog'), path.join(runtime, 'blog'), 'junction')
    options = { ...options, siteRoot: root }
  }
  const server = createServer()
  await localAdminPlugin(options).configureServer({
    config: { root: runtime, base: '/blog/', env: {}, logger: console },
    middlewares: { use: handler => server.on('request', handler) }
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const origin = 'http://127.0.0.1:' + server.address().port
  const request = (route, method = 'GET', body, headers = {}) =>
    fetch(origin + '/blog/__filling_admin/' + route, {
      method,
      headers: { origin, 'X-Filling-Local': '1', 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body)
    })
  const config = async () => (await request('api/config')).json()
  return { root, request, config }
}

test('local editing reads the project, validates changes and writes only the selected TOML files', async t => {
  const { root, request, config } = await localProject(t)
  assert.equal((await request('auth/session')).status, 200)
  const { files, contentSources, headOid } = await config()
  assert.ok(contentSources.files.length)
  const profile = files.find(file => file.key === 'profile')
  const site = files.find(file => file.key === 'site')
  const changes = {
    expectedHeadOid: headOid,
    files: [profile, site].map(file => ({ key: file.key, content: file.content + '# local edit\n' }))
  }
  assert.equal((await (await request('api/config/validate', 'POST', changes)).json()).valid, true)
  assert.equal((await config()).headOid, headOid)
  const saved = await (await request('api/config', 'PUT', changes)).json()
  assert.equal(saved.changed, true)
  assert.notEqual(saved.headOid, headOid)
  assert.equal((await config()).headOid, saved.headOid)
  for (const file of [profile, site]) {
    assert.equal(await readFile(path.join(root, file.path), 'utf8'), file.content + '# local edit\n')
  }
  await writeFile(path.join(root, profile.path), profile.content + '# another editor\n')
  const stale = await request('api/config', 'PUT', { ...changes, expectedHeadOid: saved.headOid })
  assert.equal(stale.status, 409)
  assert.equal(await readFile(path.join(root, profile.path), 'utf8'), profile.content + '# another editor\n')
})

test('a mounted Starter site saves to its own content repository', async t => {
  const { root, request, config } = await localProject(t, {}, true)
  const { files, headOid } = await config()
  const profile = files.find(file => file.key === 'profile')
  const content = profile.content + '# starter edit\n'
  const response = await request('api/config', 'PUT', {
    expectedHeadOid: headOid,
    files: [{ key: profile.key, content }]
  })
  assert.equal(response.status, 200)
  assert.equal(await readFile(path.join(root, profile.path), 'utf8'), content)
})

test('the local admin rejects a site root that does not own the active content', async t => {
  const { root } = await localProject(t)
  const plugin = localAdminPlugin({ siteRoot: path.join(root, 'blog') })
  await assert.rejects(plugin.configureServer({ config: { root, env: {} } }), /内容目录不一致/)
})

test('local admin can list an empty content directory before the first article is written', async t => {
  const { root, config } = await localProject(t)
  await rm(path.join(root, 'blog/content'), { recursive: true })
  assert.deepEqual((await config()).contentSources, { files: [], folders: [] })
})

test('local admin rejects untrusted origins, unlisted files, invalid TOML and symbolic links', async t => {
  const { root, request, config } = await localProject(t)
  const { headOid, files } = await config()
  const profile = files.find(file => file.key === 'profile')
  const save = (items, headers) =>
    request('api/config', 'PUT', { expectedHeadOid: headOid, files: items }, headers)
  assert.equal((await request('api/config', 'GET', undefined, { 'X-Filling-Local': '' })).status, 403)
  assert.equal((await save([profile], { origin: 'https://example.com' })).status, 403)
  assert.equal((await save([{ key: '../file', content: '' }])).status, 400)
  assert.equal((await save([profile, profile])).status, 400)
  const invalid = await save([{ key: 'profile', content: '[invalid' }])
  assert.equal(invalid.status, 422)
  assert.equal((await config()).headOid, headOid)
  await unlink(path.join(root, profile.path))
  await symlink('site.toml', path.join(root, profile.path))
  assert.equal((await save([profile])).status, 403)
})

test('an explicit admin API leaves local middleware disabled', async () => {
  const plugin = localAdminPlugin()
  assert.equal(plugin.apply, 'serve')
  await plugin.configureServer({
    config: { env: { VITE_ADMIN_API_URL: 'http://localhost:8787' } },
    middlewares: { use: () => assert.fail('Unexpected local API') }
  })
})

for (const scenario of ['rollback', 'external edit', 'rollback failure']) {
  test('local batch save handles a second replacement error with ' + scenario, async t => {
    let count = 0
    let first
    const { root, request, config } = await localProject(t, {
      async replace(temp, file) {
        count++
        if (count === 1) first = file
        if (count === 2) {
          if (scenario === 'external edit') await writeFile(first, '# external\n')
          throw new Error('Second replacement failed')
        }
        if (count === 3 && scenario === 'rollback failure') throw new Error('Rollback failed')
        await rename(temp, file)
      }
    })
    const site = path.join(root, 'blog/config/site.toml')
    const original = '\uFEFF' + (await readFile(site, 'utf8')).replaceAll('\n', '\r\n')
    await writeFile(site, original)
    const { files, headOid } = await config()
    const changes = files.slice(0, 2).map(({ key, content }) => ({ key, content: content + '# changed\n' }))
    const response = await request('api/config', 'PUT', { expectedHeadOid: headOid, files: changes })
    assert.equal(response.status, 500)
    const result = await response.json()
    if (scenario === 'rollback') {
      assert.equal((await config()).headOid, headOid)
      assert.equal(await readFile(site, 'utf8'), original)
    } else {
      assert.equal(result.error, 'partial-save')
      assert.match(result.message, /site\.toml.*profile\.toml 未写入/u)
      const expected = scenario === 'external edit' ? '# external\n' : changes[0].content
      assert.equal(await readFile(site, 'utf8'), expected)
    }
    assert.equal((await config()).files[1].content, files[1].content)
    assert.equal(
      (await readdir(path.dirname(site))).some(name => name.endsWith('.tmp')),
      false
    )
  })
}
