<template>
  <div v-if="!page.items.length" class="theme-empty-state py-8 text-center">
    <p class="theme-empty-text">{{ page.emptyText || '这个页面还没有内容。' }}</p>
  </div>

  <div v-else-if="page.key === 'tags'" class="taxonomy-index">
    <nav class="taxonomy-tag-cloud" aria-label="全部标签">
      <RouterLink v-for="tag in page.items" :key="tag.key" :to="tag.to" class="taxonomy-tag-pill">
        <span class="taxonomy-tag-name"><span class="taxonomy-hash">#</span>{{ tag.name }}</span>
        <span v-if="tag.count != null" class="taxonomy-tag-count">{{ tag.count }}</span>
      </RouterLink>
    </nav>

    <section v-if="tagEntries.length" class="taxonomy-panel">
      <h2 class="taxonomy-heading">
        <Files :size="19" aria-hidden="true" />
        相关内容
      </h2>
      <div v-for="entry in tagEntries" :key="entry.to" class="taxonomy-entry">
        <RouterLink :to="entry.to" class="taxonomy-post">
          <span>{{ entry.title }}</span>
          <time v-if="entry.date" :datetime="entry.date">{{ entry.date }}</time>
        </RouterLink>
        <div class="taxonomy-entry-tags">
          <RouterLink v-for="tag in entry.tags" :key="tag.key" :to="tag.to">{{ tag.title }}</RouterLink>
        </div>
      </div>
    </section>
  </div>

  <div v-else class="taxonomy-index">
    <section v-for="item in page.items" :key="item.key" class="taxonomy-panel">
      <h2>
        <RouterLink :to="item.to" class="taxonomy-heading taxonomy-row">
          <Folder :size="21" aria-hidden="true" />
          <span class="taxonomy-name">{{ item.title }}</span>
          <span class="taxonomy-meta">{{ item.meta }}</span>
          <ChevronRight :size="16" aria-hidden="true" />
        </RouterLink>
      </h2>
      <p v-if="item.description" class="taxonomy-description">{{ item.description }}</p>
      <RouterLink v-for="entry in item.previews" :key="entry.to" :to="entry.to" class="taxonomy-post">
        <FileText :size="16" aria-hidden="true" />
        <span>{{ entry.title }}</span>
        <time v-if="entry.date" :datetime="entry.date">{{ entry.date }}</time>
      </RouterLink>
    </section>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { ChevronRight, Files, FileText, Folder } from '@lucide/vue'

const props = defineProps({
  page: {
    type: Object,
    required: true
  }
})

// A single post can appear in several tag previews.
const tagEntries = computed(() => {
  const entries = new Map()
  for (const tag of props.page.items) {
    for (const preview of tag.previews || []) {
      if (!entries.has(preview.to)) {
        entries.set(preview.to, { ...preview, tags: [] })
      }
      entries.get(preview.to).tags.push(tag)
    }
  }

  return [...entries.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6)
})
</script>

<style scoped>
.taxonomy-index {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.25rem;
}

.taxonomy-panel {
  background: var(--theme-card-surface, var(--theme-panel-background));
  border: 1px solid var(--theme-border);
  border-radius: var(--theme-radius-panel);
  padding: 0.5rem;
}

.taxonomy-panel h2,
.taxonomy-description {
  margin: 0;
  line-height: 1.5;
}

.taxonomy-heading,
.taxonomy-post,
.taxonomy-tag-pill {
  display: flex;
  align-items: center;
  gap: 0.625rem;
}

.taxonomy-heading {
  min-height: 3rem;
  padding: 0.625rem 0.875rem;
  color: var(--theme-heading-color);
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-semibold);
}

.taxonomy-heading svg,
.taxonomy-post svg {
  flex: none;
  color: var(--theme-text-soft);
}

.taxonomy-heading svg:first-child {
  color: var(--theme-link);
}

.taxonomy-name,
.taxonomy-post span,
.taxonomy-tag-name {
  overflow-wrap: anywhere;
}

.taxonomy-description {
  padding: 0 0.875rem 0.625rem;
  font-size: var(--font-size-sm);
  color: var(--theme-text-soft);
  overflow-wrap: anywhere;
}

.taxonomy-post {
  min-height: 2.875rem;
  padding: 0.625rem 0.875rem;
  color: var(--theme-body-color);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  line-height: 1.5;
  text-wrap: balance;
}

.taxonomy-meta,
.taxonomy-post time,
.taxonomy-tag-count {
  flex: none;
  color: var(--theme-text-soft);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-regular);
  font-variant-numeric: tabular-nums;
}

.taxonomy-meta,
.taxonomy-post time {
  margin-left: auto;
}

.taxonomy-tag-cloud {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 8rem), 1fr));
  gap: 0.625rem;
}

.taxonomy-tag-pill {
  min-height: 2.5rem;
  justify-content: space-between;
  gap: 0.375rem;
  padding: 0.5rem 0.75rem;
  color: var(--theme-body-color);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  background: var(--theme-card-surface, var(--theme-panel-background));
}

.taxonomy-hash {
  margin-right: 0.25rem;
  color: var(--theme-text-soft);
  font-weight: var(--font-weight-regular);
}

.taxonomy-entry {
  padding: 0.25rem 0 0.625rem;
}

.taxonomy-entry .taxonomy-post {
  min-height: 2.25rem;
  padding-block: 0.375rem;
}

.taxonomy-entry-tags {
  display: flex;
  flex-wrap: wrap;
  padding: 0 0.875rem;
  column-gap: 0.875rem;
  row-gap: 0;
  color: var(--theme-text-soft);
  font-size: var(--font-size-xs);
  line-height: 2;
  overflow-wrap: anywhere;
}

.taxonomy-entry-tags a {
  color: inherit;
  font-weight: var(--font-weight-regular);
}

.taxonomy-index a {
  text-decoration: none;
  border-radius: var(--theme-radius-item);
  transition: color var(--theme-motion-fast), background-color var(--theme-motion-fast);
}

.taxonomy-index a:is(:hover, :focus-visible) {
  color: var(--theme-link);
}

.taxonomy-index :is(.taxonomy-post, .taxonomy-row, .taxonomy-tag-pill):is(:hover, :focus-visible) {
  background: var(--theme-accent-softer);
}

.taxonomy-index a:focus-visible {
  outline: 2px solid var(--theme-link);
  outline-offset: 1px;
}

@media (max-width: 520px) {
  .taxonomy-heading,
  .taxonomy-post,
  .taxonomy-entry-tags {
    padding-inline: 0.5rem;
  }

  .taxonomy-tag-cloud {
    gap: 0.5rem;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 7rem), 1fr));
  }

  .taxonomy-tag-pill {
    padding-inline: 0.5rem;
    font-size: 0.8125rem;
    gap: 0.25rem;
    min-height: 2.75rem;
  }

  .taxonomy-post svg {
    display: none;
  }
}
</style>
