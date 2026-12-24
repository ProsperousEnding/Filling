<template>
  <header :class="headerClass">
    <div class="blog-container site-header-bar">
      <div
        class="flex items-center justify-between gap-3"
        :class="{ 'site-header-row-centered': showDesktopMenu }"
      >
        <div v-if="showBrandGroup" class="site-brand-group flex min-w-0 items-center gap-2">
          <div
            v-if="showLeadingVisual"
            class="site-header-leading flex items-center"
          >
            <img
              v-if="leadingVisual.type === 'image' && leadingVisualSrc"
              :src="leadingVisualSrc"
              :alt="leadingVisual.alt || 'Header leading visual'"
              class="site-header-leading-image"
              :style="leadingVisualImageStyle"
            />
            <div v-else class="site-header-dots flex items-center">
              <span
                v-for="(color, index) in leadingVisual.dots.colors"
                :key="`${color}-${index}`"
                class="site-header-dot"
                :style="{ '--site-header-dot-color': color }"
                aria-hidden="true"
              ></span>
            </div>
            <router-link
              v-if="leadingVisual.title"
              :to="homePath"
              class="site-header-leading-title block truncate no-underline transition-opacity hover:opacity-80 focus-visible:opacity-80"
              :style="leadingVisualTitleStyle"
            >
              {{ leadingVisual.title }}
            </router-link>
          </div>

          <div v-if="showBrandTitle || showBrandDescription" class="site-brand-copy min-w-0">
            <router-link
              v-if="showBrandTitle"
              :to="homePath"
              class="site-brand-link block truncate text-xl font-medium transition-colors"
            >
              {{ config.blogTitle }}
            </router-link>
            <p
              v-if="showBrandDescription"
              class="site-brand-description hidden truncate text-sm font-light md:block"
            >
              {{ brandDescriptionText }}
            </p>
          </div>
        </div>

        <div
          v-if="showDesktopMenu"
          class="site-header-menu-groups hidden min-w-0 items-center gap-2 lg:flex"
        >
          <MenuRenderer
            v-for="group in desktopHeaderMenuGroups"
            :key="group.key"
            :renderer="group.renderer"
            :renderer-props="group.rendererProps"
          />
        </div>

        <div v-if="showActions" class="site-header-actions flex shrink-0 items-center gap-1.5">
          <router-link
            v-if="showSearchAction"
            :to="searchPath"
            class="site-header-action inline-flex items-center justify-center"
            aria-label="搜索"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </router-link>

          <button
            v-if="navbar.showThemeToggle"
            type="button"
            class="site-header-action inline-flex items-center justify-center"
            aria-label="切换主题"
            :title="config.theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'"
            @click="toggleTheme"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="site-header-theme-icon-light h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
            </svg>
            <svg xmlns="http://www.w3.org/2000/svg" class="site-header-theme-icon-dark h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          </button>

          <button
            v-if="showStandaloneSidebarToggle"
            type="button"
            class="site-header-action inline-flex items-center justify-center lg:hidden"
            :aria-label="config.mobileSidebarOpen ? '关闭内容面板' : '打开内容面板'"
            @click="toggleSidebarDrawer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3.75 5.25h16.5M3.75 18.75h16.5M9.75 9.75h10.5M9.75 14.25h10.5M3.75 9.75h2.25v4.5H3.75z" />
            </svg>
          </button>

          <button
            v-if="showMobileMenuToggle"
            ref="mobileMenuTrigger"
            type="button"
            class="site-header-action inline-flex items-center justify-center lg:hidden"
            :aria-label="mobileMenuOpen ? '关闭导航菜单' : '打开导航菜单'"
            :aria-expanded="mobileMenuOpen"
            aria-controls="site-mobile-navigation"
            @click="toggleMobileMenu"
          >
            <X v-if="mobileMenuOpen" aria-hidden="true" />
            <Menu v-else aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>

    <div
      v-if="showMobileMenuPanel"
      ref="mobileMenuPanel"
      id="site-mobile-navigation"
      class="site-mobile-nav lg:hidden"
    >
      <div class="blog-container py-3">
        <MenuRenderer
          v-for="group in mobileHeaderMenuGroups"
          :key="group.key"
          :renderer="group.renderer"
          :renderer-props="group.rendererProps"
          @select="mobileMenuOpen = false"
        />

        <div v-if="showSidebarToggle" class="site-mobile-nav-tools">
          <button
            type="button"
            class="site-mobile-nav-tool"
            @click="openSidebarFromMenu"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="site-mobile-nav-tool-icon" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3.75 5.25h16.5M3.75 18.75h16.5M9.75 9.75h10.5M9.75 14.25h10.5M3.75 9.75h2.25v4.5H3.75z" />
            </svg>
            <span>内容面板</span>
          </button>
        </div>
      </div>
    </div>
  </header>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Menu, X } from '@lucide/vue'
