<template>
  <section id="admin-field-links-friend_links" class="friends-editor">
    <header class="friends-header">
      <div class="friends-heading">
        <h2>友情链接</h2>
        <p>{{ summary }}</p>
      </div>
      <button
        v-if="modelValue.length > 0"
        ref="addButton"
        type="button"
        class="admin-command admin-command-primary"
        @click="addFriend"
      >
        <Plus aria-hidden="true" />
        添加友链
      </button>
    </header>

    <div v-if="modelValue.length > 0" class="friends-search">
      <Search aria-hidden="true" />
      <input
        ref="searchInput"
        class="admin-control"
        type="search"
        :value="query"
        placeholder="搜索名称、网址或标签"
        aria-label="搜索友链"
        @input="updateQuery($event.target.value)"
      />
    </div>

    <ul v-if="visibleFriends.length > 0" class="friends-list">
      <li
        v-for="friend in visibleFriends"
        :key="friend.index"
        class="friends-item"
        :class="{ 'friends-item-open': friend.index === expandedIndex }"
      >
        <div class="friends-row">
          <button
            type="button"
            class="friends-summary"
            :aria-expanded="friend.index === expandedIndex"
            :aria-controls="friend.index === expandedIndex ? panelId(friend.index) : undefined"
            :aria-label="`${friend.index === expandedIndex ? '收起' : '编辑'} ${friend.title}`"
            @click="toggleFriend(friend.index)"
          >
            <span class="friends-logo" aria-hidden="true">
              <img
                v-if="friend.logo && !failedLogos.has(friend.logo)"
                :key="friend.logo"
                :src="friend.logo"
                alt=""
                loading="lazy"
                referrerpolicy="no-referrer"
                @error="failedLogos.add(friend.logo)"
              />
              <template v-else>{{ friend.initial }}</template>
            </span>
            <span class="friends-copy">
              <span class="friends-name">
                <strong>{{ friend.title }}</strong>
                <span v-if="friend.incomplete" class="friends-badge friends-badge-warning">待完善</span>
                <span v-if="friend.hidden" class="friends-badge">已隐藏</span>
              </span>
              <span class="friends-domain">{{ friend.domain || '尚未填写网址' }}</span>
            </span>
            <ChevronDown class="friends-chevron" aria-hidden="true" />
          </button>
          <button
            :id="deleteButtonId(friend.index)"
            type="button"
            class="friends-delete"
            :aria-label="`删除 ${friend.title}`"
            title="删除"
            @click="requestDelete(friend.index)"
          >
            <Trash2 aria-hidden="true" />
          </button>
        </div>

        <div
          v-if="friend.index === deletingIndex"
          class="friends-confirm"
          role="alertdialog"
          :aria-label="`确认删除 ${friend.title}`"
          :aria-describedby="`friends-confirm-${friend.index}`"
          @keydown.esc.stop.prevent="cancelDelete"
        >
          <p :id="`friends-confirm-${friend.index}`">
            确定删除「{{ friend.title }}」吗？发布后，它将从友链页面移除。
          </p>
          <div>
            <button :id="cancelButtonId" type="button" class="admin-command" @click="cancelDelete">
              取消
            </button>
            <button type="button" class="admin-command friends-confirm-delete" @click="confirmDelete">
              确认删除
            </button>
          </div>
        </div>

        <div v-if="friend.index === expandedIndex" :id="panelId(friend.index)" class="friends-panel">
          <AdminConfigFields
            :model-value="modelValue[friend.index]"
            :root-model="rootModel"
            :path="`links.friend_links.${friend.index}`"
            @update:model-value="updateFriend(friend.index, $event)"
          />
        </div>
      </li>
    </ul>

    <div v-else-if="modelValue.length > 0" class="friends-empty" role="status">
      <Search aria-hidden="true" />
      <h3>没有找到相关友链</h3>
      <p>换个关键词试试，或清除搜索查看全部。</p>
      <button type="button" class="admin-command" @click="clearSearch">清除搜索</button>
    </div>

    <div v-else class="friends-empty">
      <Link2 aria-hidden="true" />
      <h3>还没有友情链接</h3>
      <p>把常逛的博客和喜欢的网站分享给读者吧。</p>
      <button ref="addButton" type="button" class="admin-command admin-command-primary" @click="addFriend">
        <Plus aria-hidden="true" />
        添加第一个友链
      </button>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ChevronDown, Link2, Plus, Search, Trash2 } from '@lucide/vue'

import { getArrayItemTemplate } from '../adminConfigModel.js'
import AdminConfigFields from './AdminConfigFields.vue'

const props = defineProps({
  modelValue: {
    type: Array,
    default: () => []
  }
})

const emit = defineEmits(['update:modelValue'])

const cancelButtonId = 'friends-confirm-cancel'
const query = ref('')
const expandedIndex = ref(0)
const deletingIndex = ref(-1)
const addButton = ref(null)
const searchInput = ref(null)
const failedLogos = reactive(new Set())

