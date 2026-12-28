<template>
  <component
    :is="mobile ? 'dialog' : 'aside'"
    ref="navigation"
    :class="mobile ? 'admin-modal nav-sheet' : 'admin-navigation'"
    :aria-label="mobile ? '切换页面' : '管理导航'"
    @close="handleSheetClose"
    @click.self="closeSheet"
  >
    <div ref="panel" class="nav-panel" @keydown="handleKeydown">
      <div class="nav-search-row">
        <div class="admin-nav-search">
          <Search aria-hidden="true" />
          <input
            ref="searchInput"
            v-model="query"
            type="search"
            placeholder="查找页面或设置"
            aria-label="查找页面或设置"
            autocomplete="off"
            enterkeyhint="go"
          />
          <button v-if="query" type="button" class="nav-clear" aria-label="清除搜索" @click="clearSearch">
            <X aria-hidden="true" />
          </button>
          <kbd v-else-if="shortcut && !sheetOpen" aria-hidden="true">{{ shortcut }}</kbd>
        </div>
        <button v-if="sheetOpen" type="button" class="nav-close" @click="closeSheet">关闭</button>
      </div>
      <p class="nav-status" role="status">{{ searchStatus }}</p>

      <div v-if="keyword" class="admin-nav-group">
        <h2>搜索结果</h2>
        <button
          type="button"
          v-for="(match, index) in matches"
          :key="match.id"
          class="admin-nav-item nav-result"
          :class="{ 'nav-result-first': index === 0 }"
          :aria-current="match.id === current ? 'page' : undefined"
          @click="go(match.id, match.fieldPath)"
        >
          <component :is="icons[match.itemId]" aria-hidden="true" />
          <span>
            {{ match.title }}
            <small v-if="match.hint">{{ match.hint }}</small>
          </span>
          <i v-if="dirty.includes(match.id)" role="img" aria-label="有待处理的修改" />
          <ChevronRight aria-hidden="true" />
        </button>
        <p v-if="!matches.length" class="admin-nav-empty">没有找到相关设置，试试更短的词。</p>
      </div>
      <template v-else>
        <div v-for="group in groups" :key="group.title" class="admin-nav-group">
          <h2>{{ group.title }}</h2>
          <template v-for="item in group.items" :key="item.id">
            <button
              type="button"
              class="admin-nav-item"
              :class="{ 'admin-nav-item-active': item === activeItem }"
              :aria-current="item === activeItem ? 'page' : undefined"
              @click="go(item.tabs[0].id)"
            >
              <component :is="icons[item.id]" aria-hidden="true" />
              <span>{{ item.title }}</span>
              <i
                v-if="item.tabs.some(tab => dirty.includes(tab.id))"
                role="img"
                aria-label="有待处理的修改"
              />
            </button>
            <div v-if="sheetOpen && item.tabs?.length > 1" class="nav-tabs">
              <button
                v-for="tab in item.tabs.filter(entry => entry.id !== item.id || entry.title !== item.title)"
                :key="tab.id"
                type="button"
                class="nav-tab"
                :aria-current="tab.id === current ? 'page' : undefined"
                @click="go(tab.id)"
              >
                {{ tab.title }}<i v-if="dirty.includes(tab.id)" role="img" aria-label="有待处理的修改" />
              </button>
            </div>
          </template>
        </div>
      </template>
    </div>
  </component>

  <div class="admin-mobile-file-select">
    <button
      ref="trigger"
      type="button"
      class="nav-trigger"
      aria-haspopup="dialog"
      :aria-expanded="sheetOpen"
      :aria-label="`切换页面，当前：${currentLabel}${dirty.length ? '，有待处理的修改' : ''}`"
      @click="openSheet()"
    >
      <Menu aria-hidden="true" />
      <span>{{ currentLabel }}</span>
      <i v-if="dirty.length" aria-hidden="true" />
      <ChevronDown aria-hidden="true" />
    </button>
    <button
      v-if="current !== 'gallery'"
      class="admin-icon-command"
      type="button"
      aria-label="图片库"
      @click="go('gallery')"
    >
      <Images aria-hidden="true" />
    </button>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  ChevronDown,
  ChevronRight,
  Files,
  History,
  Image,
  Images,
  LayoutDashboard,
  Link2,
  Megaphone,
  Menu,
  PanelsTopLeft,
  Puzzle,
  Search,
  Settings2,
  SwatchBook,
  X
} from '@lucide/vue'
import { createAdminConfigModel, getFieldLabel } from '../adminConfigModel.js'

