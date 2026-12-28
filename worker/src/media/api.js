import { requireAdminSession } from '../auth.js'
import { withAuthenticationCookie } from '../config-api.js'
import { createFilesCommit, getRepositoryTexts, getRepositoryHead, getRepositoryTree } from '../github.js'
import { jsonResponse, requireRequestOrigin } from '../http.js'
import { hostApi, hostRoutes } from './hosts.js'
import { workerTransport } from './hostTransport.js'
import { mediaStore } from './store.js'
import { catalog, csvPath, mediaConflict, planImages } from './repository.js'
import { coverPath, isArticle, isConfig } from './references.js'
import { invalid, parseUpload } from './uploads.js'

export { hostRoutes }
export const imageRoutes = ['GET api/images', 'POST api/images/preview', 'POST api/images/apply']

async function readSnapshot(auth, full, fetchImpl, expected) {
  const { settings, session } = auth
  const token = session.oauth.accessToken
  const version = await getRepositoryHead(settings, token, fetchImpl)
  if (expected !== undefined && expected !== version) mediaConflict()
  const tree = await getRepositoryTree(settings, token, version, fetchImpl)
  const paths = []
  const sources = []
  for (const entry of tree) {
    if (entry.type !== 'blob') continue
    if (
      entry.mode === '120000' &&
      /^(?:blog\/|public\/images\/|docs\/image-provenance\.csv)/u.test(entry.path)
    ) {
      invalid('管理目录中存在符号链接，请先移除。')
    }
    paths.push(entry.path)
    if (
      entry.path === csvPath ||
      entry.path === coverPath ||
      (full && (isConfig(entry.path) || isArticle(entry.path)))
    ) {
      sources.push(entry.path)
    }
  }
  if (full && !sources.includes(coverPath)) invalid('缺少封面配置，无法完整检查引用。')
  const texts = await getRepositoryTexts(settings, token, sources, version, fetchImpl)
  return { version, paths, texts, origins: [settings.adminOrigin] }
}

export async function handleImages(request, env, fetchImpl = fetch) {
  const auth = await requireAdminSession(request, env, fetchImpl)
  const route = request.method + ' ' + new URL(request.url).pathname.slice(1)
  const respond = data => withAuthenticationCookie(jsonResponse(data), auth)
  if (request.method !== 'GET') requireRequestOrigin(request, auth.settings.adminOrigin)
  if (hostRoutes.includes(route)) {
    return respond(
      await hostApi(request, route, {
        key: env.MEDIA_ENCRYPTION_KEY,
        previousKey: env.MEDIA_PREVIOUS_KEY,
        store: env.MEDIA_DB && mediaStore(env.MEDIA_DB),
        transport: outgoing => workerTransport(outgoing, env.MEDIA_HOST_ALLOWLIST, fetchImpl),
        readReferences: async () => (await readSnapshot(auth, true, fetchImpl)).texts
      })
    )
  }
  if (route === 'GET api/images') return respond(catalog(await readSnapshot(auth, false, fetchImpl)))
  const input = await parseUpload(request)
  const snapshot = await readSnapshot(auth, input.data.action === 'delete', fetchImpl, input.data.version)
  const apply = route === 'POST api/images/apply'
  const { changes, preview } = await planImages(snapshot, input, apply)
  if (!apply) return respond(preview)
  const commit = await createFilesCommit(
    auth.settings,
    auth.session.oauth.accessToken,
    snapshot.version,
    changes,
    fetchImpl
  )
  return respond({ changed: true, headOid: commit.oid, commit })
}
