import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { CONFIG_FILE_DEFINITIONS } from '../../src/framework/config/configManifest.js'
import { sitePath } from './helpers.js'

const nameField = '#admin-field-links-friend_links-0-name'
const links = CONFIG_FILE_DEFINITIONS.find(file => file.key === 'links')

const allFiles = CONFIG_FILE_DEFINITIONS.map(file => ({
  ...file,
  content: readFileSync(new URL('../../' + file.path, import.meta.url), 'utf8')
}))

async function openAdmin(page, dashboard = false) {
  const state = {
    content: '[[friend_links]]\nname = "Vue"\nurl = "https://vuejs.org"\n',
    version: 1,
    validationStatus: 200,
    submissions: [],
    validation: { valid: true }
  }
  const errors = []
  page.on('console', message => {
    if (/hydration/iu.test(message.text())) errors.push(message.text())
  })
  await page.route(/\/(?:auth\/session|api\/(?:config(?:\/validate)?|deployments))$/u, async route => {
    const request = route.request()
    const headers = {
      'Access-Control-Allow-Origin': new URL(page.url()).origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
    const respond = (json, status = 200) => route.fulfill({ json, status, headers })
    if (request.method() === 'OPTIONS') return respond({})
    if (request.url().endsWith('/session')) return respond({ authenticated: true, user: { login: 'test' } })
    if (request.url().endsWith('/deployments')) return respond({ runs: state.runs || [] })
    if (request.url().endsWith('/validate')) return respond(state.validation, state.validationStatus)
    if (request.method() === 'PUT') {
      const body = request.postDataJSON()
      state.submissions.push(body)
      await state.hold
      state.content = body.files[0].content
      state.version += 1
      if (state.lostResponse) return route.abort()
      return respond({ headOid: String(state.version), changed: true })
    }
    return respond({
      headOid: String(state.version),
      repository: { owner: 'demo', repo: 'blog', branch: 'main' },
      files: dashboard ? allFiles : [{ ...links, content: state.content }]
    })
  })
  await page.goto(sitePath('/admin/config'))
  await expect(page.locator('.admin-metrics')).toBeVisible()
  if (!dashboard) {
    await page.locator('.admin-navigation').getByRole('button', { name: '友情链接' }).click()
    await expect(page.locator(nameField)).toHaveValue('Vue')
  }
  await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')
  expect(errors).toEqual([])
  return state
}

async function submit(page) {
  await page.getByRole('button', { name: /检查并发布/u }).click()
  await page.getByRole('button', { name: '确认发布', exact: true }).click()
}

test('admin preserves tag newlines and edits made while publishing', async ({ page }) => {
  const state = await openAdmin(page)
  let release
  state.hold = new Promise(resolve => {
    release = resolve
  })
  const tags = page.locator('#admin-field-links-friend_links-0-tags')
  await tags.fill('Vue')
  await tags.press('End')
  await tags.press('Enter')
  await tags.pressSequentially('Tools')
  await expect(tags).toHaveValue('Vue\nTools')
  await page.getByLabel('头像地址', { exact: true }).fill('/vue.png')
  await submit(page)
  await expect.poll(() => state.submissions.length).toBe(1)
  await page.getByRole('button', { name: '关闭', exact: true }).click()
  await page.locator(nameField).fill('Updated')
  release()
  await expect(page.getByText('配置已提交，正在构建站点。')).toBeVisible()
  expect(state.content).toContain('/vue.png')
  expect(state.content).not.toContain('Updated')
  await expect(page.locator('.admin-dirty-label')).toBeVisible()
  state.version += 1
  await page.reload()
  await expect(page.locator(nameField)).toHaveValue('Updated')
  await expect(tags).toHaveValue('Vue\nTools')
  await expect(page.locator('.admin-conflict')).toHaveCount(0)
})

test('admin requires an explicit choice on conflicting drafts and retries validation', async ({ page }) => {
  const state = await openAdmin(page)
  await page.locator(nameField).fill('Draft')
  state.content = state.content.replace('Vue', 'Remote')
  state.version += 1
  await page.reload()
  await expect(page.locator(nameField)).toHaveValue('Draft')
  await expect(page.getByRole('button', { name: /检查并发布/u })).toBeDisabled()
  state.validationStatus = 503
  await page.getByText('保留当前草稿').click()
  await expect(page.getByText('暂时无法检查配置')).toBeVisible()
  state.validationStatus = 200
  await page.getByText('重新检查').click()
  state.lostResponse = true
  await submit(page)
  await expect(page.getByText('远端已包含本次提交的内容。')).toBeVisible()
  expect(state.submissions).toHaveLength(1)
  await expect(page.locator('.admin-dirty-label')).toHaveCount(0)
})

test('dashboard opens article tools, filters by title and uses the authenticated repository', async ({
  page
}) => {
  await openAdmin(page, true)
  await expect(page.getByRole('link', { name: /写文章/u })).toHaveAttribute(
    'href',
    /github\.com\/demo\/blog\/new\/main\/blog\/content\/articles\?filename=.+\.md&value=/u
  )
  await page.getByRole('button', { name: '全部文章' }).click()
  const search = page.getByRole('searchbox', { name: '搜索文章' })
  await search.fill('Cloudflare Worker')
  await expect(page.locator('.articles-item')).toHaveCount(1)
  await expect(page.getByRole('link', { name: /在 GitHub 编辑/u })).toHaveAttribute(
    'href',
    'https://github.com/demo/blog/edit/main/blog/content/articles/deploy-config-worker.md'
  )
  await search.fill('no-such-blog-article')
  await page.getByRole('button', { name: '清除筛选' }).click()
  await expect(search).toHaveValue('')
})

test('site settings stay together across panels and are reviewed before a single publish', async ({
  page
}) => {
  const state = await openAdmin(page, true)
  const nav = page.locator('.admin-navigation')
  await nav.getByRole('button', { name: '站点设置' }).click()
  await expect(page.locator('#admin-site-menus')).toHaveCount(0)
  await expect(page.getByText('blog/config/site.toml')).toHaveCount(0)
  await page.locator('#admin-field-site-title').fill('新博客')
  await page.getByRole('button', { name: '搜索与分享' }).click()
  await page.locator('#admin-field-site-seo-author').fill('作者甲')
  await nav.getByRole('searchbox').fill('头像')
  await nav.getByRole('button', { name: '个人资料' }).click()
  await page.locator('#admin-field-profile-display_name').fill('昵称乙')
  await page.reload()
  await expect(page.locator('#admin-field-profile-display_name')).toHaveValue('昵称乙')
  await page.getByRole('button', { name: '基本信息' }).click()
  await expect(page.locator('#admin-field-site-title')).toHaveValue('新博客')
  await page.getByRole('button', { name: /检查并发布/u }).click()
  const modal = page.getByRole('dialog')
  await expect(modal).toContainText('作者甲')
  await expect(modal).toContainText('昵称乙')
  await expect(modal).toContainText('新博客')
  expect(state.submissions).toHaveLength(0)
  await modal.getByRole('button', { name: '确认发布' }).click()
  await expect(page.getByRole('heading', { name: '发布记录' })).toBeVisible()
  expect(state.submissions).toHaveLength(1)
  expect(state.submissions[0].files.map(file => file.key)).toEqual(['site', 'profile'])
  expect(state.submissions[0].files[0].content).toContain('component = "friends"')
})

test('on mobile, a diagnostic reveals the correct filtered friend and preserves draft edits', async ({
  page
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  const state = await openAdmin(page, true)
  const select = page.locator('#admin-current-file')
  await select.selectOption('links')
  await page.getByRole('searchbox', { name: '搜索友链' }).fill('Pinia')
  await expect(page.locator('.friends-item')).toHaveCount(1)
  await page.getByRole('button', { name: '编辑 Pinia' }).click()
  state.validation = {
    valid: false,
    diagnostics: [{ level: 'error', path: 'links.friend_links[1].url', message: '网址有误' }]
  }
  await page.locator('#admin-field-links-friend_links-2-name').fill('Pinia Docs')
  await page.getByRole('button', { name: '定位问题' }).click()
  await expect(page.locator('#admin-field-links-friend_links-1-url')).toBeFocused()
  await expect(page.getByRole('button', { name: /检查并发布/u })).toBeDisabled()
  await expect(page.getByText('Pinia Docs')).toBeVisible()
  await select.selectOption('plugins')
  await page.getByRole('button', { name: /访问统计/u }).click()
  await expect(page.locator('#admin-field-analytics-provider')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('two tabs warn before overwriting a shared draft and can explicitly restore it', async ({
  page,
  context
}) => {
  const other = await context.newPage()
  await openAdmin(page)
  await openAdmin(other)
  await page.locator(nameField).fill('Changed here')
  await other.locator(nameField).fill('Changed elsewhere')
  await expect(other.getByText(/另一个标签页改过/u)).toBeVisible()
  await expect(other.getByRole('button', { name: /检查并发布/u })).toBeDisabled()
  other.once('dialog', dialog => dialog.accept())
  await other.getByRole('button', { name: '载入其他标签页的草稿' }).click()
  await expect(other.locator(nameField)).toHaveValue('Changed here')
  await other.locator(nameField).fill('Updated again')
  await expect(page.getByText(/另一个标签页改过/u)).toBeVisible()
  await expect(page.locator(nameField)).toHaveValue('Changed here')
  await other.close()
})

test('friend links can be added, edited and removed with confirmation', async ({ page }) => {
  await openAdmin(page)
  await page.getByRole('button', { name: '添加友链' }).click()
  const name = page.locator('#admin-field-links-friend_links-1-name')
  await expect(name).toBeFocused()
  await name.fill('Example')
  await page.locator('#admin-field-links-friend_links-1-url').fill('example.org')
  await page.getByRole('button', { name: '删除 Example' }).click()
  await page.getByRole('button', { name: '取消', exact: true }).click()
  await expect(name).toHaveValue('Example')
  await page.getByRole('button', { name: '删除 Example' }).click()
  await page.getByRole('button', { name: '确认删除' }).click()
  await expect(page.locator('.friends-item')).toHaveCount(1)
})

test('configured comments hide connection details but new providers open their setup', async ({ page }) => {
  await openAdmin(page, true)
  const nav = page.locator('.admin-navigation')
  await nav.getByRole('searchbox').fill('giscus')
  await nav.getByRole('button', { name: '文章评论' }).click()
  const provider = page.locator('#admin-field-comment-provider')
  const savedId = page.locator('#admin-field-comment-giscus-repo_id')
  await expect(provider).toHaveValue('giscus')
  await expect(savedId).toBeHidden()
  await page.getByText('评论服务连接与高级选项').click()
  const original = await savedId.inputValue()
  await expect(savedId).toBeVisible()
  await page.getByText('评论服务连接与高级选项').click()
  await provider.selectOption('utterances')
  const repo = page.locator('#admin-field-comment-utterances-repo')
  await expect(repo).toBeVisible()
  await repo.fill('demo/blog')
  await expect(repo).toBeVisible()
  await provider.selectOption('giscus')
  await expect(savedId).toHaveValue(original)
})

test('the previous successful run cannot complete a new deployment', async ({ page }) => {
  const state = await openAdmin(page)
  state.runs = [{ id: 1, title: '旧版本', headSha: '1', status: 'completed', conclusion: 'success' }]
  await page.locator(nameField).fill('New name')
  await submit(page)
  await expect(page.getByText('修改已提交，正在等待发布任务。')).toBeVisible()
  await expect(page.getByText('旧版本')).toBeVisible()
  await page.locator('.admin-navigation').getByRole('button', { name: '工作台' }).click()
  await expect(page.locator('.admin-run-preview')).toContainText('等待发布')
  state.runs.unshift({ id: 2, title: '新版本', headSha: '2', status: 'completed', conclusion: 'failure' })
  await page.getByRole('button', { name: '查看记录' }).click()
  await page.getByRole('button', { name: '刷新记录' }).click()
  await expect(page.locator('.admin-history a').first()).toContainText('发布失败')
  await page.locator('.admin-navigation').getByRole('button', { name: '工作台' }).click()
  await expect(page.locator('.admin-run-preview')).toContainText('新版本')
})
