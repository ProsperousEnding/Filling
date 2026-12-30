<template>
  <dialog
    ref="dialog"
    class="admin-modal media-modal"
    :aria-label="title"
    :data-busy="busy"
    @cancel.prevent="requestClose"
    @close="handleNativeClose"
  >
    <header>
      <div>
        <h2>{{ title }}</h2>
        <p>{{ subtitle }}</p>
      </div>
      <button
        class="admin-icon-command"
        type="button"
        aria-label="关闭"
        :disabled="busy"
        @click="requestClose"
      >
        <X />
      </button>
    </header>
    <div class="media-body" :inert="busy">
      <template v-if="uploading && !review">
        <label v-if="external && !testing" class="media-field"
          >上传到
          <select class="admin-control" v-model="hostId">
            <option v-for="item in enabled" :key="item.id" :value="item.id">
              {{ hostLabels.get(item.id) }}
            </option>
          </select>
        </label>
        <label class="media-drop" @dragover.prevent @drop.prevent="add($event.dataTransfer.files)">
          <UploadCloud />
          <strong>选择图片或拖到这里</strong>
          <span>JPG、PNG、WebP、GIF、AVIF · 单张 ≤ 5 MiB{{ single ? '' : ' · 每批 ≤ 20 张 / 10 MiB' }}</span>
          <input
            type="file"
            class="sr-only"
            aria-label="选择上传文件"
            accept=".jpg,.jpeg,.png,.gif,.webp,.avif"
            :multiple="!single"
            @change="chooseFiles"
          />
        </label>
        <AdminImageFields v-model="details" />
        <label v-if="!external && !single && savedLibraries.length" class="media-field">
          同时加入封面库
          <select v-model="details.poolKey" class="admin-control">
            <option value="">不加入封面库</option>
            <option v-for="item in savedLibraries" :key="item.key" :value="item.key">{{ item.label }}</option>
          </select>
        </label>
      </template>

      <p v-if="uploading" class="media-note">
        保留原图和 EXIF，可能包含 GPS 位置。请确认授权和隐私信息。{{
          large ? '本批含超过 2 MiB 的大图，可能影响加载速度。' : ''
        }}
      </p>
      <template v-if="pool">
        <p v-if="review" class="media-note">
          {{ selectedPool?.label }} · {{ origin || '全部域名' }} · {{ hostLabel || '不关联图床' }}
        </p>
        <template v-else>
          <p v-if="savedCoverPools.length === 1 && selectedPool" class="media-field">
            <strong>封面来源 · {{ selectedPool.label }} · {{ selectedPool.links.size }} 条外链</strong>
            <small v-if="origins.size === 1">{{ origins.keys().next().value }}</small>
          </p>
          <label v-else class="media-field">
            封面来源
            <select class="admin-control" v-model="poolKey" :disabled="busy" @change="resetAssignment">
              <option disabled value="">请选择一个来源</option>
              <option v-for="item in savedCoverPools" :key="item.key" :value="item.key">
                {{ item.label }} · {{ item.links.size }} 条外链
              </option>
            </select>
          </label>
          <label v-if="origins.size > 1" class="media-field">
            图片域名
            <select class="admin-control" v-model="origin" :disabled="busy" @change="hostId = ''">
              <option value="">全部域名</option>
              <option v-for="[url, count] in origins" :key="url" :value="url">
                {{ url }} · {{ count }} 条
              </option>
            </select>
          </label>
          <label v-if="hosts.length" class="media-field">
            关联图床（可选）
            <select class="admin-control" v-model="hostId" :disabled="busy || !selectedPool">
              <option value="">不关联图床</option>
              <option v-for="item in hosts" :key="item.id" :value="item.id">
                {{ hostLabels.get(item.id) }}
              </option>
            </select>
            <small>只用于图片库筛选。已有记录会保留原来的关联。</small>
          </label>
          <p v-else class="media-note">这些链接将保存在图片库中，不关联任何上传图床。</p>
        </template>
      </template>

      <template v-if="review">
        <strong>{{ impact }}</strong>
        <p v-if="review.pools?.length" class="media-note">
          {{ removing ? '将同步移出封面库' : '将加入封面库「' + uploadLibrary + '」' }}（{{
            review.pools.length
          }}
          项），保留当前封面来源。
        </p>
        <p v-if="review.hosts?.length">新增图床模板 {{ review.hosts.join('、') }}，需重新填写凭据并测试。</p>
        <div v-if="references.length" class="media-references">
          <strong>{{ external ? '以下引用会保留' : '以下引用阻止删除，请先修改' }}</strong>
          <div v-for="item in references" :key="item.file + item.field + item.path">
            <button v-if="item.file.endsWith('.toml')" type="button" class="admin-link" @click="locate(item)">
              {{ item.file }} · {{ item.field }}
            </button>
            <a
              v-else-if="repository"
              class="admin-link"
              :href="githubContentUrl(repository, 'blob', item.file)"
              target="_blank"
              rel="noopener noreferrer"
              >{{ item.file }} · {{ item.field }}</a
            >
            <span v-else>{{ item.file }} · {{ item.field }}</span>
            <small>{{ item.path }}</small>
          </div>
        </div>
      </template>
      <ul v-if="rows.length" class="media-files">
        <li v-for="(row, i) in rows" :key="row.url">
          <img v-if="row.preview" :src="row.preview" alt="" referrerpolicy="no-referrer" loading="lazy" />
          <div>
            <strong>{{ row.name }}</strong><small>{{ row.note }}</small>
          </div>
          <button
            v-if="!review && uploading"
            type="button"
            class="admin-icon-command"
            aria-label="移出队列"
            @click="discard(i)"
          >
            <X />
          </button>
        </li>
      </ul>

      <p v-if="error" class="media-error" role="alert">{{ error }}</p>
    </div>
    <footer>
      <div v-if="busy" class="media-progress" role="status">
        {{ progress || '正在检查图片和引用…' }}
        <progress v-if="uploading" aria-label="传输进度" max="1" :value="fraction" />
      </div>
      <button type="button" class="admin-command" :disabled="busy" @click="requestClose">
        {{ finished ? '完成' : '取消' }}
      </button>
      <button v-if="finished && retryable" class="admin-command" type="button" @click="retry">
        仅重试失败项
      </button>
      <button
        v-if="review && (uploading || pool) && !finished"
        class="admin-command"
        type="button"
        :disabled="busy"
        @click="editBatch"
      >
        返回修改
      </button>
      <button
        v-if="!finished"
        type="button"
        class="admin-command"
        :class="removing ? 'media-danger' : 'admin-command-primary'"
        :disabled="busy || disabled"
        @click="run"
      >
        <LoaderCircle v-if="busy" class="admin-spin" />{{ review ? confirmTitle : '预览操作' }}
      </button>
    </footer>
  </dialog>
