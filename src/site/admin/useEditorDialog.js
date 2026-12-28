import { computed, inject, nextTick, onBeforeUnmount, provide, ref, unref } from 'vue'

const editorContext = Symbol('admin editors')

export function provideEditors(confirmation) {
  const editors = new Set()
  provide(editorContext, { editors, confirmation })
  return {
    hasDraft: () => [...editors].some(editor => editor.dirty.value),
    busy: () => [...editors].some(editor => editor.busy?.value),
    dismiss() {
      const dialog =
        document.querySelector('.admin-shell dialog.admin-confirm[open]') ||
        document.querySelector('.admin-shell dialog[open] dialog[open]') ||
        document.querySelector('.admin-shell dialog[open]')
      if (!dialog) return false
      const editor = [...editors].find(item => item.dialog.value === dialog)
      if (editor) editor.requestClose()
      else if (dialog.dataset.busy !== 'true') dialog.close()
      return true
    }
  }
}

export function useEditorDialog(dialog, { snapshot, title, busy, reset, confirmation }) {
  const context = inject(editorContext, null)
  const baseline = ref(null)
  const dirty = computed(() => baseline.value !== null && baseline.value !== JSON.stringify(snapshot()))
  let asking = false
  let lastField
  let trigger

  function rememberField(event) {
    if (event.target.closest('dialog') === dialog.value && event.target.matches('input, textarea, select')) {
      lastField = event.target
    }
  }

  function begin(opener = document.activeElement) {
    baseline.value = JSON.stringify(snapshot())
    trigger = opener
    nextTick(() => {
      if (!dialog.value || baseline.value === null) return
      dialog.value.addEventListener('focusin', rememberField)
      dialog.value.showModal()
    })
  }

  function finish() {
    if (baseline.value === null) return
    baseline.value = null
    dialog.value?.removeEventListener('focusin', rememberField)
    dialog.value?.close()
    lastField = null
    reset?.()
    const previous = trigger
    trigger = null
    nextTick(() => previous?.isConnected && previous.focus({ preventScroll: true }))
  }

  async function requestClose() {
    if (busy?.value || asking) return false
    if (dirty.value) {
      asking = true
      const accepted = await (confirmation || context.confirmation).value.ask({
        title: `放弃${unref(title)}的修改？`,
        message: '关闭后，这次填写的内容将丢失。',
        confirm: '放弃修改',
        danger: true
      })
      asking = false
      if (!accepted || busy?.value) {
        if (lastField?.isConnected) lastField.focus({ preventScroll: true })
        return false
      }
    }
    finish()
    return true
  }

  function handleNativeClose() {
    if (!dialog.value || dialog.value.open || baseline.value === null) return
    // Some platforms close a dialog directly without a cancellable event.
    if (busy?.value || dirty.value) dialog.value.showModal()
    requestClose()
  }

  const editor = { dialog, requestClose, dirty, busy }
  context?.editors.add(editor)
  onBeforeUnmount(() => {
    context?.editors.delete(editor)
    dialog.value?.removeEventListener('focusin', rememberField)
  })
  return { begin, finish, requestClose, handleNativeClose, dirty }
}
