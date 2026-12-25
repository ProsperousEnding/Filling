import { afterEach, expect, it, vi } from 'vitest'

import { installAnalytics } from '../../src/framework/utils/analyticsScripts.js'

const umami = {
  enabled: true,
  trackLocalhost: true,
  respectDnt: true,
  umami: { ready: true, scriptUrl: '/stats.js', websiteId: 'test' }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.querySelectorAll('script[id^="blog-analytics-"]').forEach((script) => script.remove())
})

it('shares the bootstrap script, removes failed requests and retries on a later visit', () => {
  const append = document.head.appendChild.bind(document.head)
  vi.spyOn(document.head, 'appendChild').mockImplementation((script) => {
    // Let the test dispatch the load error instead of fetching an external script.
    script.type = 'application/json'
    return append(script)
  })
  expect(installAnalytics(umami)).toBe(true)
  const script = document.querySelector('#blog-analytics-umami-script')
  expect(script.dataset.websiteId).toBe('test')
  installAnalytics(umami)
  expect(document.querySelectorAll('#blog-analytics-umami-script')).toHaveLength(1)
  script.dispatchEvent(new Event('error'))
  expect(script.isConnected).toBe(false)
  installAnalytics(umami)
  const retried = document.querySelector('#blog-analytics-umami-script')
  expect(retried).not.toBeNull()
  expect(retried).not.toBe(script)
})

it('skips tracking when disabled or when the visitor requests Do Not Track', () => {
  expect(installAnalytics({ ...umami, enabled: false })).toBe(false)
  vi.stubGlobal('doNotTrack', '1')
  expect(installAnalytics(umami)).toBe(false)
  expect(document.querySelector('#blog-analytics-umami-script')).toBeNull()
})
