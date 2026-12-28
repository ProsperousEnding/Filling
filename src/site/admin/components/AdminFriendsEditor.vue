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

    <ul v-if="rows.length > 0" class="friends-list">
      <template v-for="friend in rows" :key="friend.deleted ? 'deleted' : friend.index">
        <li v-if="friend.deleted" class="friends-undo">
          <p id="friends-undo-text">已删除「{{ friend.title }}」</p>
          <button
            ref="undoButton"
            type="button"
            class="admin-command"
            aria-label="撤销删除"
            aria-describedby="friends-undo-text"
            @click="undoDelete"
          >
            <Undo2 aria-hidden="true" />
            撤销
          </button>
          <button
            type="button"
            class="friends-delete"
            aria-label="关闭删除提示"
            title="关闭"
            @click="dismissUndo"
          >
            <X aria-hidden="true" />
          </button>
        </li>
        <li
          v-else
          :id="rowId(friend.index)"
          class="friends-item"
          :class="{ 'friends-item-open': friend.index === expandedIndex }"
        >
          <div class="friends-row">
            <button
              :id="summaryId(friend.index)"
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
                <span class="friends-domain">
                  {{ friend.domain || '尚未填写网址' }}
                  <template v-if="friend.description"> · {{ friend.description }}</template>
                </span>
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
              确定删除「{{ friend.title }}」吗？删除后可在原位置撤销。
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

          <div
            v-if="friend.index === expandedIndex"
            :id="panelId(friend.index)"
            class="friends-panel"
            role="group"
            :aria-label="`编辑 ${friend.title}`"
            @keydown.esc="finishOnEscape"
          >
            <AdminConfigFields
              :model-value="modelValue[friend.index]"
              :root-model="rootModel"
              :path="`links.friend_links.${friend.index}`"
              @update:model-value="updateFriend(friend.index, $event)"
            />
            <footer class="friends-panel-footer">
              <p>点“完成”收起编辑，修改会保留在草稿中。</p>
              <button v-if="isUntouched(friend.index)" type="button" class="admin-command" @click="cancelAdd">
                取消添加
              </button>
              <button type="button" class="admin-command admin-command-primary" @click="finishEditing">
                <Check aria-hidden="true" />
                完成
              </button>
            </footer>
          </div>
        </li>
      </template>
    </ul>

    <div v-if="modelValue.length > 0 && visibleFriends.length === 0" class="friends-empty" role="status">
      <Search aria-hidden="true" />
      <h3>没有找到相关友链</h3>
      <p>换个关键词试试，或清除搜索查看全部。</p>
      <button type="button" class="admin-command" @click="clearSearch">清除搜索</button>
    </div>

    <div v-if="modelValue.length === 0" class="friends-empty">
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
import { computed, inject, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { Check, ChevronDown, Link2, Plus, Search, Trash2, Undo2, X } from '@lucide/vue'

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
const view = inject('adminFriendView', null)
const query = ref(view?.value?.query || '')
// A single link opens right away; a longer list starts closed so it can be scanned.
const expandedIndex = ref(
  view?.value ? locateFriend(props.modelValue, view.value.expanded) : props.modelValue.length === 1 ? 0 : -1
)
// The last edited row stays listed even when it no longer matches the search.
const pinnedIndex = ref(locateFriend(props.modelValue, view?.value?.pinned))
const deletedFriend = ref(null)
const undoButton = ref(null)
let ownUpdate = ''
const deletingIndex = ref(-1)
const addButton = ref(null)
const searchInput = ref(null)
const failedLogos = reactive(new Set())

const rootModel = computed(() => ({ friend_links: props.modelValue }))

function friendKey(item) {
  return item ? { url: item.url, name: item.name } : null
}

function locateFriend(links, key) {
  if (!key) return -1
  const exact = links.findIndex(item => item.url === key.url && item.name === key.name)
  if (exact !== -1 || !key.url) return exact
  const matches = links.filter(item => item.url === key.url)
  return matches.length === 1 ? links.indexOf(matches[0]) : -1
}

onBeforeUnmount(() => {
  if (!view) return
  view.value = {
    query: query.value,
    expanded: friendKey(props.modelValue[expandedIndex.value]),
    pinned: friendKey(props.modelValue[pinnedIndex.value])
  }
})

const friends = computed(() =>
  props.modelValue.map((item, index) => {
    const name = text(item?.name)
    const url = text(item?.url)
    const domain = getDomain(url)
    const title = name || domain || '新友链'
    const description = text(item?.description)
    const tags = Array.isArray(item?.tags) ? item.tags : []

    return {
      index,
      title,
      domain,
      description,
      logo: resolveLogo(text(item?.avatar_url)),
      initial: Array.from(title)[0].toUpperCase(),
      incomplete: !name || !url,
      hidden: item?.enabled === false,
      searchText: [name, url, description, ...tags].join('\n').toLowerCase()
    }
  })
)

// Keep the open item visible so editing its name cannot filter it away.
const visibleFriends = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  if (!keyword) return friends.value
  return friends.value.filter(
    friend =>
      friend.index === expandedIndex.value ||
      friend.index === pinnedIndex.value ||
      friend.searchText.includes(keyword)
  )
})

