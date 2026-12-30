import { parse } from 'smol-toml'
import { externalCoverPools } from '../../../src/site/admin/coverPools.js'
import { HttpError, readJsonBody } from '../http.js'
import { openSessionPayload, sealSessionPayload } from '../session.js'
import { publicUrl, readUpload, uploadRequest } from './hostTransport.js'
import { coverPath, references } from './references.js'
import { sourceFields } from './repository.js'
import { digest, invalid, parseUpload } from './uploads.js'

export const hostRoutes = [
  'GET api/image-hosts',
  'PUT api/image-hosts',
  'POST api/image-hosts/upload',
  'POST api/image-hosts/records'
]

function text(value, max = 120) {
  if (value == null) return ''
  if (typeof value !== 'string' || value.length > max || /[\r\n\0]/u.test(value))
    invalid('请检查字段内容及长度。')
  return value.trim()
}

function makeProfile(data, id) {
  const name = text(data.name)
  const fileField = text(data.fileField)
  const authHeader = text(data.authHeader)
  const prefix = text(data.prefix)
  const urlPath = text(data.urlPath)
  const idPath = text(data.idPath)
  const thumbnailPath = text(data.thumbnailPath)
  if (
    !name ||
    !/^[\w.-]+$/u.test(fileField) ||
    !urlPath ||
    [urlPath, idPath, thumbnailPath].some(value => value && !/^[\w-]+(?:\.[\w-]+)*$/u.test(value))
  ) {
    invalid('请填写图床名称、文件字段和 JSON 路径。数组下标使用点号分隔。')
  }
  if (
    (authHeader &&
      (!/^[a-zA-Z][\w-]*$/u.test(authHeader) ||
        /^(?:host|content-.*|cookie|origin|connection|transfer-encoding|proxy-.*|cf-.*|sec-.*|referer|accept|upgrade|x-forwarded-.*)$/iu.test(
          authHeader
        ))) ||
    !/^[\w.-]*$/u.test(prefix)
  )
    invalid('认证头或前缀无效。')
  return {
    id,
    name,
    endpoint: publicUrl(data.endpoint, true),
    fileField,
    authHeader,
    prefix,
    urlPath,
    idPath,
    thumbnailPath,
    enabled: false,
    verified: false,
    configured: false,
    revision: crypto.randomUUID()
  }
}

const purpose = profile => 'image-host:v1:' + profile.id + ':' + new URL(profile.endpoint).origin

async function unlock(profile, context) {
  if (!profile.credentials) return {}
  for (const key of [context.key, context.previousKey].filter(Boolean)) {
    const secrets = await openSessionPayload(profile.credentials, key, purpose(profile))
    if (secrets) return secrets
  }
  invalid('凭据无法解密，请重新填写并测试。')
}

async function save(store, profile, previous, makeDefault) {
  if (!(await store.save(profile, previous, makeDefault))) {
    throw new HttpError(409, 'host-conflict', '图床配置已变化，请刷新后重试。')
  }
}

async function configure(input, context) {
  const { store, key } = context
  const previous = input.id ? await store.get(text(input.id)) : null
  if (input.id && (!previous || previous.revision !== input.revision)) invalid('图床已变化，请刷新后重试。')
  if (input.action === 'save') {
    const profile = makeProfile(input, previous?.id || crypto.randomUUID())
    const sameEndpoint = previous?.endpoint === profile.endpoint && previous.authHeader === profile.authHeader
    const secrets = sameEndpoint && !input.resetCredentials ? await unlock(previous, context) : {}
    if (input.token) secrets.token = text(input.token, 4096)
    if (input.fields !== undefined) {
      if (
        !input.fields ||
        typeof input.fields !== 'object' ||
        Array.isArray(input.fields) ||
        Object.keys(input.fields).length > 32 ||
        Object.entries(input.fields).some(
          ([field, value]) =>
            !/^[\w.-]{1,100}$/u.test(field) || typeof value !== 'string' || value.length > 4096
        )
      )
        invalid('附加参数必须是字符串键值对。')
      secrets.fields = input.fields
    }
    if (!profile.authHeader) delete secrets.token
    if (profile.authHeader && !secrets.token) invalid('请填写凭据。更换上传接口或认证头后需重新填写。')
    profile.configured = Boolean(secrets.token || Object.keys(secrets.fields || {}).length)
    profile.credentials = profile.configured ? await sealSessionPayload(secrets, key, purpose(profile)) : ''
    await save(store, profile, previous?.revision)
    return { id: profile.id }
  }
  if (input.action === 'dismiss') {
    await store.dismiss(text(input.attempt))
    return {}
  }
  if (input.action === 'rotate') {
    for (const item of (await store.list()).hosts) {
      const current = await store.get(item.id)
      if (!current?.credentials) continue
      const secrets = await unlock(current, context)
      const credentials = await sealSessionPayload(secrets, key, purpose(current))
      await save(store, { ...current, credentials, revision: crypto.randomUUID() }, current.revision)
    }
    return {}
  }
  if (!previous) invalid('找不到所选图床。')
  if (input.action === 'remove') await store.removeHost(previous.id)
  else if (['enable', 'disable', 'default'].includes(input.action)) {
    if (!previous.verified && input.action !== 'disable') invalid('请先测试上传。')
    await save(
      store,
      { ...previous, enabled: input.action !== 'disable', revision: crypto.randomUUID() },
      previous.revision,
      input.action === 'default'
    )
  } else invalid('不支持该图床操作。')
  return {}
}