const rootModel = computed(() => ({ friend_links: props.modelValue }))

const friends = computed(() =>
  props.modelValue.map((item, index) => {
    const name = text(item?.name)
    const url = text(item?.url)
    const domain = getDomain(url)
    const title = name || domain || '新友链'
    const tags = Array.isArray(item?.tags) ? item.tags : []

    return {
      index,
      title,
      domain,
      logo: resolveLogo(text(item?.avatar_url)),
      initial: Array.from(title)[0].toUpperCase(),
      incomplete: !name || !url,
      hidden: item?.enabled === false,
      searchText: [name, url, text(item?.description), ...tags].join('\n').toLowerCase()
    }
  })
)

// Keep the open item visible so editing its name cannot filter it away.
const visibleFriends = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  if (!keyword) return friends.value
  return friends.value.filter(
    friend => friend.index === expandedIndex.value || friend.searchText.includes(keyword)
  )
})

const summary = computed(() => {
  if (props.modelValue.length === 0) return '展示在友链页面的网站'
  if (query.value.trim()) return `显示 ${visibleFriends.value.length} / ${props.modelValue.length} 个网站`
  return `共 ${props.modelValue.length} 个网站`
})

watch(
  () => props.modelValue,
  links => {
    deletingIndex.value = -1
    if (expandedIndex.value >= links.length) expandedIndex.value = links.length > 0 ? -1 : 0
  }
)

function text(value) {
  return String(value ?? '').trim()
}

function getDomain(value) {
  if (!value) return ''
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//iu.test(value) ? value : `https://${value}`)
    return url.hostname.replace(/^www\./iu, '')
  } catch {
    return value
  }
}

function resolveLogo(value) {
  if (!value || /^(?:https?:)?\/\//iu.test(value) || value.startsWith('data:')) return value
  return `${import.meta.env.BASE_URL}${value.replace(/^\.?\/+/u, '')}`
}

function panelId(index) {
  return `friends-panel-${index}`
}

function deleteButtonId(index) {
  return `friends-delete-${index}`
}

async function focusElement(getElement) {
  await nextTick()
  getElement()?.focus()
}

function updateQuery(value) {
  query.value = value
  expandedIndex.value = -1
  deletingIndex.value = -1
}

function clearSearch() {
  updateQuery('')
  focusElement(() => searchInput.value)
}

function toggleFriend(index) {
  deletingIndex.value = -1
  expandedIndex.value = expandedIndex.value === index ? -1 : index
}

// Resolves once the row's fields are rendered, so diagnostics can scroll to them.
function reveal(index) {
  if (!Number.isInteger(index) || !props.modelValue[index]) return nextTick()
  query.value = ''
  deletingIndex.value = -1
  expandedIndex.value = index
  return nextTick()
}

function addFriend() {
  // Reopen an unfinished entry instead of piling up blank ones.
  const blankIndex = props.modelValue.findIndex(item => !text(item?.name) && !text(item?.url))
  const index = blankIndex >= 0 ? blankIndex : props.modelValue.length

  query.value = ''
  deletingIndex.value = -1
  if (blankIndex < 0) {
    emit('update:modelValue', [...props.modelValue, getArrayItemTemplate('links.friend_links')])
  }
  nextTick(() => {
    expandedIndex.value = index
    focusElement(() => document.getElementById(`admin-field-links-friend_links-${index}-name`))
  })
}

function updateFriend(index, nextItem) {
  emit(
    'update:modelValue',
    props.modelValue.map((item, itemIndex) => (itemIndex === index ? nextItem : item))
  )
}

function requestDelete(index) {
  deletingIndex.value = index
  focusElement(() => document.getElementById(cancelButtonId))
}

function cancelDelete() {
  const index = deletingIndex.value
  deletingIndex.value = -1
  focusElement(() => document.getElementById(deleteButtonId(index)))
}

function confirmDelete() {
  const index = deletingIndex.value
  if (index < 0) return

  if (expandedIndex.value === index) expandedIndex.value = -1
  else if (expandedIndex.value > index) expandedIndex.value -= 1
  deletingIndex.value = -1
  emit(
    'update:modelValue',
    props.modelValue.filter((_, itemIndex) => itemIndex !== index)
  )
  focusElement(() => addButton.value)
}

defineExpose({ reveal })
</script>

<style scoped>
.friends-editor {
  min-width: 0;
  padding: 4px 0 28px;
}

.friends-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.friends-heading {
  min-width: 0;
}

.friends-heading h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 650;
}

.friends-heading p {
  margin: 2px 0 0;
  color: var(--admin-text-muted);
  font-size: 13px;
}

/* The admin shell resets button colors, so restore contrast on the accent. */
.friends-editor .admin-command-primary {
  color: var(--admin-surface);
}

.friends-header .admin-command {
  flex: 0 0 auto;
}

