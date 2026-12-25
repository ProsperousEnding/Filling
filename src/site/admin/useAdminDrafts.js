import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { parseToml as parse } from '@framework/utils/tomlParser.js'
import { createAdminConfigModel } from './adminConfigModel.js'
import { createDraftStore } from './adminDrafts.js'

const ADMIN_DRAFT_STORAGE_KEY = 'filling-admin-config-draft-v1'

export function useAdminDrafts({
  files,
  selectedFile,
  editorMode,
  dirtyFiles,
  headOid,
  normalizeToml,
  showPublishReview,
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
    }
  }

  function keepTabDraft() {
    if (window.confirm('用本页修改覆盖另一个标签页对相同设置的修改？')) persistDraft(true)
  }

  function reloadDrafts() {
    if (!window.confirm('放弃本页尚未保存的修改，重新载入本机草稿？')) return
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
      file.content = content
      try {
        file.model = createAdminConfigModel(file.key, parse(content))
      } catch {
        // Preserve unfinished TOML exactly. Never replace it with a stale form.
        if (file.key === selectedFile.value?.key) editorMode.value = 'toml'
      }
    }
    return dirtyFiles.value.length > 0
  }

  onMounted(() => window.addEventListener('storage', handleStorage))
  onBeforeUnmount(() => window.removeEventListener('storage', handleStorage))

  function detachDraftStore() {
    draftStore = null
  }

  return {
    draftLabel,
    tabConflict,
    keepTabDraft,
    reloadDrafts,
    persistDraft,
    restoreStoredDraft,
    detachDraftStore
  }
}