import { useConfigStore } from '../../stores/config'
import MenuRenderer from '../menu/MenuRenderer.vue'
import { useHeaderDisclosure } from '../menu/useHeaderDisclosure'
import {
  getPrimaryMenuPagePath,
  resolveHeaderMenuGroups,
  resolveMobileHeaderMenuGroups
} from '../../utils/menuConfig'
import { getSearchPath } from '../../utils/routeLinks'
import { BLOG_ROUTE_NAMES } from '../../router/routeManifest'
import { useBlogBaseUrl } from '../../runtime/runtimeContext'

const route = useRoute()
const mobileMenuOpen = ref(false)
const mobileMenuTrigger = ref(null)
const mobileMenuPanel = ref(null)
const configStore = useConfigStore()
const config = configStore
const baseUrl = useBlogBaseUrl()

const leadingVisual = computed(() => (
  config.headerConfig?.leadingVisual || {
    visible: true,
    type: 'dots',
    title: '',
    titleSize: '0.98rem',
    src: '',
    alt: '',
    width: 56,
    height: 18,
    dots: {
      colors: ['#ff5f57', '#febc2e', '#28c840']
    }
  }
))

const navbar = computed(() => (
  config.headerConfig?.navbar || {
    sticky: true,
    blur: true,
    showBrand: true,
    showTitle: true,
    showDescription: true,
    showDesktopMenu: true,
    showMobileMenu: true,
    showSearch: true,
    showThemeToggle: true,
    showSidebarToggle: true,
    showMobileMenuToggle: true
  }
))

const homePath = computed(() => getPrimaryMenuPagePath(config.menus, config.routePatterns))
const searchPath = computed(() => getSearchPath(config.routePatterns))
const headerMenuGroups = computed(() => resolveHeaderMenuGroups(config.menus, {
  routePatterns: config.routePatterns,
  pageRegistry: config.pageRegistry,
  activePath: route.path
}))
const mobileHeaderMenuGroups = computed(() => resolveMobileHeaderMenuGroups(config.menus, {
  routePatterns: config.routePatterns,
  pageRegistry: config.pageRegistry,
  activePath: route.path
}))
const desktopHeaderMenuGroups = computed(() => (
  navbar.value.showDesktopMenu ? headerMenuGroups.value : []
))
const showDesktopMenu = computed(() => desktopHeaderMenuGroups.value.length > 0)
const showLeadingVisual = computed(() => navbar.value.showBrand && leadingVisual.value.visible)
const showBrandTitle = computed(() => (
  navbar.value.showBrand && navbar.value.showTitle && Boolean(config.blogTitle)
))
const brandDescriptionText = computed(() => config.blogDescription || config.blogSubtitle || '')
const showBrandDescription = computed(() => (
  navbar.value.showBrand && navbar.value.showDescription && Boolean(brandDescriptionText.value)
))
const showBrandGroup = computed(() => (
  showLeadingVisual.value || showBrandTitle.value || showBrandDescription.value
))
const showSidebarToggle = computed(() => (
  navbar.value.showSidebarToggle
  && config.sidebarVisible
  && (route.name !== BLOG_ROUTE_NAMES.articleDetail || config.showSidebarOnArticles !== false)
))
const showSearchAction = computed(() => (
  navbar.value.showSearch && Boolean(config.pageRegistry?.search)
))
const showMobileMenuToggle = computed(() => (
  navbar.value.showMobileMenu
  && navbar.value.showMobileMenuToggle
  && mobileHeaderMenuGroups.value.length > 0
))
const showStandaloneSidebarToggle = computed(() => (
  showSidebarToggle.value && !showMobileMenuToggle.value
))
const showActions = computed(() => (
  showSearchAction.value
  || navbar.value.showThemeToggle
  || showStandaloneSidebarToggle.value
  || showMobileMenuToggle.value
))
const showMobileMenuPanel = computed(() => (
  mobileMenuOpen.value && navbar.value.showMobileMenu && mobileHeaderMenuGroups.value.length > 0
))
const headerClass = computed(() => [
  'site-header',
  'z-50',
  navbar.value.blur ? 'site-header-has-blur' : '',
  navbar.value.blur && navbar.value.sticky && route.name !== BLOG_ROUTE_NAMES.articleDetail
    ? 'site-header-over-feed'
    : '',
  navbar.value.sticky ? 'sticky top-0' : 'relative'
])

