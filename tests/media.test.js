import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import sharp from 'sharp'
import { parse } from 'smol-toml'

import { localImages } from '../scripts/local-media.mjs'
import { localHosts } from '../scripts/local-hosts.mjs'
import { handleImages } from '../worker/src/media/api.js'
import { hostApi } from '../worker/src/media/hosts.js'
import { workerTransport } from '../worker/src/media/hostTransport.js'
import { parseImageProvenance } from '../worker/src/media/provenance.js'
import { references } from '../worker/src/media/references.js'
import { parseUpload } from '../worker/src/media/uploads.js'
import { sealSessionPayload, SESSION_COOKIE } from '../worker/src/session.js'
import { TEST_WORKER_ENV as env } from './helpers/workerFixtures.js'

const origin = 'http://localhost:5173'
const image = await sharp({ create: { width: 4, height: 3, channels: 3, background: '#feea00' } })
  .png()
  .toBuffer()
const info = { source: '相册, "2026"', licenseStatus: 'original' }
const cover =
  'seeded_style = "picdock"\n[source_urls]\ngithub = [\n  "/images/a.png",\n  "/images/b.png",\n]\npicdock = ["https://cdn.example.com/c.png", "https://cdn.example.com/c.png"]\n'
const csv =
  'path,source_name,source_url,source_id,license_status,license_note,reviewed_at\r\n/images/a.png,Album,,,original,,\r\n/images/b.png,Album,,,original,,\r\n'
const originals = {
  'docs/image-provenance.csv': csv,
  'blog/config/cover.toml': cover,
  'blog/config/site.toml': 'site_url = "https://blog.example.com"',
  'blog/content/articles/about.md':
    'Example: ' + String.fromCharCode(96) + '![](/images/a.png)' + String.fromCharCode(96),
  'public/images/a.png': image,
  'public/images/b.png': image
}
function form(data, files = []) {
  const body = new FormData()
  body.set('metadata', JSON.stringify(data))
  for (const [name, content = image] of files) body.append('files', new Blob([content]), name)
  return body
}

async function setup(t) {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'filling-media-')))
  t.after(() => rm(root, { force: true, recursive: true }))
  for (const [file, raw] of Object.entries(originals)) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true })
    await writeFile(path.join(root, file), raw)
  }
  const get = () => localImages(new Request(origin), root, 'GET api/images', rename)
  const post = (data, files, replace = rename) =>
    localImages(
      new Request(origin, { method: 'POST', body: form(data, files) }),
      root,
      data.token ? 'POST api/images/apply' : 'POST api/images/preview',
      replace
    )
  return { root, get, post, read: file => readFile(path.join(root, file)) }
}

test('repository batch keeps bytes, quoted CSV, opt-in pool and deletes only confirmed targets', async t => {
  const { get, post, read } = await setup(t)
  const files = [['星 空.png'], ['demo.png']]
  const upload = { ...info, action: 'upload', addToPool: true, version: (await get()).version }
  const preview = await post(upload, files)
  assert.equal(preview.pools.length, 2)
  assert.equal(preview.firstAdded, 'images/uploads/' + encodeURIComponent('星 空.png'))
  assert.equal((await get()).images.length, 2)
  await post({ ...upload, token: preview.token }, files)
  const next = await get()
  assert.equal(next.images.length, 4)
  assert.deepEqual(await read('public/images/uploads/星 空.png'), image)
  const records = parseImageProvenance(String(await read('docs/image-provenance.csv')))
  assert.equal(records.get('/images/uploads/星 空.png').sourceName, info.source)
  const updated = parse(String(await read('blog/config/cover.toml')))
  assert.equal(updated.seeded_style, 'picdock')
  assert.deepEqual(updated.source_urls.picdock, parse(cover).source_urls.picdock)
  assert.ok(updated.source_urls.github.includes('/images/uploads/' + encodeURIComponent('星 空.png')))
  await assert.rejects(post({ ...upload, version: next.version }, files), /文件已存在/u)
  const del = {
    action: 'delete',
    version: next.version,
    paths: next.images.slice(2).map(item => item.path)
  }
  const review = await post(del)
  assert.equal(review.pools.length, 2)
  await post({ ...del, token: review.token })
  assert.equal(String(await read('blog/config/cover.toml')), cover)
  assert.equal(String(await read('docs/image-provenance.csv')), csv)
  assert.equal((await get()).images.length, 2)
  await assert.rejects(post({ ...del, token: review.token }), { status: 409 })
})