const props = defineProps({
  current: { type: String, required: true },
  groups: { type: Array, required: true },
  dirty: { type: Array, required: true }
})
const emit = defineEmits(['select', 'locate'])
const icons = {
  overview: LayoutDashboard,
  articles: Files,
  links: Link2,
  announcement: Megaphone,
  gallery: Images,
  site: Settings2,
  menus: PanelsTopLeft,
  theme: SwatchBook,
  cover: Image,
  plugins: Puzzle,
  history: History
}
// Everyday words that the page titles and field labels do not contain.
const synonyms = {
  site: '版权 备案 网址 域名 标题',
  profile: '昵称 名字 签名 简介',
  gallery: '相册 图床 壁纸',
  theme: '颜色 配色 深色 夜间',
  comment: '留言',
  sponsor: '打赏 捐赠',
  analytics: '流量 访客',
  license: '版权 转载',
  history: '部署 上线 更新'
}

const navigation = ref(null)
const mobile = ref(false)
const panel = ref(null)
const searchInput = ref(null)
const trigger = ref(null)
const sheetOpen = ref(false)
const shortcut = ref('')
const query = ref('')
const keyword = computed(() => query.value.trim().toLowerCase())

const activeItem = computed(() =>
  props.groups.flatMap(group => group.items).find(item => item.tabs?.some(tab => tab.id === props.current))
)
const currentLabel = computed(() => {
  const item = activeItem.value
  const tab = item?.tabs.find(entry => entry.id === props.current)
  return [...new Set([item?.title, tab?.title])].filter(Boolean).join(' / ') || '选择页面'
})

function fieldLabels(value, parent) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return []
  return Object.entries(value).flatMap(([key, child]) => {
    const path = parent + '.' + key
    return [{ label: getFieldLabel(key, path), path }, ...fieldLabels(child, path)]
  })
}

// Index the labels shown in each form, so "版权" leads to the page that owns it.
const searchIndex = computed(() =>
  props.groups.flatMap(group =>
    group.items.flatMap(item => {
      return item.tabs.map(tab => {
        const model = tab.file ? createAdminConfigModel(tab.file, {}) : {}
        const owned = tab.fields
          ? Object.fromEntries(Object.entries(model).filter(([key]) => tab.fields.includes(key)))
          : model
        return {
          id: tab.id,
          itemId: item.id,
          title: tab.title,
          parent: item.title === tab.title ? '' : item.title,
          words: [item.title, tab.keywords, synonyms[tab.id], tab.description, tab.id]
            .filter(Boolean)
            .join(' '),
          fields: fieldLabels(owned, tab.file)
        }
      })
    })
  )
)
const matches = computed(() => {
  const terms = keyword.value.split(/\s+/u).filter(Boolean)
  if (!terms.length) return []
  return searchIndex.value
    .flatMap(entry => {
      const title = entry.title.toLowerCase()
      const words = (title + ' ' + entry.words).toLowerCase()
      const text = (words + ' ' + entry.fields.map(field => field.label).join(' ')).toLowerCase()
      if (!terms.every(term => text.includes(term))) return []
      const field = entry.fields.find(({ label }) => terms.some(term => label.toLowerCase().includes(term)))
      const rank = title.startsWith(terms[0])
        ? 0
        : terms.every(term => title.includes(term))
          ? 1
          : field
            ? 2
            : 3
      return [
        {
          ...entry,
          rank,
          fieldPath: rank > 1 ? field?.path : undefined,
          hint: [entry.parent, rank > 1 && field?.label].filter(Boolean).join(' · ')
        }
      ]
    })
    .sort((a, b) => a.rank - b.rank)
})
const searchStatus = computed(() => {
  if (!keyword.value) return ''
  return matches.value.length ? `找到 ${matches.value.length} 个结果` : '没有找到相关设置'
})

