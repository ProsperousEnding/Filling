<template>
  <section
    :id="libraryId"
    :aria-describedby="libraryError ? libraryId + '-error' : undefined"
    tabindex="-1"
    class="admin-cover-picker"
    aria-labelledby="cover-library-title"
  >
    <header class="library-bar">
      <h2 id="cover-library-title">封面库</h2>
      <AdminMediaButton v-if="sources.length" label="新建封面库" primary align="end" @click="open()"
        ><Plus
      /></AdminMediaButton>
    </header>
    <p v-if="libraryError" :id="libraryId + '-error'" class="admin-field-error">{{ libraryError }}</p>
    <div v-if="sources.length" class="libraries">
      <article
        v-for="pool in sources"
        :key="pool.key"
        class="cover-source"
        :aria-label="pool.label"
        :class="{ active: pool.active }"
      >
        <button
          type="button"
          class="cover-select"
          :aria-pressed="pool.active"
          :aria-label="'使用封面库 ' + pool.label"
          :disabled="!pool.urls.length"
          @click="activate(pool)"
        >
          <span class="admin-cover-image">
            <img
              v-if="pool.url && failed[pool.key] !== pool.url"
              :src="pool.url"
              alt=""
              loading="lazy"
              referrerpolicy="no-referrer"
              @error="failed[pool.key] = pool.url"
            />
            <span v-else class="admin-cover-unavailable">暂无预览</span>
            <Check v-if="pool.active" aria-hidden="true" />
            <span class="cover-count">{{ pool.template ? '动态' : pool.urls.length + ' 张' }}</span>
          </span>
          <strong>{{ pool.label }}</strong>
          <small :title="pool.summary">{{ pool.summary }}</small>
        </button>
        <div class="library-bar">
          <AdminMediaButton label="编辑图片地址" align="start" @click="open(pool)"
            ><Pencil
          /></AdminMediaButton>
          <AdminMediaButton label="删除封面库" align="end" danger @click="open(pool, true)"
            ><Trash2
          /></AdminMediaButton>
        </div>
      </article>
    </div>
    <button v-else class="library-empty" type="button" @click="open()"><Plus />新建封面库</button>
  </section>
  <dialog ref="dialog" class="admin-modal media-modal" :aria-label="title" @cancel.prevent="requestClose" @close="handleNativeClose">
    <header>
      <div>
        <h2>{{ title }}</h2>
        <p v-if="removing">只移除封面配置，保留原图、图片库记录和文章单独指定的封面。</p>
      </div>
      <AdminMediaButton label="关闭" align="end" @click="requestClose"><X /></AdminMediaButton>
    </header>
    <div v-if="opened" class="media-body">
      <template v-if="removing">
        <p>
          确认从草稿中删除「{{ original.label }}」{{
            original.template ? '的动态模板' : '及其中的 ' + original.urls.length + ' 条地址'
          }}？
        </p>
        <label v-if="original.current" class="media-field">
          替代封面库
          <select v-model="replacement" class="admin-control">
            <option disabled value="">请选择替代方式</option>
            <option v-for="item in alternatives" :key="item.key" :value="item.key">{{ item.label }}</option>
            <option value=":none">取消默认封面库</option>
          </select>
          <small v-if="replacement === ':none' && model.fallback === 'seeded'"
            >未单独指定封面的文章将不再自动分配封面。</small
          >
        </label>
      </template>
      <template v-else>
        <label v-if="!original" class="media-field"
          >封面类型
          <select v-model="kind" class="admin-control" @change="changeKind">
            <option value="list">图片列表</option>
            <option value="custom">自定义动态地址</option>
            <optgroup label="从预设添加">
              <option v-for="style in presets" :key="style" :value="style">
                {{ coverSourceName(style) }}
              </option>
            </optgroup>
          </select>
        </label>
        <div class="media-pair">
          <label class="media-field"
            >封面库名称
            <input v-model="label" class="admin-control" placeholder="如 夏日旅行" maxlength="64" />
          </label>
          <label class="media-field"
            >配置标识
            <input
              v-model="keyInput"
              class="admin-control"
              :placeholder="suggested"
              maxlength="64"
              spellcheck="false"
            />
          </label>
        </div>
        <label v-if="template" class="media-field"
          >动态图片地址
          <input
            v-model="raw"
            class="admin-control"
            placeholder="https://example.com/{seed}.jpg"
            spellcheck="false"
          />
          <small>支持 {seed}、{hash}、{width}、{height} 和 {format} 占位符。</small>
        </label>
        <template v-else>
          <AdminCoverItems v-model="raw" />
          <details class="media-more" :open="!original?.urls.length">
            <summary>批量编辑链接</summary>
            <label v-if="prefixes.length > 1" class="media-field">
              要替换的前缀
              <select class="admin-control" v-model="from" @change="to = from">
                <option v-for="[prefix, count] in prefixes" :key="prefix" :value="prefix">
                  {{ prefix }} · {{ count }} 张
                </option>
              </select>
            </label>
            <label v-if="from" class="media-field">
              图片地址前缀
              <input v-model="to" class="admin-control" type="url" autocomplete="off" spellcheck="false" />
              <small>批量替换当前前缀，保留文件名、查询参数和片段。</small>
            </label>
            <label class="media-field">
              封面图片链接（每行一条）
              <textarea
                v-model="raw"
                class="admin-control pool-links"
                rows="4"
                wrap="off"
                spellcheck="false"
              />
            </label>
          </details>
        </template>
        <p v-if="validation" class="media-error" role="alert">{{ validation }}</p>
        <div v-else-if="!template && result.urls" role="status">
          共 {{ result.urls.length }} 张封面
          <template v-if="result.count">
            · 将替换 {{ result.count }} 条地址的前缀
            <small>替换示例 {{ result.sample }}</small>
          </template>
        </div>
      </template>
      <p v-if="error" class="media-error" role="alert">{{ error }}</p>
    </div>
    <footer>
      <button type="button" class="admin-command" @click="requestClose">取消</button>
      <button
        type="button"
        class="admin-command"
        :class="removing ? 'media-danger' : 'admin-command-primary'"
        :disabled="!changed"
        @click="save"
      >
        {{ removing ? '确认删除' : '写入封面草稿' }}
      </button>
    </footer>
  </dialog>
