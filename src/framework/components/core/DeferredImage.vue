<template>
  <img
    ref="imageRef"
    :src="resolvedSource || undefined"
    :srcset="resolvedSourceSet || undefined"
    :loading="normalizedLoading"
    :data-image-state="imageState"
    decoding="async"
    @load="handleLoad"
    @error="handleError"
  />
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { resolveOptimizedArticleCoverSource } from '../../utils/articleCover'

const props = defineProps({
  src: {
    type: String,
    default: ''
  },
  srcset: {
    type: String,
    default: ''
  },
  loading: {
    type: String,
    default: 'lazy'
  },
  nativeLazy: Boolean,
  rootMargin: {
    type: String,
    default: '96px 0px'
  }
})

const emit = defineEmits(['load', 'error', 'state-change'])

function isHydratingPrerenderedPage() {
  return typeof document !== 'undefined'
    && Boolean(document.querySelector('#app[data-vue-prerendered="true"]'))
}

const imageRef = ref(null)
const shouldLoad = ref(
  props.loading === 'eager'
  || props.nativeLazy
  || import.meta.env.SSR
  || isHydratingPrerenderedPage()
)
const fallbackSource = ref('')
const hasLoaded = ref(false)
const normalizedLoading = computed(() => (props.loading === 'eager' ? 'eager' : 'lazy'))
const imageState = computed(() => (hasLoaded.value ? 'loaded' : shouldLoad.value ? 'loading' : 'idle'))
const resolvedSource = computed(() => (
  shouldLoad.value ? fallbackSource.value || String(props.src || '').trim() : ''
))
const resolvedSourceSet = computed(() => (
  shouldLoad.value && !fallbackSource.value ? String(props.srcset || '').trim() : ''
))
let observer
let emittedImageState = ''

function emitImageState() {
  if (imageState.value === emittedImageState) return

  emittedImageState = imageState.value
  emit('state-change', imageState.value)
}

function startObserving() {
  if (shouldLoad.value || !imageRef.value) return

  if (typeof IntersectionObserver !== 'function') {
    shouldLoad.value = true
    return
  }

  observer = new IntersectionObserver((entries) => {
    if (!entries.some(entry => entry.isIntersecting)) return

    shouldLoad.value = true
    observer?.disconnect()
    observer = undefined
  }, {
    rootMargin: props.rootMargin
  })
  observer.observe(imageRef.value)
}

function handleError(event) {
  hasLoaded.value = false

  if (!fallbackSource.value) {
    const originalSource = resolveOptimizedArticleCoverSource(props.src)

    if (originalSource) {
      fallbackSource.value = originalSource
      return
    }
  }

  emit('error', event)
}

function handleLoad(event) {
  hasLoaded.value = true
  emit('load', event)
}

watch(() => [props.src, props.srcset], () => {
  fallbackSource.value = ''
  hasLoaded.value = false
})

watch(imageState, emitImageState)

watch(normalizedLoading, (loading) => {
  if (loading === 'eager') {
    shouldLoad.value = true
    observer?.disconnect()
    observer = undefined
  }
})

onMounted(() => {
  startObserving()

  // The browser may have finished the request before Vue attached the listeners.
  const image = imageRef.value
  if (image?.isConnected && image.complete && image.getAttribute('src')) {
    if (image.naturalWidth > 0) {
      hasLoaded.value = true
    } else if (image.currentSrc || normalizedLoading.value === 'eager') {
      // Lazy images may still have no selected resource at mount.
      handleError(new Event('error'))
    }
  }

  emitImageState()
})

onBeforeUnmount(() => {
  observer?.disconnect()
})
</script>

<style scoped>
img {
  opacity: 1;
  transition-property: opacity, transform;
  transition-duration: 180ms, var(--deferred-image-transform-duration, 200ms);
  transition-timing-function: ease-out;
}

@media (prefers-reduced-motion: reduce) {
  img {
    transition-duration: 0ms;
  }
}
</style>