// The undo notice takes the place of the deleted row.
const rows = computed(() => {
  const deleted = deletedFriend.value
  if (!deleted) return visibleFriends.value
  const position = visibleFriends.value.findIndex(friend => friend.index >= deleted.index)
  return visibleFriends.value.toSpliced(position < 0 ? visibleFriends.value.length : position, 0, {
    deleted: true,
    title: deleted.title
  })
})

const summary = computed(() => {
  if (props.modelValue.length === 0) return '展示在友链页面的网站'
  if (query.value.trim()) return `显示 ${visibleFriends.value.length} / ${props.modelValue.length} 个网站`
  return `共 ${props.modelValue.length} 个网站`
})

watch(
  () => props.modelValue,
  (links, previous) => {
    deletingIndex.value = -1
    if (JSON.stringify(links) === ownUpdate) return
    // Reset, reload or source edits: saved positions may now belong to other links.
    if (JSON.stringify(links) === JSON.stringify(previous)) return
    deletedFriend.value = null
    expandedIndex.value = locateFriend(links, friendKey(previous[expandedIndex.value]))
    pinnedIndex.value = locateFriend(links, friendKey(previous[pinnedIndex.value]))
  }
)

function updateList(links) {
  ownUpdate = JSON.stringify(links)
  emit('update:modelValue', links)
}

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

function rowId(index) {
  return `friends-row-${index}`
}

function summaryId(index) {
  return `friends-summary-${index}`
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
  pinnedIndex.value = -1
  deletingIndex.value = -1
}

function clearSearch() {
  updateQuery('')
  focusElement(() => searchInput.value)
}

// Opening or closing a form above must not move the row the user is working with.
async function changeInPlace(index, change) {
  const top = document.getElementById(summaryId(index))?.getBoundingClientRect().top
  change()
  await nextTick()
  // Measure the item afterwards, because the header of an open one may be stuck to the window.
  const row = document.getElementById(rowId(index))
  if (row && top !== undefined) {
    window.scrollBy({ top: row.getBoundingClientRect().top - top, behavior: 'instant' })
  }
}

async function toggleFriend(index) {
  if (expandedIndex.value === index) return finishEditing()
  await changeInPlace(index, () => {
    deletingIndex.value = -1
    expandedIndex.value = index
    pinnedIndex.value = index
  })
  // Near the bottom of the window the form would open out of sight.
  const row = document.getElementById(rowId(index))
  if (row && row.getBoundingClientRect().top > window.innerHeight * 0.55) {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    row.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'instant' : 'smooth' })
  }
}

async function finishEditing() {
  const index = expandedIndex.value
  await changeInPlace(index, () => {
    deletingIndex.value = -1
    expandedIndex.value = -1
    pinnedIndex.value = index
  })
  document.getElementById(summaryId(index))?.focus()
}

function finishOnEscape(event) {
  // Escape first belongs to the input method and to open select menus.
  if (event.isComposing || event.keyCode === 229 || event.target.tagName === 'SELECT') return
  event.preventDefault()
  finishEditing()
}

// Resolves once the row's fields are rendered, so diagnostics can scroll to them.
function reveal(index) {
  if (!Number.isInteger(index) || !props.modelValue[index]) return nextTick()
  query.value = ''
  deletingIndex.value = -1
  expandedIndex.value = index
  pinnedIndex.value = index
  return nextTick()
}

