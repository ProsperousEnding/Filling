import assert from 'node:assert/strict'
import test from 'node:test'
import { createSiteContentAdapter } from '../src/site/contentAdapter.js'

test('SSR replies stay local to each render and hydrate synchronously, including empty results', async () => {
  const prerenderState = {}
  const service = { getArticleList: ({ page }) => ({ page, data: [] }) }
  const server = createSiteContentAdapter({ service, prerenderState })
  const first = server.getArticleList({ page: 1 })
  let calls = 0
  const client = createSiteContentAdapter({
    prerenderState: JSON.parse(JSON.stringify(prerenderState)),
    loadContent: async () => {
      if (++calls === 1) throw new Error('offline')
      return { default: service }
    }
  })
  assert.deepEqual(client.getArticleList({ page: 1 }), first)
  assert.equal(calls, 0)
  await assert.rejects(client.getArticleList({ page: 2 }), /offline/u)
  const pages = await Promise.all([2, 3].map(page => client.getArticleList({ page })))
  assert.deepEqual(
    pages.map(item => item.page),
    [2, 3]
  )
  assert.equal(calls, 2)
  assert.equal(Object.keys(prerenderState.collections).length, 1)
})

test('missing cover metadata leaves content readable and retries once on the next navigation', async t => {
  const coverConfig = { seededStyle: 'travel', styleUrls: { travel: new Map([['first', '/one.jpg']]) } }
  let requests = 0
  let imports = 0
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url, '/Filling/assets/map.json')
    if (++requests === 1) return new Response('', { status: 404 })
    return Response.json({ first: '/one.jpg', second: '/two.jpg' })
  })
  const client = createSiteContentAdapter({
    baseUrl: '/Filling/',
    prerenderState: { coverFile: 'assets/map.json' },
    getConfig: () => ({ coverConfig }),
    loadContent: async () => {
      imports++
      return {
        default: {
          getArticleDetail: id => ({ id, title: '文章', cover: coverConfig.styleUrls.travel.get(id) })
        }
      }
    }
  })
  const open = () => Promise.all(['first', 'second'].map(id => client.getArticleDetail(id)))
  const failed = await open()
  assert.equal(failed[0].cover, '/one.jpg')
  assert.equal(failed[1].title, '文章')
  assert.equal(failed[1].cover, undefined)
  assert.equal(requests, 1)
  assert.equal((await open())[1].cover, '/two.jpg')
  await open()
  assert.equal(requests, 2)
  assert.equal(imports, 1)
})
