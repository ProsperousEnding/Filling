<template>
  <div class="admin-metrics">
    <button v-for="metric in metrics" :key="metric.title" type="button" @click="emit('open', metric.id)">
      <span class="admin-metric-caption">
        <component :is="metric.icon" aria-hidden="true" />{{ metric.title }}
      </span>
      <span class="admin-metric-value">{{ metric.value }}<ChevronRight aria-hidden="true" /></span>
    </button>
  </div>
  <div class="admin-dashboard-grid">
    <section class="admin-card admin-recent">
      <header class="admin-card-header">
        <h2>最近文章</h2>
        <button type="button" class="admin-link" @click="emit('open', 'articles')">
          全部文章 <ArrowRight />
        </button>
      </header>
      <AdminArticles :articles="articles" :repository="repository" compact />
    </section>
    <div class="admin-dashboard-side">
      <section class="admin-card">
        <header class="admin-card-header">
          <h2>最近发布</h2>
          <button type="button" class="admin-link" @click="emit('open', 'history')">
            查看记录 <ArrowRight />
          </button>
        </header>
        <div class="admin-run-preview">
          <span class="admin-run-badge" :data-state="deployment?.conclusion">{{ status }}</span>
          <p v-if="deployment">{{ deployment.title }}</p>
          <time v-if="deployment">{{ date }}</time>
          <p v-else-if="!busy">可在发布记录中刷新进度。</p>
        </div>
      </section>
      <section class="admin-card">
        <header class="admin-card-header"><h2>常用操作</h2></header>
        <button
          v-for="action in actions"
          :key="action.id"
          type="button"
          class="admin-shortcut"
          @click="emit('open', action.id)"
        >
          <component :is="action.icon" aria-hidden="true" />{{ action.label
          }}<ChevronRight aria-hidden="true" />
        </button>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import {
  ArrowRight,
  ChevronRight,
  FileText,
  Link2,
  Map,
  Megaphone,
  Palette,
  PencilLine,
  UserRound
} from '@lucide/vue'
import AdminArticles from './AdminArticles.vue'

const props = defineProps({
  articles: { type: Array, required: true },
  repository: Object,
  deployment: Object,
  busy: Boolean,
  date: String,
  status: String,
  files: { type: Array, required: true },
  dirty: { type: Array, required: true }
})
const emit = defineEmits(['open'])
const has = key => props.files.some(file => file.key === key)
const metrics = computed(() => [
  { id: 'articles', icon: FileText, title: '已发布文章', value: props.articles.length },
  ...(has('links')
    ? [
        {
          id: 'links',
          icon: Link2,
          title: '友情链接',
          value: props.files.find(file => file.key === 'links').model.friend_links?.length || 0
        }
      ]
    : []),
  { id: 'history', icon: PencilLine, title: '待发布设置', value: props.dirty.length }
])
const actions = computed(() =>
  [
    { id: 'profile', icon: UserRound, label: '修改个人资料' },
    { id: 'menus', icon: Map, label: '调整导航菜单', file: 'site' },
    { id: 'theme', icon: Palette, label: '更换主题' },
    { id: 'announcement', icon: Megaphone, label: '编辑公告' }
  ].filter(action => has(action.file || action.id))
)
</script>