test('repository upload targets the chosen saved library and binds that choice to the preview', async t => {
  const { root, get, post, read } = await setup(t)
  const config = cover + 'travel = []\nrandom = "https://cdn.example.org/{seed}.webp"\n'
  await writeFile(path.join(root, 'blog/config/cover.toml'), config)
  const data = {
    ...info,
    action: 'upload',
    addToPool: true,
    poolKey: 'travel',
    version: (await get()).version
  }
  const files = [['selected.png']]
  const preview = await post(data, files)
  assert.equal(preview.pools[0].field, 'source_urls.travel')
  await assert.rejects(post({ ...data, poolKey: 'missing' }, files), /找不到所选封面库/u)
  await assert.rejects(post({ ...data, poolKey: 'random' }, files), /找不到所选封面库/u)
  await assert.rejects(post({ ...data, poolKey: 'github', token: preview.token }, files), { status: 409 })
  await post({ ...data, token: preview.token }, files)
  const result = parse(String(await read('blog/config/cover.toml')))
  assert.deepEqual(
    { ...result.source_urls },
    { ...parse(config).source_urls, travel: ['/images/uploads/selected.png'] }
  )
  assert.equal(result.seeded_style, 'picdock')
})

test('repository edits update only the selected source row and keep the original image URL', async t => {
  const { get, post, read } = await setup(t)
  const data = {
    action: 'edit',
    paths: ['images/a.png'],
    version: (await get()).version,
    ...info,
    sourceId: 'ref-45',
    licenseNote: '仅供展示'
  }
  await assert.rejects(post({ ...data, paths: ['images/a.png', 'images/b.png'] }), { status: 422 })
  const { token } = await post(data)
  assert.equal(String(await read('docs/image-provenance.csv')), csv)
  await assert.rejects(post({ ...data, token, source: 'other' }), { status: 409 })
  await post({ ...data, token })
  const updated = String(await read('docs/image-provenance.csv'))
  assert.ok(updated.endsWith('/images/b.png,Album,,,original,,\r\n'))
  const record = parseImageProvenance(updated).get('/images/a.png')
  assert.equal(record.sourceName, info.source)
  assert.equal(record.sourceId, data.sourceId)
  assert.equal(record.licenseNote, data.licenseNote)
  assert.deepEqual(await read('public/images/a.png'), image)
  const replace = { action: 'edit', paths: data.paths, version: (await get()).version }
  await assert.rejects(post(replace), /没有变化/u)
  await assert.rejects(post(replace, [['different.webp', await sharp(image).webp().toBuffer()]]), /相同格式/u)
  const replacement = await sharp(image).resize(2, 1).png().toBuffer()
  const files = [['replacement.png', replacement]]
  const apply = { ...replace, token: (await post(replace, files)).token }
  await assert.rejects(post(apply, [['replacement.png']]), { status: 409 })
  await post(apply, files)
  assert.deepEqual(await read('public/images/a.png'), replacement)
  assert.deepEqual(await read('public/images/b.png'), image)
  assert.equal(String(await read('blog/config/cover.toml')), cover)
  const result = await get()
  assert.equal(result.images.length, 2)
  assert.equal(result.images[0].sourceId, data.sourceId)
})

