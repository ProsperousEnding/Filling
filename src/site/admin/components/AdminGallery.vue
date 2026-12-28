<template>
  <section class="gallery" aria-label="站点图片" :aria-busy="loading" @dragover.prevent @drop.prevent="drop">
    <div class="media-tools">
      <div class="media-tabs">
        <button type="button" :aria-pressed="!outside" @click="switchLibrary(false)">仓库图片</button>
        <button type="button" :aria-pressed="outside" @click="switchLibrary(true)">外部图床</button>
      </div>
      <div class="gallery-tools">
        <AdminMediaButton label="封面库" @click="emit('open', 'cover')"><Layers /></AdminMediaButton>
        <AdminMediaButton v-if="outside" label="管理图床" @click="emit('open', 'imageHosts')">
          <CloudCog />
        </AdminMediaButton>
        <AdminMediaButton
          v-if="outside && savedCoverPools.length && !hostError && !loading"
          label="收录封面链接"
          @click="batch.open('pool', { external: true })"
        >
          <Import />
        </AdminMediaButton>
        <AdminMediaButton
          v-if="outside && writable"
          label="添加链接"
          :primary="!canUpload"
          align="end"
          @click="edit(null)"
        >
          <Link2 />
        </AdminMediaButton>
        <AdminMediaButton v-if="canUpload" label="上传图片" primary align="end" @click="startUpload()">
          <Upload />
        </AdminMediaButton>
      </div>
    </div>
    <p v-if="!outside && readOnly" class="media-note">{{ readOnly }}</p>
    <p v-if="outside && !enabled.length && !hostError && !loading" class="media-note">
      可直接添加链接，启用图床后可上传文件。
    </p>
    <p v-if="!outside && (pendingDeploymentHeadOid || completedSubmission)" class="media-note">
      {{
        pendingDeploymentHeadOid
          ? '图片和配置以仓库为准，预览将在部署后更新。' + deploymentLabel
          : '本次提交' + deploymentStatus(completedSubmission)
      }}
      <button class="admin-link" type="button" @click="emit('open', 'history')">查看发布记录</button>
    </p>
    <div class="gallery-filters">
      <label class="gallery-search">
        <Search aria-hidden="true" />
        <input
          v-model="query"
          type="search"
          class="admin-control"
          aria-label="搜索图片"
          placeholder="搜索文件名、来源或图片标识"
          autocomplete="off"
        />
      </label>
      <label class="gallery-filter">
        <select v-if="outside" v-model="host" class="admin-control" aria-label="筛选图床">
          <option value="">全部图床</option>
          <option v-for="[id, name] in hostOptions" :key="id" :value="id">{{ name }}</option>
        </select>
        <select v-else v-model="source" class="admin-control" aria-label="筛选来源">
          <option value="">全部来源</option>
          <option v-for="name in sources" :key="name" :value="name">{{ name }}</option>
        </select>
        <ChevronDown aria-hidden="true" />
      </label>
      <label class="gallery-filter">
        <select v-model="license" class="admin-control" aria-label="筛选授权状态">
          <option value="">全部授权状态</option>
          <option v-for="status in licenses" :key="status" :value="status">{{ licenseLabel(status) }}</option>
        </select>
        <ChevronDown aria-hidden="true" />
      </label>
    </div>

    <div v-if="!error" class="gallery-summary">
      <span role="status">
        {{
          loading
            ? '正在加载图片…'
            : filtered
              ? '找到 ' + results.length + ' 张图片'
              : '共 ' + results.length + ' 张图片'
        }}
      </span>
      <div class="gallery-tools">
        <AdminMediaButton v-if="filtered" label="清除筛选" @click="clearFilters"
          ><FilterX
        /></AdminMediaButton>
        <AdminMediaButton
          v-if="writable && (results.length || managing)"
          :label="managing ? '退出管理' : '批量管理'"
          :aria-pressed="managing"
          @click="toggleManage"
        >
          <ListChecks />
        </AdminMediaButton>
        <AdminMediaButton label="刷新图片库" align="end" :disabled="loading" @click="load(true)">
          <RefreshCw :class="{ 'admin-spin': loading }" />
        </AdminMediaButton>
      </div>
    </div>

    <div v-if="managing" class="media-selection admin-card">
      <label class="media-check"><input type="checkbox" :checked="all" @change="togglePage" />全选本页</label>
      <span>已选 {{ checked.length }} 张</span>
      <AdminMediaButton label="清空" :disabled="!checked.length" @click="checked = []"
        ><X
      /></AdminMediaButton>
      <AdminMediaButton
        :label="outside ? '移除记录' : '删除所选'"
        align="end"
        danger
        :disabled="!checked.length || checked.length > 100"
        @click="remove(checked)"
      >
        <CircleMinus v-if="outside" /><Trash2 v-else />
      </AdminMediaButton>
      <small v-if="checked.length > 100">每批最多 100 张</small>
    </div>
    <div v-if="error" class="gallery-empty admin-card" role="alert">
      <p>{{ outside ? hostError : '图片库暂时无法加载。' }}</p>
      <button type="button" class="admin-command" @click="load(true)">重试</button>
    </div>
    <div v-else-if="!loading && !results.length" class="gallery-empty admin-card">
      <ImageOff aria-hidden="true" />
      <p>{{ filtered ? '没有符合条件的图片，试试其他关键词或筛选条件。' : '图片库还没有图片。' }}</p>
    </div>
    <div v-else class="gallery-grid">
      <article
        v-for="image in visible"
        :key="image.path"
        :data-path="image.path"
        :aria-label="image.label"
        class="admin-card gallery-card"
        :class="{ 'gallery-checked': checked.includes(image.path) }"
      >
        <label v-if="managing" class="gallery-check"
          ><input type="checkbox" v-model="checked" :value="image.path" :aria-label="'选择 ' + image.label"
        /></label>
        <button
          type="button"
          class="gallery-thumb"
          :aria-label="(managing ? '勾选 ' : '预览 ') + image.label"
          :aria-pressed="managing ? checked.includes(image.path) : undefined"
          :aria-haspopup="managing ? undefined : 'dialog'"
          @click="managing ? toggle(image.path) : preview(image, $event)"
        >
          <img
            :src="media.previewUrl(image.thumbnail || image.path)"
            referrerpolicy="no-referrer"
            alt=""
            loading="lazy"
            decoding="async"
          />
          <Maximize2 v-if="!managing" aria-hidden="true" />
        </button>
        <div class="gallery-caption">
          <strong :title="image.label">{{ image.label.split('/').pop() }}</strong>
          <div class="gallery-meta">
            <span>{{ outside ? hostOptions.get(hostFilterId(image)) : image.source }}</span>
            <span :title="image.licenseNote">{{ licenseLabel(image.licenseStatus) }}</span>
          </div>
        </div>
        <AdminImageActions
          v-if="!managing"
          class="gallery-actions"
          :writable="writable"
          :outside="outside"
          @edit="edit(image)"
          @remove="remove([image.path])"
          @copy="copy(image, $event)"
        />
      </article>
    </div>

    <nav v-if="!error && pages > 1" class="gallery-pager" aria-label="图片分页">
      <button
        type="button"
        class="admin-icon-command"
        :disabled="currentPage === 1"
        aria-label="上一页"
        @click="changePage(currentPage - 1)"
      >
        <ChevronLeft aria-hidden="true" />
      </button>
      <span aria-live="polite">第 {{ currentPage }} / {{ pages }} 页</span>
      <button
        type="button"
        class="admin-icon-command"
        :disabled="currentPage === pages"
        aria-label="下一页"
        @click="changePage(currentPage + 1)"
      >
        <ChevronRight aria-hidden="true" />
      </button>
    </nav>

    <dialog
      ref="dialog"
      class="admin-modal gallery-preview"
      aria-labelledby="gallery-preview-title"
      @close="closePreview"
      @click.self="dialog.close()"
    >
      <template v-if="selected">
        <header>
          <h2 id="gallery-preview-title">{{ selected.label }}</h2>
          <button type="button" class="admin-icon-command" aria-label="关闭预览" @click="dialog.close()">
            <X aria-hidden="true" />
          </button>
        </header>
        <div class="gallery-original">
          <img :src="media.previewUrl(selected.path)" referrerpolicy="no-referrer" :alt="selected.label" />
          <div class="gallery-details">
            <a
              v-if="selected.sourceUrl"
              class="admin-link"
              :href="selected.sourceUrl"
              target="_blank"
              rel="noopener noreferrer"
              >{{ selected.source }} <ArrowUpRight aria-hidden="true"
            /></a>
            <span v-else>{{ selected.source }}</span>
            <span v-if="selected.sourceId">图片标识 {{ selected.sourceId }}</span>
            <span
              >{{ licenseLabel(selected.licenseStatus)
              }}{{ selected.licenseNote ? ' · ' + selected.licenseNote : '' }}</span
            >
          </div>
        </div>
        <footer>
          <span role="status">{{ feedback }}</span>
          <AdminImageActions
            preview
            :writable="writable"
            :outside="outside"
            @edit="edit(selected)"
            @remove="remove([selected.path])"
            @copy="copy(selected, $event)"
          />
        </footer>
      </template>
    </dialog>
    <AdminImageEditor ref="editor" @notify="(...args) => emit('notify', ...args)" @changed="afterChange" />
    <AdminMediaBatch ref="batch" @notify="(...args) => emit('notify', ...args)" @changed="afterChange" />
  </section>
