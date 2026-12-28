<template>
  <div class="image-actions">
    <AdminMediaButton
      v-if="writable"
      :label="preview ? '编辑图片' : '编辑'"
      align="start"
      @click="emit('edit')"
    >
      <Pencil />
    </AdminMediaButton>
    <AdminMediaButton label="复制直链" :align="writable ? undefined : 'start'" @click="emit('copy', false)">
      <Link2 />
    </AdminMediaButton>
    <AdminMediaButton label="复制 Markdown" align="end" @click="emit('copy', true)">
      <CodeXml />
    </AdminMediaButton>
    <AdminMediaButton v-if="writable" :label="removeLabel" align="end" danger @click="emit('remove')">
      <CircleMinus v-if="outside" />
      <Trash2 v-else />
    </AdminMediaButton>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { CircleMinus, CodeXml, Link2, Pencil, Trash2 } from '@lucide/vue'
import AdminMediaButton from './AdminMediaButton.vue'

const props = defineProps({ writable: Boolean, outside: Boolean, preview: Boolean })
const emit = defineEmits(['edit', 'copy', 'remove'])
const removeLabel = computed(() => {
  if (props.outside) return props.preview ? '移除记录' : '移除'
  return props.preview ? '删除图片' : '删除'
})
</script>

<style scoped>
.image-actions {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  align-items: center;
  justify-items: center;
}
.image-actions button {
  width: 100%;
  max-width: 54px;
  border-radius: 8px;
  outline-offset: -2px;
}
.image-actions button :deep(svg) {
  width: 17px;
  height: 17px;
}
</style>