async function upload(request, context) {
  const { uploads, data } = await parseUpload(request)
  const { store, transport } = context
  const host = await store.get(text(data.hostId))
  if (!host || host.revision !== data.revision || (!host.enabled && data.test !== true))
    invalid('图床已停用或变更，请刷新后重试。')
  if (uploads.length !== 1) invalid('每次请求只能上传一张。')
  const [file] = uploads
  const [source, sourceUrl, , licenseStatus, licenseNote] = sourceFields(data)
  if (sourceUrl) publicUrl(sourceUrl)
  const secrets = await unlock(host, context)
  const outgoing = uploadRequest(host, secrets, file)
  const attempt = crypto.randomUUID()
  await store.start(attempt, file.name, host.name)
  let response
  try {
    response = await transport(outgoing)
  } catch (error) {
    if (error instanceof HttpError) {
      await store.finish(attempt, 'failed')
      throw error
    }
    throw new HttpError(504, 'upload-unknown', '图床响应超时或连接中断，请先核对远端，避免重复上传。')
  }
  if (!response.ok) {
    await response.body?.cancel()
    const rejected = response.status >= 400 && response.status < 500 && response.status !== 408
    if (rejected) await store.finish(attempt, 'failed')
    throw new HttpError(
      502,
      rejected ? 'upload-failed' : 'upload-unknown',
      '图床响应异常（' + response.status + '），请核对远端和接口配置。'
    )
  }
  let record
  try {
    record = {
      ...(await readUpload(response, host, secrets)),
      name: file.name,
      hostId: host.id,
      hostName: host.name,
      source,
      sourceUrl,
      licenseStatus,
      licenseNote
    }
  } catch {
    throw new HttpError(502, 'upload-unknown', '图床可能已接收图片，但返回内容无效。请核对远端及 JSON 映射。')
  }
  try {
    await store.finish(attempt, 'success', record)
    if (data.test === true) {
      await save(store, { ...host, verified: true, revision: crypto.randomUUID() }, host.revision)
    }
  } catch {
    return { recoveryUrl: record.path }
  }
  return { record }
}

function importedRecord(input) {
  return {
    path: publicUrl(input.path),
    thumbnail: input.thumbnail ? publicUrl(input.thumbnail) : '',
    hostId: text(input.hostId),
    hostName: text(input.hostName),
    name: text(input.name, 256),
    source: text(input.source, 500),
    sourceId: text(input.sourceId, 256),
    sourceUrl: input.sourceUrl ? publicUrl(input.sourceUrl) : '',
    licenseStatus: text(input.licenseStatus) || 'unknown',
    licenseNote: text(input.licenseNote, 500)
  }
}

function coverRecords(data, hosts, content) {
  if (!data.poolKey) invalid('请刷新页面后选择封面来源。')
  const host = data.hostId ? hosts.find(item => item.id === data.hostId) : null
  if (data.hostId && !host) invalid('找不到所选图床，请刷新后重试。')
  let model
  try {
    model = parse(content)
  } catch {
    invalid('请先检查已保存的封面配置。')
  }
  const pool = externalCoverPools(model).find(item => item.key === data.poolKey)
  if (!pool) invalid('所选封面来源没有可收录的 HTTPS 链接，请刷新后重试。')
  const records = []
  for (const [path, origin] of pool.links) {
    if (data.origin && origin !== data.origin) continue
    records.push({
      path,
      source: new URL(path).hostname,
      hostId: host?.id || '',
      hostName: host?.name || ''
    })
  }
  if (!records.length) invalid('所选域名没有可收录的封面链接，请刷新后重试。')
  return records
}

