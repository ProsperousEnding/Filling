<template>
  <button
    ref="trigger"
    class="admin-command"
    type="button"
    :aria-label="label ? label + '，选择图片' : undefined"
    @click="open"
  >
    <Images aria-hidden="true" />
    {{ label || (multiple ? '从图库添加' : '选择图片') }}
  </button>
  <dialog
    ref="dialog"
    class="admin-modal media-dialog"
    aria-label="选择图片"
    @keydown.stop
    @keydown.esc.prevent="dialog.close()"
    @close="trigger?.focus({ preventScroll: true })"
  >
    <header>
      <div>
        <h2>{{ multiple ? '加入封面库' : '选择图片' }}</h2>
        <p role="status">{{ status }}</p>
      </div>
      <button type="button" class="admin-icon-command" aria-label="关闭图库" @click="dialog.close()">
        <X aria-hidden="true" />
      </button>
    </header>
    <div ref="body" class="picker-body">
      <div class="picker-tools">
        <div class="media-tabs picker-tabs">
          <button type="button" :aria-pressed="!outside" @click="switchLibrary(false)">仓库图片</button>
          <button type="button" :aria-pressed="outside" @click="switchLibrary(true)">外部图床</button>
        </div>
        <div class="media-search">
          <input
            v-model="query"
            class="admin-control"
            type="search"
            placeholder="搜索文件名、路径或来源"
            aria-label="搜索图片"
            :autofocus="focusSearch"
          />
          <select v-if="outside" v-model="host" class="admin-control" aria-label="筛选图床">
            <option value="">全部图床</option>
            <option v-for="[id, name] in hostOptions" :key="id" :value="id">{{ name }}</option>
          </select>
          <select v-else-if="!multiple" v-model="group" class="admin-control" aria-label="图片分类">
            <option value="">全部图片</option>
            <option value="icons/">站点图标</option>
            <option value="images/">图库图片</option>
          </select>
        </div>
      </div>
      <div ref="grid" class="media-grid">
        <div v-if="error" class="media-empty">
          <p>{{ outside ? media.hostError.value : '图片库暂时无法加载，仍可手动填写地址。' }}</p>
          <button type="button" class="admin-command" @click="load(true)">重试</button>
        </div>
        <div v-else-if="!loading && !results.length" class="media-empty">
          {{ query ? '没有找到图片，试试其他关键词。' : '这里还没有图片。' }}
        </div>
        <button
          v-for="image in visible"
          :key="image.path"
          class="media-tile"
          type="button"
          :title="image.label"
          :aria-label="image.label"
          :disabled="existing.has(image.path)"
          :aria-pressed="selected.includes(image.path) || existing.has(image.path)"
          @click="choose(image.path)"
        >
          <img
            :src="media.previewUrl(image.thumbnail || image.path)"
            referrerpolicy="no-referrer"
            alt=""
            loading="lazy"
            :class="{ icon: image.path.startsWith('icons/') }"
          />
          <span>{{ image.label.split('/').pop() }}</span>
          <small v-if="existing.has(image.path)">已在库中</small>
          <Check v-else-if="selected.includes(image.path)" aria-hidden="true" />
        </button>
      </div>
    </div>
    <footer>
      <div v-if="pages > 1" class="media-pager">
        <button
          type="button"
          class="admin-icon-command"
          aria-label="上一页"
          :disabled="page === 1"
          @click="page--"
        >
          <ChevronLeft aria-hidden="true" />
        </button>
        <span aria-live="polite">{{ page }} / {{ pages }}</span>
        <button
          type="button"
          class="admin-icon-command"
          aria-label="下一页"
          :disabled="page === pages"
          @click="page++"
        >
          <ChevronRight aria-hidden="true" />
        </button>
      </div>
      <button type="button" class="admin-command" @click="dialog.close()">取消</button>
      <button type="button" class="admin-command admin-command-primary" :disabled="!changed" @click="apply">
        {{ multiple ? `添加 (${selected.length})` : '使用图片' }}
      </button>
    </footer>
  </dialog>
</template>

<script setup>
import { computed, inject, ref, watch } from 'vue'
import { Check, ChevronLeft, ChevronRight, Images, X } from '@lucide/vue'
import { hostFilterId, useAdminImages } from '../useAdminImages.js'

const props = defineProps({
  value: { type: [String, Array], required: true },
  label: { type: String, default: '' }
})
const emit = defineEmits(['select'])
const pageSize = 24
const body = ref(null)
const focusSearch =
  typeof window !== 'undefined' && window.matchMedia('(min-width: 1025px) and (pointer: fine)').matches
