import { imageSize } from 'image-size'
import { HttpError } from '../http.js'

const mib = 1024 * 1024
export const imagePattern = /\.(?:avif|gif|jpe?g|png|webp)$/iu

export function invalid(message) {
  throw new HttpError(422, 'invalid-media', message)
}

export async function boundedBytes(stream, limit) {
  const reader = stream?.getReader()
  const chunks = []
  let length = 0
  while (reader) {
    const { done, value } = await reader.read()
    if (done) break
    length += value.length
    if (length > limit) {
      await reader.cancel()
      throw new HttpError(413, 'payload-too-large', '请求或响应超过大小限制。')
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(length)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes
}

export async function digest(value) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('')
}

// image-size reads headers. Check container lengths and end markers too
// before handing original bytes to the thumbnail pipeline.
function complete(bytes, type) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  const size = bytes.length
  if (size < 12) return false
  switch (type) {
    case 'png':
      return view.getUint32(size - 8) === 0x49454e44 && view.getUint32(size - 4) === 0xae426082
    case 'gif':
      return bytes[size - 1] === 0x3b
    case 'jpg':
      return view.getUint16(size - 2) === 0xffd9
    case 'webp':
      return view.getUint32(4, true) + 8 === size
    case 'avif': {
      let found = false
      let i = 0
      while (i + 8 <= size) {
        const length = view.getUint32(i) || size - i
        if (length < 8 || i + length > size) return false
        if (view.getUint32(i + 4) === 0x6d646174 && length > 8) found = true
        i += length
      }
      return found && i === size
    }
    default:
      return false
  }
}

export async function parseUpload(request) {
  const type = request.headers.get('content-type') || ''
  if (!type.startsWith('multipart/form-data;')) invalid('请使用表单上传图片。')
  const bytes = await boundedBytes(request.body, 11 * mib)
  let form, data
  try {
    form = await new Response(bytes, { headers: { 'Content-Type': type } }).formData()
    data = JSON.parse(form.get('metadata') || '{}')
    if (!data || typeof data !== 'object') invalid()
  } catch {
    invalid('上传参数格式无效。')
  }
  const files = form.getAll('files')
  if (files.length > 20 || files.reduce((total, file) => total + file.size, 0) > 10 * mib) {
    invalid('每批最多上传 20 张，总计 10 MiB。')
  }
  const uploads = []
  for (const file of files) {
    const name = file.name?.normalize('NFC')
    if (
      !name ||
      !imagePattern.test(name) ||
      !/^[\p{L}\p{N}_-][\p{L}\p{N}_. ()-]*$/u.test(name) ||
      new TextEncoder().encode(name).length > 180
    )
      invalid('文件名无效或格式不支持，请使用 JPG、PNG、WebP、GIF、AVIF。')
    if (!file.size || file.size > 5 * mib) invalid(name + ' 为空或超过 5 MiB。')
    const content = new Uint8Array(await file.arrayBuffer())
    let info
    try {
      info = imageSize(content)
    } catch {
      invalid('无法读取图片格式。' + name)
    }
    const ext = name.split('.').pop().toLowerCase().replace('jpeg', 'jpg')
    if (
      info.type !== ext ||
      !complete(content, ext) ||
      !info.width ||
      !info.height ||
      info.width * info.height > 64_000_000
    ) {
      invalid(name + ' 格式不符或分辨率超过 6400 万像素。')
    }
    uploads.push({ name, content, type: 'image/' + (ext === 'jpg' ? 'jpeg' : ext) })
  }
  return { data, uploads }
}