</template>

<script setup>
import { computed, inject, onBeforeUnmount, ref, shallowRef } from 'vue'
import { LoaderCircle, UploadCloud, X } from '@lucide/vue'
import AdminImageFields from './AdminImageFields.vue'
import { localAdmin } from '../adminApi.js'
import { githubContentUrl, resolveSection } from '../adminSections.js'
import { useEditorDialog } from '../useEditorDialog.js'
import { postMedia, recordCommand } from '../useAdminImages.js'

const emit = defineEmits(['notify', 'changed'])
const { load, version, previewUrl, hosts, hostLabels, enabled, defaultId, loadHosts } = inject('adminImages')
const { checkMediaDrafts, afterMediaSave, selectSection, repository, savedCoverPools, savedLibraries } =
  inject('mediaWorkspace')
const dialog = ref()
const files = ref([])
const targets = ref([])
const mode = ref('')
const external = ref(false)
const single = ref(false)
const hostId = ref('')
const hostLabel = computed(() => hostLabels.value.get(hostId.value))
const host = computed(() => hosts.value.find(item => item.id === hostId.value))
const details = ref({})
const uploadLibrary = computed(
  () => savedLibraries.value.find(item => item.key === details.value.poolKey)?.label
)
const review = ref(null)
const busy = ref(false)
const error = ref('')
const progress = ref('')
const fraction = ref(0)
const finished = ref(false)
const testing = computed(() => mode.value === 'test')
const uploading = computed(() => testing.value || mode.value === 'upload')
const removing = computed(() => mode.value === 'remove')
const pool = computed(() => mode.value === 'pool')
const poolKey = ref('')
const origin = ref('')
const selectedPool = computed(() => savedCoverPools.value.find(item => item.key === poolKey.value))
const origins = computed(() => {
  const counts = new Map()
  for (const url of selectedPool.value?.links.values() || []) counts.set(url, (counts.get(url) || 0) + 1)
  return counts
})
const retryable = computed(() => files.value.some(row => row.status === 'failed'))
const large = computed(() => files.value.some(row => row.file.size > 2 * 1024 * 1024))
const title = computed(
  () =>
    ({
      upload: '上传图片',
      test: '测试上传',
      remove: external.value ? '移除图片记录' : '删除仓库图片',
      pool: '收录封面链接',
      import: '导入图床备份'
    })[mode.value]
)
const subtitle = computed(() => {
  if (!external.value)
    return localAdmin ? '仅写入本地项目，保留其他配置草稿。' : '本批将生成一次 GitHub 提交并触发部署。'
  if (pool.value) return '只收录已保存的封面外链，自动去重。不会上传文件或修改封面。'
  if (removing.value) return '只移除后台记录，远端原图及现有链接都会保留。'
  if (testing.value) return '将向“' + hostLabel.value + '”实际上传一张图片并收录。'
  if (uploading.value) return '上传原图并逐张收录到图片库。'
  return '仅导入新记录，保留当前封面库和重复项的原有信息。'
})
const references = computed(() => review.value?.blocked || review.value?.affected || [])
const impact = computed(() => {
  const count = rows.value.length
  if (removing.value)
    return external.value ? '将移除 ' + count + ' 条记录' : '将永久删除 ' + count + ' 张仓库图片'
  if (pool.value && !count) return '所选链接都已收录。'
  if (!uploading.value) return '去重后将新增 ' + count + ' 条图片记录'
  return '将上传 ' + count + ' 张原图到 ' + (external.value ? hostLabel.value : 'public/images/uploads/')
})
const confirmTitle = computed(() => {
  if (removing.value) return external.value ? '确认移除' : '确认删除'
  if (uploading.value) return '确认上传'
  return pool.value ? '确认收录' : '确认导入'
})
const disabled = computed(() => {
  if (uploading.value && (!files.value.length || !details.value.source?.trim())) return true
  if (review.value && ((!rows.value.length && !review.value.hosts?.length) || review.value.blocked?.length))
    return true
  if (pool.value) return !selectedPool.value || Boolean(hostId.value && !host.value)
  return uploading.value && external.value && !host.value
})
const rows = computed(() => {
  if (uploading.value)
    return files.value.map(row => ({
      url: row.preview,
      preview: row.preview,
      name: row.file.name,
      note:
        (row.file.size / 1024).toFixed(1) +
        ' KiB · ' +
        (row.file.type || '图片') +
        (row.message ? ' · ' + row.message : '')
    }))
  if (removing.value)
    return targets.value.map(item => ({
      url: item.path,
      preview: item.preview,
      name: item.label,
      note: external.value
        ? item.path
        : review.value?.pools?.some(entry => entry.path === decodeURIComponent('/' + item.path))
          ? '同时移出封面库'
          : item.source
    }))
  return (review.value?.paths || []).map(url => ({ url, name: url }))
})
const backup = shallowRef(null)
let payload

