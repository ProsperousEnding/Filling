// Browser tabs share one stored draft. Each store remembers what its own tab last
// read or wrote, so a write only applies that tab's changes to the stored files.
function parseDraft(source) {
  let draft
  try {
    draft = JSON.parse(source || 'null')
  } catch {
    return null
  }
  if (!Array.isArray(draft?.files)) return null
  return { ...draft, files: Array.from(indexFiles(draft).values()) }
}

// Older drafts only have a shared headOid; keep it with each file once tabs mix.
function indexFiles(snapshot) {
  return new Map(
    (snapshot?.files || [])
      .filter(file => file?.key && typeof file.content === 'string')
      .map(file => [file.key, { ...file, headOid: file.headOid ?? snapshot.headOid }])
  )
}

// headOid is excluded: a newer remote version alone is not a draft edit.
function isSameEdit(left, right) {
  if (!left || !right) return left === right
  return (
    left.content === right.content &&
    left.originalContent === right.originalContent &&
    Boolean(left.conflict) === Boolean(right.conflict)
  )
}

export function createDraftStore(storage, key) {
  let baseline = new Map()

  function merge(snapshot, stored, includeStale = false) {
    const own = indexFiles(snapshot)
    const files = new Map(stored)
    const conflicts = []

    for (const fileKey of new Set([...baseline.keys(), ...own.keys()])) {
      const next = own.get(fileKey)
      const previous = baseline.get(fileKey)
      const current = stored.get(fileKey)
      if (isSameEdit(next, current)) continue
      // An unchanged draft can still be stale when the user is about to
      // publish it. Never overwrite that newer draft on an unrelated edit.
      if (isSameEdit(next, previous) && !includeStale) continue
      if (!isSameEdit(current, previous)) conflicts.push(fileKey)
      if (next) files.set(fileKey, next)
      else files.delete(fileKey)
    }

    return { own, files, conflicts }
  }

  return {
    // The caller is expected to adopt the result: later writes are compared to it.
    read() {
      let draft = null
      try {
        draft = parseDraft(storage.getItem(key))
      } catch {
        // Browser storage is optional.
      }
      baseline = indexFiles(draft)
      return draft
    },

    // Returns false without writing when another tab changed the same file, unless
    // forced. Storage failures throw, so they are not mistaken for conflicts.
    write(snapshot, force = false, includeStale = false) {
      const stored = indexFiles(parseDraft(storage.getItem(key)))
      const { own, files, conflicts } = merge(snapshot, stored, includeStale)
      if (conflicts.length > 0 && !force) return false

      const changed =
        files.size !== stored.size ||
        Array.from(files).some(([fileKey, file]) => file !== stored.get(fileKey))
      if (files.size === 0) {
        storage.removeItem(key)
      } else if (changed) {
        storage.setItem(key, JSON.stringify({ ...snapshot, files: Array.from(files.values()) }))
      }
      // Remember this tab's view, not the merged one, so edits it has not seen
      // are never treated as files it removed.
      baseline = own
      return true
    },

    // Keys of files changed both here and in another tab since the last read or write.
    conflicts(snapshot, includeStale = false) {
      try {
        return merge(snapshot, indexFiles(parseDraft(storage.getItem(key))), includeStale).conflicts
      } catch {
        return []
      }
    }
  }
}
