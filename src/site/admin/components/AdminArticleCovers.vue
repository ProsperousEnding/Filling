<template>
  <section v-if="article" class="article-covers" aria-labelledby="article-cover-label">
    <h2 id="article-cover-label">单篇封面</h2>
    <div class="cover-controls">
      <div class="cover-preview">
        <img
          v-if="preview && !failed"
          :src="preview"
          alt="所选文章的封面预览"
          referrerpolicy="no-referrer"
          @error="failed = true"
        />
        <span v-else>{{ preview ? '暂时无法预览' : loading ? '正在加载封面…' : '暂无封面' }}</span>
      </div>
      <div class="cover-editor">
        <div class="article-selector">
          <select v-model="selected" class="admin-control" aria-label="选择文章">
            <option v-for="item in articles" :key="item.id" :value="item.id">
              {{ item.title }} · {{ item.id }}
            </option>
          </select>
          <button type="button" class="admin-command" aria-haspopup="dialog" @click="openSearch">
            <Search aria-hidden="true" />搜索文章
          </button>
        </div>
        <dialog
          ref="searchDialog"
          class="admin-modal article-search"
          aria-label="搜索文章"
          @close="searching = false"
        >
          <header>
            <input
              type="search"
              v-model="query"
              class="admin-control"
              placeholder="输入文章标题或 ID"
              aria-label="搜索文章标题或 ID"
              autofocus
            />
            <button
              class="admin-icon-command"
              type="button"
              aria-label="关闭搜索"
              @click="searchDialog.close()"
            >
              <X aria-hidden="true" />
            </button>
          </header>
          <div v-if="searching" class="article-results">
            <p v-if="!matches.length" role="status">没有找到相关文章，试试其他关键词。</p>
            <button
              v-for="item in matches"
              :key="item.id"
              type="button"
              :aria-current="item.id === selected ? 'true' : undefined"
              @click="chooseArticle(item.id)"
            >
              <img
                v-if="item.thumbnail"
                :src="item.thumbnail"
                loading="lazy"
                alt=""
                referrerpolicy="no-referrer"
                @error="$event.target.hidden = true"
              />
              <span
                >{{ item.title }}<small>{{ item.id }}</small></span
              >
              <Check v-if="item.id === selected" aria-hidden="true" />
            </button>
          </div>
        </dialog>
        <div class="admin-image-control">
          <input
            :id="fieldId"
            :aria-invalid="error ? true : undefined"
            :aria-describedby="error ? fieldId + '-error' : undefined"
            type="text"
            class="admin-control"
            aria-label="单篇封面地址"
            :value="source"
            placeholder="图片库路径或 HTTPS 图片地址"
            @input="setSource($event.target.value)"
          />
          <AdminImagePicker :key="article.id" :value="source" label="更换封面" @select="setSource" />
        </div>
        <p v-if="error" :id="fieldId + '-error'" class="admin-field-error">{{ error }}</p>
        <div class="cover-actions">
          <button type="button" class="admin-command" :disabled="preparingUpload" @click="emit('upload')">
            {{ preparingUpload ? '正在读取图库…' : '去图库上传' }}
          </button>
          <button type="button" class="admin-command" :disabled="!source" @click="setSource('')">
            自动分配
          </button>
          <button type="button" class="admin-command" :disabled="!overridden" @click="setSource(null)">
            恢复文章设置
          </button>
        </div>
      </div>
    </div>
    <p class="admin-field-hint" role="status">
      {{ previewLabel }}。
      {{
        model.enabled === false
          ? '当前已关闭文章封面。'
          : localAdmin
            ? '修改将在保存后生效。'
            : '修改将在发布后生效。'
      }}
    </p>
  </section>
</template>

<script setup>
import { computed, inject, onMounted, ref, shallowRef, watch } from 'vue'
import { Check, Search, X } from '@lucide/vue'
import { loadAllConfigs } from '@framework/config/configLoader.js'
import { useBlogRuntimeContext } from '@framework/runtime/runtimeContext.js'
import { getArticleCoverSeed, resolveDisplayArticleCover } from '@framework/utils/articleCover.js'
import { normalizeCoverConfig } from '@framework/utils/coverConfig.js'
import { resolveSiteAssetUrl } from '@framework/utils/siteAsset.js'
import { localAdmin } from '../adminApi.js'
import { getDiagnosticTargetId } from '../adminDiagnostics.js'
import AdminImagePicker from './AdminImagePicker.vue'

const props = defineProps({
  articles: { type: Array, required: true },
  preparingUpload: Boolean,
  model: { type: Object, required: true }
})
const emit = defineEmits(['update', 'upload'])
const selected = defineModel('selected', { type: String })
const article = computed(() => props.articles.find(item => item.id === selected.value) || props.articles[0])
const fieldId = computed(() => getDiagnosticTargetId('cover.article_covers.' + article.value?.id))
const errors = inject('adminFieldErrors', null)
const error = computed(() => errors?.value.get(fieldId.value))
const overrides = computed(() => props.model.article_covers || {})
const overridden = computed(() => Boolean(article.value) && Object.hasOwn(overrides.value, article.value.id))
const config = computed(() => normalizeCoverConfig(props.model))
const { contentAdapter, prerenderState } = useBlogRuntimeContext()
const loading = ref(Boolean(prerenderState.coverFile))
const published = shallowRef(null)