test('a failed source update rolls back the replacement image', async t => {
  const { get, post, read } = await setup(t)
  const data = { ...info, action: 'edit', paths: ['images/a.png'], version: (await get()).version }
  const files = [['different.png', await sharp(image).resize(2).png().toBuffer()]]
  const { token } = await post(data, files)
  await assert.rejects(
    post({ ...data, token }, files, async (from, to) => {
      if (to.endsWith('image-provenance.csv')) throw new Error('test failure')
      await rename(from, to)
    }),
    /test failure/u
  )
  assert.deepEqual(await read('public/images/a.png'), image)
  assert.equal(String(await read('docs/image-provenance.csv')), csv)
})

test('repository refuses stale, out-of-catalog, referenced, last-pool and changed uploads', async t => {
  const { root, get, post, read } = await setup(t)
  const version = (await get()).version
  const del = { action: 'delete', version, paths: ['images/a.png'] }
  const preview = await post(del)
  assert.equal(preview.blocked.length, 0)
  await assert.rejects(post({ ...del, paths: ['../blog/config/site.toml'] }), { status: 422 })
  await assert.rejects(post({ ...del, paths: ['images/a.png', 'images/b.png'] }), /至少一张/u)
  const upload = { ...info, action: 'upload', version }
  const review = await post(upload, [['hello.png']])
  assert.equal(review.pools.length, 0)
  const other = await sharp(image).resize(2).png().toBuffer()
  await assert.rejects(post({ ...upload, token: review.token }, [['hello.png', other]]), { status: 409 })
  await writeFile(
    path.join(root, 'blog/content/articles/about.md'),
    '![](https://blog.example.com/base/images/%61.png?x=2#test)'
  )
  await assert.rejects(post({ ...del, token: preview.token }), { status: 409 })
  del.version = (await get()).version
  const blocked = await post(del)
  assert.equal(blocked.blocked[0].file, 'blog/content/articles/about.md')
  await assert.rejects(post({ ...del, token: blocked.token }), { status: 422 })
  assert.deepEqual(await read('public/images/a.png'), image)
})

test('references account for front matter, rendered Markdown, Unicode, HTML, and config but skip examples', () => {
  const source = [
    '---',
    'cover: ./images/caf%C3%A9.png',
    '---',
    '~~~',
    '![](/images/café.png)',
    '~~~',
    '<img src="/images/café.png">',
    '',
    '![link][ref]',
    '',
    '[ref]: /images/caf%C3%A9.png'
  ].join('\n')
  const texts = new Map([
    ['blog/content/a.md', source],
    ['blog/config/profile.toml', 'avatar="images/café.png"']
  ])
  const result = references(texts, new Set(['/images/café.png'.normalize('NFD')]), [])
  assert.deepEqual(
    result.blocked.map(entry => entry.field),
    ['cover', 'HTML', '正文图片', 'avatar']
  )
})

test('local rollback restores original bytes after a later replacement fails', async t => {
  const { root, get, post, read } = await setup(t)
  const data = { ...info, action: 'upload', addToPool: true, version: (await get()).version }
  const files = [['new.png']]
  const { token } = await post(data, files)
  let i = 0
  await assert.rejects(
    post({ ...data, token }, files, async (from, to) => {
      if (++i === 3) throw new Error('injected')
      await rename(from, to)
    }),
    /injected/u
  )
  for (const [name, content] of Object.entries(originals))
    assert.deepEqual(await read(name), Buffer.from(content))
  assert.deepEqual(await readdir(path.join(root, 'public/images/uploads')), [])
  assert.ok(!(await readdir(root)).includes('.filling-media-recovery'))
})

test('image formats are verified before accepting original bytes', async () => {
  const check = (name, bytes) =>
    parseUpload(new Request(origin, { method: 'POST', body: form({}, [[name, bytes]]) }))
  for (const type of ['png', 'jpg', 'webp', 'gif', 'avif']) {
    const bytes = await sharp(image)
      .toFormat(type === 'jpg' ? 'jpeg' : type)
      .toBuffer()
    assert.equal((await check('a.' + type, bytes)).uploads.length, 1)
    await assert.rejects(check('a.' + type, bytes.subarray(0, bytes.length - 4)), { status: 422 })
  }
  await assert.rejects(check('example.png', Buffer.from('<svg></svg>')), { status: 422 })
  await assert.rejects(check('example.svg', image), { status: 422 })
  await assert.rejects(check('example.webp', image), { status: 422 })
})