</template>

<script setup>
import { computed, inject, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleMinus,
  CloudCog,
  FilterX,
  ImageOff,
  Import,
  Layers,
  Link2,
  ListChecks,
  Maximize2,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X
} from '@lucide/vue'

import AdminImageActions from './AdminImageActions.vue'
import AdminImageEditor from './AdminImageEditor.vue'
import AdminMediaBatch from './AdminMediaBatch.vue'
import AdminMediaButton from './AdminMediaButton.vue'
import { assetUrl, licenseLabels } from '../mediaPaths.js'
import { deploymentStatus } from '../adminSections.js'
import { hostFilterId } from '../useAdminImages.js'

const emit = defineEmits(['notify', 'open'])
const route = useRoute()
const router = useRouter()
const pageSize = 24
const media = inject('adminImages')
const { images, external, hostOptions, enabled, hostError, readOnly } = media
const { savedCoverPools, pendingDeploymentHeadOid, completedSubmission, deploymentLabel } =
  inject('mediaWorkspace')
const param = key => (typeof route.query[key] === 'string' ? route.query[key] : '')
const outside = ref(param('library') === 'external')
const host = ref(param('host'))
const loading = computed(() => (outside.value ? media.hostLoading.value : media.loading.value))
const error = computed(() => (outside.value ? Boolean(hostError.value) : media.error.value))
const writable = computed(
  () => !loading.value && !error.value && (outside.value || Boolean(media.version.value))
)
const canUpload = computed(() => writable.value && (!outside.value || enabled.value.length))
const editor = ref()
const batch = ref()
const managing = ref(false)
const checked = ref([])
const all = computed(
  () => visible.value.length && visible.value.every(item => checked.value.includes(item.path))
)
const query = ref(param('q'))
const source = ref(param('source'))
const license = ref(param('license'))
const page = ref(Math.max(1, Number.parseInt(param('page'), 10) || 1))
const dialog = ref(null)
const selected = ref(null)
const feedback = ref('')
let previewTrigger

