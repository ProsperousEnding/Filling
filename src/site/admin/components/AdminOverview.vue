<template>
  <div class="admin-metrics">
    <component
      v-for="metric in metrics"
      :is="metric.id ? 'button' : 'div'"
      :key="metric.title"
      class="admin-metric"
      :class="{ 'admin-metric-pending': metric.id === 'review' }"
      :type="metric.id ? 'button' : undefined"
      @click="metric.id === 'review' ? emit('review') : metric.id && emit('open', metric.id)"
    >
      <span class="admin-metric-caption">
        <component :is="metric.icon" aria-hidden="true" />{{ metric.title }}
      </span>
      <span class="admin-metric-value"
        >{{ metric.value }}<ChevronRight v-if="metric.id" aria-hidden="true"
      /></span>
    </component>
  </div>
  <div class="admin-dashboard-grid">
    <section class="admin-card admin-recent">
      <header class="admin-card-header">
        <h2>最近文章</h2>
        <button type="button" class="admin-link" @click="emit('open', 'articles')">
          全部文章 <ArrowRight />
        </button>
      </header>
      <AdminArticles
        :articles="articles"
        :repository="repository"
        :can-edit-cover="has('cover')"
        compact
        @edit-cover="emit('edit-cover', $event)"
      />
    </section>
    <div class="admin-dashboard-side">
      <section v-if="localAdmin" class="admin-card">
        <header class="admin-card-header"><h2>本地项目</h2></header>
        <div class="admin-run-preview">
          <p>保存后生效，仅写入本地项目。</p>
        </div>
      </section>
      <section v-else class="admin-card">
        <header class="admin-card-header">
          <h2>最近发布</h2>
          <button type="button" class="admin-link" @click="emit('open', 'history')">
            查看记录 <ArrowRight />
          </button>
        </header>
        <div class="admin-run-preview admin-deployment-preview">
          <a
            v-if="showSeparateSubmission"
            class="admin-submission"
            :href="submission.url"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span class="admin-run-badge" :data-state="submission.conclusion">
              本次提交 · {{ deploymentStatus(submission) }}
            </span>
            <span class="admin-link">{{ submission.title || submission.name }} <ArrowUpRight /></span>
          </a>
          <div v-if="error" class="admin-request-error" role="alert">
            <span>读取发布记录失败。{{ error }}</span>
            <button type="button" class="admin-command" :disabled="busy" @click="emit('retry')">重试</button>
          </div>
          <span v-if="status" class="admin-run-badge" :data-state="deployment?.conclusion">
            {{ showSeparateSubmission ? '最近发布 · ' : '' }}{{ status }}
          </span>
          <a
            v-if="deployment"
            class="admin-link"
            :href="deployment.url"
            target="_blank"
            rel="noopener noreferrer"
          >
            {{ deployment.title || deployment.name }}
          </a>
          <time v-if="deployment">{{ date }}</time>
          <p v-else-if="!busy && !error">可在发布记录中刷新进度。</p>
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
  ArrowUpRight,
  ChevronRight,
  FileText,
  Link2,
  Map,
  Megaphone,
  Palette,
  PencilLine,
  UserRound
} from '@lucide/vue'
import { localAdmin } from '../adminApi.js'
import { deploymentStatus } from '../adminSections.js'
import AdminArticles from './AdminArticles.vue'

const props = defineProps({
  articles: { type: Array, required: true },
  repository: Object,
  deployment: Object,
  submission: Object,
  busy: Boolean,
  error: String,
  date: String,
  status: String,
  files: { type: Array, required: true },
  dirty: { type: Array, required: true }
})
const emit = defineEmits(['open', 'review', 'edit-cover', 'retry'])
const showSeparateSubmission = computed(
  () => props.submission && props.submission.id !== props.deployment?.id
)
const has = key => props.files.some(file => file.key === key)
const metrics = computed(() => [
  { id: 'articles', icon: FileText, title: '已发布文章', value: props.articles.length },
  ...(has('links')
    ? [
        {
          id: 'links',
          icon: Link2,
          title: '友情链接',
          value: props.files.find(file => file.key === 'links').model?.friend_links?.length ?? '—'
        }
      ]
    : []),
  {
    id: props.dirty.length ? 'review' : '',
    icon: PencilLine,
    title: localAdmin ? '待保存设置' : '待发布设置',
    value: props.dirty.length
  }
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
