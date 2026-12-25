<template>
  <ul class="admin-review-files">
    <li v-for="review in reviews" :key="review.file.key">
      <FileText aria-hidden="true" />
      <div class="admin-review-file-content">
        <strong>{{ review.file.title }}</strong>
        <span v-if="review.invalid">草稿格式有误，请打开源码检查后再对比。</span>
        <span v-else-if="!review.changes.length">仅调整了格式或注释</span>
        <ul class="admin-review-diff">
          <li v-for="change in visibleChanges(review)" :key="change.path">
            <span :title="change.path">{{ describePath(change.path) }}</span>
            <span>
              <del>{{ formatAdminDiffValue(change.before) }}</del>
              <span aria-hidden="true">→</span>
              <ins>{{ formatAdminDiffValue(change.after) }}</ins>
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
import { ChevronDown, ChevronUp, FileText } from '@lucide/vue'
import { formatAdminDiffValue } from '../adminConfigDiff.js'
import { describePath } from '../adminSections.js'

defineProps({ reviews: { type: Array, required: true } })
const expanded = reactive(new Set())
function toggle(key) {
  if (expanded.has(key)) expanded.delete(key)
  else expanded.add(key)
}
function visibleChanges(review) {
  return expanded.has(review.file.key) ? review.changes : review.changes.slice(0, 8)
}
</script>
