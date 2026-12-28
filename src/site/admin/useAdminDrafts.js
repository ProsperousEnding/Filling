import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { readAdminSource } from './adminConfigModel.js'
import { localAdmin } from './adminApi.js'
import { createDraftStore } from './adminDrafts.js'

const ADMIN_DRAFT_STORAGE_KEY = localAdmin
  ? 'filling-admin-local-draft-v1:' + import.meta.env.BASE_URL
  : 'filling-admin-config-draft-v1'

export function useAdminDrafts({
  files,
  selectedFile,
  editorMode,
  dirtyFiles,
  headOid,
  normalizeToml,
  showPublishReview,
  confirm,
  reload
}) {
  const draftSaved = ref(false)
  const draftLabel = computed(() => (draftSaved.value ? '草稿已保存在本机' : '草稿暂未保存，请勿关闭页面'))
  const tabConflict = ref(false)
  let draftStore

  function snapshotDraft() {
    return {
      headOid: headOid.value,
      updatedAt: new Date().toISOString(),
      files: dirtyFiles.value.map(({ key, content, originalContent, conflict }) => ({
        key,
        content,
        originalContent,
        conflict
      }))
    }
  }

  function persistDraft(force = false) {
    draftSaved.value = false
    if (!draftStore) return
    try {
      const saved = draftStore.write(snapshotDraft(), force, true)
      tabConflict.value = !saved
      draftSaved.value = saved
    } catch {
      // Publishing remains available when the browser disallows local storage.
    }
  }

  function handleStorage(event) {
    if (!draftStore) return
    if (event.key !== ADMIN_DRAFT_STORAGE_KEY && event.key !== null) return
    if (draftStore.conflicts(snapshotDraft(), true).length) {
      tabConflict.value = true
      draftSaved.value = false
      showPublishReview.value = false
    } else if (tabConflict.value) {
      // Recheck against storage and advance this tab's baseline without forcing a write.
      persistDraft()
    }
  }

  async function keepTabDraft() {
    if (
      await confirm({
        title: '保留本页草稿？',
        message: '将覆盖另一个标签页对相同设置的修改。',
        confirm: '覆盖并保留本页',
        danger: true
      })
    )
      persistDraft(true)
  }

  async function reloadDrafts() {
    if (
      !(await confirm({
        title: '载入其他标签页的草稿？',
        message: '本页尚未保存的修改将被放弃。',
        confirm: '放弃修改并载入',
        danger: true
      }))
    )
      return
    tabConflict.value = false
    reload()
  }

  function restoreStoredDraft() {
    try {
      draftStore = createDraftStore(window.localStorage, ADMIN_DRAFT_STORAGE_KEY)
    } catch {
      draftStore = null
      return false
    }
    const draft = draftStore.read()
    if (!Array.isArray(draft?.files)) return false
    for (const saved of draft.files) {
      const file = files.value.find(item => item.key === saved?.key)
      if (!file || typeof saved.content !== 'string') continue
      const content = normalizeToml(saved.content)
      if (content === file.originalContent) continue
      file.conflict =
        saved.conflict === true ||
        ((saved.headOid ?? draft.headOid) !== headOid.value && saved.originalContent !== file.originalContent)
      Object.assign(file, readAdminSource(file.key, content))
      if (!file.model && file === selectedFile.value) editorMode.value = 'toml'
    }
    return dirtyFiles.value.length > 0
  }

  onMounted(() => window.addEventListener('storage', handleStorage))
  onBeforeUnmount(() => window.removeEventListener('storage', handleStorage))

  function mediaDrafts() {
    const all = snapshotDraft().files
    try {
      const stored = JSON.parse(window.localStorage.getItem(ADMIN_DRAFT_STORAGE_KEY))
      if (Array.isArray(stored?.files)) all.push(...stored.files)
    } catch {
      /* Storage is optional. */
    }
    return all
  }

  function detachDraftStore() {
    draftStore = null
  }

  return {
    draftLabel,
    draftSaved,
    tabConflict,
    keepTabDraft,
    reloadDrafts,
    persistDraft,
    restoreStoredDraft,
    mediaDrafts,
    detachDraftStore
  }
}
