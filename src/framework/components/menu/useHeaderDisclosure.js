import { watch } from 'vue'
import { DESKTOP_SIDEBAR_MIN_WIDTH } from '../../utils/sidebarViewport'

// Listen only while a desktop dropdown or the mobile navigation is visible.
export function useHeaderDisclosure(open, contains, close, escape) {
  watch(open, (visible, _, onCleanup) => {
    if (!visible) return

    const dismissOutside = (event) => {
      if (!contains(event.target)) close()
    }
    const onKeydown = (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented) escape(event)
    }
    const desktop = window.matchMedia?.(`(min-width: ${DESKTOP_SIDEBAR_MIN_WIDTH}px)`)
    desktop?.addEventListener('change', close)
    document.addEventListener('pointerdown', dismissOutside, true)
    document.addEventListener('focusin', dismissOutside)
    document.addEventListener('keydown', onKeydown)
    onCleanup(() => {
      desktop?.removeEventListener('change', close)
      document.removeEventListener('pointerdown', dismissOutside, true)
      document.removeEventListener('focusin', dismissOutside)
      document.removeEventListener('keydown', onKeydown)
    })
  })
}