test('Worker creates exactly one binary GitHub commit per confirmed batch at expected HEAD', async () => {
  const oid = 'a'.repeat(40)
  const token = await sealSessionPayload(
    {
      version: 1,
      user: { id: env.ADMIN_GITHUB_USER_ID, login: 'admin' },
      oauth: { accessToken: 'test', accessExpiresAt: Date.now() + 3600000 }
    },
    env.SESSION_SECRET,
    'admin-session'
  )
  const headers = { Cookie: SESSION_COOKIE + '=' + token, Origin: env.ADMIN_ORIGIN }
  const commits = []
  async function github(url, options) {
    if (url.endsWith('/graphql')) {
      commits.push(JSON.parse(options.body).variables.input)
      return Response.json({ data: { createCommitOnBranch: { commit: { oid: 'b'.repeat(40) } } } })
    }
    if (url.includes('/commits/')) return Response.json({ sha: oid })
    if (url.includes('/git/trees/'))
      return Response.json({ tree: Object.keys(originals).map(path => ({ path, type: 'blob' })) })
    const path = new URL(url).pathname.split('/contents/')[1]
    return Response.json({
      type: 'file',
      encoding: 'base64',
      content: Buffer.from(originals[path]).toString('base64')
    })
  }
  const send = async (data, files) =>
    (
      await handleImages(
        new Request('https://admin.example.com/api/images/' + (data.token ? 'apply' : 'preview'), {
          headers,
          method: 'POST',
          body: form(data, files)
        }),
        env,
        github
      )
    ).json()
  const data = { ...info, version: oid, action: 'upload' }
  const files = [['a.png']]
  const preview = await send(data, files)
  await assert.rejects(send({ ...data, version: 'stale', token: preview.token }, files), { status: 409 })
  assert.equal(commits.length, 0)
  await send({ ...data, token: preview.token }, files)
  assert.equal(commits[0].expectedHeadOid, oid)
  assert.equal(commits[0].fileChanges.additions.length, 2)
  assert.deepEqual(Buffer.from(commits[0].fileChanges.additions[0].contents, 'base64'), image)
  const remove = { version: oid, action: 'delete', paths: ['images/a.png'] }
  await send({ ...remove, token: (await send(remove)).token })
  assert.equal(commits.length, 2)
  assert.deepEqual(commits[1].fileChanges.deletions, [{ path: 'public/images/a.png' }])
  assert.equal(commits[1].fileChanges.additions.length, 2)
  const edit = { ...data, action: 'edit', paths: ['images/a.png'] }
  await send({ ...edit, token: (await send(edit)).token })
  assert.deepEqual(
    commits[2].fileChanges.additions.map(entry => entry.path),
    ['docs/image-provenance.csv']
  )
  const replacement = [['different.png', await sharp(image).resize(1).png().toBuffer()]]
  await send({ ...edit, token: (await send(edit, replacement)).token }, replacement)
  assert.equal(commits.length, 4)
  assert.equal(commits[3].expectedHeadOid, oid)
  assert.deepEqual(
    commits[3].fileChanges.additions.map(entry => entry.path),
    ['public/images/a.png', 'docs/image-provenance.csv']
  )
  assert.deepEqual(Buffer.from(commits[3].fileChanges.additions[0].contents, 'base64'), replacement[0][1])
})