const dialog = ref(null)
const trigger = ref(null)
const grid = ref(null)
const media = inject('adminImages', useAdminImages, true)
const outside = ref(false)
const host = ref('')
const { hostOptions } = media
const loading = computed(() => (outside.value ? media.hostLoading.value : media.loading.value))
const error = computed(() => (outside.value ? media.hostError.value : media.error.value))
function load(refresh = false) {
  return outside.value ? media.loadHosts(refresh) : media.load(refresh)
}
function switchLibrary(next) {
  if (next === outside.value) return
  if (!multiple.value) selected.value = []
  outside.value = next
  query.value = ''
  page.value = 1
  host.value = ''
  load()
}
const query = ref('')
const group = ref('')
const page = ref(1)
const selected = ref([])
const multiple = computed(() => Array.isArray(props.value))
const localPath = value =>
  String(value)
    .trim()
    .replace(/^\.?\//u, '')
const existing = computed(() => new Set(multiple.value ? props.value.map(localPath) : []))
const results = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  if (outside.value)
    return media.external.value.filter(
      image => (!host.value || host.value === hostFilterId(image)) && image.search.includes(keyword)
    )
  return media.images.value.filter(
    image => image.path.startsWith(group.value) && image.search.includes(keyword)
  )
})
const pages = computed(() => Math.ceil(results.value.length / pageSize))
const visible = computed(() => results.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const status = computed(() => {
  if (loading.value) return '正在加载图片…'
  if (error.value) return '图片库不可用'
  return `共 ${results.value.length} 张` + (multiple.value ? '，可多选' : '')
})
const changed = computed(
  () =>
    selected.value.length > 0 &&
    (multiple.value ||
      (selected.value[0] !== localPath(props.value) &&
        visible.value.some(image => image.path === selected.value[0])))
)

watch([query, host, group], () => {
  page.value = 1
})
watch([query, host, group, page], () => {
  grid.value.scrollTop = 0
  body.value.scrollTop = 0
})

function open() {
  query.value = ''
  host.value = ''
  outside.value = false
  group.value = multiple.value ? 'images/' : ''
  selected.value = multiple.value ? [] : [localPath(props.value)]
  page.value = 1
  dialog.value.showModal()
  grid.value.scrollTop = 0
  body.value.scrollTop = 0
  load()
}

function choose(path) {
  if (!multiple.value) selected.value = [path]
  else if (selected.value.includes(path)) selected.value = selected.value.filter(item => item !== path)
  else selected.value.push(path)
}

function apply() {
  if (!changed.value) return
  dialog.value.close()
  emit(
    'select',
    multiple.value
      ? [...props.value, ...selected.value.map(path => (path.startsWith('https://') ? path : '/' + path))]
      : selected.value[0]
  )
}
</script>

<style scoped>
.media-dialog {
  width: min(760px, 100%);
  height: min(720px, calc(100dvh - 40px));
}

.picker-body {
  min-height: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.picker-tools {
  flex: none;
}
.media-search,
.media-pager {
  display: flex;
  align-items: center;
  gap: 8px;
}

.media-search {
  padding: 14px 20px;
}

.picker-tabs {
  margin: 14px 20px 0;
  align-self: flex-start;
}
.media-search select {
  max-width: 42%;
  width: auto;
  flex: none;
}

.media-grid {
  flex: 1;
  display: grid;
  align-content: start;
  grid-template-columns: repeat(auto-fill, minmax(108px, 1fr));
  grid-auto-rows: max-content;
  overflow-y: auto;
  overscroll-behavior: contain;
  gap: 10px;
  padding: 4px 20px 16px;
}

.media-empty {
  grid-column: 1 / -1;
  padding-top: 40px;
  text-align: center;
  color: var(--admin-text-muted);
}

.media-tile {
  position: relative;
  min-width: 0;
  padding: 0;
  overflow: hidden;
  border: 2px solid var(--admin-border);
  border-radius: 10px;
  background: var(--admin-surface);
  color: var(--admin-text);
  cursor: pointer;
}

.media-tile img {
  display: block;
  width: 100%;
  aspect-ratio: 3 / 2;
  object-fit: cover;
  background: var(--admin-surface-muted);
}

.media-tile img.icon {
  object-fit: contain;
  padding: 12%;
}

.media-tile span {
  display: block;
  padding: 6px;
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.media-tile:disabled {
  opacity: 0.65;
  cursor: default;
}

.media-tile[aria-pressed='true']:enabled,
.media-tile:hover:enabled {
  border-color: var(--admin-accent);
  background: var(--admin-accent-soft);
}

.media-tile svg,
.media-tile small {
  position: absolute;
  top: 5px;
  right: 5px;
  border-radius: 10px;
  background: var(--admin-accent);
  color: var(--admin-surface);
  padding: 3px;
}

.media-tile svg {
  width: 21px;
  height: 21px;
}

.media-pager {
  margin-right: auto;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 540px) {
  .media-dialog > header,
  .media-dialog > footer,
  .media-search {
    padding: 10px 12px;
    gap: 6px;
  }
  .media-pager {
    gap: 2px;
    font-size: 12px;
  }
  .media-dialog > footer {
    flex-wrap: wrap;
    padding-bottom: max(10px, env(safe-area-inset-bottom));
  }
  .media-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
    padding-inline: 12px;
  }
}
@media (max-height: 480px) {
  .admin-shell .media-dialog[open] {
    height: var(--admin-height, 100dvh);
    max-height: var(--admin-height, 100dvh);
  }
  .media-dialog > header,
  .media-dialog > footer {
    padding: 4px 12px;
    gap: 6px;
  }
  .media-dialog > header > div,
  .picker-tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .media-dialog header p {
    margin: 0;
    font-size: 12px;
  }
  .picker-tools {
    padding: 6px 12px;
  }
  .picker-tabs,
  .media-search {
    margin: 0;
  }
  .media-search {
    flex: 1 1 248px;
    padding: 0;
  }
  .media-grid {
    flex: none;
    overflow: visible;
    padding: 4px 12px 10px;
    grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  }
}
</style>
