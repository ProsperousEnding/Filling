<template>
  <nav ref="navElement" class="site-header-nav hidden min-w-0 items-center lg:flex" aria-label="主导航">
    <div class="site-header-nav-shell flex items-center">
      <div
        v-for="(item, index) in normalizedItems"
        :key="item.key"
        class="site-header-nav-item relative"
        :class="{ 'site-header-nav-item-open': openItemKey === item.key }"
        @pointerenter="handleItemPointerEnter($event, item)"
        @pointerleave="handleItemPointerLeave($event, item)"
      >
        <component
          :is="getItemComponent(item)"
          v-bind="getMenuItemTargetProps(item)"
          class="site-header-nav-link"
          :class="{ 'site-header-nav-link-active': isActive(item) }"
          :target="item.external ? '_blank' : undefined"
          :rel="item.external ? 'noreferrer' : undefined"
          :type="hasTarget(item) ? undefined : 'button'"
          :aria-expanded="item.children.length ? openItemKey === item.key : undefined"
          :aria-controls="item.children.length ? getDropdownId(item, index) : undefined"
          :title="item.children.length ? undefined : item.label"
          @click="handleTriggerClick($event, item)"
          @keydown="handleTriggerKeydown($event, item)"
        >
          <span v-if="item.icon" class="site-header-nav-icon">{{ item.icon }}</span>
          <span class="site-header-nav-label">{{ item.label }}</span>
          <ChevronDown v-if="item.children.length" class="site-header-nav-caret" :size="13" aria-hidden="true" />
        </component>

        <div
          v-if="item.children.length"
          :id="getDropdownId(item, index)"
          class="site-header-nav-dropdown"
          :aria-label="item.label"
          :aria-hidden="openItemKey !== item.key"
          :inert="openItemKey !== item.key || undefined"
          @focusin="openMenu(item, true)"
          @keydown="handleDropdownKeydown"
        >
          <component
            :is="getItemComponent(child)"
            v-for="child in item.children"
            :key="child.key"
            v-bind="getMenuItemTargetProps(child)"
            class="site-header-nav-dropdown-link"
            :class="{ 'site-header-nav-dropdown-link-active': isActive(child) }"
            :target="child.external ? '_blank' : undefined"
            :rel="child.external ? 'noreferrer' : undefined"
            :type="hasTarget(child) ? undefined : 'button'"
            @click="closeMenu"
          >
            <span v-if="child.icon" class="site-header-nav-dropdown-icon">{{ child.icon }}</span>
            <span class="site-header-nav-dropdown-text">
              <span class="site-header-nav-dropdown-label">
                {{ child.label }}
                <Check v-if="isActive(child)" :size="15" aria-hidden="true" />
                <ArrowUpRight v-else-if="child.external" :size="15" aria-hidden="true" />
              </span>
              <span v-if="child.description || child.meta" class="site-header-nav-dropdown-description">
                {{ child.description || child.meta }}
              </span>
            </span>
          </component>
        </div>
      </div>
    </div>
  </nav>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { ArrowUpRight, Check, ChevronDown } from '@lucide/vue'

import { useHeaderDisclosure } from '../useHeaderDisclosure'
import {
  getMenuItemComponent,
  getMenuItemTargetProps,
  hasMenuItemTarget,
  isMenuItemActive,
  normalizeMenuItems
} from '../../../utils/menuItemPresentation.js'

const props = defineProps({
  items: {
    type: Array,
    default: () => []
  },
  activePath: {
    type: String,
    default: ''
  }
})

const navElement = ref(null)
const openItemKey = ref('')

const normalizedItems = computed(() => normalizeMenuItems(props.items))

const hasTarget = hasMenuItemTarget

function getItemComponent(item) {
  return getMenuItemComponent(item)
}

function isActive(item) {
  return isMenuItemActive(item, props.activePath)
}

function getDropdownId(item, index) {
  return `site-header-menu-${String(item.key || index).replace(/[^a-z0-9_-]/gi, '-')}`
}

// Hover previews a menu. A click pins it, even when pointerenter fired first.
let pinned = false
let dismissTimer

function openMenu(item, pin) {
  clearTimeout(dismissTimer)
  openItemKey.value = item.key
  pinned = pin
}

function closeMenu() {
  clearTimeout(dismissTimer)
  openItemKey.value = ''
  pinned = false
}

function handleTriggerClick(event, item) {
  if (!item.children.length || hasTarget(item)) {
    closeMenu()
    return
  }

  if (pinned && openItemKey.value === item.key) {
    closeMenu()
  } else if (event.detail === 0) {
    focusChild(event.currentTarget, item, 0)
  } else {
    openMenu(item, true)
  }
}

function handleTriggerKeydown(event, item) {
  if (!item.children.length || !['ArrowDown', 'ArrowUp'].includes(event.key)) return

  event.preventDefault()
  focusChild(event.currentTarget, item, event.key === 'ArrowDown' ? 0 : -1)
}

function focusChild(trigger, item, index) {
  openMenu(item, true)
  nextTick(() => {
    const links = trigger.closest('.site-header-nav-item').querySelectorAll('.site-header-nav-dropdown-link')
    Array.from(links).at(index)?.focus()
  })
}