.friends-search {
  position: relative;
  margin-top: 16px;
}

.friends-search svg {
  position: absolute;
  top: 50%;
  left: 12px;
  width: 16px;
  height: 16px;
  color: var(--admin-text-muted);
  pointer-events: none;
  transform: translateY(-50%);
}

.friends-search .admin-control {
  padding-left: 36px;
}

.friends-list {
  margin: 12px 0 0;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--admin-border);
  border-radius: 10px;
  background: var(--admin-surface);
  list-style: none;
}

.friends-item + .friends-item {
  border-top: 1px solid var(--admin-border);
}

.friends-row {
  display: flex;
  align-items: center;
  padding-right: 10px;
  transition: background-color 160ms ease;
}

.friends-row:hover,
.friends-item-open > .friends-row {
  background: var(--admin-surface-muted);
}

.friends-summary {
  display: flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  gap: 12px;
  padding: 10px 8px 10px 14px;
  border: 0;
  background: transparent;
  cursor: pointer;
  text-align: left;
}

.friends-summary:focus-visible,
.friends-delete:focus-visible {
  border-radius: 8px;
  outline: 2px solid var(--admin-accent);
  outline-offset: -2px;
}

.friends-logo {
  display: grid;
  width: 38px;
  height: 38px;
  flex: 0 0 auto;
  overflow: hidden;
  place-items: center;
  border: 1px solid var(--admin-border);
  border-radius: 9px;
  background: var(--admin-accent-soft);
  color: var(--admin-accent);
  font-size: 15px;
  font-weight: 650;
}

.friends-logo img {
  width: 100%;
  height: 100%;
  padding: 4px;
  object-fit: contain;
}

.friends-copy {
  display: grid;
  min-width: 0;
  flex: 1;
  gap: 1px;
}

.friends-name {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
}

.friends-name strong,
.friends-domain {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.friends-name strong {
  font-size: 14px;
  font-weight: 600;
}

.friends-domain {
  color: var(--admin-text-muted);
  font-size: 12px;
}

.friends-badge {
  flex: 0 0 auto;
  padding: 0 7px;
  border: 1px solid var(--admin-border-strong);
  border-radius: 999px;
  color: var(--admin-text-muted);
  font-size: 11px;
  line-height: 18px;
}

.friends-badge-warning {
  border-color: color-mix(in srgb, var(--admin-warning) 45%, transparent);
  color: var(--admin-warning);
}

.friends-summary .friends-chevron {
  width: 16px;
  height: 16px;
  color: var(--admin-text-muted);
  transition: transform 160ms ease;
}

.friends-item-open .friends-chevron {
  transform: rotate(180deg);
}

.friends-delete {
  display: grid;
  width: 36px;
  height: 36px;
  flex: 0 0 auto;
  place-items: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
  cursor: pointer;
}

.friends-delete svg {
  width: 16px;
  height: 16px;
  color: var(--admin-text-muted);
}

.friends-delete:hover {
  background: color-mix(in srgb, var(--admin-danger) 12%, transparent);
}

.friends-delete:hover svg {
  color: var(--admin-danger);
}

.friends-confirm {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px 20px;
  padding: 12px 14px;
  border-top: 1px solid var(--admin-border);
  background: color-mix(in srgb, var(--admin-danger) 8%, var(--admin-surface));
}

.friends-confirm p {
  min-width: 0;
  margin: 0;
  font-size: 13px;
  overflow-wrap: anywhere;
}

.friends-confirm > div {
  display: flex;
  flex: 0 0 auto;
  gap: 8px;
}

.friends-confirm .friends-confirm-delete {
  border-color: var(--admin-danger);
  color: var(--admin-danger);
}

.friends-panel {
  padding: 4px 18px 10px;
  border-top: 1px solid var(--admin-border);
}

.friends-panel :deep(.admin-field-list > :last-child) {
  border-bottom: 0;
}

.friends-empty {
  display: grid;
  justify-items: center;
  margin-top: 16px;
  padding: 40px 20px;
  border: 1px dashed var(--admin-border-strong);
  border-radius: 10px;
  text-align: center;
}

.friends-empty > svg {
  width: 26px;
  height: 26px;
  color: var(--admin-text-muted);
}

.friends-empty h3 {
  margin: 12px 0 0;
  font-size: 15px;
  font-weight: 650;
}

.friends-empty p {
  margin: 4px 0 16px;
  color: var(--admin-text-muted);
  font-size: 13px;
}

@media (max-width: 760px) {
  .friends-delete {
    width: 44px;
    height: 44px;
  }

  .friends-row {
    padding-right: 4px;
  }

  .friends-confirm {
    align-items: stretch;
    flex-direction: column;
  }

  .friends-confirm .admin-command {
    flex: 1;
    justify-content: center;
  }

  .friends-panel {
    padding-inline: 14px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .friends-row,
  .friends-summary .friends-chevron {
    transition: none;
  }
}
</style>
