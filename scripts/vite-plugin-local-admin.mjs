import { createHash, randomUUID } from 'node:crypto'
import { readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

import { CONFIG_FILE_DEFINITIONS } from '../src/framework/config/configManifest.js'
import {
  createContentSourceManifest,
  getValidationResult,
  mergeConfigFiles,
  normalizeRequestedFiles
} from '../worker/src/config-api.js'
import { normalizeTomlContent } from '../worker/src/config-validation.js'
import { HttpError } from '../worker/src/http.js'

import { imageRoutes } from '../worker/src/media/api.js'
import { hostApi, hostRoutes } from '../worker/src/media/hosts.js'
import { localHosts } from './local-hosts.mjs'
import { localImages } from './local-media.mjs'

const loopback = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])

function requireLocalRequest(req) {
  const host = req.headers.host
  const origin = (req.socket.encrypted ? 'https://' : 'http://') + host
  if (
    !loopback.has(req.socket.remoteAddress) ||
    !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/u.test(host) ||
    req.headers['x-filling-local'] !== '1' ||
    (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') ||
    ((req.method !== 'GET' || req.headers.origin) && req.headers.origin !== origin)
  ) {
    throw new HttpError(403, 'local-only', '本地管理仅支持在本机通过 localhost 或 127.0.0.1 访问。')
  }
}

function localRequest(req) {
  const origin = (req.socket.encrypted ? 'https://' : 'http://') + req.headers.host
  return new Request(origin + req.url, {
    method: req.method,
    headers: req.headers,
    ...(req.method === 'GET' ? {} : { body: req, duplex: 'half' })
  })
}

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 1024 * 1024) throw new HttpError(413, 'payload-too-large', '请求内容过大。')
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new HttpError(400, 'invalid-json', '请求内容不是有效的 JSON。')
  }
}

async function readConfigFiles(root) {
  return Promise.all(
    CONFIG_FILE_DEFINITIONS.map(async definition => {
      const file = path.join(root, definition.path)
      if ((await realpath(file)) !== file) {
        throw new HttpError(403, 'invalid-path', '本地管理不支持符号链接配置文件。')
      }
      const content = normalizeTomlContent(await readFile(file, 'utf8'))
      return { ...definition, content }
    })
  )
}

function version(files) {
  return createHash('sha256')
    .update(JSON.stringify(files.map(file => file.content)))
    .digest('hex')
}

async function readSources(root) {
  const directory = path.join(root, 'blog/content')
  const entries = await readdir(directory, { recursive: true, withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT' && error.path === directory) return []
    throw error
  })
  return createContentSourceManifest(
    entries
      .filter(entry => entry.isFile())
      .map(entry => ({
        type: 'blob',
        path: path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join('/')
      }))
  )
}

function checkVersion(files, expected) {
  if (version(files) !== expected) {
    throw new HttpError(409, 'configuration-conflict', '本地配置已变化，请先检查差异。')
  }
}

async function rollback(staged, replace) {
  const states = []
  let incomplete = false
  for (const entry of staged) {
    const { file, temp, original, content, written } = entry
    let state = '未写入'
    if (written) {
      try {
        // The successful rename freed the temporary path. Restore the original
        // bytes, including any BOM and original line endings, via another rename.
        await writeFile(temp, original, { flag: 'wx' })
        if ((await realpath(file)) === file && (await readFile(file, 'utf8')) === content) {
          await replace(temp, file)
          state = '已还原'
        } else {
          state = '有外部修改，已保留'
          incomplete = true
        }
      } catch {
        state = '还原失败，请核对磁盘文件'
        incomplete = true
      }
    }
    states.push(path.basename(file) + ' ' + state)
  }
  if (incomplete) {
    throw new HttpError(500, 'partial-save', '本次保存未完整回滚。' + states.join('，') + '。')
  }
}

