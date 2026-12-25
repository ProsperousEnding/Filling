<template>
  <aside class="admin-navigation" aria-label="管理导航">
    <label class="admin-nav-search">
      <Search aria-hidden="true" />
      <input
        v-model="query"
        type="search"
        placeholder="查找设置"
        aria-label="查找设置"
        @keydown.esc="query = ''"
        @keydown.enter.prevent="matches.length && go(matches[0].id)"
      />
    </label>
    <div v-if="keyword" class="admin-nav-group">
      <h2>搜索结果</h2>
      <button
        v-for="item in matches"
        :key="item.id"
        type="button"
        class="admin-nav-item"
        @click="go(item.id)"
      >
        {{ item.title }} <ChevronRight aria-hidden="true" />
      </button>
      <p v-if="!matches.length" class="admin-nav-empty">没有找到相关设置</p>
    </div>
    <template v-else>
      <div v-for="group in groups" :key="group.title" class="admin-nav-group">
        <h2>{{ group.title }}</h2>
        <template v-for="item in group.items" :key="item.id">
          <a
            v-if="item.id === 'gallery'"
            class="admin-nav-item"
            :href="galleryUrl"
            target="_blank"
            rel="noopener"
          >
            <Images aria-hidden="true" /><span>图片库</span><ArrowUpRight aria-hidden="true" />
          </a>
          <button
            v-else
            type="button"
            class="admin-nav-item"
            :class="{ 'admin-nav-item-active': item.tabs.some(tab => tab.id === current) }"
            :aria-current="item.tabs.some(tab => tab.id === current) ? 'page' : undefined"
            @click="go(item.tabs[0].id)"
          >
            <component :is="icons[item.id]" aria-hidden="true" />
            <span>{{ item.title }}</span>
            <i v-if="item.tabs.some(tab => dirty.includes(tab.id))" aria-label="有未发布修改" />
          </button>
        </template>
      </div>
    </template>
  </aside>

  <div class="admin-mobile-file-select">
    <label for="admin-current-file">前往</label>
    <select id="admin-current-file" class="admin-control" :value="current" @change="go($event.target.value)">
      <optgroup v-for="group in groups" :key="group.title" :label="group.title">
        <option v-for="tab in group.items.flatMap(item => item.tabs)" :key="tab.id" :value="tab.id">
          {{ tab.title }}{{ dirty.includes(tab.id) ? ' · 未发布' : '' }}
        </option>
      </optgroup>
    </select>
    <a class="admin-icon-command" :href="galleryUrl" aria-label="图片库" target="_blank" rel="noopener">
      <Images aria-hidden="true" />
    </a>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import {
  ArrowUpRight,
  ChevronRight,
  Files,
  History,
  Image,
  Images,
  LayoutDashboard,
  Link2,
  Megaphone,
  PanelsTopLeft,
  Puzzle,
  Search,
  Settings2,
  SwatchBook
} from '@lucide/vue'

const props = defineProps({
  current: { type: String, required: true },
  groups: { type: Array, required: true },
  dirty: { type: Array, required: true },
  galleryUrl: { type: String, required: true }
})
const emit = defineEmits(['select'])
const icons = {
  overview: LayoutDashboard,
  articles: Files,
  links: Link2,
  announcement: Megaphone,
  site: Settings2,
  menus: PanelsTopLeft,
  theme: SwatchBook,
  cover: Image,
  plugins: Puzzle,
  history: History
}
const query = ref('')
const keyword = computed(() => query.value.trim().toLowerCase())
const matches = computed(() =>
  props.groups.flatMap(group =>
    group.items.flatMap(item =>
      item.tabs.filter(tab =>
        [item.title, tab.title, tab.description, tab.keywords, tab.id]
          .join(' ')
          .toLowerCase()
          .includes(keyword.value)
      )
    )
  )
)
function go(id) {
  query.value = ''
  emit('select', id)
}
</script>
