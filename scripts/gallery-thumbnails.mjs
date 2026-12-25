import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const width = 480
const quality = 74

export async function buildThumbnails(directory, paths) {
  const cache = path.resolve(import.meta.dirname, '../node_modules/.cache/filling-gallery')
  const output = path.join(directory, '..', 'gallery-thumbnails')
  await Promise.all([cache, output].map((dir) => mkdir(dir, { recursive: true })))
  const previews = new Map()
  const scheduled = new Set()
  const pending = paths.values()

  async function processImages() {
    for (const file of pending) {
      const source = await readFile(path.join(directory, file))
      const id = createHash('sha256')
        .update(JSON.stringify([width, quality, sharp.versions.sharp]))
        .update(source)
        .digest('hex')
        .slice(0, 24)
      const name = id + '.webp'
      const cached = path.join(cache, name)
      const target = path.join(output, name)
      previews.set(file, '../gallery-thumbnails/' + name)
      if (scheduled.has(id)) continue
      scheduled.add(id)
      try {
        await copyFile(cached, target)
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
        const thumb = await sharp(source)
          .autoOrient()
          .resize({ width, withoutEnlargement: true })
          .webp({ quality })
          .toBuffer()
        await writeFile(target, thumb)
        await copyFile(target, cached)
      }
    }
  }

  await Promise.all(Array.from({ length: 4 }, processImages))
  return previews
}