// Compare against the deployed build. The repository can be ahead of the site.
function assignmentRules(cover) {
  return JSON.stringify([
    cover.enabled,
    cover.fallback,
    cover.fixed,
    cover.seededStyle,
    cover.seededWidth,
    cover.seededHeight,
    cover.seededFormat,
    cover.imageProxyUrl,
    cover.styleUrls[cover.seededStyle]
  ])
}

onMounted(async () => {
  if (!loading.value) return
  try {
    const [assignments, site] = await Promise.all([contentAdapter.ensureCovers(), loadAllConfigs()])
    if (assignments)
      published.value = { assignments, rules: assignmentRules(normalizeCoverConfig(site.cover)) }
  } catch {
    // Offline or missing pool data leaves the draft preview available as an example.
  } finally {
    loading.value = false
  }
})

const assignedConfig = computed(() => {
  const draft = config.value
  if (published.value?.rules !== assignmentRules(draft)) return null
  return { ...draft, styleUrls: { [draft.seededStyle]: published.value.assignments } }
})

function hasAssignment(item) {
  return assignedConfig.value && published.value.assignments.has(getArticleCoverSeed(item))
}

const searchDialog = ref()
const searching = ref(false)
const query = ref('')
const matches = computed(() => {
  const term = query.value.trim().toLowerCase()
  return props.articles
    .filter(item => (item.title + ' ' + item.id).toLowerCase().includes(term))
    .map(item => ({ id: item.id, title: item.title, thumbnail: imageFor(item) }))
})

function openSearch() {
  query.value = ''
  searching.value = true
  searchDialog.value.showModal()
}

function chooseArticle(id) {
  searchDialog.value.close()
  selected.value = id
}

function sourceFor(item) {
  if (!item) return ''
  const value = Object.hasOwn(overrides.value, item.id)
    ? overrides.value[item.id]
    : (item.originalCoverSource ?? item.coverSource)
  return typeof value === 'string' ? value : ''
}

function imageFor(item) {
  if (!item) return ''
  const explicit = sourceFor(item)
  if (!explicit && loading.value) return ''
  const coverConfig = hasAssignment(item) ? assignedConfig.value : config.value
  const url =
    explicit || resolveDisplayArticleCover({ id: item.id, slug: item.slug, kind: 'article' }, { coverConfig })
  return resolveSiteAssetUrl(url, import.meta.env.BASE_URL)
}

const source = computed(() => sourceFor(article.value))
const preview = computed(() => imageFor(article.value))
const previewLabel = computed(() => {
  if (source.value) return overridden.value ? '已指定封面' : '使用文章原有设置'
  if (loading.value) return '正在加载封面'
  if (!preview.value) return '未指定封面'
  if (hasAssignment(article.value)) return '自动分配（当前已发布）'
  return config.value.fallback === 'seeded' ? '自动分配（示例，实际图片可能不同）' : '自动分配'
})
const failed = ref(false)
watch(preview, () => {
  failed.value = false
})

function setSource(value) {
  const id = article.value.id
  const next = { ...overrides.value, [id]: value }
  if (value === null) delete next[id]
  emit('update', { ...props.model, article_covers: next })
}
</script>

<style scoped>
.article-covers {
  margin-bottom: 20px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--admin-border);
}
.article-selector,
.article-results button {
  display: flex;
  align-items: center;
  gap: 8px;
}
.article-selector button {
  flex: none;
}
.article-search {
  width: min(520px, 100%);
}
.article-results {
  padding: 10px;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.article-results button {
  width: 100%;
  min-height: 56px;
  gap: 12px;
  padding: 8px;
  text-align: left;
  border-radius: 9px;
}
.article-results button:is([aria-current], :hover) {
  color: var(--admin-accent);
  background: var(--admin-accent-soft);
}
.article-results img {
  width: 64px;
  height: 42px;
  object-fit: cover;
  border-radius: 6px;
}
.article-results span {
  flex: 1;
  overflow-wrap: anywhere;
}
.article-results small {
  display: block;
  color: var(--admin-text-muted);
}
.article-covers h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}
.cover-controls {
  display: grid;
  grid-template-columns: minmax(140px, 28%) minmax(0, 1fr);
  align-items: center;
  gap: 16px;
  margin: 12px 0 8px;
}
.cover-preview {
  display: grid;
  place-items: center;
  aspect-ratio: 16/9;
  border-radius: 10px;
  background: var(--admin-bg);
  color: var(--admin-text-muted);
  overflow: hidden;
  font-size: 13px;
}
.cover-preview img {
  width: 100%;
  height: 100%;
  min-height: 0;
  object-fit: cover;
}
.cover-editor {
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
}
.cover-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
@media (max-width: 760px) {
  .cover-controls {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }
  .cover-preview {
    max-height: 156px;
    width: 100%;
  }
}
@media (max-width: 1024px), (any-pointer: coarse) {
  .cover-actions .admin-command {
    min-height: 44px;
    padding-inline: 8px;
  }
}
</style>
