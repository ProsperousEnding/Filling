import { createHash, randomUUID } from 'node:crypto'
import { lstat, mkdir, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

import sharp from 'sharp'

import { HttpError } from '../worker/src/http.js'
import { catalog, csvPath, isImage, mediaConflict, planImages } from '../worker/src/media/repository.js'
import { isArticle, isConfig } from '../worker/src/media/references.js'
import { invalid, parseUpload } from '../worker/src/media/uploads.js'

async function safeFile(root, relative) {
  const file = path.join(root, relative)
  if (!file.startsWith(root + path.sep) || (await realpath(file)) !== file) {
    throw new HttpError(403, 'invalid-path', '不支持符号链接。')
  }
  return file
}

async function list(root, directory) {
  const base = await safeFile(root, directory)
  const entries = await readdir(base, { recursive: true, withFileTypes: true })
  return entries
    .filter(entry => {
      if (entry.isSymbolicLink()) invalid('管理目录中存在符号链接，请先移除。')
      return entry.isFile()
    })
    .map(entry => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .sort()
}

export async function localReferences(root) {
  const sources = [...(await list(root, 'blog/config')), ...(await list(root, 'blog/content'))].filter(
    file => isConfig(file) || isArticle(file)
  )
  const texts = new Map()
  for (const source of sources) texts.set(source, await readFile(await safeFile(root, source), 'utf8'))
  return texts
}

async function snapshot(root, origin, selected = []) {
  const paths = (await list(root, 'public/images')).filter(isImage)
  const texts = await localReferences(root)
  texts.set(csvPath, await readFile(await safeFile(root, csvPath), 'utf8'))
  const hash = createHash('sha256').update(JSON.stringify([...texts]))
  const targets = new Set(selected)
  const fingerprints = {}
  for (let i = 0; i < paths.length; i += 32) {
    const stats = await Promise.all(
      paths.slice(i, i + 32).map(async file => {
        const absolute = path.join(root, file)
        const { size, mtimeMs, ino } = await lstat(absolute)
        if (targets.has(file)) {
          fingerprints[file] = createHash('sha256')
            .update(await readFile(await safeFile(root, file)))
            .digest('hex')
        }
        return [file, size, mtimeMs, ino]
      })
    )
    hash.update(JSON.stringify(stats))
  }
  return { paths, texts, fingerprints, version: hash.digest('hex'), origins: [origin] }
}

async function readOptional(file) {
  try {
    if ((await lstat(file)).isSymbolicLink()) invalid('不支持符号链接。')
    return await readFile(file)
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

// Store a recoverable copy outside public/ before changing any live file.
// A stopped Vite process leaves this directory for manual recovery; never
// overwrite a later edit automatically on restart.
const recovery = '.filling-media-recovery'
async function save(root, changes, verify, replace) {
  const backup = path.join(root, recovery)
  try {
    await mkdir(backup, { mode: 0o700 })
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
    throw new HttpError(
      409,
      'media-recovery',
      '上次保存可能中断，请先核对项目根目录 .filling-media-recovery 中的原始文件。'
    )
  }
  let keepBackup = false
  const staged = []
  try {
    for (const change of changes) {
      const file = path.join(root, change.path)
      const creating = isImage(change.path) && !change.remove && !change.replace
      if (creating) {
        const base = await safeFile(root, 'public/images')
        await mkdir(path.join(base, 'uploads'), { recursive: true })
      }
      await safeFile(root, path.dirname(change.path))
      const original = await readOptional(file)
      if (creating && original) mediaConflict()
      if ((change.remove || change.replace) && !original) mediaConflict()
      const temp = path.join(backup, randomUUID() + '.tmp')
      if (original) {
        const originalPath = path.join(backup, change.path)
        await mkdir(path.dirname(originalPath), { recursive: true })
        await writeFile(originalPath, original, { flag: 'wx' })
      }
      const next = change.remove ? null : Buffer.from(change.content)
      staged.push({ file, temp, original, next })
      if (next) await writeFile(temp, next, { flag: 'wx' })
    }
    await writeFile(
      path.join(backup, 'changes.json'),
      JSON.stringify(
        changes.map(item => ({
          path: item.path,
          action: item.remove ? 'remove' : isImage(item.path) && !item.replace ? 'add' : 'update'
        }))
      )
    )
    await verify()
    staged.sort((left, right) => Number(!left.next) - Number(!right.next))
    for (const entry of staged) {
      const { file, temp, original, next } = entry
      if ((await realpath(path.dirname(file))) !== path.dirname(file)) mediaConflict()
      const current = await readOptional(file)
      if (original ? !current?.equals(original) : current) mediaConflict()
      if (next) await replace(temp, file)
      else await rm(file)
      entry.written = true
    }
  } catch (error) {
    const failed = []
    for (const { file, temp, original, next, written } of staged.reverse()) {
      if (!written) continue
      try {
        if ((await realpath(path.dirname(file))) !== path.dirname(file)) mediaConflict()
        const current = await readOptional(file)
        if (next ? !current?.equals(next) : current) mediaConflict()
        if (!original) await rm(file)
        else {
          await writeFile(temp, original, { flag: 'wx' })
          await rename(temp, file)
        }
      } catch {
        keepBackup = true
        failed.push(path.relative(root, file))
      }
    }
    if (failed.length) throw new HttpError(500, 'partial-save', '以下文件需要手动检查。' + failed.join('、'))
    throw error
  } finally {
    if (!keepBackup) await rm(backup, { recursive: true, force: true })
  }
}

export async function localImages(request, root, route, replace, onAdded) {
  const { origin } = new URL(request.url)
  if (route === 'GET api/images') return catalog(await snapshot(root, origin))
  const input = await parseUpload(request)
  const apply = route === 'POST api/images/apply'
  const targets =
    ['delete', 'edit'].includes(input.data.action) && Array.isArray(input.data.paths)
      ? input.data.paths.map(file => {
          try {
            return 'public/' + decodeURIComponent(file)
          } catch {
            invalid('图片路径无效。')
          }
        })
      : []
  const read = () => snapshot(root, origin, targets)
  const before = await read()
  const { preview, changes } = await planImages(before, input, apply)
  if (!apply) return preview
  for (const upload of input.uploads) {
    try {
      await sharp(upload.content, { limitInputPixels: 64_000_000 }).resize(16).webp().toBuffer()
    } catch {
      invalid('无法解码图片。' + upload.name)
    }
  }
  await save(
    root,
    changes,
    async () => {
      const current = await read()
      if (
        current.version !== before.version ||
        targets.some(
          file => !before.fingerprints[file] || current.fingerprints[file] !== before.fingerprints[file]
        )
      )
        mediaConflict()
    },
    replace
  )
  // The new file may be requested before Vite's filesystem watcher sees the rename.
  for (const change of changes) {
    if (isImage(change.path) && !change.remove && !change.replace) onAdded?.(path.join(root, change.path))
  }
  return { changed: true }
}