const gallery = computed(() =>
  outside.value ? external.value : images.value.filter(image => image.path.startsWith('images/'))
)
const options = key =>
  [...new Set(gallery.value.map(item => item[key]).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'zh-CN')
  )
const sources = computed(() => options('source'))
const licenses = computed(() => options('licenseStatus'))
const licenseLabel = status => licenseLabels[status] || status || '未登记'
const filtered = computed(() => Boolean(query.value.trim() || host.value || source.value || license.value))
const results = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  return gallery.value.filter(
    item =>
      (!host.value || host.value === hostFilterId(item)) &&
      (!source.value || item.source === source.value) &&
      (!license.value || item.licenseStatus === license.value) &&
      (!keyword || item.search.includes(keyword) || licenseLabel(item.licenseStatus).includes(keyword))
  )
})
const pages = computed(() => Math.max(1, Math.ceil(results.value.length / pageSize)))
const currentPage = computed(() => Math.min(page.value, pages.value))
const visible = computed(() =>
  results.value.slice((currentPage.value - 1) * pageSize, currentPage.value * pageSize)
)

watch([query, source, host, outside, license], () => {
  page.value = 1
})

// Filtering should survive a reload without putting each keystroke into Back history.
watch([query, source, host, outside, license, page], () => {
  router.replace({
    path: route.path,
    query: {
      section: 'gallery',
      library: outside.value ? 'external' : undefined,
      host: host.value || undefined,
      q: query.value || undefined,
      source: source.value || undefined,
      license: license.value || undefined,
      page: page.value > 1 ? String(page.value) : undefined
    }
  })
})

