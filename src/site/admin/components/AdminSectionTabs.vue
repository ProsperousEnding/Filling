<template>
  <div class="admin-tab-row">
    <button
      v-if="overflow"
      type="button"
      class="admin-icon-command"
      :disabled="!left"
      aria-label="向左滚动分类"
      @click="scroll(-1)"
    >
      <ChevronLeft />
    </button>
    <div ref="strip" class="admin-sections" role="group" aria-label="设置分类" @scroll="measure">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        :aria-pressed="current === tab.id"
        @click="emit('select', tab.id)"
      >
        {{ tab.title }}<i v-if="dirty.includes(tab.id)" aria-label="有待处理的修改" />
      </button>
    </div>
    <button
      v-if="overflow"
      type="button"
      class="admin-icon-command"
      :disabled="!right"
      aria-label="向右滚动分类"
      @click="scroll(1)"
    >
      <ChevronRight />
    </button>
  </div>
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight } from '@lucide/vue'

const props = defineProps({ tabs: Array, current: String, dirty: Array })
const emit = defineEmits(['select'])
const strip = ref()
const left = ref(false)
const right = ref(false)
const overflow = ref(false)
let observer

function measure() {
  const el = strip.value
  left.value = el.scrollLeft > 1
  right.value = el.scrollWidth - el.clientWidth - el.scrollLeft > 1
}

function scroll(direction) {
  strip.value.scrollBy({ left: direction * strip.value.clientWidth * 0.8 })
}

async function reveal() {
  const el = strip.value
  const required =
    Array.from(el.children).reduce((sum, item) => sum + item.offsetWidth, 0) +
    (el.children.length - 1) * parseFloat(getComputedStyle(el).columnGap)
  overflow.value = required > el.parentElement.clientWidth
  await nextTick()
  if (!strip.value) return
  const selected = el.querySelector('[aria-pressed="true"]')
  if (selected) {
    const center = selected.offsetLeft + selected.offsetWidth / 2
    el.scrollLeft = center - el.clientWidth / 2
  }
  measure()
}

watch(() => [props.current, props.dirty], reveal, { flush: 'post' })
onMounted(() => {
  observer = new ResizeObserver(reveal)
  observer.observe(strip.value.parentElement)
  reveal()
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<style scoped>
.admin-tab-row {
  display: flex;
  align-items: center;
  margin-bottom: 20px;
  border-bottom: 1px solid var(--admin-border);
}
.admin-tab-row > button {
  width: 44px;
  height: 44px;
  flex: none;
  background: transparent;
  border: none;
}
.admin-tab-row .admin-sections {
  position: relative;
  min-width: 0;
  flex: 1;
  scrollbar-width: thin;
  overscroll-behavior-x: contain;
}
.admin-sections button {
  min-height: 44px;
  outline-offset: -3px;
}
</style>
