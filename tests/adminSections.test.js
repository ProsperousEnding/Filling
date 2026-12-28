import assert from 'node:assert/strict'
import test from 'node:test'
import { CONFIG_FILE_DEFINITIONS } from '../src/framework/config/configManifest.js'
import { createAdminConfigModel } from '../src/site/admin/adminConfigModel.js'
import {
  adminSections,
  buildAdminNavigation,
  describePath,
  githubContentUrl,
  newArticleUrl,
  resolveSection,
  restoreSectionValues,
  visibleSettings
} from '../src/site/admin/adminSections.js'

test('every configuration module and site field has a destination', () => {
  const groups = buildAdminNavigation(CONFIG_FILE_DEFINITIONS)
  const tabs = groups.flatMap(group => group.items.flatMap(item => item.tabs))
  assert.equal(new Set(tabs.map(tab => tab.id)).size, adminSections.length)
  for (const { key } of CONFIG_FILE_DEFINITIONS) {
    const model = createAdminConfigModel(key)
    assert.ok(
      tabs.some(tab => tab.file === key),
      key
    )
    for (const field of Object.keys(model)) {
      const section = tabs.find(tab => tab.id === resolveSection(key, field))
      if (['menus', 'layout'].includes(section.id) || field === 'friend_links') continue
      const { common, advanced } = visibleSettings(section, model)
      assert.ok([...common, ...advanced].includes(field), key + '.' + field)
    }
  }
  assert.equal(resolveSection('site', 'site.seo.favicon'), 'seo')
  assert.equal(resolveSection('site', 'menus.pages[1].title'), 'menus')
  assert.equal(resolveSection('site', 'sidebar.desktop_components'), 'layout')
  assert.equal(resolveSection('site', 'home_articles.page_size'), 'home')
  assert.equal(resolveSection('site', 'site.routing'), 'site')
  assert.equal(describePath('friend_links[0].name'), '友情链接 第 1 项 / 名称')
})

test('new article templates follow the authenticated repository and use the local date', () => {
  const repository = { owner: 'demo', repo: 'blog', branch: 'main' }
  const link = new URL(newArticleUrl(repository, new Date(2026, 2, 4, 0, 1)))
  assert.equal(link.pathname, '/demo/blog/new/main/blog/content/articles')
  assert.equal(link.searchParams.get('filename'), '2026-03-04-my-post.md')
  assert.match(link.searchParams.get('value'), /^---\ntitle: .+\ndescription: ""\ndate: 2026-03-04/u)
  assert.equal(
    githubContentUrl(repository, 'edit', '/blog/content/articles/a #b.md'),
    'https://github.com/demo/blog/edit/main/blog/content/articles/a%20%23b.md'
  )
  assert.equal(newArticleUrl(null), '')
  assert.equal(githubContentUrl({}, 'edit', 'file.md'), '')
})

test('restoring one settings page reverses additions and deletions without losing sibling or custom fields', () => {
  const section = adminSections.find(item => item.id === 'layout')
  const original = { sidebar: { enabled: true }, title: 'old' }
  const draft = { page_layouts: { tags: 'grid' }, title: 'new', custom: 'keep' }
  assert.deepEqual(restoreSectionValues(section, original, draft), {
    sidebar: { enabled: true },
    title: 'new',
    custom: 'keep'
  })
  assert.ok(draft.page_layouts)
  assert.equal(describePath('footer.text', 'site'), '页脚 / 版权文字')
})