async function load(refresh = false) {
  if (outside.value) await media.loadHosts(refresh)
  else await media.load(refresh)
  const valid = new Set(gallery.value.map(item => item.path))
  checked.value = checked.value.filter(path => valid.has(path))
}

function switchLibrary(next) {
  if (next === outside.value) return
  resetSelection()
  clearFilters()
  outside.value = next
  load()
}

function resetSelection() {
  if (outside.value && host.value && !hostOptions.value.has(host.value)) host.value = ''
  managing.value = false
  checked.value = []
}

function toggleManage() {
  managing.value = !managing.value
  checked.value = []
}

function toggle(path) {
  if (checked.value.includes(path)) checked.value = checked.value.filter(item => item !== path)
  else checked.value.push(path)
}

function togglePage() {
  const remove = all.value
  for (const { path } of visible.value) if (remove === checked.value.includes(path)) toggle(path)
}

function edit(image) {
  if (dialog.value.open) dialog.value.close()
  editor.value.open(image, outside.value)
}

async function afterChange(path) {
  resetSelection()
  if (!path) return
  const findImage = image => image.path === path
  if (!gallery.value.some(findImage)) return
  if (!results.value.some(findImage)) clearFilters()
  await nextTick()
  page.value = Math.floor(results.value.findIndex(findImage) / pageSize) + 1
  await nextTick()
  const card = Array.from(document.querySelectorAll('.gallery-card')).find(item => item.dataset.path === path)
  card?.scrollIntoView({ block: 'nearest' })
}

function remove(paths) {
  const targets = gallery.value.filter(item => paths.includes(item.path))
  if (dialog.value.open) dialog.value.close()
  batch.value.open('remove', { external: outside.value, targets })
}

function startUpload(files) {
  const hostId = enabled.value.some(item => item.id === host.value) ? host.value : undefined
  batch.value.open('upload', { external: outside.value, files, hostId })
}

function drop(event) {
  if (canUpload.value && event.dataTransfer.files.length && !document.querySelector('dialog[open]'))
    startUpload(event.dataTransfer.files)
}

function clearFilters() {
  host.value = ''
  query.value = ''
  source.value = ''
  license.value = ''
}

function changePage(next) {
  page.value = next
  window.scrollTo({ top: 0, behavior: 'instant' })
}

async function preview(image, event) {
  previewTrigger = event.currentTarget
  selected.value = image
  feedback.value = ''
  await nextTick()
  dialog.value?.showModal()
}

function closePreview() {
  selected.value = null
  previewTrigger?.focus({ preventScroll: true })
}

async function copy(image, markdown = false) {
  const url = new URL(assetUrl(image.path), window.location.href).href
  const value = markdown ? '![](' + url.replaceAll('(', '%28').replaceAll(')', '%29') + ')' : url
  try {
    await navigator.clipboard.writeText(value)
    const message = markdown ? '已复制 Markdown' : '已复制直链'
    if (dialog.value?.open) feedback.value = message
    else emit('notify', 'success', message)
  } catch {
    window.prompt('请复制下方内容', value)
  }
}

onMounted(() => load())
</script>