async function saveFiles(root, changes, expected, replace) {
  const staged = []
  try {
    for (const change of changes) {
      const file = path.join(root, change.path)
      const temp = file + '.' + randomUUID() + '.tmp'
      staged.push({ file, temp, content: change.content, original: await readFile(file) })
      await writeFile(temp, change.content, { flag: 'wx' })
    }
    checkVersion(await readConfigFiles(root), expected)
    for (const entry of staged) {
      const { temp, file, original } = entry
      if ((await realpath(file)) !== file || !(await readFile(file)).equals(original)) {
        throw new HttpError(409, 'configuration-conflict', '本地配置已变化，请先检查差异。')
      }
      await replace(temp, file)
      entry.written = true
    }
  } catch (error) {
    await rollback(staged, replace)
    throw error
  } finally {
    await Promise.all(staged.map(({ temp }) => rm(temp, { force: true })))
  }
}

export function localAdminPlugin({ replace = rename, siteRoot } = {}) {
  return {
    name: 'filling-local-admin',
    apply: 'serve',
    async configureServer(server) {
      if (server.config.env.VITE_ADMIN_API_URL) return
      const root = await realpath(siteRoot || server.config.root)
      if (siteRoot && (await realpath(path.join(server.config.root, 'blog'))) !== path.join(root, 'blog')) {
        throw new Error('本地后台与当前站点的内容目录不一致。')
      }
      const prefix = server.config.base + '__filling_admin/'
      let hosts
      server.httpServer?.once('close', () => hosts?.then(context => context.close()).catch(() => {}))
      let saving = false
      server.middlewares.use(async (req, res, next) => {
        const pathname = req.url.split('?')[0]
        if (!pathname.startsWith(prefix)) return next()
        function send(data, status = 200) {
          res.writeHead(status, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store'
          })
          res.end(JSON.stringify(data))
        }
        try {
          requireLocalRequest(req)
          const route = req.method + ' ' + pathname.slice(prefix.length)
          if (hostRoutes.includes(route)) {
            hosts ||= localHosts(root).catch(() => {
              hosts = null
              throw new HttpError(
                503,
                'hosts-disabled',
                '无法打开私有图库，请检查目录权限并使用 Node.js 24 或更高版本。'
              )
            })
            return send(await hostApi(localRequest(req), route, await hosts))
          }
          if (imageRoutes.includes(route)) {
            const apply = route === 'POST api/images/apply'
            if (saving) throw new HttpError(409, 'media-conflict', '请等待其他保存操作完成。')
            if (apply) saving = true
            try {
              const request = localRequest(req)
              return send(await localImages(request, root, route, replace, file => server.watcher.emit('add', file)))
            } finally {
              if (apply) saving = false
            }
          }
          if (route === 'GET auth/session') {
            return send({ authenticated: true, user: { login: '本地开发' } })
          }
          if (!['GET api/config', 'POST api/config/validate', 'PUT api/config'].includes(route)) {
            return send({ message: '本地管理接口不存在。' }, 404)
          }
          const body = req.method === 'GET' ? null : await readBody(req)
          const [files, contentSources] = await Promise.all([readConfigFiles(root), readSources(root)])
          if (req.method === 'GET') {
            const { diagnostics } = getValidationResult(files, contentSources)
            return send({ files, contentSources, headOid: version(files), diagnostics })
          }
          const requested = normalizeRequestedFiles(body?.files)
          const merged = mergeConfigFiles(files, requested)
          const { valid, diagnostics } = getValidationResult(merged, contentSources)
          if (req.method === 'POST') return send({ valid, diagnostics })
          checkVersion(files, body.expectedHeadOid)
          if (!valid)
            return send({ error: 'invalid-configuration', message: '请先修正配置。', diagnostics }, 422)
          if (saving) throw new HttpError(409, 'configuration-conflict', '已有其他本地保存操作。')
          const changes = merged.filter((file, i) => file.content !== files[i].content)
          saving = true
          try {
            await saveFiles(root, changes, body.expectedHeadOid, replace)
          } finally {
            saving = false
          }
          send({ changed: changes.length > 0, headOid: version(merged), diagnostics })
        } catch (error) {
          if (error instanceof HttpError)
            return send({ error: error.code, message: error.message }, error.status)
          server.config.logger.error(error.message)
          send(
            { error: 'local-config-error', message: '读写本地配置失败，请检查 blog/config 下的文件。' },
            500
          )
        }
      })
    }
  }
}
