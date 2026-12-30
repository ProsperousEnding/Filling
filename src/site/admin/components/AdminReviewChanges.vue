<template>
  <ul class="admin-review-files">
    <li v-for="review in reviews" :key="review.file.key">
      <FileText aria-hidden="true" />
      <div class="admin-review-file-content">
        <strong>{{ review.file.title }}</strong>
        <span v-if="review.invalid">草稿格式有误，请打开源码检查后再对比。</span>
        <span v-else-if="review.file.originalInvalid">已修复原文件的语法错误，请核对完整配置。</span>
        <span v-else-if="!review.changes.length">仅调整了格式或注释</span>
        <ul class="admin-review-diff">
          <li v-for="change in visibleChanges(review)" :key="change.kind + ':' + change.path">
            <button
              v-if="editable && change.editPath"
              type="button"
              class="admin-review-jump"
              :aria-label="'编辑' + changeLabel(change, review.file.key)"
              @click="$emit('edit', review.file.key + '.' + change.editPath)"
            >
              {{ changeLabel(change, review.file.key) }} <SquarePen aria-hidden="true" />
            </button>
            <span v-else class="review-label">{{ changeLabel(change, review.file.key) }}</span>
            <span v-if="change.listItem" class="review-item">
              <span class="review-kind" :class="'is-' + change.kind">{{ KIND_LABELS[change.kind] }}</span>
              <span v-if="itemDetail(change)" class="review-detail">{{ itemDetail(change) }}</span>
            </span>
            <span v-else class="review-values">
              <del><span class="sr-only">原值</span>{{ formatAdminDiffValue(change.before, Infinity) }}</del>
              <span aria-hidden="true" class="review-arrow">→</span>
              <ins><span class="sr-only">新值</span>{{ formatAdminDiffValue(change.after, Infinity) }}</ins>
            </span>
          </li>
        </ul>
        <button
          v-if="review.changes.length > 8"
          type="button"
          class="admin-review-more"
          :aria-expanded="expanded.has(review.file.key)"
          @click="toggle(review.file.key)"
        >
          <ChevronUp v-if="expanded.has(review.file.key)" aria-hidden="true" />
          <ChevronDown v-else aria-hidden="true" />
          {{
            expanded.has(review.file.key) ? '收起修改' : '查看另外 ' + (review.changes.length - 8) + ' 项修改'
          }}
        </button>
        <details v-if="!review.invalid" class="admin-review-source">
          <summary>查看完整配置</summary>
          <pre>{{ review.file.content }}</pre>
        </details>
      </div>
    </li>
  </ul>
</template>

<script setup>
import { reactive } from 'vue'
import { ChevronDown, ChevronUp, FileText, SquarePen } from '@lucide/vue'
import { formatAdminDiffValue } from '../adminConfigDiff.js'
import { describePath } from '../adminSections.js'

defineEmits(['edit'])
const props = defineProps({ articleTitles: Map, editable: Boolean, reviews: { type: Array, required: true } })
const KIND_LABELS = { added: '新增', removed: '已删除', moved: '已移动' }
const expanded = reactive(new Set())

function itemLabel(item) {
  const position = `第 ${item.index + 1} 项`
  if (!item.name) return ` ${position}`
  return `「${formatAdminDiffValue(item.name, 40)}」${item.duplicate ? `（${position}）` : ''}`
}

function changeLabel(change, file) {
  if (file === 'cover' && change.path.startsWith('article_covers.')) {
    const id = change.path.slice('article_covers.'.length)
    const title = props.articleTitles?.get(id)
    return '单篇封面 / ' + (title ? '《' + title + '》' : id)
  }
  const label = describePath(change.path, file)
  const parts = label.split(' / ')
  if (parts.length !== change.path.split('.').length) return label
  change.items.forEach(item => {
    const position = item.path.split('.').length - 1
    parts[position] = parts[position].replace(/ 第 \d+ 项$/u, '') + itemLabel(item)
  })
  return parts.join(' / ')
}

function itemDetail(change) {
  if (change.kind === 'moved') {
    return change.previous ? `移至${itemLabel(change.previous).trim()}之后` : '移至最前'
  }
  const item = change.after || change.before
  const detail = item.url || item.path
  return detail ? formatAdminDiffValue(detail, Infinity) : ''
}

function toggle(key) {
  if (expanded.has(key)) expanded.delete(key)
  else expanded.add(key)
}
function visibleChanges(review) {
  return expanded.has(review.file.key) ? review.changes : review.changes.slice(0, 8)
}
</script>

<style scoped>
.review-label,
.review-detail {
  min-width: 0;
  overflow-wrap: anywhere;
}

.review-item {
  font-size: 12px;
}

.review-kind {
  flex: none;
  padding: 1px 7px;
  border: 1px solid currentColor;
  border-radius: 999px;
  color: var(--admin-accent);
}

.review-kind.is-added {
  color: var(--admin-success);
}

.review-kind.is-removed {
  color: var(--admin-danger);
}

.review-detail {
  color: var(--admin-text-muted);
}
</style>
