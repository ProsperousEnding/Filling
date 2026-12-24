<template>
  <div class="guestbook-page">
    <div v-if="contentBlocks.length > 0" class="guestbook-intro theme-list-card p-5 sm:p-6">
      <p
        v-for="(block, index) in contentBlocks"
        :key="`${page.key}-intro-${index}`"
        class="guestbook-intro-copy"
      >
        {{ block }}
      </p>
    </div>

    <section
      v-if="guestbookConfig.enabled"
      class="guestbook-guide theme-list-card p-5 sm:p-6"
    >
      <div class="guestbook-guide-head">
        <p v-if="guestbookConfig.kicker && guestbookConfig.kicker !== page.title" class="guestbook-guide-kicker">
          {{ guestbookConfig.kicker }}
        </p>
        <h2 class="guestbook-guide-title">{{ guestbookConfig.title }}</h2>
        <p v-if="guestbookConfig.description" class="guestbook-guide-description">
          {{ guestbookConfig.description }}
        </p>
      </div>

      <div
        v-if="guestbookConfig.guidelines.length > 0"
        class="guestbook-guide-panel"
      >
        <h3 class="guestbook-guide-panel-title">留言建议</h3>
        <ul class="guestbook-guide-list">
          <li
            v-for="guideline in guestbookConfig.guidelines"
            :key="guideline"
            class="guestbook-guide-list-item"
          >
            {{ guideline }}
          </li>
        </ul>
      </div>

      <div v-if="guestbookConfig.template" class="guestbook-guide-panel">
        <h3 class="guestbook-guide-panel-title">留言模板</h3>
        <pre class="guestbook-guide-template">{{ guestbookConfig.template }}</pre>
      </div>

      <div
        v-if="guestbookConfig.contactUrl || guestbookConfig.contactLabel"
        class="guestbook-guide-contact"
      >
        <a
          v-if="guestbookConfig.contactUrl"
          :href="guestbookConfig.contactUrl"
          :target="guestbookConfig.contactExternal ? '_blank' : undefined"
          :rel="guestbookConfig.contactExternal ? 'noreferrer' : undefined"
          class="guestbook-guide-contact-link"
        >
          {{ guestbookConfig.contactLabel || '联系我' }}
        </a>
        <p v-else class="guestbook-guide-contact-text">
          {{ guestbookConfig.contactLabel }}
        </p>
      </div>
    </section>

    <div
      v-else
      class="theme-empty-state py-8 text-center"
    >
      <p class="theme-empty-text">留言板尚未启用。</p>
    </div>

    <CommentSection
      v-if="guestbookConfig.enabled"
      :options="commentOptions"
    />
  </div>
</template>

<script setup>
import { computed } from 'vue'
import CommentSection from '../../components/core/CommentSection.vue'
import { useConfigStore } from '../../stores/config'

defineProps({
  page: {
    type: Object,
    required: true
  },
  contentBlocks: {
    type: Array,
    default: () => []
  }
})

const configStore = useConfigStore()

const guestbookConfig = computed(() => (
  configStore.guestbookConfig || {
    enabled: false,
    kicker: '留言板',
    title: '欢迎留下你的来访足迹',
    description: '',
    guidelines: [],
    template: '',
    contactLabel: '',
    contactUrl: '',
    contactExternal: false,
    commentTitle: '开始留言',
    commentDescription: '',
    commentNotReadyText: '',
    commentOptions: {}
  }
))

const commentOptions = computed(() => (
  guestbookConfig.value.commentOptions || {
    title: guestbookConfig.value.commentTitle,
    description: guestbookConfig.value.commentDescription,
    notReadyText: guestbookConfig.value.commentNotReadyText
  }
))
</script>

<style scoped>
.guestbook-page {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.guestbook-page .theme-list-card {
  border-radius: var(--theme-radius-panel);
  box-shadow: none;
  overflow-wrap: anywhere;
}

.guestbook-intro {
  display: grid;
  gap: 0.9rem;
}

.guestbook-intro-copy {
  margin: 0;
  line-height: 1.85;
}

.guestbook-guide {
  display: grid;
  gap: 1rem;
}

.guestbook-guide-head {
  display: grid;
  gap: 0.55rem;
}

.guestbook-guide-kicker {
  margin: 0;
  color: var(--theme-text-soft);
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0;
  text-transform: uppercase;
}

.guestbook-guide-title {
  margin: 0;
  color: var(--theme-heading-color);
  font-size: 1.125rem;
  font-weight: var(--font-weight-semibold);
  line-height: 1.35;
  letter-spacing: 0;
}

.guestbook-guide-description {
  margin: 0;
  color: var(--theme-text-soft);
  line-height: 1.8;
}

.guestbook-guide-panel {
  display: grid;
  gap: 0.625rem;
}

.guestbook-guide-panel-title {
  margin: 0;
  color: var(--theme-heading-color);
  font-size: 0.95rem;
  line-height: 1.45;
  font-weight: var(--font-weight-semibold);
}

.guestbook-guide-list {
  display: grid;
  gap: 0.375rem;
  margin: 0;
  padding-left: 1.1rem;
  list-style: disc;
  line-height: 1.75;
}

.guestbook-guide-list-item::marker {
  color: var(--theme-link);
}

.guestbook-guide-template {
  margin: 0;
  padding: 0.95rem 1rem;
  border-radius: var(--theme-radius-item);
  background: var(--theme-chip-surface);
  color: var(--theme-body-color);
  font-size: 0.92rem;
  line-height: 1.75;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.guestbook-guide-contact-link {
  display: inline-flex;
  align-items: center;
  min-height: 2.5rem;
  padding: 0.5rem 0.875rem;
  border-radius: var(--theme-radius-item);
  background: var(--theme-accent-softer);
  color: var(--theme-link);
  font-size: var(--font-size-sm);
  font-weight: 600;
  text-decoration: none;
  transition: color var(--theme-motion-fast), background-color var(--theme-motion-fast);
}

.guestbook-guide-contact-link:is(:hover, :focus-visible) {
  color: var(--theme-link-hover);
  background: var(--theme-accent-soft);
}

.guestbook-guide-contact-link:focus-visible {
  outline: 2px solid var(--theme-link);
  outline-offset: 2px;
}

.guestbook-guide-contact-text {
  margin: 0;
  color: var(--theme-body-color);
  line-height: 1.8;
}

@media (max-width: 640px) {
  .guestbook-page {
    gap: 1rem;
  }

  .guestbook-guide-title {
    font-size: 1.08rem;
  }
}
</style>