async function privateLibrary(t) {
  const { root, read } = await setup(t)
  const directory = path.join(root, 'private')
  const context = await localHosts(root, directory)
  t.after(() => context.close())
  const call = (route, body) =>
    hostApi(
      new Request(origin, {
        method: route.split(' ')[0],
        body: body instanceof FormData ? body : JSON.stringify(body)
      }),
      route,
      context
    )
  const list = () => call('GET api/image-hosts')
  const command = (action, item) => call('PUT api/image-hosts', { ...item, action })
  const records = data => call('POST api/image-hosts/records', data)
  const upload = (host, test = true) =>
    call(
      'POST api/image-hosts/upload',
      form(
        {
          ...info,
          hostId: host.id,
          revision: host.revision,
          test
        },
        [['picture.png']]
      )
    )
  const settings = {
    name: 'Example',
    endpoint: 'https://upload.example.com/images',
    authHeader: 'Authorization',
    prefix: 'Bearer',
    fileField: 'photo',
    urlPath: 'data.0.url',
    thumbnailPath: 'data.0.thumb',
    idPath: 'data.0.id',
    token: 'super-private-key',
    fields: { bucket: 'hidden-field-value' }
  }
  await command('save', settings)
  const host = (await list()).hosts[0]
  return { context, directory, list, command, records, upload, host, settings, read }
}

test('private hosts require testing, encrypt secrets, isolate credentials and persist partial results', async t => {
  const { context, list, command, upload, host, directory, read } = await privateLibrary(t)
  assert.equal(host.configured, true)
  assert.equal(host.enabled, false)
  await assert.rejects(command('enable', host), { status: 422 })
  const serialized = JSON.stringify(await list()) + String(await read('private/media.sqlite'))
  assert.doesNotMatch(serialized, /super-private-key|hidden-field-value/u)
  await assert.rejects(command('save', { ...host, endpoint: 'https://other.example.com/' }), /凭据/u)
  const url = 'https://cdn.example.com/photo.png?size=lg'
  context.transport = async request => {
    assert.equal(request.headers.get('authorization'), 'Bearer super-private-key')
    assert.equal(request.redirect, 'manual')
    const body = await request.formData()
    assert.equal(body.get('bucket'), 'hidden-field-value')
    assert.deepEqual(Buffer.from(await body.get('photo').arrayBuffer()), image)
    return Response.json({ data: [{ url, id: 19, thumb: 'https://cdn.example.com/small.png' }] })
  }
  const success = await upload(host)
  assert.equal(success.record.path, url)
  assert.equal(success.record.sourceId, '19')
  await command('enable', (await list()).hosts[0])
  const active = (await list()).hosts[0]
  assert.equal((await list()).defaultId, active.id)
  await upload(active, false)
  assert.equal((await list()).images.length, 1)
  for (const status of [301, 408, 503, 422]) {
    context.transport = async () => new Response('private failure', { status })
    await assert.rejects(upload(active, false), { code: status === 422 ? 'upload-failed' : 'upload-unknown' })
  }
  for (const body of [
    'invalid',
    'a'.repeat(262145),
    JSON.stringify({ data: [{ url: 'http://example.com/image.jpg' }] })
  ]) {
    context.transport = async () => new Response(body)
    await assert.rejects(upload(active, false), { code: 'upload-unknown' })
  }
  const reopened = await localHosts(directory, directory)
  assert.equal((await reopened.store.list()).attempts.length, 7)
  reopened.close()
  await command('remove', active)
  assert.equal((await list()).images[0].path, url)
})