</template>

<script setup>
import { computed, inject, nextTick, ref, shallowRef } from 'vue'
import { Check, Pencil, Plus, Trash2, X } from '@lucide/vue'
import { useEditorDialog } from '../useEditorDialog.js'
import {
  createTemplateArticleCover,
  DEFAULT_SEEDED_COVER_URLS,
  SEEDED_COVER_STYLES
} from '@framework/utils/articleCover.js'
import { resolveSiteAssetUrl } from '@framework/utils/siteAsset.js'
import { coverSourceName } from '../adminConfigModel.js'
import { getDiagnosticTargetId } from '../adminDiagnostics.js'
import { changeLibrary, coverLibraries, suggestLibraryKey, validateLibrary } from '../coverLibraries.js'
import { editCoverUrls, coverPrefixes } from '../coverPools.js'
import AdminCoverItems from './AdminCoverItems.vue'
import AdminMediaButton from './AdminMediaButton.vue'

const props = defineProps({
  model: { type: Object, required: true },
  update: { type: Function, required: true }
})
const emit = defineEmits(['notify'])
const libraryId = getDiagnosticTargetId('cover.seeded_style')
const fieldErrors = inject('adminFieldErrors', null)
const libraryError = computed(() => fieldErrors?.value.get(libraryId))
const failed = ref({})
const libraries = computed(() => coverLibraries(props.model))
const sources = computed(() =>
  libraries.value.map(pool => {
    const prefixes = coverPrefixes(pool.urls)
    const url = pool.template
      ? createTemplateArticleCover('admin-cover-preview', pool.urls[0], {
          width: 420,
          height: 236,
          format: props.model.seeded_format,
          appendSeed: true
        })
      : pool.urls[0]
    return {
      ...pool,
      active: pool.current && props.model.enabled && props.model.fallback === 'seeded',
      url: resolveSiteAssetUrl(url, import.meta.env.BASE_URL),
      summary:
        (prefixes[0]?.[0] || '仓库图片') + (prefixes.length > 1 ? ' 等 ' + prefixes.length + ' 个前缀' : '')
    }
  })
)
const dialog = ref()
const opened = ref(false)
const original = shallowRef(null)
const removing = ref(false)
const replacement = ref('')
const label = ref('')
const keyInput = ref('')
const suggested = computed(() => suggestLibraryKey(label.value, libraries.value))
const key = computed(() => keyInput.value.trim() || suggested.value)
const kind = ref('list')
const template = computed(() => kind.value !== 'list')
const presets = computed(() =>
  SEEDED_COVER_STYLES.filter(style => !libraries.value.some(item => item.key === style))
)
const alternatives = computed(() => libraries.value.filter(item => !item.current && item.urls.length))
const title = computed(() =>
  removing.value ? '删除封面库' : original.value ? '编辑 ' + original.value.label + ' 图片地址' : '新建封面库'
)
const from = ref('')
const to = ref('')
const raw = ref('')
const error = ref('')
const prefixes = computed(() => coverPrefixes(original.value?.urls || []))
const result = computed(() => {
  if (!template.value && !raw.value.trim() && !original.value?.active) return { urls: [] }
  return editCoverUrls(raw.value, from.value, to.value)
})
const validation = computed(() => {
  if (label.value) {
    const message = validateLibrary(libraries.value, original.value, key.value, label.value.trim())
    if (message) return message
  }
  if (template.value && raw.value && !/^https:\/\//iu.test(raw.value.trim())) return '动态地址需要使用 HTTPS。'
  return raw.value || original.value ? result.value.error : ''
})
const changed = computed(() => {
  const before = original.value
  if (removing.value) return !before?.current || Boolean(replacement.value)
  if (validation.value || !label.value.trim() || !result.value.urls) return false
  return (
    !before ||
    label.value.trim() !== before.label ||
    key.value !== before.key ||
    JSON.stringify(before.urls) !== JSON.stringify(result.value.urls)
  )
})
const conflict = '封面配置正在保存或已变化，请先处理冲突，再重新打开编辑。'
const { begin, finish, requestClose, handleNativeClose } = useEditorDialog(dialog, {
  title: '封面库',
  snapshot: () => [label.value, keyInput.value, kind.value, raw.value, from.value, to.value, replacement.value],
  reset: () => { opened.value = false }
})
let initialModel

function activate(pool) {
  if (pool.active) return
  const implicit = libraries.value.find(item => item.implicit)
  const model = {
    ...(implicit ? changeLibrary(props.model, implicit, implicit) : props.model),
    enabled: true,
    fallback: 'seeded',
    seeded_style: pool.key
  }
  if (!props.update(model, props.model)) emit('notify', 'error', conflict)
}

async function open(pool = null, remove = false) {
  initialModel = props.model
  original.value = pool
  removing.value = remove
  replacement.value = ''
  kind.value = pool?.template ? 'custom' : 'list'
  label.value = pool?.label || ''
  keyInput.value = pool?.key || ''
  raw.value = pool?.urls.join('\n') || ''
  from.value = pool && !pool.template ? prefixes.value[0]?.[0] || '' : ''
  to.value = from.value
  error.value = ''
  opened.value = true
  await nextTick()
  begin()
}

function changeKind() {
  const preset = Object.hasOwn(DEFAULT_SEEDED_COVER_URLS, kind.value)
  label.value = preset ? coverSourceName(kind.value) : ''
  keyInput.value = preset ? kind.value : ''
  raw.value = preset ? DEFAULT_SEEDED_COVER_URLS[kind.value] : ''
}

function save() {
  if (!changed.value) return
  const next = removing.value
    ? null
    : {
        key: key.value,
        label: label.value.trim(),
        template: template.value,
        urls: result.value.urls
      }
  const model = changeLibrary(
    initialModel,
    original.value,
    next,
    replacement.value === ':none' ? '' : replacement.value
  )
  if (!props.update(model, initialModel)) {
    error.value = conflict
    return
  }
  finish()
  emit('notify', 'success', '已更新封面草稿，请在底部检查修改。')
}
</script>

<style scoped>
.library-bar {
  display: flex;
  align-items: center;
  gap: 6px;
}
.library-bar h2 {
  margin-right: auto;
}
.libraries {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(200px, 100%), 1fr));
  gap: 14px;
}
.cover-source {
  min-width: 0;
  border: 1px solid var(--admin-border);
  border-radius: 12px;
}
.cover-source.active {
  border-color: var(--admin-accent);
  box-shadow: 0 0 0 1px var(--admin-accent);
}
.cover-select {
  display: block;
  width: 100%;
  text-align: left;
  border-radius: inherit;
  overflow: hidden;
}
.cover-select:hover {
  background: var(--admin-surface-muted);
}
.cover-count {
  position: absolute;
  bottom: 8px;
  left: 8px;
  font-size: 12px;
  padding: 2px 8px;
  background: var(--admin-surface);
  border-radius: 8px;
}
.cover-select strong,
.cover-select small {
  display: block;
  padding: 0 12px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.cover-select strong {
  margin-top: 10px;
}
.cover-select small {
  color: var(--admin-text-muted);
  font-size: 12px;
  margin-block: 4px 10px;
}
.cover-source .library-bar {
  justify-content: space-evenly;
  border-top: 1px solid var(--admin-border);
  padding-block: 2px;
}
.library-empty {
  width: 100%;
  display: flex;
  justify-content: center;
  gap: 8px;
  padding: 24px;
  border: 1px dashed var(--admin-border-strong);
  border-radius: 10px;
  color: var(--admin-accent);
}
.pool-links {
  min-height: 100px;
  resize: vertical;
  font:
    13px/1.65 ui-monospace,
    monospace;
  white-space: pre;
  overflow: auto;
}
@media (max-width: 600px) {
  .libraries {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
}
</style>
