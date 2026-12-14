import { computed, reactive } from 'vue'
import { useConfigStore } from '../../stores/config'
import { createArticleCoverSrcset } from '../../utils/articleCover'
import { getMenuItemCover } from './menuPageItemPresentation.js'

export function useMenuCovers() {
  const configStore = useConfigStore()
  const coverResolveOptions = computed(() => ({
    coverConfig: configStore.coverConfig,
    style: configStore.coverConfig?.seededStyle
  }))

  const coverListConfig = computed(() => {
    const list = configStore.coverConfig?.list || {}

    return {
      showCover: list.showCover !== false,
      loading: list.loading === 'eager' ? 'eager' : 'lazy',
      aspectRatio: String(list.aspectRatio || '').trim(),
      objectFit: String(list.objectFit || 'cover').trim() || 'cover',
      placeholder: ['none', 'gradient', 'icon'].includes(String(list.placeholder || '').trim())
        ? String(list.placeholder || '').trim()
        : 'gradient'
    }
  })

  const coverShellStyle = computed(() =>
    coverListConfig.value.aspectRatio
      ? { aspectRatio: coverListConfig.value.aspectRatio, height: 'auto' }
      : {}
  )

  const coverImageStyle = computed(() => ({
    objectFit: coverListConfig.value.objectFit
  }))

  const showCoverPlaceholder = computed(
    () => coverListConfig.value.showCover && coverListConfig.value.placeholder !== 'none'
  )

  function getItemCover(item) {
    return getMenuItemCover(item, coverResolveOptions.value)
  }

  function getItemCoverSrcset(item) {
    return createArticleCoverSrcset(getItemCover(item), {
      imageProxyUrl: configStore.coverConfig?.imageProxyUrl,
      sourceWidth: configStore.coverConfig?.seededWidth,
      sourceHeight: configStore.coverConfig?.seededHeight
    })
  }

  const failures = reactive(new Set())

  function markCoverFailed(item) {
    failures.add(getItemCover(item))
  }

  function showItemCover(item) {
    if (!coverListConfig.value.showCover) return false
    const source = getItemCover(item)
    return Boolean(source) && !failures.has(source)
  }

  return {
    coverResolveOptions,
    coverListConfig,
    coverShellStyle,
    coverImageStyle,
    showCoverPlaceholder,
    getItemCover,
    getItemCoverSrcset,
    showItemCover,
    markCoverFailed
  }
}
