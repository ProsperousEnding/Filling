import assert from 'node:assert/strict'
import test from 'node:test'
import { formatArticleDate } from '../src/framework/utils/articleMeta.js'
import { renderMarkdown } from '../src/framework/utils/markdownRenderer.js'

test('article dates share the UTC calendar of the generated index', () => {
  const midnight = '2026-01-01T00:00:00.000Z'
  assert.equal(formatArticleDate(midnight), '2026-01-01')
  assert.equal(formatArticleDate(midnight, 'short'), '1月1日')
  assert.equal(formatArticleDate(midnight, 'long'), '2026年1月1日')
  assert.equal(formatArticleDate('invalid'), '')
  assert.equal(formatArticleDate(null), '')
})

test('article headings keep stable distinct anchors and skip nested examples', () => {
  const headings = []
  const markdown = '## 第一节 **Vue**\n\n### 第一节 Vue\n\n> ## 引用\n\n~~~md\n## 示例\n~~~'
  const html = renderMarkdown(markdown, { headings })
  assert.deepEqual(headings, [
    { level: 2, id: 'section-第一节-vue', title: '第一节 Vue' },
    { level: 3, id: 'section-第一节-vue-2', title: '第一节 Vue' }
  ])
  assert.match(html, /<h3 id="section-第一节-vue-2">/u)
  assert.equal(renderMarkdown(markdown, { headings: [] }), html)
})