async function saveLink(data, context, images, hosts) {
  const editing = data.action === 'edit'
  const previous = editing ? images.find(image => image.path === data.previousPath) : null
  if (editing && !previous) invalid('图片记录已移除或地址已更改，请刷新图片库。')
  const input = data.record
  if (!input || typeof input !== 'object') invalid('请填写图片信息。')
  const path = publicUrl(input.path)
  if (path !== previous?.path && images.some(image => image.path === path))
    invalid('此图片链接已在图片库中。')
  const hostId = text(input.hostId ?? previous?.hostId)
  const host = hosts.find(item => item.id === hostId)
  if (hostId && !host && hostId !== previous?.hostId) invalid('找不到所选图床，请刷新后重试。')
  const changedUrl = previous && previous.path !== path
  const record = importedRecord({
    ...previous,
    ...input,
    path,
    hostId,
    hostName: host?.name || (hostId ? previous?.hostName : ''),
    thumbnail: changedUrl ? '' : previous?.thumbnail
  })
  if (
    !record.source ||
    (changedUrl && record.source === previous.source && record.source === new URL(previous.path).hostname)
  )
    record.source = new URL(path).hostname
  let affected = []
  if (changedUrl) {
    const result = references(await context.readReferences(), new Set([previous.path]), [], true)
    affected = [...result.blocked, ...result.pools]
  }
  const token = await digest(JSON.stringify([data.action, previous, record, affected]))
  if (!data.token) return { paths: [path], affected, record, token }
  if (token !== data.token || !(await context.store.saveImage(record, previous)))
    throw new HttpError(409, 'record-conflict', '图片记录或引用已变化，请刷新后重新编辑。')
  return { count: 1, path }
}

async function records(data, context) {
  const { store, readReferences } = context
  const { images, hosts } = await store.list()
  if (data.action === 'add' || data.action === 'edit') return saveLink(data, context, images, hosts)
  const existing = new Set(images.map(image => image.path))
  const ids = new Set(hosts.map(host => host.id))
  const profiles = []
  const additions = []
  let affected = []
  const remove = data.action === 'remove'
  if (remove) {
    if (
      !Array.isArray(data.paths) ||
      !data.paths.length ||
      data.paths.length > 100 ||
      data.paths.some(path => !existing.has(path))
    )
      invalid('请选择 1 至 100 张已收录的图片。')
    const { blocked, pools } = references(await readReferences(), new Set(data.paths), [], true)
    affected = [...blocked, ...pools]
  } else {
    let incoming
    if (data.action === 'pool') {
      incoming = coverRecords(data, hosts, (await readReferences()).get(coverPath))
    } else if (data.action === 'import') {
      if (
        data.backup?.version !== 1 ||
        !Array.isArray(data.backup.hosts) ||
        !Array.isArray(data.backup.images)
      )
        invalid('备份格式无效。')
      incoming = data.backup.images
      for (const item of data.backup.hosts) {
        if (typeof item?.id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,119}$/iu.test(item.id))
          invalid('图床标识无效。')
        if (ids.has(item.id)) continue
        profiles.push(makeProfile(item, item.id))
        ids.add(item.id)
      }
    } else invalid('请选择导入或移除。')
    for (const item of incoming) {
      const record = importedRecord(item)
      if (existing.has(record.path)) continue
      existing.add(record.path)
      additions.push(record)
    }
  }
  const paths = remove ? data.paths : additions.map(item => item.path)
  const token = await digest(
    JSON.stringify([
      data.action,
      data.poolKey,
      data.origin,
      data.hostId,
      profiles.map(({ revision: _revision, ...item }) => item),
      remove ? images.filter(item => data.paths.includes(item.path)) : null,
      additions,
      paths,
      affected
    ])
  )
  if (!data.token) return { paths, hosts: profiles.map(item => item.name), affected, token }
  if (token !== data.token) invalid('图片记录或引用发生变化，请重新预览。')
  if (remove) {
    await store.removeImages(paths)
    return { count: paths.length }
  }
  return { count: await store.import(profiles, additions) }
}

export async function hostApi(request, route, context) {
  if (!context?.key || context.key.length < 32 || !context.store) {
    throw new HttpError(
      503,
      'hosts-disabled',
      '外部图床尚未启用。可切换到“仓库图片”选图，或为后台配置私有数据库和加密密钥。'
    )
  }
  try {
    if (route === 'GET api/image-hosts') return await context.store.list()
    if (route === 'PUT api/image-hosts') return await configure(await readJsonBody(request), context)
    if (route === 'POST api/image-hosts/upload') return await upload(request, context)
    return await records(await readJsonBody(request, 8 * 1024 * 1024), context)
  } catch (error) {
    if (error instanceof HttpError) throw error
    throw new HttpError(500, 'hosts-error', '图床操作未确认，请核对记录、数据库迁移及配置。')
  }
}
