import assert from 'node:assert/strict'
import test from 'node:test'
import { deploymentStatus } from '../src/site/admin/adminSections.js'
import { linkWorkflowRuns } from '../worker/src/github.js'

const settings = { owner: 'demo', repo: 'blog', branch: 'main' }
const run = {
  head_branch: 'main',
  workflow_id: 17,
  path: '.github/workflows/deploy-pages.yml',
  id: 21,
  run_number: 4,
  head_sha: 'abc',
  status: 'completed',
  conclusion: 'cancelled'
}
const next = { ...run, id: 22, run_number: 5, head_sha: 'def', status: 'in_progress', conclusion: null }

test('a later run only replaces a cancelled push when GitHub confirms ancestry in the same workflow', async () => {
  const compared = []
  const runs = await linkWorkflowRuns(
    settings,
    '',
    [
      run,
      next,
      { ...next, run_number: 9, head_branch: 'other' },
      { ...next, run_number: 7, workflow_id: 42 },
      { ...next, run_number: 2 }
    ],
    async url => {
      compared.push(url)
      return Response.json({ status: 'ahead', merge_base_commit: { sha: 'abc' } })
    }
  )
  assert.equal(compared.length, 1)
  assert.match(compared[0], /compare\/abc\.\.\.def/u)
  assert.equal(runs[0].supersededBy, 22)
  assert.equal(runs[0].workflowId, 17)
  assert.equal(deploymentStatus(runs[0]), '已被后续发布取代')
})

test('divergent commits and unavailable comparisons stay cancelled', async () => {
  for (const result of [
    { status: 'diverged' },
    { status: 'ahead', merge_base_commit: { sha: 'other' } },
    null
  ]) {
    const [original] = await linkWorkflowRuns(settings, '', [run, next], async () =>
      Response.json(result, { status: result ? 200 : 503 })
    )
    assert.equal(original.supersededBy, null)
    assert.equal(deploymentStatus(original), '发布已取消')
  }
})
