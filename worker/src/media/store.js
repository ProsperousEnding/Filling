// Both D1 and the local SQLite adapter execute the same transactional batches.
export function mediaStore(db) {
  function prepare(sql, args) {
    const statement = db.prepare(sql)
    return args.length ? statement.bind(...args) : statement
  }
  async function rows(sql, ...args) {
    return (await prepare(sql, args).all()).results
  }
  function batch(queries) {
    return db.batch(queries.map(([sql, ...args]) => prepare(sql, args)))
  }
  const insertImage = record => [
    'INSERT OR IGNORE INTO media_images VALUES (?, ?)',
    record.path,
    JSON.stringify(record)
  ]
  return {
    async list() {
      const hosts = (await rows('SELECT profile FROM media_hosts ORDER BY rowid')).map(row =>
        JSON.parse(row.profile)
      )
      const images = (await rows('SELECT record FROM media_images ORDER BY rowid DESC')).map(row =>
        JSON.parse(row.record)
      )
      const attempts = await rows(
        "SELECT * FROM media_attempts WHERE status != 'success' ORDER BY created DESC LIMIT 20"
      )
      const preferred = (await rows("SELECT value FROM media_preferences WHERE key='default'"))[0]?.value
      const defaultId =
        hosts.find(host => host.id === preferred && host.enabled)?.id ||
        hosts.find(host => host.enabled)?.id ||
        ''
      return { hosts, images, attempts, defaultId }
    },
    async get(id) {
      const row = (await rows('SELECT * FROM media_hosts WHERE id = ?', id))[0]
      if (row) return { ...JSON.parse(row.profile), credentials: row.credentials }
    },
    async save({ credentials, ...profile }, previous, makeDefault) {
      const value = JSON.stringify(profile)
      const statements = [
        previous
          ? [
              "UPDATE media_hosts SET profile = ?, credentials = ? WHERE id = ? AND json_extract(profile, '$.revision') = ?",
              value,
              credentials,
              profile.id,
              previous
            ]
          : ['INSERT OR IGNORE INTO media_hosts VALUES (?, ?, ?)', profile.id, value, credentials]
      ]
      if (makeDefault)
        statements.push([
          "INSERT OR REPLACE INTO media_preferences SELECT 'default', id FROM media_hosts WHERE id = ? AND profile = ?",
          profile.id,
          value
        ])
      return (await batch(statements))[0].meta.changes
    },
    removeHost: id => batch([['DELETE FROM media_hosts WHERE id = ?', id]]),
    async saveImage(record, previous) {
      const query = previous
        ? [
            'UPDATE OR IGNORE media_images SET url = ?, record = ? WHERE url = ? AND record = ?',
            record.path,
            JSON.stringify(record),
            previous.path,
            JSON.stringify(previous)
          ]
        : insertImage(record)
      return (await batch([query]))[0].meta.changes
    },
    async import(hosts, records) {
      const queries = [
        ...hosts.map(profile => [
          'INSERT OR IGNORE INTO media_hosts VALUES (?, ?, ?)',
          profile.id,
          JSON.stringify(profile),
          ''
        ]),
        ...records.map(insertImage)
      ]
      let count = 0
      for (let i = 0; i < queries.length; i += 50) {
        for (const result of await batch(queries.slice(i, i + 50))) count += result.meta.changes
      }
      return count
    },
    removeImages: urls => batch(urls.map(url => ['DELETE FROM media_images WHERE url = ?', url])),
    start: (id, name, host) =>
      batch([["INSERT INTO media_attempts VALUES (?, ?, ?, ?, 'unknown')", id, name, host, Date.now()]]),
    finish: (id, status, record) =>
      batch([
        ...(record ? [insertImage(record)] : []),
        ['UPDATE media_attempts SET status = ? WHERE id = ?', status, id],
        ["DELETE FROM media_attempts WHERE status = 'success' AND created < ?", Date.now() - 86400000 * 7]
      ]),
    dismiss: id => batch([['DELETE FROM media_attempts WHERE id = ?', id]])
  }
}