const { begin, finish, requestClose, handleNativeClose } = useEditorDialog(dialog, {
  title,
  busy,
  reset: clear,
  // Object URLs identify files, including different uploads with the same name.
  // An imported backup is immutable and is selected only when opening the dialog.
  snapshot: () => [
    files.value.map(row => row.preview),
    details.value,
    hostId.value,
    poolKey.value,
    origin.value,
    Boolean(backup.value)
  ]
})

function clear() {
  for (const row of files.value) URL.revokeObjectURL(row.preview)
  files.value = []
  targets.value = []
  backup.value = null
  payload = null
  error.value = ''
  review.value = null
  progress.value = ''
  finished.value = false
}
onBeforeUnmount(clear)

function resetAssignment() {
  origin.value = ''
  hostId.value = ''
  error.value = ''
}

function open(action, options = {}) {
  clear()
  mode.value = action
  single.value = testing.value || Boolean(options.single)
  external.value = Boolean(options.external)
  targets.value = (options.targets || []).map(item => ({
    ...item,
    preview: previewUrl(item.thumbnail || item.path)
  }))
  resetAssignment()
  poolKey.value = pool.value && savedCoverPools.value.length === 1 ? savedCoverPools.value[0].key : ''
  if (uploading.value && external.value)
    hostId.value = options.hostId || defaultId.value || enabled.value[0]?.id || ''
  details.value = {
    source: '个人上传',
    sourceUrl: '',
    licenseStatus: 'unverified',
    licenseNote: '',
    poolKey: ''
  }
  // Drops and imported backups are user input even when they open the dialog.
  begin()
  backup.value = options.backup
  if (options.files) add(options.files)
  if (removing.value || backup.value) run()
}

function discard(index) {
  URL.revokeObjectURL(files.value[index].preview)
  files.value.splice(index, 1)
}

function chooseFiles(event) {
  add(event.target.files)
  event.target.value = ''
}

function editBatch() {
  review.value = null
  error.value = ''
}

