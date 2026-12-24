<template>
  <nav class="site-mobile-nav-list" aria-label="主导航">
    <div
      v-for="item in normalizedItems"
      :key="item.key"
      class="site-mobile-nav-entry"
    >
      <component
        :is="getItemComponent(item)"
        v-bind="getMenuItemTargetProps(item)"
        class="site-mobile-nav-link"
        :class="{
          'site-mobile-nav-link-group': item.children.length && !hasTarget(item),
          'site-mobile-nav-link-active': isActive(item)
        }"
        :target="item.external ? '_blank' : undefined"
        :rel="item.external ? 'noreferrer' : undefined"
        :type="!hasTarget(item) && item.children.length === 0 ? 'button' : undefined"
        :role="!hasTarget(item) && item.children.length > 0 ? 'group' : undefined"
        :aria-label="!hasTarget(item) && item.children.length > 0 ? item.label : undefined"
        :tabindex="hasTarget(item) || item.children.length === 0 ? 0 : undefined"
        @click="handleSelect(item)"
      >
        <span v-if="item.icon" class="site-mobile-nav-icon">{{ item.icon }}</span>
        <span class="site-mobile-nav-label">{{ item.label }}</span>
        <Check v-if="hasTarget(item) && isActive(item)" :size="16" aria-hidden="true" />
        <ArrowUpRight v-else-if="item.external" :size="16" aria-hidden="true" />
      </component>

      <div v-if="item.children.length" class="site-mobile-nav-children">
        <component
          :is="getItemComponent(child)"
          v-for="child in item.children"
          :key="child.key"
          v-bind="getMenuItemTargetProps(child)"
          class="site-mobile-nav-child-link"
          :class="{ 'site-mobile-nav-child-link-active': isActive(child) }"
          :target="child.external ? '_blank' : undefined"
          :rel="child.external ? 'noreferrer' : undefined"
          :type="!hasTarget(child) && child.children.length === 0 ? 'button' : undefined"
          tabindex="0"
          @click="handleSelect(child)"
        >
          <span v-if="child.icon" class="site-mobile-nav-icon">{{ child.icon }}</span>
          <span class="site-mobile-nav-child-text">
            <span class="site-mobile-nav-label">{{ child.label }}</span>
            <span v-if="child.description || child.meta" class="site-mobile-nav-description">
              {{ child.description || child.meta }}
            </span>
          </span>
        </component>
      </div>
    </div>
  </nav>
</template>

<script setup>
import { computed } from 'vue'
import { ArrowUpRight, Check } from '@lucide/vue'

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

const emit = defineEmits(['select'])

const normalizedItems = computed(() => normalizeMenuItems(props.items))

const hasTarget = hasMenuItemTarget

function getItemComponent(item) {
  return getMenuItemComponent(item, 'div')
}

function isActive(item) {
  return isMenuItemActive(item, props.activePath)
}

function handleSelect(item) {
  if (hasTarget(item)) {
    emit('select', item)
  }
}
</script>

<style scoped>
.site-mobile-nav-list,
.site-mobile-nav-children {
  display: grid;
  gap: 0.125rem;
}

.site-mobile-nav-link,
.site-mobile-nav-child-link {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  width: 100%;
  min-height: 2.75rem;
  border-radius: var(--theme-radius-item);
  color: var(--theme-body-color);
  background: transparent;
  font-size: 0.9375rem;
  font-weight: 500;
  text-align: left;
}

.site-mobile-nav-link-group {
  color: var(--theme-text-soft);
  font-size: 0.8125rem;
}

.site-mobile-nav-children {
  padding-left: 0.75rem;
}

@media (hover: hover) {
  .site-mobile-nav-link:not(.site-mobile-nav-link-group):hover,
  .site-mobile-nav-child-link:hover {
    background: var(--theme-chip-hover);
  }
}

.site-mobile-nav-link-active,
.site-mobile-nav-child-link-active,
.site-mobile-nav-link:not(.site-mobile-nav-link-group):active,
.site-mobile-nav-child-link:active {
  color: var(--theme-link);
  background: var(--theme-accent-softer);
}

.site-mobile-nav-label,
.site-mobile-nav-child-text {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.site-mobile-nav-child-text {
  display: grid;
  gap: 0.125rem;
}

.site-mobile-nav-description {
  color: var(--theme-text-soft);
  font-size: 0.8125rem;
  line-height: 1.4;
}
</style>
