<template>
  <button
    type="button"
    class="media-icon"
    :class="{ primary, danger, held }"
    :aria-label="label"
    :data-align="align"
    @pointerdown="startHint"
    @pointerup="endHint"
    @pointercancel="endHint"
    @pointerleave="endHint"
    @contextmenu.prevent
    @click.capture="checkHint"
  >
    <slot />
  </button>
</template>

<script setup>
import { onBeforeUnmount, ref } from 'vue'

defineProps({
  label: { type: String, required: true },
  align: String,
  primary: Boolean,
  danger: Boolean
})

const held = ref(false)
let timer
let suppressClick = false

function startHint(event) {
  endHint()
  suppressClick = false
  if (event.pointerType !== 'touch') return
  timer = setTimeout(() => {
    held.value = true
    suppressClick = true
  }, 450)
}

function endHint() {
  clearTimeout(timer)
  held.value = false
}

function checkHint(event) {
  if (suppressClick && event.detail) event.stopImmediatePropagation()
  suppressClick = false
}

onBeforeUnmount(() => clearTimeout(timer))
</script>

<style scoped>
.media-icon {
  position: relative;
  display: inline-grid;
  place-items: center;
  min-width: 0;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  user-select: none;
  -webkit-touch-callout: none;
  color: var(--admin-text-muted);
  transition:
    background-color 140ms,
    color 140ms;
}
.media-icon:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}
.media-icon:is(:hover, :focus-visible, :active, [aria-pressed='true']):not(:disabled) {
  color: var(--admin-accent);
  background: var(--admin-accent-soft);
}
.media-icon.danger:is(:hover, :focus-visible, :active):not(:disabled) {
  color: var(--admin-danger);
  background: color-mix(in srgb, currentColor 10%, transparent);
}
.media-icon.primary:not(:disabled) {
  color: var(--admin-surface);
  background: var(--admin-accent);
}
.media-icon.primary:is(:hover, :focus-visible):not(:disabled) {
  background: var(--admin-accent-hover);
}
.media-icon::after {
  content: attr(aria-label);
  position: absolute;
  z-index: 4;
  bottom: calc(100% + 4px);
  left: 50%;
  transform: translateX(-50%);
  background: var(--admin-text);
  color: var(--admin-surface);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.5;
  padding: 5px 9px;
  border-radius: 7px;
  white-space: nowrap;
  visibility: hidden;
  pointer-events: none;
}
.media-icon[data-align='end']::after {
  left: auto;
  right: 0;
  transform: none;
}
.media-icon[data-align='start']::after {
  left: 0;
  transform: none;
}
@media (hover: hover) {
  .media-icon:hover:not(:disabled)::after {
    visibility: visible;
    transition: visibility 0s 0.25s;
  }
}
.media-icon:focus-visible::after,
.media-icon.held::after {
  visibility: visible;
}
@media (max-width: 1024px), (any-pointer: coarse) {
  .media-icon {
    width: 44px;
    height: 44px;
  }
}
</style>