function handleDropdownKeydown(event) {
  const { key } = event
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) return

  event.preventDefault()
  const links = Array.from(event.currentTarget.querySelectorAll('.site-header-nav-dropdown-link'))
  const current = links.indexOf(event.target)
  const step = key === 'ArrowDown' ? 1 : -1
  let next = (current + step + links.length) % links.length
  if (key === 'Home') next = 0
  if (key === 'End') next = links.length - 1
  links[next].focus()
}

function handleItemPointerEnter(event, item) {
  if (event.pointerType === 'touch' || pinned || !item.children.length) return
  openMenu(item, false)
}

function handleItemPointerLeave(event, item) {
  if (event.pointerType === 'touch' || pinned || openItemKey.value !== item.key) return

  // Allow a diagonal path to the wider dropdown, not just straight down.
  dismissTimer = setTimeout(closeMenu, 160)
}

function openEntry() {
  return navElement.value?.querySelector('.site-header-nav-item-open')
}

function handleEscape() {
  const entry = openEntry()
  if (pinned || entry?.contains(document.activeElement)) {
    entry?.querySelector('.site-header-nav-link')?.focus()
  }
  closeMenu()
}

useHeaderDisclosure(openItemKey, target => openEntry()?.contains(target), closeMenu, handleEscape)
watch(() => props.activePath, closeMenu)
onBeforeUnmount(closeMenu)
</script>

<style scoped>
.site-header-nav-shell {
  min-width: 0;
  max-width: 100%;
  gap: 0.375rem;
  flex-wrap: wrap;
  justify-content: center;
}

.site-header-nav-item {
  display: flex;
  --menu-gap: 0.875rem;
}

.site-header-nav-link {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  justify-content: center;
  cursor: pointer;
  color: var(--theme-text-soft);
  white-space: nowrap;
  min-height: 2.125rem;
  padding: 0.2rem 0.875rem;
  border-radius: var(--theme-radius-item);
  background: transparent;
  font: inherit;
  font-size: 0.875rem;
  font-weight: 500;
  line-height: 1.25;
}

.site-header-nav-label {
  display: block;
  max-width: 7rem;
  overflow: hidden;
  text-overflow: ellipsis;
}

.site-header-nav-link-active {
  color: var(--theme-heading-color);
  font-weight: 600;
}

.site-header-nav-link-active::before {
  content: '';
  position: absolute;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 1.125rem;
  height: 2px;
  border-radius: 1rem;
  background: var(--theme-link);
  pointer-events: none;
}

.site-header-nav-item-open .site-header-nav-link:not(.site-header-nav-link-active) {
  background: var(--theme-chip-surface);
  color: var(--theme-heading-color);
}

.site-header-nav-link:active {
  background: var(--theme-accent-soft);
  color: var(--theme-link);
}

.site-header-nav-caret {
  transition: transform var(--theme-motion-normal) ease;
}

.site-header-nav-item-open .site-header-nav-caret {
  transform: rotate(180deg);
}

/* Cover the space between the trigger and the scrollable panel. */
.site-header-nav-item-open::after {
  content: '';
  position: absolute;
  top: 100%;
  inset-inline: 0;
  height: var(--menu-gap);
}

.site-header-nav-dropdown {
  position: absolute;
  top: calc(100% + var(--menu-gap));
  left: 50%;
  z-index: 40;
  width: 18.25rem;
  max-width: calc(100vw - 2rem);
  max-height: min(32rem, calc(100dvh - 5rem));
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0.375rem;
  border-radius: var(--theme-radius-panel);
  border: 1px solid var(--theme-border);
  background: var(--theme-popover-background);
  box-shadow: var(--theme-shadow-sm);
  transform: translate(-50%, -0.25rem);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity var(--theme-motion-fast) ease, transform var(--theme-motion-fast) ease;
}

.site-header-nav-item-open .site-header-nav-dropdown {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transform: translate(-50%, 0);
}

.site-header-nav-item:last-child .site-header-nav-dropdown {
  right: 0;
  left: auto;
  transform: translateY(-0.25rem);
}

.site-header-nav-item:last-child.site-header-nav-item-open .site-header-nav-dropdown {
  transform: none;
}

.site-header-nav-dropdown-link {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  min-height: 2.375rem;
  padding: 0.5rem 0.6875rem;
  border-radius: var(--theme-radius-item);
  background: transparent;
  color: var(--theme-body-color);
  cursor: pointer;
  font: inherit;
  text-align: left;
}

.site-header-nav-dropdown-text {
  min-width: 0;
  flex: 1;
  display: grid;
  gap: 0.125rem;
  overflow-wrap: anywhere;
}

.site-header-nav-dropdown-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.375rem;
  font-size: 0.875rem;
  font-weight: 550;
  line-height: 1.45;
}

.site-header-nav-dropdown-description {
  text-wrap: balance;
  color: var(--theme-text-soft);
  font-size: 0.75rem;
  line-height: 1.5;
}

.site-header-nav-dropdown-link-active,
.site-header-nav-dropdown-link:active {
  color: var(--theme-link);
  background: var(--theme-accent-softer);
}

@media (hover: hover) {
  .site-header-nav-link:not(.site-header-nav-link-active, [aria-expanded='true']):hover,
  .site-header-nav-dropdown-link:hover {
    color: var(--theme-heading-color);
    background: var(--theme-chip-hover);
  }
}

@media (max-width: 1199px) {
  .site-header-nav-label {
    max-width: 4.5rem;
  }
}
</style>
