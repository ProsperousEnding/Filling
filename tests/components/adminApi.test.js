import { afterEach, expect, test, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})

test('a static site with an empty API URL never contacts the demo backend', async () => {
  vi.stubEnv('DEV', false)
  vi.stubEnv('VITE_ADMIN_API_URL', '')
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  const api = await import('../../src/site/admin/adminApi.js')
  expect(api.getAdminLoginUrl()).toBe('')
  expect(await api.getAdminSession()).toEqual({ authenticated: false, user: null })
  expect(request).not.toHaveBeenCalled()
})

test('an independent backend uses its own login URL', async () => {
  vi.stubEnv('VITE_ADMIN_API_URL', 'https://admin.example.org/')
  const api = await import('../../src/site/admin/adminApi.js')
  expect(api.getAdminLoginUrl()).toBe('https://admin.example.org/auth/github')
})
