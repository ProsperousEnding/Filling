import { expect, test, vi } from 'vitest'

import service from '../../src/framework/adapters/markdown/contentService.js'

vi.mock('../../src/framework/generated/searchIndex.generated.js', () => ({
  default: {
    entries: ['images/one.webp', '/images/two.webp', 'https://example.org/three.webp', ''].map(cover => ({
      titleHaystack: 'hello',
      cover
    }))
  }
}))

test('search resolves cover paths per site without changing the shared index', async () => {
  const subsite = { baseUrl: '/notes/' }
  const page = await service.searchArticles.call(subsite, { keyword: 'hello', page: 1, pageSize: 4 })
  expect(page.data.map(item => item.cover)).toEqual([
    '/notes/images/one.webp',
    '/notes/images/two.webp',
    'https://example.org/three.webp',
    ''
  ])
  const results = await service.searchArticles.call({ baseUrl: '/' }, 'hello')
  expect(results[0].cover).toBe('/images/one.webp')
})
