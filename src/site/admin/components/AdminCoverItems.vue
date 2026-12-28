<template>
  <div class="cover-items">
    <div class="item-tools">
      <AdminImagePicker :value="urls" @select="append" />
      <div v-if="pages > 1" class="item-pages">
        <AdminMediaButton label="上一页" :disabled="page === 1" @click="page--"
          ><ChevronLeft
        /></AdminMediaButton>
        <span>{{ page }} / {{ pages }}</span>
        <AdminMediaButton label="下一页" align="end" :disabled="page === pages" @click="page++"
          ><ChevronRight
        /></AdminMediaButton>
      </div>
    </div>
    <div v-if="visible.length" class="cover-thumbs">
      <button
        v-for="(url, index) in visible"
        :key="start + index"
        type="button"
        :aria-pressed="selected === start + index"
        :aria-label="'编辑第 ' + (start + index + 1) + ' 张封面'"
        :title="url"
        @click="select(start + index)"
      >
        <img v-if="preview(url)" :src="preview(url)" referrerpolicy="no-referrer" alt="" loading="lazy" />
        <ImageOff v-else />
        <Pencil aria-hidden="true" />
      </button>
    </div>
    <div v-if="selected !== null && selected < urls.length" class="cover-row">
      <input
        ref="editor"
        class="admin-control"
        aria-label="单张封面地址"
        :value="urls[selected]"
        spellcheck="false"
        @input="replace($event.target.value)"
        @keydown.enter.prevent="$event.target.blur()"
      />
      <AdminMediaButton label="移出封面库" danger align="end" @click="remove"
        ><CircleMinus
      /></AdminMediaButton>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight, CircleMinus, ImageOff, Pencil } from '@lucide/vue'
import { resolveSiteAssetUrl } from '@framework/utils/siteAsset.js'
import { editCoverUrls } from '../coverPools.js'
import AdminImagePicker from './AdminImagePicker.vue'
import AdminMediaButton from './AdminMediaButton.vue'

const raw = defineModel({ type: String, required: true })
const pageSize = 8
const page = ref(1)
const editor = ref()
const selected = ref(null)
const urls = computed(() =>
  raw.value || selected.value !== null ? raw.value.split(/\r?\n/u) : []
)
const pages = computed(() => Math.max(1, Math.ceil(urls.value.length / pageSize)))
const start = computed(() => (page.value - 1) * pageSize)
const visible = computed(() => urls.value.slice(start.value, start.value + pageSize))
watch(pages, count => {
  page.value = Math.min(page.value, count)
})
watch(page, () => {
  selected.value = null
})

function preview(url) {
  return editCoverUrls(url, '', '').error ? '' : resolveSiteAssetUrl(url, import.meta.env.BASE_URL)
}

function append(values) {
  raw.value = values.join('\n')
  page.value = pages.value
  selected.value = null
}

async function select(index) {
  selected.value = index
  await nextTick()
  editor.value?.select()
}

function replace(value) {
  const values = [...urls.value]
  values[selected.value] = value
  raw.value = values.join('\n')
}

function remove() {
  const values = [...urls.value]
  values.splice(selected.value, 1)
  raw.value = values.join('\n')
  selected.value = null
}
</script>

<style scoped>
.cover-items {
  display: grid;
  gap: 10px;
  min-width: 0;
}
.item-tools,
.item-pages,
.cover-row {
  display: flex;
  align-items: center;
  font-size: 13px;
  flex-wrap: wrap;
}
.item-tools {
  justify-content: space-between;
}
.cover-row input {
  flex: 1;
  min-width: 0;
}
.cover-thumbs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.cover-thumbs button {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 16 / 9;
  min-height: 44px;
  overflow: hidden;
  border-radius: 8px;
  background: var(--admin-surface-muted);
}
.cover-thumbs button[aria-pressed='true'] {
  outline: 2px solid var(--admin-accent);
  outline-offset: 1px;
}
.cover-thumbs img {
  position: absolute;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.cover-thumbs svg:last-child {
  position: absolute;
  bottom: 4px;
  right: 4px;
  background: var(--admin-surface);
  border-radius: 5px;
  padding: 3px;
}
</style>
