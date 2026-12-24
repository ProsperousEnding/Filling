import { describe, expect, it } from 'vitest'
import { mount, RouterLinkStub } from '@vue/test-utils'

import {
  createArchiveOverviewItems,
  createCategoryCollectionItems,
  createContentCollectionItems,
  createTagCollectionItems
} from '../../src/framework/utils/pageCollectionItems.js'
import ArchiveTimelinePage from '../../src/framework/views/pageComponents/ArchiveTimelinePage.vue'
import TaxonomyIndexPage from '../../src/framework/views/pageComponents/TaxonomyIndexPage.vue'

function renderPage(key, items) {
  const component = key === 'archive' ? ArchiveTimelinePage : TaxonomyIndexPage
  return mount(component, {
    props: { page: { key, items, emptyText: '没有内容' } },
    global: { stubs: { RouterLink: RouterLinkStub } }
  })
}

describe('content indexes', () => {
  it.each(['categories', 'tags', 'archive'])('handles an empty %s index', key => {
    expect(renderPage(key, []).text()).toBe('没有内容')
  })

  it('preserves category descriptions and navigation without preview data', () => {
    const items = createCategoryCollectionItems([
      { id: 'frontend', name: '前端', description: '前端开发笔记', articleCount: 7 }
    ])
    const page = renderPage('categories', items)
    expect(page.get('.taxonomy-description').text()).toBe('前端开发笔记')
    expect(page.get('.taxonomy-row').text()).toContain('7 项内容')
    expect(page.getComponent(RouterLinkStub).props('to')).toEqual(items[0].to)
  })

  it('links one entry per destination and keeps each matching tag', () => {
    const post = { title: '文章', to: '/post/', createdAt: '2026-03-04' }
    const older = { title: '内容页', to: '/guide/', createdAt: '2025-03-04' }
    const page = renderPage('tags', createTagCollectionItems([
      { name: 'Vue', count: 2, previews: [older, post] },
      { name: 'JS', count: 1, previews: [post] }
    ]))
    expect(page.findAll('.taxonomy-tag-pill')).toHaveLength(2)
    expect(page.findAll('.taxonomy-post span').map(node => node.text())).toEqual(['文章', '内容页'])
    expect(page.get('.taxonomy-entry-tags').findAll('a').map(node => node.text())).toEqual(['#Vue', '#JS'])
  })

  it('keeps full counts and groups dates by year even with limited previews', () => {
    const articles = Array.from({ length: 7 }, (_, index) => ({
      id: String(index),
      title: '文章 ' + index,
      to: '/post/' + index,
      createdAt: index < 3 ? '2026-03-05' : '2026-03-04'
    }))
    const page = renderPage('archive', createArchiveOverviewItems([
      { year: 2026, articles },
      { year: 2025, count: 3 }
    ]))
    expect(page.findAll('.archive-year-link')).toHaveLength(2)
    expect(page.get('.archive-year-count').text()).toBe('7 项内容')
    expect(page.findAll('.archive-article-row')).toHaveLength(5)
    expect(page.findAll('time').map(el => el.attributes('datetime'))).toEqual(['2026-03-05', '2026-03-04'])
    const year = renderPage('archive', createContentCollectionItems(articles))
    expect(year.find('.archive-year-link').exists()).toBe(false)
    expect(year.findAll('.archive-article-row')).toHaveLength(7)
  })
})
