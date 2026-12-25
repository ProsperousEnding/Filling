<template>
  <div class="friend-links-page">
    <div v-if="contentBlocks.length > 0" class="friend-links-intro theme-list-card p-5 sm:p-6">
      <p
        v-for="block in contentBlocks"
        :key="block"
        class="friend-links-intro-copy"
      >
        {{ block }}
      </p>
    </div>

    <div v-if="friendLinks.length === 0" class="theme-empty-state py-8 text-center">
      <p class="theme-empty-text">{{ page.emptyText || '还没有配置友情链接。' }}</p>
    </div>

    <div
      v-else
      class="friend-links-grid"
      :style="friendLinksGridStyle"
    >
      <a
        v-for="link in friendLinks"
        :key="link.id"
        :href="link.url"
        target="_blank"
        rel="noopener noreferrer"
        class="friend-link-card theme-grid-card"
      >
        <div class="friend-link-card-head">
          <div class="friend-link-avatar-shell">
            <DeferredImage
              v-if="link.avatarUrl && !failedAvatars.has(link.avatarUrl)"
              :key="link.avatarUrl"
              native-lazy
              @error="failedAvatars.add(link.avatarUrl)"
              :src="link.avatarUrl"
              :alt="`${link.name} logo`"
              class="friend-link-avatar"
              loading="lazy"
            />
            <span v-else class="friend-link-avatar-fallback">{{ getAvatarFallback(link.name) }}</span>
          </div>

          <div class="friend-link-heading">
            <h2 class="friend-link-title">{{ link.name }}</h2>
            <p class="friend-link-host">{{ link.hostname }}</p>
          </div>
        </div>

        <p v-if="link.description" class="friend-link-description">
          {{ link.description }}
        </p>

        <div v-if="link.tags.length > 0" class="friend-link-tags">
          <span
            v-for="tag in link.tags"
            :key="`${link.id}-${tag}`"
            class="friend-link-tag"
          >
            {{ tag }}
          </span>
        </div>

        <ul v-if="link.details.length > 0" class="friend-link-details">
          <li
            v-for="detail in link.details"
            :key="`${link.id}-${detail}`"
            class="theme-inline-meta text-sm"
          >
            {{ detail }}
          </li>
        </ul>

        <div class="friend-link-action-row">
          <span class="friend-link-action">访问站点</span>
          <svg xmlns="http://www.w3.org/2000/svg" class="friend-link-action-icon" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
          </svg>
        </div>
      </a>
    </div>

    <section
      v-if="application.enabled"
      class="friend-links-application theme-list-card p-5 sm:p-6"
    >
      <div class="friend-links-application-head">
        <p class="friend-links-application-kicker">交换友链</p>
        <h2 class="friend-links-application-title">
          {{ application.title || '申请交换友链' }}
        </h2>
        <p v-if="application.description" class="friend-links-application-description">
          {{ application.description }}
        </p>
      </div>

      <div
        v-if="application.requirements.length > 0 || application.submissionFields.length > 0"
        class="friend-links-application-grid"
      >
        <div
          v-if="application.requirements.length > 0"
          class="friend-links-application-panel"
        >
          <h3 class="friend-links-application-panel-title">申请条件</h3>
          <ul class="friend-links-application-list">
            <li
              v-for="requirement in application.requirements"
              :key="`requirement-${requirement}`"
              class="friend-links-application-list-item"
            >
              {{ requirement }}
            </li>
          </ul>
        </div>

        <div
          v-if="application.submissionFields.length > 0"
          class="friend-links-application-panel"
        >
          <h3 class="friend-links-application-panel-title">提交信息</h3>
          <ul class="friend-links-application-list">
            <li
              v-for="field in application.submissionFields"
              :key="`field-${field}`"
              class="friend-links-application-list-item"
            >
              {{ field }}
            </li>
          </ul>
        </div>
      </div>

      <div v-if="application.template" class="friend-links-application-template-shell">
        <h3 class="friend-links-application-panel-title">申请模板</h3>
        <pre class="friend-links-application-template">{{ application.template }}</pre>
      </div>

      <div
        v-if="application.contactUrl || application.contactLabel"
        class="friend-links-application-contact"
      >
        <a
          v-if="application.contactUrl"
          :href="application.contactUrl"
          :target="isExternalHref(application.contactUrl) ? '_blank' : undefined"
          :rel="isExternalHref(application.contactUrl) ? 'noreferrer' : undefined"
          class="friend-links-application-contact-link"
        >
          {{ application.contactLabel || '联系我申请友链' }}
        </a>
        <p v-else class="friend-links-application-contact-text">
          {{ application.contactLabel }}
        </p>
      </div>
    </section>

    <section
      v-if="hasFooterContent"
      class="friend-links-footer theme-list-card p-5 sm:p-6"
    >
      <h2 v-if="pageConfig.footerTitle" class="friend-links-footer-title">
        {{ pageConfig.footerTitle }}
      </h2>
      <div v-if="footerContentBlocks.length > 0" class="friend-links-footer-copy">
        <p
          v-for="block in footerContentBlocks"
          :key="block"
          class="friend-links-footer-paragraph"
        >
          {{ block }}
        </p>
      </div>
      <div
        v-if="pageConfig.footerHtml"
        class="friend-links-footer-html"
        v-html="pageConfig.footerHtml"
      />
    </section>
  </div>
