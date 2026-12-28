<template>
  <dialog
    ref="dialog"
    class="admin-modal admin-confirm"
    :aria-label="action.title"
    @cancel.prevent="finish(false)"
    @close="!$event.target.open && finish(false)"
  >
    <header>
      <div>
        <h2>{{ action.title }}</h2>
        <p>{{ action.message }}</p>
      </div>
    </header>
    <footer>
      <button type="button" class="admin-command" autofocus @click="finish(false)">取消</button>
      <button
        type="button"
        class="admin-command"
        :class="action.danger ? 'admin-destructive' : 'admin-command-primary'"
        @click="finish(true)"
      >
        {{ action.confirm }}
      </button>
    </footer>
  </dialog>
</template>

<script setup>
import { nextTick, onBeforeUnmount, ref } from 'vue'

const dialog = ref(null)
const action = ref({})
let resolveAction

function ask(options) {
  if (resolveAction) return Promise.resolve(false)
  action.value = options
  nextTick(() => {
    if (resolveAction) dialog.value?.showModal()
  })
  return new Promise(resolve => {
    resolveAction = resolve
  })
}

function finish(accepted) {
  if (!resolveAction) return
  if (dialog.value?.open) dialog.value.close()
  resolveAction(accepted)
  resolveAction = null
}

onBeforeUnmount(() => finish(false))
defineExpose({ ask })
</script>

<style scoped>
.admin-confirm {
  max-width: min(440px, 100vw);
}
.admin-confirm > header {
  border: none;
  padding-bottom: 10px;
}
.admin-confirm h2 {
  overflow-wrap: anywhere;
}
.admin-confirm p {
  margin-top: 10px;
  line-height: 1.65;
}
.admin-confirm > footer {
  border: none;
}
.admin-destructive {
  border-color: var(--admin-danger);
  background: var(--admin-danger);
  color: var(--admin-surface);
}
.admin-destructive:hover:not(:disabled) {
  border-color: var(--admin-danger);
  background: var(--admin-danger);
  color: var(--admin-surface);
  filter: brightness(0.9);
}
</style>
