<template>
  <div class="articles" :class="{ 'articles-compact': compact }">
    <div v-if="!compact && publishedArticles.length > 0" class="articles-filters">
      <div class="articles-search">
        <Search aria-hidden="true" />
        <input
          v-model="query"
          class="admin-control"
          type="search"
          placeholder="搜索标题、简介或标签"
          aria-label="搜索文章"
        />
      </div>
      <select v-model="categoryId" class="admin-control articles-category" aria-label="按分类筛选">
        <option value="">全部分类</option>
        <option v-for="category in categories" :key="category.id" :value="category.id">
          {{ category.name }}（{{ category.count }}）
        </option>
      </select>
    </div>

    <p v-if="!compact && publishedArticles.length > 0" class="articles-count" role="status">
      {{
        isFiltering ? `找到 ${filteredArticles.length} 篇文章` : `共 ${publishedArticles.length} 篇已发布文章`
      }}
    </p>

    <ul
      v-if="visibleArticles.length > 0"
      ref="list"
      class="articles-list"
      tabindex="-1"
      aria-label="文章列表"
    >
      <li v-for="article in visibleArticles" :key="article.id" class="articles-item">
        <div class="articles-copy">
          <div class="articles-title">
            <strong :title="article.title">{{ article.title }}</strong>
            <span v-if="article.sticky" class="articles-badge">置顶</span>
          </div>
          <p class="articles-meta">
            <time v-if="article.dateLabel" :datetime="article.date">{{ article.dateLabel }}</time>
            <span>{{ article.categoryName }}</span>
          </p>
        </div>
        <div class="articles-actions">
          <RouterLink
            :to="article.path"
            target="_blank"
            rel="noopener"
            class="articles-link"
            :aria-label="`查看《${article.title}》（在新标签页打开）`"
          >
            <Eye aria-hidden="true" />
            <span>查看</span>
          </RouterLink>
          <button
            v-if="canEditCover"
            type="button"
            class="articles-link"
            title="设置封面"
            :aria-label="`为《${article.title}》设置封面`"
            @click="emit('edit-cover', article.id)"
          >
            <Image aria-hidden="true" />
            <span>设置封面</span>
          </button>
          <a
            v-if="article.editUrl"
            :href="article.editUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="articles-link"
            title="在 GitHub 编辑"
            :aria-label="`在 GitHub 编辑《${article.title}》（在新标签页打开）`"
          >
            <SquarePen aria-hidden="true" />
            <span>编辑</span>
          </a>
        </div>
      </li>
    </ul>

    <div v-else-if="publishedArticles.length > 0" class="articles-empty">
      <Search aria-hidden="true" />
      <h3>没有找到相关文章</h3>
      <p>换个关键词或分类试试。</p>
      <button type="button" class="admin-command" @click="clearFilters">清除筛选</button>
    </div>

    <div v-else class="articles-empty">
      <FileText aria-hidden="true" />
      <h3>还没有已发布的文章</h3>
      <p>文章发布并上线后，会显示在这里。</p>
    </div>

    <nav v-if="!compact && pageCount > 1" class="articles-pagination" aria-label="文章分页">
      <button
        type="button"
        class="admin-icon-command"
        aria-label="上一页"
        title="上一页"
        :disabled="currentPage === 1"
        @click="changePage(currentPage - 1)"
      >
        <ChevronLeft aria-hidden="true" />
      </button>
      <span aria-live="polite">第 {{ currentPage }} / {{ pageCount }} 页</span>
      <button
        type="button"
        class="admin-icon-command"
        aria-label="下一页"
        title="下一页"
        :disabled="currentPage === pageCount"
        @click="changePage(currentPage + 1)"
      >
        <ChevronRight aria-hidden="true" />
      </button>
    </nav>
  </div>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { ChevronLeft, ChevronRight, Eye, FileText, Image, Search, SquarePen } from '@lucide/vue'
import { getArticlePath } from '@framework/utils/articleRoute.js'
import { githubContentUrl } from '../adminSections.js'

const COMPACT_LIMIT = 5
const PAGE_SIZE = 10
const UNCATEGORIZED = '未分类'

const props = defineProps({
  articles: {
    type: Array,
    default: () => []
  },
  repository: {
    type: Object,
    default: null
  },
  filters: { type: Object, default: () => ({}) },
  canEditCover: Boolean,
  compact: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['filters', 'edit-cover'])
const query = ref(props.filters.query || '')
const categoryId = ref(props.filters.categoryId || '')
const page = ref(props.filters.page || 1)
const list = ref()

async function changePage(next) {
  page.value = next
  await nextTick()
  list.value?.focus({ preventScroll: true })
  list.value?.scrollIntoView({ block: 'start', behavior: 'instant' })
}

const publishedArticles = computed(() =>
  props.articles
    .map(article => {
      const date = article.date || article.createdAt || ''
      const categoryName = article.category?.name || UNCATEGORIZED
      const tags = (article.tags || []).map(tag => tag?.name || '')
      return {
        id: article.id,
        title: article.title || article.id,
        date,
        timestamp: Date.parse(date) || 0,
        dateLabel: formatDate(date),
        categoryId: article.category?.id || UNCATEGORIZED,
        categoryName,
        sticky: article.sticky === true,
        path: getArticlePath(article),
        editUrl: githubContentUrl(props.repository, 'edit', article.sourcePath),
        searchText: [article.title, article.description, categoryName, ...tags].join('\n').toLowerCase()
      }
    })
    .sort((left, right) => right.timestamp - left.timestamp)
)

const categories = computed(() => {
  const entries = new Map()
  for (const article of publishedArticles.value) {
    const entry = entries.get(article.categoryId) || {
      id: article.categoryId,
      name: article.categoryName,
      count: 0
    }
    entry.count += 1
    entries.set(article.categoryId, entry)
  }
  return [...entries.values()].sort((left, right) => left.name.localeCompare(right.name, 'zh-CN'))
})

const isFiltering = computed(() => Boolean(query.value.trim() || categoryId.value))

const filteredArticles = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  return publishedArticles.value.filter(
    article =>
      (!categoryId.value || article.categoryId === categoryId.value) &&
      (!keyword || article.searchText.includes(keyword))
  )
})

