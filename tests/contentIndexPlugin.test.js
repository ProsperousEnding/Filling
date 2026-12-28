import assert from 'node:assert/strict'
import { EventEmitter, once } from 'node:events'
import test from 'node:test'

import { contentIndexPlugin } from '../scripts/vite-plugin-content-index.mjs'

test('invalid config stops production builds but the dev watcher can recover and coalesce saves', async t => {
  const watcher = new EventEmitter()
  const messages = new EventEmitter()
  const errors = []
  let invalid = true
  let configs = 0
  let indexes = 0
  const plugin = contentIndexPlugin({
    async buildConfig() {
      configs++
      if (invalid) throw new Error('Bad TOML')
    },
    async buildIndex() {
      indexes++
    }
  })
  t.after(() => plugin.closeBundle())
  await assert.rejects(plugin.buildStart(), /Bad TOML/u)
  plugin.configureServer({
    watcher,
    config: { logger: { error: message => errors.push(message) } },
    moduleGraph: { getModuleById: () => undefined },
    ws: { send: message => messages.emit('sent', message) }
  })
  const next = () =>
    once(messages, 'sent', { signal: AbortSignal.timeout(3000) }).then(([message]) => message)
  await plugin.buildStart()
  watcher.emit('change', 'blog/config/links.toml')
  assert.deepEqual(await next(), { type: 'custom', event: 'filling:config', data: { valid: false } })
  assert.deepEqual(errors, ['Bad TOML', 'Bad TOML'])
  assert.equal(indexes, 0)
  invalid = false
  configs = 0
  watcher.emit('add', 'blog/config/links.toml')
  watcher.emit('change', 'blog/config/site.toml')
  watcher.emit('change', 'blog/config/profile.toml')
  assert.deepEqual(await next(), { type: 'custom', event: 'filling:config', data: { valid: true } })
  assert.equal(configs, 1)
  assert.equal(indexes, 1)
  watcher.emit('change', 'blog/content/articles/example.md')
  assert.deepEqual(await next(), { type: 'full-reload' })
  assert.equal(configs, 1)
  assert.equal(indexes, 2)
})