const toggleTheme = () => {
  configStore.toggleTheme()
}

const toggleSidebarDrawer = () => {
  configStore.toggleMobileSidebar()
}

const openSidebarFromMenu = () => {
  // The drawer should return focus to a control that survives the menu closing.
  mobileMenuTrigger.value?.focus({ preventScroll: true })
  mobileMenuOpen.value = false
  configStore.openMobileSidebar()
}

const toggleMobileMenu = () => {
  if (!showMobileMenuToggle.value) {
    mobileMenuOpen.value = false
    return
  }

  mobileMenuOpen.value = !mobileMenuOpen.value
}

useHeaderDisclosure(
  mobileMenuOpen,
  target => mobileMenuTrigger.value?.contains(target) || mobileMenuPanel.value?.contains(target),
  () => { mobileMenuOpen.value = false },
  () => {
    mobileMenuOpen.value = false
    nextTick(() => mobileMenuTrigger.value?.focus())
  }
)

function resolveHeaderAssetUrl(value) {
  const rawValue = String(value || '').trim()

  if (!rawValue) {
    return ''
  }

  if (/^(https?:)?\/\//i.test(rawValue) || rawValue.startsWith('data:')) {
    return rawValue
  }

  const normalizedPath = rawValue.replace(/^\.?\//, '').replace(/^\/+/, '')

  return `${baseUrl}${normalizedPath}`.replace(/(?<!:)\/{2,}/g, '/')
}

const leadingVisualSrc = computed(() => resolveHeaderAssetUrl(leadingVisual.value.src))
const leadingVisualImageStyle = computed(() => ({
  width: `${leadingVisual.value.width}px`,
  height: `${leadingVisual.value.height}px`
}))
const leadingVisualTitleStyle = computed(() => ({
  fontSize: leadingVisual.value.titleSize || '0.98rem'
}))

watch(() => route.fullPath, () => {
  mobileMenuOpen.value = false
})

watch(showMobileMenuToggle, (visible) => {
  if (!visible) {
    mobileMenuOpen.value = false
  }
})

</script>

<style scoped>
.site-header-bar {
  display: grid;
  align-items: center;
  min-height: var(--bar-height, 3.375rem);
  padding-block: 0.375rem;
}

.site-mobile-nav {
  position: absolute;
  top: 100%;
  inset-inline: 0;
  max-height: calc(100dvh - 4.25rem);
  overflow-y: auto;
  overscroll-behavior: contain;
  background: var(--theme-popover-background);
  border: 1px solid var(--theme-header-border);
  border-inline: none;
  border-radius: 0 0 var(--theme-radius-panel) var(--theme-radius-panel);
  box-shadow: var(--theme-shadow-md);
  animation: nav-in var(--theme-motion-fast) ease-out;
}

@keyframes nav-in {
  from { opacity: 0; transform: translateY(-0.25rem); }
}

.site-brand-description {
  margin: 0;
}

.site-header-leading {
  flex-shrink: 0;
  max-width: 100%;
  gap: 0.5rem;
}

.site-header-leading-image {
  display: block;
  object-fit: contain;
  object-position: left center;
}

.site-header-leading-title {
  color: var(--theme-heading-color);
  font-weight: 600;
  letter-spacing: 0;
  white-space: nowrap;
}

.site-header-dots {
  gap: 0.32rem;
  flex-shrink: 0;
}

.site-header-dot {
  width: 0.625rem;
  height: 0.625rem;
  border-radius: 9999px;
  background: var(--site-header-dot-color);
}

.site-header-action {
  width: 2rem;
  height: 2rem;
  padding: 0;
  border-radius: var(--theme-radius-control);
}

.site-header-action svg {
  width: 1.125rem;
  height: 1.125rem;
}

.site-header-theme-icon-dark {
  display: none;
}

:global(html.dark .site-header-theme-icon-light) {
  display: none;
}

:global(html.dark .site-header-theme-icon-dark) {
  display: block;
}

.site-mobile-nav-tools {
  margin-top: 0.5rem;
}

.site-mobile-nav-tool {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  min-height: 2.75rem;
  padding: 0.5rem 0.75rem;
  border-radius: var(--theme-radius-item);
  background: var(--theme-chip-surface);
  color: var(--theme-text-soft);
  font-size: 0.9375rem;
}

.site-mobile-nav-tool:is(:hover, :active) {
  color: var(--theme-link);
  background: var(--theme-accent-soft);
}

.site-mobile-nav-tool-icon {
  width: 1.125rem;
  height: 1.125rem;
}

@media (min-width: 1024px) {
  .site-header-row-centered {
    display: grid;
    grid-template-columns: minmax(7rem, 1fr) minmax(0, max-content) minmax(7rem, 1fr);
    grid-template-areas: 'brand navigation actions';
    gap: 1.75rem;
  }

  .site-brand-group {
    grid-area: brand;
    gap: 0.875rem;
  }

  .site-header-leading {
    gap: 0.65rem;
  }

  .site-header-menu-groups {
    grid-area: navigation;
    flex-wrap: wrap;
    justify-content: center;
  }

  .site-header-actions {
    grid-area: actions;
    justify-self: end;
  }

  .site-brand-description {
    font-size: 0.78125rem;
    font-weight: 400;
    opacity: 0.78;
  }
}

@media (min-width: 1024px) and (max-width: 1220px) {
  .site-header-row-centered .site-brand-link + .site-brand-description,
  .site-header-row-centered .site-header-leading + .site-brand-copy .site-brand-description {
    display: none;
  }
}

@media (max-width: 1023px) {
  .site-header-action {
    width: 2.5rem;
    height: 2.5rem;
  }

  .site-header-actions {
    margin-left: auto;
    gap: 0.125rem;
  }

  .site-mobile-nav > .blog-container {
    padding-block: 0.5rem 0.75rem;
  }
}

@media (max-width: 767px) {
  .site-brand-group {
    gap: 0.375rem;
  }

  .site-header-leading {
    min-width: 0;
  }

  .site-header-dot {
    width: 0.75rem;
    height: 0.75rem;
  }

  .site-header-leading-title {
    max-width: 4.4rem;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 0.875rem !important;
  }
}

/* Keep the navigation surface fully transparent. The controls stay sharp
   because the refraction belongs to the pseudo-element below the content. */
.site-header-has-blur::before,
.site-header-has-blur::after {
  content: '';
  position: absolute;
  z-index: -1;
  pointer-events: none;
}

.site-header-has-blur::before {
  inset: -4px 0 -5px;
  clip-path: inset(4px 0 round 0 0 1rem 1rem);
  background: transparent;
  -webkit-backdrop-filter: var(--glass-lens, none);
  backdrop-filter: var(--glass-lens, none);
}

/* The rim remains visible in engines without SVG backdrop displacement. */
.site-header-has-blur::after {
  inset: 0 0 -1px;
  border-radius: 0 0 1rem 1rem;
  box-shadow: inset 0 1px #fff4, inset 0 -1px #fff3, inset 0 -3px 4px #fff1, 0 1px 3px #0001;
}

.site-header-has-blur .site-mobile-nav,
.site-header-has-blur :deep(.site-header-nav-dropdown) {
  background: transparent;
  border-color: var(--theme-header-border);
  box-shadow: var(--glass-rim), var(--theme-shadow-md);
  -webkit-backdrop-filter: var(--glass-lens, none);
  backdrop-filter: var(--glass-lens, none);
}

@supports (backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)) {
  .site-header-over-feed .site-brand-description {
    opacity: 1;
  }

  .site-header-has-blur :is(.site-brand-group, .site-header-action),
  .site-header-has-blur :deep(.site-header-nav-link) {
    --theme-text-soft: var(--theme-heading-color);
  }

  .site-header-has-blur :deep(.site-header-nav-dropdown-description) {
    color: color-mix(in srgb, var(--theme-text-soft), var(--theme-heading-color) 45%);
  }
}
</style>