function go(id, fieldPath) {
  // Closing first lets the page move focus to its heading afterwards.
  closeSheet()
  query.value = ''
  if (fieldPath) emit('locate', fieldPath)
  else emit('select', id)
}

function clearSearch() {
  query.value = ''
  searchInput.value?.focus()
}

async function openSheet(search = false) {
  if (sheetOpen.value) return
  sheetOpen.value = true
  await nextTick()
  if (!mobile.value || !navigation.value) return
  navigation.value.showModal()
  // Start at the current page; focusing the search would cover the list with a keyboard.
  const currentPage = [...panel.value.querySelectorAll('[aria-current]')].at(-1)
  const target = (!search && currentPage) || searchInput.value
  target.focus({ preventScroll: true })
  if (!search) currentPage?.scrollIntoView({ block: 'center' })
}

function closeSheet() {
  if (navigation.value?.open) navigation.value.close()
}

function handleSheetClose() {
  sheetOpen.value = false
  query.value = ''
  // Safari does not focus clicked buttons, so the dialog cannot restore focus itself.
  const focused = document.activeElement
  if (!focused || focused === document.body || navigation.value?.contains(focused)) {
    trigger.value?.focus({ preventScroll: true })
  }
}

function handleKeydown(event) {
  // Enter and arrows belong to the input method while it is composing Chinese text.
  if (event.isComposing || event.keyCode === 229) return
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const inSearch = event.target === searchInput.value
  if (event.key === 'Escape') {
    if (!query.value) return
    event.preventDefault()
    clearSearch()
    return
  }
  if (inSearch && event.key === 'Enter') {
    event.preventDefault()
    if (keyword.value) panel.value.querySelector('.nav-result')?.click()
    return
  }

  const items = [...panel.value.querySelectorAll('.admin-nav-item, .nav-tab')]
  const index = items.indexOf(event.target)
  if (!inSearch && index < 0) return
  let target
  if (event.key === 'ArrowDown') target = items[index + 1]
  else if (event.key === 'ArrowUp' && !inSearch) target = items[index - 1] || searchInput.value
  else if (event.key === 'Home' && !inSearch) target = items[0]
  else if (event.key === 'End' && !inSearch) target = items.at(-1)
  else return
  event.preventDefault()
  target?.focus()
}