function addFriend() {
  // Reopen an unfinished entry instead of piling up blank ones.
  const blankIndex = props.modelValue.findIndex(item => !text(item?.name) && !text(item?.url))
  const index = blankIndex >= 0 ? blankIndex : props.modelValue.length

  deletingIndex.value = -1
  if (blankIndex < 0) {
    updateList([...props.modelValue, getArrayItemTemplate('links.friend_links')])
  }
  nextTick(() => {
    expandedIndex.value = index
    pinnedIndex.value = index
    focusElement(() => document.getElementById(`admin-field-links-friend_links-${index}-name`))
  })
}

function isUntouched(index) {
  return (
    JSON.stringify(props.modelValue[index]) === JSON.stringify(getArrayItemTemplate('links.friend_links'))
  )
}

function cancelAdd() {
  removeFriend(expandedIndex.value)
  focusElement(() => addButton.value)
}

function updateFriend(index, nextItem) {
  updateList(props.modelValue.map((item, itemIndex) => (itemIndex === index ? nextItem : item)))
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

function removeFriend(index) {
  if (expandedIndex.value === index) expandedIndex.value = -1
  else if (expandedIndex.value > index) expandedIndex.value -= 1
  pinnedIndex.value = expandedIndex.value
  deletingIndex.value = -1
  if (deletedFriend.value?.index > index) deletedFriend.value.index -= 1
  updateList(props.modelValue.filter((_, itemIndex) => itemIndex !== index))
}

function confirmDelete() {
  const index = deletingIndex.value
  if (index < 0) return

  const deleted = { index, item: props.modelValue[index], title: friends.value[index].title }
  removeFriend(index)
  deletedFriend.value = deleted
  focusElement(() => [undoButton.value].flat()[0])
}

function undoDelete() {
  const { index, item } = deletedFriend.value
  deletedFriend.value = null
  if (expandedIndex.value >= index) expandedIndex.value += 1
  pinnedIndex.value = index
  updateList(props.modelValue.toSpliced(index, 0, item))
  focusElement(() => document.getElementById(summaryId(index)))
}

function dismissUndo() {
  const { index } = deletedFriend.value
  const next = visibleFriends.value.find(friend => friend.index >= index) || visibleFriends.value.at(-1)
  deletedFriend.value = null
  focusElement(() => (next && document.getElementById(summaryId(next.index))) || addButton.value)
}

defineExpose({ reveal })
</script>

<style scoped>
.friends-editor {
  --friends-sticky-top: 0px;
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
  /* Unlike hidden, clip lets the open row stick to the window. */
  overflow: clip;
  border: 1px solid var(--admin-border);
  border-radius: 10px;
  background: var(--admin-surface);
  list-style: none;
}

.friends-list > li + li {
  border-top: 1px solid var(--admin-border);
}

.friends-item {
  scroll-margin-top: var(--friends-sticky-top);
}

/* Keep the name of the link in view while its long form scrolls. */
.friends-item-open > .friends-row {
  position: sticky;
  z-index: 1;
  top: var(--friends-sticky-top);
}

.friends-undo {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 10px 10px 14px;
  background: var(--admin-accent-soft);
}

.friends-undo p {
  min-width: 0;
  flex: 1;
  margin: 0;
  font-size: 13px;
  overflow-wrap: anywhere;
}

.friends-undo .admin-command {
  flex: 0 0 auto;
}

.friends-undo .friends-delete:hover {
  background: var(--admin-surface-muted);
}

.friends-undo .friends-delete:hover svg {
  color: var(--admin-text);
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

/* Room for the pinned row above and the publish bar below when tabbing. */
.friends-panel :deep(:is(input, select, textarea, button)) {
  scroll-margin: calc(var(--friends-sticky-top) + 72px) 0 110px;
}

.friends-panel :deep(.admin-field-list > :last-child) {
  border-bottom: 0;
}

.friends-panel-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 4px;
  padding: 14px 0 8px;
  border-top: 1px solid var(--admin-border);
}

.friends-panel-footer p {
  min-width: 0;
  flex: 1;
  margin: 0;
  color: var(--admin-text-muted);
  font-size: 13px;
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
  /* Below the sticky page switcher. */
  .friends-editor {
    --friends-sticky-top: 65px;
  }

  .friends-panel-footer {
    flex-wrap: wrap;
  }

  .friends-panel-footer p {
    flex-basis: 100%;
  }

  .friends-panel-footer .admin-command {
    min-height: 44px;
    flex: 1;
    justify-content: center;
  }

  .friends-undo .admin-command {
    min-height: 44px;
  }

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
