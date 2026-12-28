import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { readImageProvenance } from './image-provenance.mjs'

export async function listImages(directory, icons = false) {
  const files = await readdir(directory, { recursive: true, withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return []
    throw error
  })
  const paths = files
    .filter(
      file =>
        file.isFile() &&
        (/\.(?:avif|gif|jpe?g|png|webp)$/iu.test(file.name) || (icons && /\.(?:ico|svg)$/iu.test(file.name)))
    )
    .map(file => path.relative(directory, path.join(file.parentPath, file.name)).split(path.sep).join('/'))
    .filter(file => !file.split('/').some(part => part.startsWith('.')))
    .sort()
  return { paths, hasIndex: files.some(file => file.name === 'index.html' && file.parentPath === directory) }
}

export function encodeAssetPath(file) {
  return file
    .split('/')
    .map(part => encodeURIComponent(part).replaceAll('(', '%28').replaceAll(')', '%29'))
    .join('/')
}

export function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function galleryItems(paths, provenance, thumbnails) {
  return paths.map(file => {
    const url = './' + encodeAssetPath(file)
    const record = provenance.get('/images/' + file)
    return {
      label: file,
      thumbnail: thumbnails?.get(file) || url,
      url,
      sourceName: record?.sourceName || '本地图片',
      sourceUrl: record?.sourceUrl || '',
      sourceId: record?.sourceId || '',
      licenseStatus: record?.licenseStatus || '未登记',
      licenseNote: record?.licenseNote || ''
    }
  })
}

export async function renderImageGallery(items) {
  const template = await readFile(new URL('./image-gallery.html', import.meta.url), 'utf8')
  function options(field) {
    return [...new Set(items.map(item => item[field]))]
      .sort((a, b) => a.localeCompare(b, 'zh-CN'))
      .map(value => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`)
      .join('')
  }
  return template
    .replace('<!-- count -->', String(items.length))
    .replace('<!-- source-options -->', () => options('sourceName'))
    .replace('<!-- license-options -->', () => options('licenseStatus'))
    .replace('<!-- gallery-data -->', () => JSON.stringify(items).replaceAll('<', '\\u003c'))
}

export async function adminImages(root, gallery) {
  const { paths: icons } = await listImages(path.join(root, 'icons'), true)
  const items = icons.map(file => ({ path: 'icons/' + encodeAssetPath(file) }))
  for (const { url, thumbnail, sourceName, sourceUrl, sourceId, licenseStatus, licenseNote } of gallery) {
    items.push({
      path: 'images/' + url.slice(2),
      thumbnail: thumbnail?.startsWith('../') ? thumbnail.slice(3) : undefined,
      source: sourceName,
      sourceUrl,
      sourceId,
      licenseStatus,
      licenseNote
    })
  }
  return items
}

// Vite serves public files directly. The production build supplies smaller gallery thumbnails.
export function adminImagesPlugin() {
  return {
    name: 'filling-admin-images',
    apply: 'serve',
    configureServer(server) {
      const { publicDir, base, root } = server.config
      server.middlewares.use(async (req, res, next) => {
        const pathname = req.url.split('?')[0]
        const galleryPage = pathname === base + 'images/' || pathname === base + 'images/index.html'
        if (!galleryPage && pathname !== base + 'admin-images.json') return next()
        try {
          const { paths, hasIndex } = await listImages(path.join(publicDir, 'images'))
          if (hasIndex && galleryPage) return next()
          const provenance = await readImageProvenance(path.join(root, 'docs/image-provenance.csv'))
          const gallery = galleryItems(paths, provenance)
          if (galleryPage) {
            const html = await renderImageGallery(gallery)
            res.setHeader('Content-Type', 'text/html; charset=utf-8')
            return res.end(html)
          }
          const images = await adminImages(publicDir, gallery)
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(images))
        } catch (error) {
          next(error)
        }
      })
    }
  }
}