function handleShortcut(event) {
  const modifier = shortcut.value.startsWith('⌘')
    ? event.metaKey && !event.ctrlKey
    : event.ctrlKey && !event.metaKey
  if (!modifier || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k') return
  // Leave other open dialogs alone.
  if (!sheetOpen.value && document.querySelector('dialog[open], [aria-modal="true"]')) return
  event.preventDefault()
  if (smallScreen.matches && !sheetOpen.value) return openSheet(true)
  searchInput.value?.focus()
  searchInput.value?.select()
}

let smallScreen
function handleScreenChange() {
  if (!smallScreen.matches) {
    closeSheet()
    sheetOpen.value = false
  }
  mobile.value = smallScreen.matches
}

// Keep the current page visible in a short sidebar without scrolling the page itself.
watch(
  () => props.current,
  () => {
    if (sheetOpen.value) closeSheet()
    if (mobile.value) return
    const active = navigation.value?.querySelector('.admin-nav-item-active')
    if (!active) return
    const bounds = navigation.value.getBoundingClientRect()
    const box = active.getBoundingClientRect()
    if (box.top < bounds.top + 70 || box.bottom > bounds.bottom) {
      navigation.value.scrollTop += box.top - bounds.top - bounds.height / 2
    }
  },
  { flush: 'post' }
)

onMounted(() => {
  shortcut.value = /Mac|iPhone|iPad/u.test(navigator.platform) ? '⌘K' : 'Ctrl K'
  smallScreen = window.matchMedia('(max-width: 760px)')
  handleScreenChange()
  smallScreen.addEventListener('change', handleScreenChange)
  window.addEventListener('keydown', handleShortcut)
})

onBeforeUnmount(() => {
  smallScreen?.removeEventListener('change', handleScreenChange)
  window.removeEventListener('keydown', handleShortcut)
})
</script>

<style scoped>
.admin-navigation {
  padding-top: 0;
}

.nav-search-row {
  position: sticky;
  z-index: 1;
  top: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 22px 0 10px;
  background: var(--admin-surface);
}

.nav-search-row .admin-nav-search {
  flex: 1;
  min-width: 0;
}

.nav-search-row + .nav-status + .admin-nav-group {
  margin-top: 14px;
}

.admin-nav-search input::-webkit-search-cancel-button {
  display: none;
}

.admin-nav-search kbd {
  flex: 0 0 auto;
  font-family: inherit;
  font-size: 11px;
  white-space: nowrap;
}

.nav-clear {
  display: grid;
  flex: 0 0 auto;
  width: 24px;
  height: 24px;
  margin: -2px -4px -2px 0;
  border-radius: 6px;
  place-items: center;
}

.nav-clear:hover {
  color: var(--admin-text);
  background: var(--admin-surface-muted);
}

.admin-shell .nav-clear svg {
  width: 14px;
  height: 14px;
}

.nav-status {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.admin-nav-item:focus-visible,
.nav-tab:focus-visible {
  outline-offset: -2px;
}

.admin-nav-item > span {
  min-width: 0;
}

.nav-result small {
  display: block;
  overflow: hidden;
  color: var(--admin-text-muted);
  font-size: 12px;
  font-weight: 400;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nav-result-first {
  color: var(--admin-text);
  background: var(--admin-surface-muted);
}

.nav-sheet {
  overflow: hidden;
}

.nav-sheet .admin-nav-group h2 {
  margin: 0 10px 8px;
  color: var(--admin-text-muted);
  font-size: 12px;
  font-weight: 600;
}

.nav-sheet .nav-panel {
  max-height: inherit;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0 16px calc(20px + env(safe-area-inset-bottom));
}

@media (max-width: 760px) {
  .admin-mobile-file-select {
    position: sticky;
    z-index: 15;
    top: 0;
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 16px;
    border-bottom: 1px solid var(--admin-border);
    background: var(--admin-bg);
  }

  .admin-mobile-file-select .admin-icon-command {
    flex: none;
    width: 44px;
    height: 44px;
  }

  .nav-trigger {
    flex: 1;
    display: flex;
    min-width: 0;
    min-height: 44px;
    align-items: center;
    gap: 10px;
    padding: 8px 12px;
    border: 1px solid var(--admin-border-strong);
    border-radius: 9px;
    background: var(--admin-surface);
    font-weight: 600;
    text-align: left;
  }

  .nav-trigger span {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .nav-trigger svg {
    color: var(--admin-text-muted);
  }

  .nav-trigger i,
  .nav-tab i {
    width: 7px;
    height: 7px;
    flex: 0 0 auto;
    border-radius: 50%;
    background: var(--admin-warning);
  }

  .nav-sheet {
    height: calc(100dvh - 24px);
    border-radius: 15px 15px 0 0;
  }

  .nav-sheet .nav-panel {
    height: 100%;
  }

  .nav-search-row {
    padding-top: 16px;
  }

  .nav-sheet .admin-nav-search {
    min-height: 44px;
  }

  /* 16px keeps iOS from zooming the page when the field is focused. */
  .nav-sheet .admin-nav-search input {
    font-size: 16px;
  }

  .nav-clear {
    width: 36px;
    height: 36px;
    margin: -6px -8px -6px 0;
  }

  .nav-close {
    min-height: 44px;
    padding: 0 4px;
    color: var(--admin-accent);
  }

  .nav-sheet .admin-nav-item {
    min-height: 44px;
  }

  .nav-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding: 4px 0 10px 40px;
  }

  .nav-tab {
    display: inline-flex;
    min-height: 40px;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border: 1px solid var(--admin-border);
    border-radius: 9px;
    color: var(--admin-text-muted);
  }

  .nav-tab[aria-current] {
    border-color: var(--admin-accent);
    color: var(--admin-accent);
    font-weight: 600;
  }
}
</style>
