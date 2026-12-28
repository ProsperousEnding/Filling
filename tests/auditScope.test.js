import assert from 'node:assert/strict'
import test from 'node:test'
import { onlyContent, skipAudit } from '../scripts/audit-scope.mjs'

test('only known content paths can skip audits', () => {
  const files = [
    'blog/config/site.toml',
    'blog/content/articles/a.md',
    'public/images/a.webp',
    'docs/image-provenance.csv'
  ]
  assert.ok(onlyContent(files))
  for (const file of [
    'package.json',
    'pnpm-lock.yaml',
    'public/images/a.js',
    'src/App.vue',
    'blog/config/README.md'
  ]) {
    assert.equal(onlyContent([...files, file]), false)
  }
  assert.equal(onlyContent([]), false)
})

test('audit selection uses a verified deployment and fails closed', async () => {
  const sha = 'a'.repeat(40)
  const env = {
    DEFAULT_BRANCH: 'main',
    GITHUB_REF: 'refs/heads/main',
    GITHUB_EVENT_NAME: 'push',
    GITHUB_SHA: 'b'.repeat(40)
  }
  const get = async url =>
    Response.json(
      url.includes('/statuses')
        ? [{ state: url.includes('/1/') ? 'failure' : 'success' }]
        : [{ id: 1 }, { id: 2, sha }]
    )
  const git = (...args) => {
    assert.ok(args.includes(sha) && args.includes(env.GITHUB_SHA))
    return 'blog/config/site.toml\0'
  }
  assert.ok(await skipAudit(env, get, git))
  for (const event of ['pull_request', 'workflow_dispatch', 'schedule']) {
    assert.equal(await skipAudit({ ...env, GITHUB_EVENT_NAME: event }, get, git), false)
  }
  assert.equal(await skipAudit(env, async () => Response.json([]), git), false)
  assert.equal(
    await skipAudit(env, get, () => {
      throw new Error()
    }),
    false
  )
  assert.equal(await skipAudit(env, get, () => 'package.json\0blog/config/site.toml\0'), false)
})