test('manual links support optional hosts, stale edit protection and changing addresses without rewriting covers', async t => {
  const { list, host, context, records, read } = await privateLibrary(t)
  context.transport = async () => assert.fail('unexpected upload')
  const path = 'https://cdn.example.com/c.png'
  const add = { action: 'add', record: { path, name: '旧图' } }
  await assert.rejects(records({ ...add, record: { path: 'http://example.com/a.png' } }), { status: 422 })
  await assert.rejects(records({ ...add, record: { path, hostId: 'missing' } }), { status: 422 })
  const initial = await records(add)
  assert.equal(initial.record.hostId, '')
  assert.equal(initial.record.source, 'cdn.example.com')
  assert.equal((await list()).images.length, 0)
  await records({ ...add, token: initial.token })
  await assert.rejects(records(add), /已在图片库/u)
  const newPath = 'https://assets.example.com/next.png?size=lg'
  const edit = {
    action: 'edit',
    previousPath: path,
    record: { ...initial.record, name: '新图', path: newPath, hostId: host.id }
  }
  const review = await records(edit)
  assert.equal(review.affected.length, 2)
  assert.equal(review.record.source, 'assets.example.com')
  const remove = { action: 'remove', paths: [path] }
  const pending = await records(remove)
  const rename = { ...edit, record: { path, name: '临时名称' } }
  await records({ ...rename, token: (await records(rename)).token })
  await assert.rejects(records({ ...edit, token: review.token }), { status: 409 })
  await assert.rejects(records({ ...remove, token: pending.token }), /发生变化/u)
  await records({ ...edit, token: (await records(edit)).token })
  const { images } = await list()
  assert.equal(images.length, 1)
  assert.equal(images[0].path, newPath)
  assert.equal(images[0].hostName, host.name)
  assert.equal(images[0].name, '新图')
  const unlink = { action: 'edit', previousPath: newPath, record: { path: newPath, hostId: '' } }
  await records({ ...unlink, token: (await records(unlink)).token })
  assert.equal((await list()).images[0].hostId, '')
  assert.equal(String(await read('blog/config/cover.toml')), cover)
})

test('pool import is idempotent and removal never modifies an external host or the existing pool', async t => {
  const { list, host, context, records, read } = await privateLibrary(t)
  context.transport = async () => assert.fail('unexpected upload')
  const data = { action: 'pool', poolKey: 'picdock', hostId: host.id }
  const review = await records(data)
  assert.deepEqual(review.paths, ['https://cdn.example.com/c.png'])
  assert.equal((await records({ ...data, token: review.token })).count, 1)
  assert.equal((await records(data)).paths.length, 0)
  const backup = {
    version: 1,
    hosts: [{ ...host, id: crypto.randomUUID(), token: 'never-import' }],
    images: (await list()).images
  }
  const input = { action: 'import', backup }
  const result = await records({ ...input, token: (await records(input)).token })
  assert.equal(result.count, 1)
  assert.equal((await list()).hosts[1].configured, false)
  assert.doesNotMatch(JSON.stringify(await list()), /never-import/u)
  const remove = { action: 'remove', paths: review.paths }
  const preview = await records(remove)
  assert.equal(preview.affected.length, 2)
  await records({ ...remove, token: preview.token })
  assert.equal((await list()).images.length, 0)
  assert.equal(String(await read('blog/config/cover.toml')), cover)
})

test('a configured Worker validates public addresses and refuses any redirected requests', async () => {
  const request = new Request('https://upload.example.com/', { redirect: 'manual' })
  for (const address of ['127.0.0.1', '10.0.0.2', '::1', '169.254.1.1']) {
    await assert.rejects(
      workerTransport(request, '', async (url, params) => {
        assert.equal(params.redirect, 'manual')
        assert.equal(typeof url, 'string')
        return Response.json({ Status: 0, Answer: [{ type: 1, data: address }] })
      }),
      { status: 422 }
    )
  }
  await assert.rejects(
    workerTransport(request, 'different.example.com', () => assert.fail()),
    { status: 422 }
  )
  await assert.rejects(hostApi(request, 'GET api/image-hosts', {}), { status: 503 })
})

