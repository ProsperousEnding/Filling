import { computed, ref, shallowRef } from 'vue'
import { adminApiRequest, localAdmin } from './adminApi.js'
import { assetUrl } from './mediaPaths.js'

// The empty filter means all images, including links without an assigned host.
export const hostFilterId = image => image.hostId || '__unassigned'

function describe(image) {
  let label = image.name || image.path.split('?')[0]
  try {
    label = decodeURIComponent(label)
  } catch {
    /* Display the original URL. */
  }
  const search = [
    label,
    image.path,
    image.hostName,
    image.source,
    image.sourceId,
    image.licenseStatus,
    image.licenseNote
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  return { ...image, label, search }
}

export function postMedia(path, data, files = [], onProgress) {
  const body = new FormData()
  body.set('metadata', JSON.stringify(data))
  for (const file of files) body.append('files', file)
  return adminApiRequest(path, { method: 'POST', body, onProgress })
}

export function hostCommand(action, input) {
  return adminApiRequest('/api/image-hosts', { method: 'PUT', body: JSON.stringify({ ...input, action }) })
}

export function recordCommand(data) {
  return adminApiRequest('/api/image-hosts/records', { method: 'POST', body: JSON.stringify(data) })
}

// One lazy catalog for the gallery and every picker. Deployed thumbnails may lag behind HEAD.
export function useAdminImages() {
  const images = shallowRef([])
  const loading = ref(false)
  const error = ref(false)
  const version = ref('')
  function previewUrl(path) {
    const url = assetUrl(path)
    return localAdmin && version.value && path.startsWith('images/') ? url + '?v=' + version.value : url
  }
  const readOnly = ref('')
  const hosts = shallowRef([])
  const external = shallowRef([])
  const hostLabels = computed(() => {
    const counts = new Map()
    const labels = new Map()
    for (const { id, name } of hosts.value) {
      const index = (counts.get(name) || 0) + 1
      counts.set(name, index)
      labels.set(id, index === 1 ? name : name + ' (' + index + ')')
    }
    return labels
  })
  const hostOptions = computed(
    () =>
      new Map(
        external.value.map(item => [hostFilterId(item), hostLabels.value.get(item.hostId) || item.hostName])
      )
  )
  const attempts = shallowRef([])
  const defaultId = ref('')
  const hostError = ref('')
  const hostLoading = ref(false)
  const enabled = computed(() => hosts.value.filter(host => host.enabled))
  let pendingHosts
  let hostsLoaded = false

  async function loadHosts(refresh = false) {
    if (pendingHosts) return pendingHosts
    if (hostsLoaded && !refresh) return
    hostLoading.value = true
    hostError.value = ''
    pendingHosts = adminApiRequest('/api/image-hosts')
      .then(data => {
        hosts.value = data.hosts
        defaultId.value = data.defaultId
        const names = new Map(data.hosts.map(host => [host.id, host.name]))
        external.value = data.images.map(item =>
          describe({
            ...item,
            hostName: item.hostId ? names.get(item.hostId) || item.hostName : '未关联图床'
          })
        )
        attempts.value = data.attempts
        hostsLoaded = true
      })
      .catch(err => {
        hostsLoaded = false
        hosts.value = []
        external.value = []
        attempts.value = []
        hostError.value = err.status === 404 ? '管理服务尚未支持图床，请更新服务。' : err.message
      })
      .finally(() => {
        pendingHosts = null
        hostLoading.value = false
      })
    return pendingHosts
  }

  async function load(refresh = false) {
    if (loading.value || (!refresh && images.value.length && !error.value)) return
    loading.value = true
    error.value = false
    try {
      const [deployed, latest] = await Promise.allSettled([
        fetch(import.meta.env.BASE_URL + 'admin-images.json', { cache: 'no-cache' }).then(response =>
          response.ok ? response.json() : null
        ),
        adminApiRequest('/api/images')
      ])
      const data = deployed.value
      const catalog = latest.value
      version.value = catalog?.version || ''
      readOnly.value = version.value
        ? ''
        : latest.reason?.status === 404
          ? '当前管理服务仅支持浏览，请更新服务后使用上传、编辑和删除。'
          : '仓库暂时只读。' + (latest.reason?.message || '')
      if (!data && !catalog) throw new Error()
      const thumbnails = new Map(data?.map(image => [image.path, image.thumbnail]))
      const items = catalog
        ? [
            ...(data || []).filter(image => image.path.startsWith('icons/')),
            ...catalog.images.map(image => ({ ...image, thumbnail: thumbnails.get(image.path) }))
          ]
        : data
      images.value = items.map(describe)
    } catch {
      version.value = ''
      error.value = true
    } finally {
      loading.value = false
    }
  }

  return {
    images,
    loading,
    error,
    load,
    readOnly,
    version,
    previewUrl,
    hosts,
    hostOptions,
    hostLabels,
    enabled,
    external,
    attempts,
    defaultId,
    hostError,
    hostLoading,
    loadHosts
  }
}