function add(list) {
  if (busy.value || review.value) return
  const queue = [...files.value.map(row => row.file), ...list]
  if (
    queue.length > (single.value ? 1 : 20) ||
    queue.some(item => item.size > 5242880 || !/\.(?:png|webp|gif|jpe?g|avif)$/iu.test(item.name)) ||
    queue.reduce((total, file) => total + file.size, 0) > 10485760
  ) {
    error.value = '请选择符合格式、数量和大小限制的图片。'
    return
  }
  error.value = ''
  for (const file of list) files.value.push({ file, preview: URL.createObjectURL(file) })
}

function locate(item) {
  finish()
  selectSection(resolveSection(item.file.split('/').pop().split('.')[0], item.field))
}

function retry() {
  for (let i = files.value.length - 1; i >= 0; i--) {
    if (files.value[i].status !== 'failed') discard(i)
  }
  for (const row of files.value) row.message = ''
  review.value = null
  error.value = ''
  finished.value = false
}

async function sendExternal() {
  let count = 0
  for (const [index, row] of files.value.entries()) {
    progress.value = '正在上传 ' + (index + 1) + ' / ' + files.value.length
    try {
      const response = await postMedia('/api/image-hosts/upload', payload, [row.file], value => {
        fraction.value = (index + value) / files.value.length
      })
      if (response.recoveryUrl) {
        row.status = 'unknown'
        row.message = '远端已上传，本地记录未确认。请保存链接 ' + response.recoveryUrl
        continue
      }
      count++
      row.path = response.record?.path
      row.status = 'success'
      row.message = '已收录'
    } catch (problem) {
      row.status = problem.code === 'upload-failed' || problem.status < 500 ? 'failed' : 'unknown'
      row.message = problem.message
    }
  }
  await loadHosts(true)
  finished.value = true
  if (count !== files.value.length) {
    error.value = '成功 ' + count + ' 张。结果未确认的图片请先核对远端。'
    return false
  }
  return true
}

async function run() {
  if (busy.value) return
  busy.value = true
  fraction.value = 0
  error.value = ''
  const originals = files.value.map(row => row.file)
  const updateProgress = originals.length
    ? value => {
        fraction.value = value
      }
    : undefined
  try {
    if (!review.value) {
      for (const row of files.value) {
        const image = new Image()
        image.src = row.preview
        try {
          await image.decode()
        } catch {
          throw new Error('浏览器无法解码图片，请检查 ' + row.file.name)
        }
      }
      const paths = targets.value.map(item => item.path)
      if (!external.value) {
        payload = {
          ...details.value,
          addToPool: Boolean(details.value.poolKey),
          version: version.value,
          paths,
          action: removing.value ? 'delete' : 'upload'
        }
        const data = await postMedia('/api/images/preview', payload, originals, updateProgress)
        if (
          payload.addToPool &&
          (data.pools.length !== originals.length ||
            data.pools.some(
              entry =>
                !['source_urls.', 'style_urls.'].some(prefix => entry.field === prefix + payload.poolKey)
            ))
        ) {
          throw new Error('管理服务返回的封面库与选择不一致，请更新服务后重试。')
        }
        review.value = { ...data, removing: removing.value }
        checkMediaDrafts(review.value)
      } else if (uploading.value) {
        payload = {
          ...details.value,
          hostId: hostId.value,
          revision: host.value.revision,
          test: testing.value
        }
        review.value = {}
      } else {
        payload = pool.value
          ? { action: 'pool', poolKey: poolKey.value, origin: origin.value, hostId: hostId.value }
          : { action: mode.value, paths, backup: backup.value }
        review.value = await recordCommand(payload)
      }
      return
    }
    progress.value = '正在保存…'
    if (!external.value) {
      checkMediaDrafts(review.value)
      const result = await postMedia(
        '/api/images/apply',
        { ...payload, token: review.value.token },
        originals,
        updateProgress
      )
      await Promise.all([load(true), afterMediaSave(result)])
    } else if (uploading.value) {
      if (!(await sendExternal())) return
    } else {
      await recordCommand({ ...payload, token: review.value.token })
      await loadHosts(true)
    }
    const added = uploading.value ? review.value.firstAdded || files.value[0]?.path : ''
    emit('changed', added)
    emit(
      'notify',
      'success',
      testing.value
        ? '测试成功，现在可以启用图床。'
        : external.value
          ? '已更新图床记录。'
          : localAdmin
            ? '已保存到本地项目。'
            : '图片已提交，等待部署。'
    )
    finish()
  } catch (problem) {
    error.value = problem.message
    if (problem.status === 409 || !problem.status || problem.status >= 500) {
      review.value = null
      if (!external.value) await load(true)
      else await loadHosts(true)
    }
  } finally {
    busy.value = false
    progress.value = ''
  }
}
defineExpose({ open })
</script>
