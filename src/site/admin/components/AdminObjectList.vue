<template>
  <div class="admin-field-array-header">
    <div>
      <h3>{{ title }}</h3>
      <p>{{ items.length ? `共 ${items.length} 项` : '暂时没有内容' }}</p>
    </div>
    <button
      ref="addButton"
      type="button"
      class="admin-icon-command"
      :aria-label="`新增${title}`"
      :title="`新增${title}`"
      @click="add"
    >
      <Plus aria-hidden="true" />
    </button>
  </div>

  <div v-if="rows.length" ref="list" class="admin-repeatable-list">
    <template v-for="row in rows" :key="row.deleted ? 'removed' : row.index">
      <div v-if="row.deleted" class="array-undo">
        <span role="status">已删除「{{ row.title }}」</span>
        <button type="button" class="admin-command" aria-label="撤销删除" @click="undo">
          <Undo2 aria-hidden="true" />撤销
        </button>
        <button type="button" class="admin-icon-command" aria-label="关闭删除提示" @click="dismiss">
          <X aria-hidden="true" />
        </button>
      </div>
      <section v-else class="admin-repeatable-item">
        <header class="admin-repeatable-item-header">
          <span>{{ row.title }}</span>
          <button
            type="button"
            class="admin-icon-command admin-icon-command-danger"
            :aria-label="`删除${row.title}`"
            title="删除"
            @click="remove(row)"
          >
            <Trash2 aria-hidden="true" />
          </button>
        </header>
        <slot :index="row.index" :item="row.item" :update="update" />
      </section>
    </template>
  </div>
  <AdminConfirmDialog ref="confirmation" />
</template>

<script setup>
import { computed, nextTick, ref, toRaw, watch } from 'vue'
import { Plus, Trash2, Undo2, X } from '@lucide/vue'
import AdminConfirmDialog from './AdminConfirmDialog.vue'

const props = defineProps({
  items: { type: Array, required: true },
  title: { type: String, required: true },
  templateItem: { type: Object, default: null }
})
const emit = defineEmits(['update'])
const confirmation = ref(null)
const removed = ref(null)
const list = ref(null)
const addButton = ref(null)

const rows = computed(() => {
  const result = props.items.map((item, index) => ({
    index,
    item,
    title: item.title || item.name || item.display_name || item.family || `第 ${index + 1} 项`
  }))
  if (removed.value) result.splice(removed.value.index, 0, removed.value)
  return result
})

function createEmptyLike(value) {
  if (typeof value === 'boolean') return true
  if (typeof value === 'number') return 0
  if (Array.isArray(value)) return []
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, createEmptyLike(item)]))
  }
  return ''
}

// Keep the undo row during edits to this list, and drop it when the draft is replaced.
let lastUpdate
watch(
  () => props.items,
  items => {
    if (toRaw(items) !== lastUpdate) removed.value = null
    lastUpdate = undefined
  }
)

function commit(items) {
  lastUpdate = items
  emit('update', items)
}

function add() {
  const item = props.templateItem || createEmptyLike(props.items[0])
  commit([...props.items, item])
}

function update(index, item) {
  const items = props.items.slice()
  items[index] = item
  commit(items)
}

async function remove(row) {
  const accepted = await confirmation.value.ask({
    title: `删除「${row.title}」？`,
    message: '这项修改会加入草稿，可以在原位置撤销。',
    confirm: '确认删除',
    danger: true
  })
  if (!accepted || row.item !== props.items[row.index]) return
  removed.value = { ...row, deleted: true }
  commit(props.items.filter((_, index) => index !== row.index))
  await nextTick()
  const button = list.value?.querySelector('.array-undo button')
  button?.focus({ preventScroll: true })
  button?.scrollIntoView({ block: 'center', behavior: 'instant' })
}

async function dismiss() {
  const { index } = removed.value
  removed.value = null
  await nextTick()
  const rows = list.value?.querySelectorAll('section.admin-repeatable-item')
  const target = rows?.[index] || rows?.[index - 1]
  const next = target?.querySelector('input, select, textarea, [role=switch]') || addButton.value
  next?.focus({ preventScroll: true })
  next?.scrollIntoView({ block: 'center', behavior: 'instant' })
}

function undo() {
  const { item, index } = removed.value
  const restored = props.items.slice()
  restored.splice(index, 0, item)
  commit(restored)
  dismiss()
}
</script>

<style scoped>
.array-undo {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 10px 10px 14px;
  border-radius: 8px;
  background: var(--admin-accent-soft);
}

.array-undo > span {
  flex: 1;
  overflow-wrap: anywhere;
}

.admin-repeatable-item-header span {
  overflow-wrap: anywhere;
}
</style>