</template>

<script setup>
import { computed, reactive } from 'vue'
import DeferredImage from '../../components/core/DeferredImage.vue'
import { useConfigStore } from '../../stores/config'
import { useBlogBaseUrl } from '../../runtime/runtimeContext'

const props = defineProps({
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
const baseUrl = useBlogBaseUrl()
const failedAvatars = reactive(new Set())

const pageConfig = computed(() => ({
  columns: normalizeColumnCount(configStore.friendLinksPageConfig?.columns, 2, 1, 4),
  wideColumns: normalizeColumnCount(configStore.friendLinksPageConfig?.wideColumns, 3, 1, 5),
  footerTitle: String(configStore.friendLinksPageConfig?.footerTitle || '').trim(),
  footerContent: String(configStore.friendLinksPageConfig?.footerContent || '').trim(),
  footerHtml: String(configStore.friendLinksPageConfig?.footerHtml || '').trim()
}))

const friendLinksGridStyle = computed(() => ({
  '--friend-links-columns': String(pageConfig.value.columns),
  '--friend-links-wide-columns': String(pageConfig.value.wideColumns)
}))

const footerContentBlocks = computed(() => (
  pageConfig.value.footerContent
    .split(/\n{2,}/)
    .map(block => block.trim())
    .filter(Boolean)
))

const hasFooterContent = computed(() => Boolean(
  pageConfig.value.footerTitle
  || footerContentBlocks.value.length > 0
  || pageConfig.value.footerHtml
))

const application = computed(() => {
  const normalizedApplication = props.page?.application || {}

  return {
    enabled: Boolean(normalizedApplication.enabled),
    title: String(normalizedApplication.title || '').trim(),
    description: String(normalizedApplication.description || '').trim(),
    requirements: Array.isArray(normalizedApplication.requirements)
      ? normalizedApplication.requirements.map(item => String(item || '').trim()).filter(Boolean)
      : [],
    submissionFields: Array.isArray(normalizedApplication.submissionFields)
      ? normalizedApplication.submissionFields.map(item => String(item || '').trim()).filter(Boolean)
      : [],
    template: String(normalizedApplication.template || '').trim(),
    contactLabel: String(normalizedApplication.contactLabel || '').trim(),
    contactUrl: String(normalizedApplication.contactUrl || '').trim()
  }
})

const friendLinks = computed(() => (
  Array.isArray(configStore.friendLinks)
    ? configStore.friendLinks
      .map((link) => {
        const name = String(link?.name || '').trim()
        const url = String(link?.url || '').trim()
        const description = String(link?.description || '').trim()
        const location = String(link?.location || '').trim()
        const note = String(link?.note || '').trim()
        const avatarUrl = resolveAssetUrl(String(link?.avatarUrl || '').trim())
        const tags = Array.isArray(link?.tags)
          ? link.tags.map(tag => String(tag || '').trim()).filter(Boolean)
          : []

        if (!name || !url) {
          return null
        }

        return {
          id: String(link?.id || `${name}-${url}`).trim(),
          name,
          url,
          description,
          avatarUrl,
          hostname: getHostnameLabel(url),
          details: [location, note].filter(Boolean),
          tags
        }
      })
      .filter(Boolean)
    : []
))

function resolveAssetUrl(value) {
  if (!value) {
    return ''
  }

  if (/^(https?:)?\/\//i.test(value) || value.startsWith('data:')) {
    return value
  }

  const normalizedPath = value.replace(/^\.?\//, '').replace(/^\/+/, '')
  return `${baseUrl}${normalizedPath}`.replace(/(?<!:)\/{2,}/g, '/')
}

function getHostnameLabel(value) {
  try {
    const url = new URL(value)
    return url.hostname.replace(/^www\./i, '')
  } catch {
    return value.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
  }
}

function getAvatarFallback(name) {
  return Array.from(name.trim())[0]?.toUpperCase() || '?'
}

function isExternalHref(value) {
  return /^(https?:)?\/\//i.test(String(value || '').trim())
}

function normalizeColumnCount(value, fallback, min, max) {
  const parsed = Number.parseInt(value, 10)

  if (!Number.isFinite(parsed)) {
    return fallback
  }

  return Math.min(Math.max(parsed, min), max)
}
</script>

<style scoped>
.friend-links-page {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.friend-links-page :is(.theme-list-card, .friend-link-card) {
  border-radius: var(--theme-radius-panel);
  box-shadow: none;
  overflow-wrap: anywhere;
}

.friend-links-page :deep(a:focus-visible) {
  outline: 2px solid var(--theme-link);
  outline-offset: 2px;
}

.friend-links-intro {
  display: grid;
  gap: 0.9rem;
}

.friend-links-intro-copy {
  margin: 0;
  line-height: 1.85;
}

.friend-links-grid {
  --friend-links-columns: 2;
  --friend-links-wide-columns: 3;
  display: grid;
  gap: 1rem;
  grid-template-columns: minmax(0, 1fr);
}

.friend-link-card {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  padding: 1.125rem;
  text-decoration: none;
  transition: border-color var(--theme-motion-fast);
}

.friend-link-card:is(:hover, :focus-visible) {
  border-color: var(--theme-border-strong);
}

.friend-link-card:is(:hover, :focus-visible) .friend-link-action-row {
  color: var(--theme-link-hover);
}

.friend-link-card-head {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.friend-link-avatar-shell {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 3rem;
  height: 3rem;
  border-radius: var(--theme-radius-item);
  background: var(--theme-accent-soft);
  overflow: hidden;
  flex-shrink: 0;
}

.friend-link-avatar {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.friend-link-avatar-fallback {
  color: var(--theme-link);
  font-size: 1.25rem;
  font-weight: 700;
}

.friend-link-heading {
  min-width: 0;
}

.friend-link-title {
  margin: 0;
  color: var(--theme-heading-color);
  font-size: var(--font-size-base);
  line-height: 1.35;
  font-weight: 700;
  letter-spacing: 0;
  overflow-wrap: anywhere;
}

.friend-link-host {
  margin: 0.18rem 0 0;
  color: var(--theme-text-soft);
  font-size: 0.8rem;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.friend-link-description {
  margin: 0;
  color: var(--theme-body-color);
  font-size: var(--font-size-sm);
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.friend-link-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.friend-link-tag {
  display: inline-flex;
  align-items: center;
  min-height: 1.5rem;
  padding: 0.18rem 0.58rem;
  border-radius: var(--theme-radius-control);
  background: var(--theme-chip-surface);
  color: var(--theme-text-soft);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  line-height: 1.2;
}

.friend-link-details {
  display: grid;
  gap: 0.45rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.friend-link-action-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  margin-top: auto;
  width: 100%;
  color: var(--theme-link);
  font-size: 0.84rem;
  font-weight: 600;
  transition: color var(--theme-motion-fast);
}

.friend-link-action-icon {
  width: 1rem;
  height: 1rem;
}

.friend-links-application {
  display: grid;
  gap: 1.2rem;
}

.friend-links-application-head {
  display: grid;
  gap: 0.55rem;
}

.friend-links-application-kicker {
  margin: 0;
  color: var(--theme-text-soft);
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0;
  text-transform: uppercase;
}

.friend-links-application-title {
  margin: 0;
  color: var(--theme-heading-color);
  font-size: 1.125rem;
  font-weight: var(--font-weight-semibold);
  line-height: 1.35;
  letter-spacing: 0;
}

.friend-links-application-description {
  margin: 0;
  color: var(--theme-text-soft);
  line-height: 1.8;
}

.friend-links-application-grid {
  display: grid;
  gap: 1rem;
  grid-template-columns: 1fr;
}

.friend-links-application-panel-title {
  margin: 0 0 0.625rem;
  color: var(--theme-heading-color);
  font-size: 0.96rem;
  line-height: 1.4;
  font-weight: 700;
}

.friend-links-application-list {
  display: grid;
  gap: 0.55rem;
  margin: 0;
  padding-left: 1.1rem;
  list-style: disc;
  line-height: 1.75;
}

.friend-links-application-list-item::marker {
  color: var(--theme-link);
}

.friend-links-application-template {
  margin: 0;
  padding: 1rem 1.05rem;
  overflow-x: auto;
  border-radius: var(--theme-radius-item);
  background: var(--theme-chip-surface);
  color: var(--theme-body-color);
  font-size: 0.86rem;
  line-height: 1.75;
  white-space: pre-wrap;
  word-break: break-word;
}

.friend-links-application-contact {
  display: flex;
  flex-wrap: wrap;
  gap: 0.8rem;
  align-items: center;
}

.friend-links-application-contact-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 2.5rem;
  padding: 0.55rem 1rem;
  border-radius: var(--theme-radius-item);
  background: var(--theme-accent-softer);
  color: var(--theme-link);
  font-size: var(--font-size-sm);
  font-weight: 600;
  text-decoration: none;
  transition: color var(--theme-motion-fast), background-color var(--theme-motion-fast);
}

.friend-links-application-contact-link:is(:hover, :focus-visible) {
  background: var(--theme-accent-soft);
  color: var(--theme-link-hover);
}

.friend-links-application-contact-text {
  margin: 0;
  color: var(--theme-body-color);
  line-height: 1.75;
}

.friend-links-footer {
  display: grid;
  gap: 0.9rem;
}

.friend-links-footer-title {
  margin: 0;
  color: var(--theme-heading-color);
  font-size: 1.15rem;
  line-height: 1.35;
  letter-spacing: 0;
}

.friend-links-footer-copy {
  display: grid;
  gap: 0.75rem;
}

.friend-links-footer-paragraph,
.friend-links-footer-html {
  margin: 0;
  color: var(--theme-body-color);
  line-height: 1.85;
  overflow-wrap: anywhere;
}

.friend-links-footer-html :deep(a) {
  color: var(--theme-link);
  font-weight: 600;
  text-decoration: none;
}

.friend-links-footer-html :deep(a:hover) {
  text-decoration: underline;
}

@media (min-width: 640px) {
  .friend-links-grid {
    grid-template-columns: repeat(var(--friend-links-columns), minmax(0, 1fr));
  }

  .friend-links-application-grid {
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  }
}

@media (min-width: 1280px) {
  .friend-links-grid {
    grid-template-columns: repeat(var(--friend-links-wide-columns), minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .friend-links-page {
    gap: 1rem;
  }

  .friend-link-card {
    gap: 0.85rem;
    padding: 1rem;
  }

  .friend-links-application-description,
  .friend-links-application-list,
  .friend-links-application-contact-text {
    font-size: 0.95rem;
    line-height: 1.7;
  }

  .friend-links-application-contact-link {
    width: 100%;
  }
}
</style>
