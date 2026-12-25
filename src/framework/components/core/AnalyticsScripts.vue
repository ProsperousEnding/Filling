<template>
  <span class="sr-only" aria-hidden="true"></span>
</template>

<script setup>
import { computed, nextTick, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useConfigStore } from '../../stores/config'
import { installAnalytics } from '../../utils/analyticsScripts'

const configStore = useConfigStore()
const route = useRoute()
const analyticsConfig = computed(() => configStore.analyticsConfig || {})

async function trackGoogleAnalyticsPageview() {
  const google = analyticsConfig.value.googleAnalytics
  if (!google?.ready || !google.manualPageviews) {
    return
  }

  await nextTick()

  if (typeof window === 'undefined' || typeof window.gtag !== 'function') {
    return
  }

  window.gtag('event', 'page_view', {
    page_location: window.location.href,
    page_path: `${window.location.pathname}${window.location.search}`,
    page_title: document.title || undefined
  })
}

watch([() => route.fullPath, analyticsConfig], () => {
  if (installAnalytics(analyticsConfig.value)) {
    trackGoogleAnalyticsPageview().catch(() => {})
  }
}, { immediate: true, deep: true })
</script>
