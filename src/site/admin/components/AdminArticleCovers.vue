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
        <span v-else>{{ preview ? '暂时无法预览' : '跟随默认设置' }}</span>
      </div>
      <div class="cover-editor">
        <select v-model="selected" class="admin-control" aria-label="选择文章">
          <option v-for="item in articles" :key="item.id" :value="item.id">
            {{ item.title }} · {{ item.id }}
          </option>
        </select>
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
          <button type="button" class="admin-command" @click="emit('upload')">去图库上传</button>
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
      {{ overridden ? (source ? '已指定封面' : '跟随默认设置') : '使用文章原有设置' }}。{{
        model.enabled === false ? '当前已关闭文章封面。' : '发布后生效。'
      }}
    </p>
  </section>
</template>

<script setup>
import { computed, inject, ref, watch } from 'vue'
import { resolveSiteAssetUrl } from '@framework/utils/siteAsset.js'
import { getDiagnosticTargetId } from '../adminDiagnostics.js'
import AdminImagePicker from './AdminImagePicker.vue'

const props = defineProps({
  articles: { type: Array, required: true },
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
const source = computed(() => {
  const current = article.value
  if (!current) return ''
  const value = overridden.value
    ? overrides.value[current.id]
    : (current.originalCoverSource ?? current.coverSource)
  return typeof value === 'string' ? value : ''
})
const preview = computed(() => resolveSiteAssetUrl(source.value, import.meta.env.BASE_URL))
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
.article-covers h2 {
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
</style>