<style scoped>
.gallery-filters {
  display: grid;
  grid-template-columns: minmax(0, 1fr) repeat(2, minmax(140px, 21%));
  gap: 12px;
}
.gallery-filters label {
  position: relative;
  min-width: 0;
}
.gallery-filters svg {
  position: absolute;
  top: 50%;
  pointer-events: none;
  transform: translateY(-50%);
  color: var(--admin-text-muted);
}
.gallery-filters .admin-control {
  height: 44px;
  border-radius: 9px;
}
.gallery-search svg {
  left: 12px;
}
.gallery-filter svg {
  right: 10px;
}
.gallery-filters .gallery-filter select {
  appearance: none;
  padding-right: 32px;
  text-overflow: ellipsis;
}
.gallery-search input {
  padding-left: 38px;
}
.gallery-summary,
.gallery-pager,
.gallery-empty {
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--admin-text-muted);
  font-size: 13px;
}
.gallery-summary {
  margin: 6px 0;
  justify-content: space-between;
}
.gallery-tools {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-left: auto;
}
.gallery-pager {
  justify-content: center;
  margin-top: 24px;
}
.gallery-empty {
  flex-direction: column;
  margin-top: 16px;
  padding: 48px 16px;
  text-align: center;
}
.gallery-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(224px, 1fr));
  gap: 16px;
}
.gallery-checked {
  outline: 2px solid var(--admin-accent);
}
.gallery-check {
  position: absolute;
  z-index: 1;
  top: 8px;
  left: 8px;
  display: grid;
  padding: 6px;
  border-radius: 8px;
  background: var(--admin-surface);
}
.gallery-check input {
  width: 18px;
  height: 18px;
}
.gallery-card {
  position: relative;
  container-type: inline-size;
  overflow: hidden;
}
.gallery-thumb {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  background: var(--admin-surface-muted);
}
.gallery-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.gallery-thumb svg {
  position: absolute;
  right: 10px;
  bottom: 10px;
  box-sizing: content-box;
  padding: 6px;
  border-radius: 8px;
  color: var(--admin-text);
  background: var(--admin-surface);
  opacity: 0;
}
.gallery-thumb:hover svg,
.gallery-thumb:focus-visible svg {
  opacity: 1;
}
.gallery-card button:focus-visible {
  outline-offset: -3px;
}
.gallery-caption {
  padding: 12px 14px;
}
.gallery-caption strong,
.gallery-meta span {
  display: block;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.gallery-meta {
  display: flex;
  justify-content: space-between;
  gap: 6px;
  margin-top: 4px;
  color: var(--admin-text-muted);
  font-size: 12px;
}
.gallery-actions {
  border-top: 1px solid var(--admin-border);
  padding: 3px;
}
.gallery-preview footer .image-actions {
  grid-auto-columns: 46px;
}
.gallery-preview {
  width: min(940px, 100%);
}
.gallery-preview h2 {
  overflow-wrap: anywhere;
  font-size: 16px;
}
.gallery-preview footer {
  flex-wrap: wrap;
  gap: 8px;
}
.gallery-preview footer span {
  margin-right: auto;
  color: var(--admin-success);
  font-size: 13px;
}
.gallery-original {
  overflow-y: auto;
  overscroll-behavior: contain;
}
.gallery-original img {
  display: block;
  margin: auto;
  max-width: 100%;
  max-height: 55dvh;
  object-fit: contain;
}
.gallery-details {
  display: grid;
  justify-items: start;
  gap: 6px;
  padding: 16px 22px;
  font-size: 13px;
  color: var(--admin-text-muted);
  overflow-wrap: anywhere;
}
@container (max-width: 210px) {
  .gallery-caption {
    padding: 9px;
  }
  .gallery-meta {
    display: grid;
  }
  .gallery-actions {
    padding: 1px 0;
  }
}
@media (max-width: 760px) {
  .gallery-filters {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 9px;
  }
  .gallery-search {
    grid-column: 1 / -1;
  }
  .gallery-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .gallery-preview footer .image-actions {
    margin: auto;
  }
  .gallery-preview footer span:empty {
    display: none;
  }
  .gallery-preview footer span:not(:empty) {
    width: 100%;
  }
}
/* Keep the four actions together on phones too narrow for two 184px cards. */
@media (max-width: 410px) {
  .gallery-grid:has(.gallery-actions button:nth-child(4)) {
    grid-template-columns: minmax(0, 1fr);
  }
  .gallery-card:has(.gallery-actions button:nth-child(4)) {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(184px, 2fr);
  }
  .gallery-card:has(.gallery-actions button:nth-child(4)) .gallery-thumb {
    grid-row: span 2;
    height: 100%;
    aspect-ratio: auto;
  }
}
</style>