const pageCount = computed(() => Math.max(1, Math.ceil(filteredArticles.value.length / PAGE_SIZE)))
const currentPage = computed(() => Math.min(page.value, pageCount.value))

const visibleArticles = computed(() => {
  if (props.compact) return publishedArticles.value.slice(0, COMPACT_LIMIT)
  const start = (currentPage.value - 1) * PAGE_SIZE
  return filteredArticles.value.slice(start, start + PAGE_SIZE)
})

watch([query, categoryId], () => {
  page.value = 1
})

watch([query, categoryId, page], ([query, categoryId, page]) => {
  emit('filters', { query, categoryId, page })
})

function clearFilters() {
  query.value = ''
  categoryId.value = ''
}

function formatDate(value) {
  const date = new Date(value)
  if (!value || Number.isNaN(date.getTime())) return ''
  // Date-only frontmatter is stored as UTC midnight; keep its calendar day.
  const dateOnly = /T00:00:00(?:\.000)?Z$/u.test(value) || !String(value).includes('T')
  return new Intl.DateTimeFormat('zh-CN', {
    dateStyle: 'medium',
    ...(dateOnly ? { timeZone: 'UTC' } : {})
  }).format(date)
}
</script>

<style scoped>
.articles {
  min-width: 0;
}

.articles-filters {
  display: flex;
  gap: 10px;
}

.articles-search {
  position: relative;
  min-width: 0;
  flex: 1;
}

.articles-search svg {
  position: absolute;
  top: 50%;
  left: 12px;
  width: 16px;
  height: 16px;
  color: var(--admin-text-muted);
  pointer-events: none;
  transform: translateY(-50%);
}

.articles-search .admin-control {
  padding-left: 36px;
}

.articles-category {
  width: 180px;
  flex: 0 0 auto;
}

.articles-count {
  margin: 12px 0 0;
  color: var(--admin-text-muted);
  font-size: 13px;
}

.articles-list {
  scroll-margin-top: 12px;
  margin: 12px 0 0;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--admin-border);
  border-radius: 10px;
  background: var(--admin-surface);
  list-style: none;
}

.articles-compact .articles-list {
  margin-top: 0;
}

.articles-item {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 10px 12px 16px;
  transition: background-color 160ms ease;
}

.articles-compact .articles-item {
  padding-block: 9px;
}

.articles-item + .articles-item {
  border-top: 1px solid var(--admin-border);
}

.articles-item:hover {
  background: var(--admin-surface-muted);
}

.articles-copy {
  min-width: 0;
  flex: 1;
}

.articles-title {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
}

.articles-title strong {
  overflow: hidden;
  font-size: 14px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.articles-badge {
  flex: 0 0 auto;
  padding: 0 7px;
  border-radius: 999px;
  background: var(--admin-accent-soft);
  color: var(--admin-accent);
  font-size: 11px;
  line-height: 20px;
}

.articles-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
  margin: 2px 0 0;
  color: var(--admin-text-muted);
  font-size: 12px;
}

.articles-actions {
  display: flex;
  flex: 0 0 auto;
  gap: 2px;
}

.articles-link {
  display: inline-flex;
  min-height: 36px;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  border-radius: 8px;
  color: var(--admin-text-muted);
  font-size: 13px;
  text-decoration: none;
}

.articles-link svg {
  width: 16px;
  height: 16px;
}

.articles-link:hover {
  background: var(--admin-accent-soft);
  color: var(--admin-accent);
}

.articles-link:focus-visible {
  outline: 2px solid var(--admin-accent);
  outline-offset: -2px;
}

.articles-pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  margin-top: 16px;
  color: var(--admin-text-muted);
  font-size: 13px;
}

.articles-empty {
  display: grid;
  justify-items: center;
  margin-top: 12px;
  padding: 40px 20px;
  border: 1px dashed var(--admin-border-strong);
  border-radius: 10px;
  text-align: center;
}

.articles-compact .articles-empty {
  margin-top: 0;
  padding-block: 28px;
}

.articles-empty > svg {
  width: 26px;
  height: 26px;
  color: var(--admin-text-muted);
}

.articles-empty h3 {
  margin: 12px 0 0;
  font-size: 15px;
  font-weight: 650;
}

.articles-empty p {
  margin: 4px 0 0;
  color: var(--admin-text-muted);
  font-size: 13px;
}

.articles-empty .admin-command {
  margin-top: 16px;
}

@media (max-width: 760px) {
  .articles-list {
    scroll-margin-top: 76px;
  }
  .articles-filters {
    flex-direction: column;
  }

  .articles-category {
    width: 100%;
  }

  .articles-item {
    gap: 8px;
    padding: 10px 6px 10px 14px;
  }

  .articles-title strong {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    white-space: normal;
  }

  .articles-link {
    min-width: 44px;
    min-height: 44px;
    justify-content: center;
    padding: 0;
  }

  .articles-compact .articles-link span {
    display: none;
  }

  .articles:not(.articles-compact) .articles-item {
    flex-direction: column;
    align-items: stretch;
    padding-inline: 12px;
    gap: 2px;
  }

  .articles:not(.articles-compact) .articles-actions {
    justify-content: space-between;
    flex-wrap: wrap;
  }
}

@media (prefers-reduced-motion: reduce) {
  .articles-item {
    transition: none;
  }
}
</style>
