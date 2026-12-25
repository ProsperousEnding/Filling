<template>
  <div ref="tools" class="reading-tools">
    <details v-if="headings.length > 1" class="article-toc">
      <summary>
        文章目录 <span>{{ headings.length }} 节</span>
      </summary>
      <nav aria-label="文章目录">
        <a
          v-for="heading in headings"
          :key="heading.id"
          :href="'#' + heading.id"
          :class="{ 'toc-subheading': heading.level === 3 }"
          >{{ heading.title }}</a
        >
      </nav>
    </details>
    <div
      v-if="progress > 0"
      role="progressbar"
      aria-label="阅读进度"
      :aria-valuenow="Math.round(progress * 100)"
      class="reading-progress"
      :style="{ top: barTop + 'px', transform: 'scaleX(' + progress + ')' }"
    ></div>
    <button
      v-if="showTop"
      type="button"
      aria-label="返回顶部"
      title="返回顶部"
      class="reading-top"
      @click="returnToTop"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M5 11l7-7 7 7M12 4v16" />
      </svg>
    </button>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const props = defineProps({
  headings: { type: Array, default: () => [] }
})

const route = useRoute()
const router = useRouter()
const tools = ref(null)
const progress = ref(0)
const barTop = ref(0)
const showTop = ref(false)
let viewport
let content
let observer
let anchorFrame

function alignInitialHeading() {
  // Native scroll restoration can run after mount, when the TOC is collapsed.
  anchorFrame = requestAnimationFrame(() => {
    const target = props.headings.find((heading) => '#' + heading.id === route.hash)
    if (target) document.getElementById(target.id)?.scrollIntoView()
  })
}

function updateProgress() {
  const bounds = viewport.getBoundingClientRect()
  // Finish at the end of the text, independent of comments and related posts.
  const distance = viewport.scrollTop + content.getBoundingClientRect().bottom - bounds.bottom
  barTop.value = bounds.top
  progress.value = distance > 0 ? Math.min(1, viewport.scrollTop / distance) : 0
  showTop.value = viewport.scrollTop > viewport.clientHeight * 0.75
}

function returnToTop() {
  window.removeEventListener('load', alignInitialHeading)
  cancelAnimationFrame(anchorFrame)
  if (route.hash || window.location.hash) {
    // WebKit can keep aligning a reloaded fragment after replaceState.
    // Clear the native target first, then let the router remove the trailing #.
    window.location.replace('#')
    router.replace({ path: route.path, query: route.query, hash: '' })
  }
  viewport.querySelector('main')?.focus({ preventScroll: true })
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  viewport.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' })
}

onMounted(() => {
  viewport = tools.value.closest('.theme-main')
  content = tools.value.closest('article')?.querySelector('.article-detail-content')
  if (!viewport || !content) return

  if (route.hash) {
    if (document.readyState === 'complete') alignInitialHeading()
    else window.addEventListener('load', alignInitialHeading, { once: true })
  }
  updateProgress()
  viewport.addEventListener('scroll', updateProgress, { passive: true })
  if (typeof ResizeObserver === 'function') {
    observer = new ResizeObserver(updateProgress)
    observer.observe(viewport)
    observer.observe(content.closest('article'))
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('load', alignInitialHeading)
  cancelAnimationFrame(anchorFrame)
  viewport?.removeEventListener('scroll', updateProgress)
  observer?.disconnect()
})
</script>

<style scoped>
.article-toc,
.reading-top {
  color: var(--theme-heading-color, #1e293b);
  background: var(--theme-panel-background, #fff);
  border: 1px solid var(--theme-border, #cbd5e1);
  backdrop-filter: blur(14px);
}

.article-toc {
  margin-bottom: 1.6rem;
  font-size: 0.94rem;
  border-radius: 0.85rem;
}

.article-toc summary {
  padding: 0.85rem 1rem;
  cursor: pointer;
  font-weight: 600;
}

.article-toc summary span {
  float: right;
  font-size: 0.85rem;
  font-weight: 400;
  opacity: 0.8;
}

.article-toc nav {
  display: grid;
  padding: 0 1rem 0.8rem;
}

.article-toc a {
  padding: 0.48rem 0.25rem;
  color: var(--theme-link, #1d4ed8);
  overflow-wrap: anywhere;
}

.article-toc a:hover {
  text-decoration: underline;
}

.article-toc .toc-subheading {
  padding-left: 1.5rem;
}

.reading-progress {
  position: fixed;
  inset-inline: 0;
  z-index: 20;
  height: 3px;
  pointer-events: none;
  background: var(--theme-link, #2563eb);
  transform-origin: left;
}

.reading-top {
  position: fixed;
  right: max(1rem, env(safe-area-inset-right));
  bottom: calc(1rem + env(safe-area-inset-bottom));
  z-index: 20;
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 50%;
  box-shadow: 0 3px 14px rgb(15 23 42 / 16%);
}
</style>
