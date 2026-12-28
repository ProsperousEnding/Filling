import { createHash, randomBytes } from 'node:crypto'
import { lookup } from 'node:dns/promises'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { request as httpsRequest } from 'node:https'
import { homedir } from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'

import { assertPublicAddresses } from '../worker/src/media/hostTransport.js'
import { mediaStore } from '../worker/src/media/store.js'
import { localReferences } from './local-media.mjs'

// Pin the validated address for this connection while TLS checks the hostname.
export async function localTransport(request) {
  const url = new URL(request.url)
  const addresses = await lookup(url.hostname, { all: true })
  assertPublicAddresses(addresses.map(item => item.address))
  const { address, family } = addresses[0]
  const bytes = Buffer.from(await request.arrayBuffer())
  return new Promise((resolve, reject) => {
    const req = httpsRequest(
      url,
      {
        method: 'POST',
        agent: false,
        signal: request.signal,
        family,
        headers: { ...Object.fromEntries(request.headers), 'content-length': bytes.length },
        lookup: (_name, _options, callback) => callback(null, address, family)
      },
      response => {
        const status = response.statusCode
        if (status === 204 || status === 205 || status === 304) {
          response.resume()
          resolve(new Response(null, { status }))
        } else resolve(new Response(Readable.toWeb(response), { status }))
      }
    )
    req.on('error', reject)
    req.end(bytes)
  })
}

export function sqliteAdapter(db) {
  function prepare(sql, args = []) {
    const statement = db.prepare(sql)
    return {
      bind: (...values) => prepare(sql, values),
      all: () => ({ results: statement.all(...args) }),
      run: () => ({ meta: statement.run(...args) })
    }
  }
  return {
    prepare,
    batch(statements) {
      db.exec('BEGIN IMMEDIATE')
      try {
        const results = statements.map(statement => statement.run())
        db.exec('COMMIT')
        return results
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    }
  }
}

export async function localHosts(root, directory) {
  const { DatabaseSync } = await import('node:sqlite')
  const id = createHash('sha256').update(root).digest('hex').slice(0, 20)
  const dir = directory || path.join(homedir(), '.config', 'filling', id)
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const keyFile = path.join(dir, 'media.key')
  try {
    await writeFile(keyFile, randomBytes(32).toString('base64'), { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
  const key = (await readFile(keyFile, 'utf8')).trim()
  const sql = await readFile(new URL('../worker/migrations/0001_media.sql', import.meta.url), 'utf8')
  const db = new DatabaseSync(path.join(dir, 'media.sqlite'))
  db.exec(sql)
  return {
    store: mediaStore(sqliteAdapter(db)),
    key,
    transport: localTransport,
    readReferences: () => localReferences(root),
    close: () => db.close()
  }
}
