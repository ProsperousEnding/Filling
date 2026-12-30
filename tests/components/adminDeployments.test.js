import { ref } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { getAdminDeployments } from '../../src/site/admin/adminApi.js'
import { useAdminDeployments } from '../../src/site/admin/useAdminDeployments.js'

vi.mock('../../src/site/admin/adminApi.js', () => ({ getAdminDeployments: vi.fn() }))

let wrapper, tracker, notify, runs
const repo = { branch: 'main', owner: 'demo', repo: 'blog' }
const cancelled = {
  id: 4,
  headSha: 'first',
  workflowId: 7,
  branch: 'main',
  status: 'completed',
  conclusion: 'cancelled'
}
const next = { id: 5, headSha: 'second', workflowId: 7, branch: 'main', status: 'in_progress' }
async function open() {
  wrapper = mount({
    setup() {
      tracker = useAdminDeployments(ref({ authenticated: true }), new AbortController().signal, notify)
      return () => null
    }
  })
  await tracker.restoreDeployments(repo)
}

beforeEach(async () => {
  vi.useFakeTimers()
  sessionStorage.clear()
  notify = vi.fn()
  runs = []
  getAdminDeployments.mockImplementation(async () => ({ runs }))
  await open()
})
afterEach(() => {
  wrapper.unmount()
  vi.useRealTimers()
})

it('keeps the cancellation deadline across refresh and reports a neutral cancellation after 30 seconds', async () => {
  runs = [cancelled]
  await tracker.startDeploymentPolling('first')
  await vi.advanceTimersByTimeAsync(17_000)
  wrapper.unmount()
  await open()
  await vi.advanceTimersByTimeAsync(12_999)
  expect(notify).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(notify).toHaveBeenCalledWith('info', '本次提交发布已取消')
  expect(tracker.pendingDeploymentHeadOid.value).toBe('')
})

it('follows a delayed replacement across reload and surfaces actual failure', async () => {
  runs = [cancelled]
  await tracker.startDeploymentPolling('first')
  await vi.advanceTimersByTimeAsync(10_000)
  runs = [next, { ...cancelled, supersededBy: next.id }]
  await vi.advanceTimersByTimeAsync(5000)
  expect(tracker.pendingDeploymentHeadOid.value).toBe('second')
  expect(notify).toHaveBeenCalledWith('info', expect.stringContaining('已被后续发布取代'))
  wrapper.unmount()
  await open()
  expect(tracker.pendingRun.value.id).toBe(next.id)
  runs = [{ ...next, status: 'completed', conclusion: 'failure' }]
  await vi.advanceTimersByTimeAsync(5000)
  expect(notify).toHaveBeenCalledWith('error', '本次提交发布失败')
})

it('ignores stale requests after consecutive saves', async () => {
  let release
  getAdminDeployments.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        release = resolve
      })
  )
  const first = tracker.startDeploymentPolling('first')
  await tracker.startDeploymentPolling('second')
  runs = [next]
  release({ runs: [cancelled] })
  await first
  expect(tracker.pendingRun.value.id).toBe(5)
  runs = [{ ...next, status: 'completed', conclusion: 'success' }]
  await vi.advanceTimersByTimeAsync(5000)
  expect(notify).toHaveBeenCalledExactlyOnceWith('success', '本次提交发布成功')
})

it('stops waiting even if the last deployment check stalls', async () => {
  runs = [cancelled]
  await tracker.startDeploymentPolling('first')
  let resolvePoll
  getAdminDeployments.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        resolvePoll = resolve
      })
  )
  await vi.advanceTimersByTimeAsync(30_000)
  expect(notify).toHaveBeenCalledExactlyOnceWith('info', '本次提交发布已取消')
  resolvePoll({ runs: [next, { ...cancelled, supersededBy: next.id }] })
  await vi.advanceTimersByTimeAsync(1)
  expect(tracker.pendingDeploymentHeadOid.value).toBe('')
  expect(tracker.completedSubmission.value.id).toBe(cancelled.id)
})

it('tracks both site workflows and ignores unrelated checks', async () => {
  runs = [
    { ...next, workflowPath: '.github/workflows/site.yml@refs/heads/main' },
    { ...cancelled, workflowPath: '.github/workflows/deploy-pages.yml' },
    { ...next, id: 6, workflowPath: '.github/workflows/test-site.yml' }
  ]
  await tracker.loadDeployments()
  expect(tracker.deployments.value.map(run => run.id)).toEqual([5, 4])
})
