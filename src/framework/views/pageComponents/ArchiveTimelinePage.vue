<template>
  <div v-if="sections.length" class="archive-timeline-page">
    <section v-for="section in sections" :key="section.key" class="archive-panel">
      <h2 v-if="section.year" class="archive-year">
        <RouterLink :to="section.year.to" class="archive-year-link">
          <CalendarDays :size="20" aria-hidden="true" />
          <span>{{ section.year.title }}</span>
          <span class="archive-year-count">{{ section.year.description }}</span>
          <ChevronRight :size="16" aria-hidden="true" />
        </RouterLink>
      </h2>

      <div v-if="section.days.length" class="archive-timeline">
        <div v-for="day in section.days" :key="day.date" class="archive-day">
          <div class="archive-day-stamp">
            <span class="archive-day-dot" aria-hidden="true"></span>
            <time v-if="day.date" class="archive-day-date" :datetime="day.date">
              {{ formatArticleDate(day.date, 'short') }}
            </time>
            <span v-else class="archive-day-date">未注明日期</span>
          </div>
          <div class="archive-day-panel">
            <component
              :is="resolveMenuItemTag(item)"
              v-for="item in day.items"
              :key="item.key"
              v-bind="getMenuItemTargetProps(item)"
              :target="item.external ? '_blank' : undefined"
              :rel="item.external ? 'noreferrer' : undefined"
              class="archive-article-row"
            >
              <span class="archive-article-main">
                <span class="archive-article-title">{{ item.title }}</span>
                <span v-if="!section.year && item.description" class="archive-article-description">
                  {{ item.description }}
                </span>
              </span>
              <span v-if="item.category?.label" class="archive-article-category">{{ item.category.label }}</span>
              <ChevronRight :size="15" class="archive-article-arrow" aria-hidden="true" />
            </component>
          </div>
        </div>
      </div>
    </section>
  </div>
  <div v-else class="theme-empty-state py-8 text-center">
    <p class="theme-empty-text">{{ page.emptyText || '这里还没有归档内容。' }}</p>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { CalendarDays, ChevronRight } from '@lucide/vue'
import { formatArticleDate } from '../../utils/articleMeta'
import { getMenuItemTargetProps, resolveMenuItemTag } from './menuPageItemPresentation'

const props = defineProps({
  page: {
    type: Object,
    required: true
  }
})

function groupByDay(items = []) {
  const groups = new Map()
  for (const item of items) {
    if (!item.title) continue
    const date = item.date || ''
    if (!groups.has(date)) groups.set(date, [])
    groups.get(date).push(item)
  }
  return Array.from(groups, ([date, items]) => ({ date, items }))
}

const sections = computed(() => {
  const items = props.page.items
  if (items[0]?.kind === 'archive') {
    return items.map(year => ({ key: year.key, year, days: groupByDay(year.previews) }))
  }

  const days = groupByDay(items)
  return days.length ? [{ key: 'year', days }] : []
})
</script>

<style scoped>
.archive-timeline-page {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.25rem;
}

.archive-panel {
  background: var(--theme-card-surface, var(--theme-panel-background));
  border: 1px solid var(--theme-border);
  border-radius: var(--theme-radius-panel);
  padding: 0.5rem;
}

.archive-year {
  margin: 0;
  font-size: var(--font-size-lg);
  line-height: 1.5;
}

.archive-year-link,
.archive-article-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.875rem;
  border-radius: var(--theme-radius-item);
  color: var(--theme-heading-color);
  text-decoration: none;
  transition: background-color var(--theme-motion-fast), color var(--theme-motion-fast);
}

.archive-year-link {
  font-weight: var(--font-weight-semibold);
}

.archive-year-link svg:first-child {
  color: var(--theme-link);
}

.archive-year-count,
.archive-article-category {
  color: var(--theme-text-soft);
  margin-left: auto;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-regular);
}

.archive-year-link svg:last-child,
.archive-article-arrow {
  color: var(--theme-text-soft);
  flex-shrink: 0;
}

.archive-timeline {
  --axis: 1.5rem;
  position: relative;
  padding-block: 0.5rem;
}

.archive-timeline::before {
  content: '';
  position: absolute;
  left: var(--axis);
  top: 2rem;
  bottom: 1.5rem;
  width: 1px;
  background: var(--theme-border);
}

.archive-day {
  display: grid;
  grid-template-columns: 7.5rem minmax(0, 1fr);
  align-items: start;
}

.archive-day + .archive-day {
  margin-top: 1rem;
}

.archive-day-stamp {
  display: flex;
  align-items: center;
  position: relative;
  padding-left: calc(var(--axis) + 1rem);
  min-height: 3rem;
  color: var(--theme-text-soft);
  font-size: 0.8125rem;
  font-weight: var(--font-weight-medium);
  font-variant-numeric: tabular-nums;
  line-height: 1.5;
}

.archive-day-dot {
  position: absolute;
  left: var(--axis);
  margin-left: -4px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--theme-link);
}

.archive-article-row {
  min-height: 3rem;
  font-size: var(--font-size-sm);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.archive-article-main {
  min-width: 0;
}

.archive-article-title,
.archive-article-description {
  display: block;
}

.archive-article-description {
  color: var(--theme-text-soft);
  font-size: 0.8125rem;
  line-height: 1.6;
  margin-top: 0.25rem;
  font-weight: var(--font-weight-regular);
}

.archive-article-category {
  max-width: 32%;
  flex-shrink: 0;
}

.archive-panel a:is(:hover, :focus-visible) {
  color: var(--theme-link);
  background: var(--theme-accent-softer);
}

.archive-panel a:focus-visible {
  outline: 2px solid var(--theme-link);
  outline-offset: 1px;
}

@media (max-width: 760px) {
  .archive-timeline {
    --axis: 0.875rem;
  }

  .archive-day {
    grid-template-columns: minmax(0, 1fr);
  }

  .archive-day-stamp {
    min-height: 2rem;
  }

  .archive-timeline::before {
    top: 1.5rem;
  }

  .archive-day-panel {
    margin-left: calc(var(--axis) + 0.5rem);
  }

  .archive-article-row,
  .archive-year-link {
    gap: 0.5rem;
    padding: 0.625rem 0.5rem;
  }

  .archive-article-arrow {
    display: none;
  }
}
</style>