test('large online libraries batch immutable source reads and stop if a blob is incomplete', async () => {
  const { getRepositoryTexts } = await import('../worker/src/github.js')
  const paths = Array.from({ length: 41 }, (_, index) => 'blog/content/' + index + '.md')
  let requests = 0
  let truncated = false
  const get = () =>
    getRepositoryTexts({ owner: 'example', repo: 'blog' }, 'example', paths, 'abc', async (url, options) => {
      requests++
      const query = JSON.parse(options.body).query
      const entries = [...query.matchAll(/(f\d+): object\(expression: "abc:([^"]+)"/gu)]
      return Response.json({
        data: {
          repository: Object.fromEntries(
            entries.map(([, key, path]) => [key, { text: path, isTruncated: truncated }])
          )
        }
      })
    })
  assert.deepEqual([...(await get()).values()], paths)
  assert.equal(requests, 2)
  truncated = true
  await assert.rejects(get(), { code: 'incomplete-references' })
})

test('cover links need no host, and no name or reserved id implies an association', async t => {
  const { list, command, records, settings, read, host } = await privateLibrary(t)
  await command('remove', host)
  const data = { action: 'pool', poolKey: 'picdock' }
  await assert.rejects(records({ action: 'pool' }), /选择封面来源/u)
  await assert.rejects(records({ ...data, hostId: 'picdock' }), /找不到所选图床/u)
  await assert.rejects(records({ ...data, poolKey: 'github' }), /没有可收录/u)
  await assert.rejects(records({ ...data, poolKey: 'missing' }), /没有可收录/u)
  const { token } = await records(data)
  assert.equal((await records({ ...data, token })).count, 1)
  assert.equal((await list()).hosts.length, 0)
  const profile = { ...settings, name: 'PicDock' }
  await assert.rejects(command('save', { ...profile, id: 'picdock' }), { status: 422 })
  await command('save', profile)
  await command('save', { ...profile, endpoint: 'https://other.example.com/upload' })
  const { hosts, images } = await list()
  assert.equal(hosts.length, 2)
  assert.notEqual(hosts[0].id, hosts[1].id)
  assert.ok(hosts.every(item => !item.provider && item.id !== 'picdock'))
  assert.equal(images[0].hostId, '')
  assert.equal(images[0].source, 'cdn.example.com')
  assert.deepEqual((await records({ ...data, hostId: hosts[1].id })).paths, [])
  assert.equal((await list()).images[0].hostId, '')
  assert.equal(String(await read('blog/config/cover.toml')), cover)
})

test('custom cover sources, domains and host assignments are independent and verified again on apply', async t => {
  const { context, list, records, host, command, settings } = await privateLibrary(t)
  const a = 'https://a.example.org/a.jpg?size=lg'
  const b = 'https://b.example.org/b.jpg'
  const multi = [
    'https://a.example.org/a.jpg?size=lg',
    a,
    b,
    '/images/local.jpg',
    'http://example.org/c',
    'https://a.example.org/{seed}'
  ]
  const content = '[source_urls]\ntravel = ' + JSON.stringify(multi) + '\nsummer = ["' + a + '"]'
  const file = 'blog/config/cover.toml'
  context.readReferences = async () => new Map([[file, content]])
  context.transport = async () => assert.fail('unexpected upload')
  const other = await command('save', { ...settings, name: 'Album' })
  const data = { action: 'pool', poolKey: 'travel', hostId: host.id, origin: 'https://a.example.org' }
  const preview = await records(data)
  assert.deepEqual(preview.paths, [a])
  const apply = { ...data, token: preview.token }
  await assert.rejects(records({ ...apply, poolKey: 'summer', origin: '' }), /重新预览/u)
  await assert.rejects(records({ ...apply, poolKey: 'summer' }), /重新预览/u)
  await assert.rejects(records({ ...apply, hostId: other.id }), /重新预览/u)
  await assert.rejects(records({ ...apply, origin: 'https://a.example.org.evil.com' }), /没有可收录/u)
  assert.deepEqual((await records({ ...data, origin: '' })).paths, [a, b])
  await records(apply)
  const remaining = { ...data, hostId: other.id, origin: 'https://b.example.org' }
  const { token } = await records(remaining)
  context.readReferences = async () => new Map([[file, content.replace(b, b + '?changed')]])
  await assert.rejects(records({ ...remaining, token }), /重新预览/u)
  context.readReferences = async () => new Map([[file, content]])
  await records({ ...remaining, token })
  const { images } = await list()
  assert.equal(images.find(image => image.path === a).hostId, host.id)
  assert.equal(images.find(image => image.path === b).hostId, other.id)
})

test('legacy host backups retain IDs, credentials after edits, and historical image associations', async t => {
  const { list, command, records, settings } = await privateLibrary(t)
  const legacy = { ...settings, id: 'picdock', provider: 'picdock', name: 'PicDock' }
  const image = { path: 'https://cdn.example.com/old.jpg', hostId: legacy.id, hostName: legacy.name }
  const data = { action: 'import', backup: { version: 1, hosts: [legacy], images: [image] } }
  await records({ ...data, token: (await records(data)).token })
  const saved = async () => (await list()).hosts.find(item => item.id === legacy.id)
  assert.equal((await saved()).configured, false)
  await command('save', { ...(await saved()), token: settings.token })
  await command('save', { ...(await saved()), name: 'My photos' })
  const edited = await saved()
  assert.equal(edited.configured, true)
  assert.equal(edited.name, 'My photos')
  assert.equal((await list()).images[0].hostId, edited.id)
  await command('remove', edited)
  assert.equal((await list()).images[0].hostId, legacy.id)
})

test('cover prefix updates keep individual and other host links', async () => {
  const { coverPrefixes, editCoverUrls } = await import('../src/site/admin/coverPools.js')
  const urls = [
    'https://a.example/i/one.webp?key=1#test',
    'https://a.example/i/two.png',
    'https://b.example/i/other.png',
    '/images/local.png'
  ]
  const [[prefix, count]] = coverPrefixes(urls)
  assert.equal(count, 2)
  assert.ok(editCoverUrls(urls.join('\n'), prefix, 'https://user:pass@host.example').error)
  const change = editCoverUrls(urls.join('\n'), prefix, 'https://cdn.example/images')
  assert.equal(change.count, 2)
  assert.deepEqual(change.urls, [
    'https://cdn.example/images/one.webp?key=1#test',
    'https://cdn.example/images/two.png',
    ...urls.slice(2)
  ])
})

test('upload previews and writes use the original active source table without overwriting the other one', async t => {
  for (const legacy of [true, false]) {
    const { get, post, read, root } = await setup(t)
    const tables = legacy
      ? '[source_urls]\n[style_urls]\ntravel = ["https://album.example.org/x.jpg"]'
      : '[source_urls]\ntravel = []\n[style_urls]\ntravel = ["https://album.example.org/x.jpg"]'
    const file = 'blog/config/cover.toml'
    await writeFile(path.join(root, file), 'seeded_style = "travel"\n' + tables)
    const data = { ...info, action: 'upload', addToPool: true, poolKey: 'travel', version: (await get()).version }
    const files = [['selected.png']]
    const preview = await post(data, files)
    const field = legacy ? 'style_urls' : 'source_urls'
    assert.equal(preview.pools[0].field, field + '.travel')
    await post({ ...data, token: preview.token }, files)
    const result = parse(String(await read(file)))
    const inactive = legacy ? 'source_urls' : 'style_urls'
    assert.deepEqual(result[inactive], parse(tables)[inactive])
    assert.equal(result[field].travel.at(-1), '/images/uploads/selected.png')
  }
})

test('deleting a file never silently edits a second, inactive cover table', () => {
  const texts = new Map([['blog/config/cover.toml',
    '[source_urls]\ntravel = ["/images/a.png"]\n[style_urls]\ntravel = ["/images/a.png"]']])
  const result = references(texts, new Set(['/images/a.png']), [])
  assert.deepEqual(result.pools.map(item => item.field), ['source_urls.travel.0'])
  assert.deepEqual(result.blocked.map(item => item.field), ['style_urls.travel.0'])
})

test('external hosts distinguish missing bindings from an empty working library', async () => {
  const list = context => hostApi(new Request(origin + '/api/image-hosts'), 'GET api/image-hosts', context)
  const empty = { hosts: [], images: [], attempts: [], defaultId: '' }
  const store = { list: async () => empty }
  const key = 'k'.repeat(32)
  for (const context of [{ store }, { key }, { store, key: 'short' }]) {
    await assert.rejects(list(context), { status: 503, code: 'hosts-disabled', message: /仓库图片/u })
  }
  assert.deepEqual(await list({ store, key }), empty)
})
