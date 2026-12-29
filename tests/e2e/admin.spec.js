import { expect, test } from '@playwright/test'
import { parseToml } from '../../src/framework/utils/tomlParser.js'
import { sitePath } from './helpers.js'
import { nameField, allFiles, pixel, sampleImages, withCustomCoverPool, mockImages, openAdmin, mobileSelect, submit } from './adminFixture.js'

test.beforeEach(({ page }) => mockImages(page))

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
  await expect(page.getByRole('button', { name: '关闭', exact: true })).toBeDisabled()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '后台继续' }).click()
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
  await mobileSelect(page, /友情链接/u)
  await page.getByRole('searchbox', { name: '搜索友链' }).fill('Pinia')
  await expect(page.locator('.friends-item')).toHaveCount(1)
  await page.getByRole('button', { name: '编辑 Pinia' }).click()
  state.validation = {
    valid: false,
    diagnostics: [{ level: 'error', path: 'links.friend_links[1].url', message: '网址有误' }]
  }
  await page.locator('#admin-field-links-friend_links-2-name').fill('Pinia Docs')
  await page.getByRole('button', { name: '定位问题' }).click()
  const wrongUrl = page.locator('#admin-field-links-friend_links-1-url')
  await expect(wrongUrl).toBeFocused()
  await expect(wrongUrl).toHaveAttribute('aria-invalid', 'true')
  await expect(wrongUrl).toHaveAccessibleDescription('网址有误')
  await expect(page.getByRole('button', { name: /检查并发布/u })).toBeDisabled()
  await expect(page.getByText('Pinia Docs')).toBeVisible()
  await mobileSelect(page, /扩展功能/u)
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
  await other.getByRole('button', { name: '载入其他标签页的草稿' }).click()
  await other.getByRole('button', { name: '放弃修改并载入' }).click()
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
  await page.reload()
  await expect(page.locator('.admin-run-preview')).toContainText('等待发布')
  state.runs.unshift({ id: 2, title: '新版本', headSha: '2', status: 'in_progress' })
  await expect(page.locator('.admin-run-preview')).toContainText('正在发布', { timeout: 9000 })
  Object.assign(state.runs[0], {
    status: 'completed',
    conclusion: 'failure',
    url: 'https://example.org/run/2'
  })
  state.runs.unshift({ id: 3, title: '另一份提交', headSha: '3', status: 'completed', conclusion: 'success' })
  await page.getByRole('button', { name: '查看记录' }).click()
  await page.getByRole('button', { name: '刷新记录' }).click()
  await expect(page.locator('.admin-history a').nth(1)).toContainText('发布失败')
  await expect(page.locator('.admin-toast')).toContainText('本次提交发布失败')
  await page.locator('.admin-navigation').getByRole('button', { name: '工作台' }).click()
  const preview = page.locator('.admin-run-preview')
  await expect(preview).toContainText('另一份提交')
  await expect(preview).toContainText('发布成功')
  await expect(preview.getByRole('link', { name: /本次提交.*发布失败.*新版本/u })).toHaveAttribute(
    'href',
    'https://example.org/run/2'
  )
  expect(await page.evaluate(() => sessionStorage.getItem('filling-admin-pending-deployment-v1'))).toBeNull()
})

test('a stale commit missing from recent deployments stops hiding newer results', async ({ page }) => {
  const state = await openAdmin(page, true)
  state.runs = [{ id: 12, title: '最新版本', headSha: '12', status: 'completed', conclusion: 'success' }]
  await page.evaluate(() => {
    sessionStorage.setItem(
      'filling-admin-pending-deployment-v1',
      JSON.stringify({
        scope: JSON.stringify(['test', 'demo', 'blog', 'main']),
        headOid: '1',
        started: Date.now() - 11 * 60 * 1000
      })
    )
  })
  await page.reload()
  await expect(page.locator('.admin-toast')).toContainText('未找到上次提交')
  await expect(page.locator('.admin-run-preview')).toContainText('最新版本')
  expect(await page.evaluate(() => sessionStorage.getItem('filling-admin-pending-deployment-v1'))).toBeNull()
})

test('keyboard search locates real fields, and Back and Forward retain the article filter and source mode', async ({
  page
}) => {
  await openAdmin(page, true)
  await page.getByRole('button', { name: '全部文章' }).click()
  const articleSearch = page.getByRole('searchbox', { name: '搜索文章' })
  await articleSearch.fill('Cloudflare Worker')
  const shortcut = await page.evaluate(() =>
    /Mac|iPhone|iPad/u.test(navigator.platform) ? 'Meta+k' : 'Control+k'
  )
  await page.keyboard.press(shortcut)
  const search = page.getByRole('searchbox', { name: '查找页面或设置' })
  await expect(search).toBeFocused()
  await search.fill('版权文字')
  await search.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.locator('#admin-field-site-footer-text')).toBeFocused()
  await page.getByRole('button', { name: '编辑源码' }).click()
  await expect(page.locator('.admin-toml-editor')).toBeVisible()
  await page.goBack()
  await expect(articleSearch).toHaveValue('Cloudflare Worker')
  await page.goForward()
  await expect(page.locator('.admin-toml-editor')).toBeVisible()
  await page.goBack()
  await page.goBack()
  await expect(page.locator('.admin-metrics')).toBeVisible()
})

test('reset and undo are scoped to one section and a review links back to a specific field', async ({
  page
}) => {
  const state = await openAdmin(page, true)
  const nav = page.locator('.admin-navigation')
  await nav.getByRole('button', { name: '站点设置' }).click()
  const title = page.locator('#admin-field-site-title')
  const original = await title.inputValue()
  await title.fill('桌上的书')
  await page.getByRole('button', { name: '搜索与分享' }).click()
  const author = page.locator('#admin-field-site-seo-author')
  const saved = await author.inputValue()
  await author.fill('新作者')
  const reset = page.getByRole('button', { name: /撤销“搜索与分享”/u })
  await reset.click()
  await page.keyboard.press('Escape')
  await expect(author).toHaveValue('新作者')
  await reset.click()
  await page.getByRole('button', { name: '撤销本页修改' }).click()
  await expect(author).toHaveValue(saved)
  await expect(reset).toBeDisabled()
  await page.getByRole('button', { name: '恢复修改' }).click()
  await expect(author).toHaveValue('新作者')
  await nav.getByRole('button', { name: '工作台' }).click()
  await page.getByRole('button', { name: /待发布设置/u }).click()
  const review = page.getByRole('dialog', { name: '确认发布修改' })
  await expect(review).toContainText('新作者')
  await review.getByRole('button', { name: '编辑站点名称' }).click()
  await expect(title).toBeFocused()
  await expect(title).toHaveValue('桌上的书')
  await title.fill(original)
  await page.getByRole('button', { name: /搜索与分享/u }).click()
  await expect(author).toHaveValue('新作者')
  await author.fill(saved)
  await expect(page.locator('.admin-publishbar')).toHaveCount(0)
  expect(state.submissions).toHaveLength(0)
})

test('new menu item is a modal and unsaved menu input can survive a cancelled discard', async ({ page }) => {
  await openAdmin(page, true)
  await page.getByRole('button', { name: '导航与页面' }).click()
  const trigger = page.getByRole('button', { name: '新增菜单项' })
  await trigger.click()
  const editor = page.locator('dialog.admin-page-dialog')
  await expect(editor).toBeInViewport()
  expect(await editor.evaluate(el => el.matches(':modal'))).toBe(true)
  const input = editor.locator('[data-page-name]')
  await expect(input).toBeFocused()
  await input.fill('链接示例')
  await page.keyboard.press('Escape')
  const confirm = page.getByRole('dialog', { name: '放弃菜单项的修改？' })
  await expect(confirm).toBeVisible()
  await confirm.getByRole('button', { name: '取消', exact: true }).click()
  await expect(input).toHaveValue('链接示例')
  await editor.getByRole('button', { name: '取消', exact: true }).click()
  await confirm.getByRole('button', { name: '放弃修改' }).click()
  await expect(editor).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await expect(page.locator('.admin-publishbar')).toHaveCount(0)
})

test('mobile search opens a subpage and preserves the list when finishing or undoing a deletion', async ({
  page
}) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openAdmin(page, true)
  const trigger = page.getByRole('button', { name: /切换页面/u })
  await trigger.click()
  const sheet = page.getByRole('dialog', { name: '切换页面' })
  const input = sheet.getByRole('searchbox')
  await input.fill('流量')
  await input.press('Escape')
  await expect(input).toHaveValue('')
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await trigger.click()
  await input.fill('流量')
  await input.press('Enter')
  await expect(page.locator('#admin-field-analytics-provider')).toBeVisible()
  await mobileSelect(page, /友情链接/u)
  await expect(page.locator('.friends-item-open')).toHaveCount(0)
  const search = page.getByRole('searchbox', { name: '搜索友链' })
  await search.fill('Pinia')
  const row = page.getByRole('button', { name: '编辑 Pinia' })
  await row.click()
  await page.getByRole('button', { name: '完成', exact: true }).click()
  await expect(row).toBeFocused()
  await page.getByRole('button', { name: '删除 Pinia' }).click()
  await page.getByRole('button', { name: '确认删除' }).click()
  await page.getByRole('button', { name: '撤销删除' }).click()
  await expect(row).toBeVisible()
  await expect(search).toHaveValue('Pinia')
  await expect(page.locator('.admin-publishbar')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('plugin toggles are drafts, keep existing settings and reflect manual source edits', async ({
  page
}) => {
  const state = await openAdmin(page, true)
  const nav = page.locator('.admin-navigation')
  await nav.getByRole('button', { name: '扩展功能' }).click()
  const toggle = page.getByRole('switch', { name: '留言板' })
  await expect(toggle).toBeChecked()
  await toggle.click()
  await expect(toggle).not.toBeChecked()
  await page.locator('.admin-plugin-settings').filter({ hasText: '留言板' }).click()
  await expect(page.locator('#admin-field-guestbook-enabled')).not.toBeChecked()
  await page.getByRole('button', { name: '编辑源码' }).click()
  const source = page.locator('.admin-toml-editor')
  const original = await source.inputValue()
  await source.fill(original.replace('enabled = false', 'enabled = true'))
  await page.getByRole('button', { name: '全部扩展' }).click()
  await expect(toggle).toBeChecked()
  await toggle.click()
  await page.locator('.admin-plugin-settings').filter({ hasText: '留言板' }).click()
  await expect(source).toHaveValue(original)
  await source.fill('enabled = [')
  await page.getByRole('button', { name: '全部扩展' }).click()
  await expect(toggle).toHaveCount(0)
  expect(state.submissions).toHaveLength(0)
})

test('browser history respects modal input, native dismissal, and mobile navigation', async ({ page }) => {
  await openAdmin(page, true)
  await expect(page.locator('.admin-metric-value').first()).toHaveCSS('justify-content', 'space-between')
  await page.getByRole('button', { name: '导航与页面' }).click()
  await page.getByRole('button', { name: '新增菜单项' }).click()
  const input = page.locator('.admin-page-dialog [data-page-name]')
  await input.fill('这条还未保存')
  await page.evaluate(() => window.history.back())
  const confirm = page.getByRole('dialog', { name: '放弃菜单项的修改？' })
  await expect(confirm).toBeVisible()
  await confirm.evaluate(element => element.close())
  await expect(page).toHaveURL(/section=menus/u)
  await expect(input).toHaveValue('这条还未保存')
  await page.evaluate(() => window.history.back())
  await confirm.getByRole('button', { name: '放弃修改' }).click()
  await expect(input).toHaveCount(0)
  await expect(page).toHaveURL(/section=menus/u)
  await page.goBack()
  await expect(page.locator('.admin-metrics')).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await mobileSelect(page, /扩展功能/u)
  await page.getByRole('button', { name: /切换页面/u }).click()
  const sheet = page.getByRole('dialog', { name: '切换页面' })
  await expect(sheet).toBeVisible()
  await page.goBack()
  await expect(sheet).toBeHidden()
  await expect(page).toHaveURL(/section=plugins/u)
  await page.goBack()
  await expect(page.locator('.admin-metrics')).toBeVisible()
})

test('removing the first friend previews one deletion without a misleading jump', async ({ page }) => {
  await openAdmin(page, true)
  await page.locator('.admin-navigation').getByRole('button', { name: '友情链接' }).click()
  await page.getByRole('button', { name: '删除 Vue.js' }).click()
  await page.getByRole('button', { name: '确认删除' }).click()
  await page.getByRole('button', { name: /检查并发布/u }).click()
  const changes = page.locator('dialog[open] .admin-review-diff li')
  await expect(changes).toHaveCount(1)
  await expect(changes).toContainText('Vue.js')
  await expect(changes).toContainText('已删除')
  await expect(changes).not.toContainText('LINUX DO')
  await expect(changes.getByRole('button')).toHaveCount(0)
})

test('layout options accept keyboard input and review returns to the selected count', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await openAdmin(page, true)
  await mobileSelect(page, /布局与侧栏/u)
  const columns = page.getByRole('group', { name: '首页列数', exact: true })
  await columns.getByRole('radio', { name: '2' }).press('ArrowRight')
  const chosen = columns.getByRole('radio', { name: '3' })
  await expect(chosen).toBeChecked()
  await page.getByRole('button', { name: /检查并发布/u }).click()
  await page.getByRole('button', { name: /编辑内置页面布局.*首页.*列数/u }).click()
  await expect(chosen).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('social link deletion can be cancelled or undone without losing subsequent edits', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openAdmin(page, true)
  await mobileSelect(page, /个人资料/u)
  await page.locator('#admin-field-profile-tagline').fill('还有一项未发布修改')
  const remove = page.getByRole('button', { name: '删除GitHub' })
  await remove.click()
  await page.getByRole('dialog').getByRole('button', { name: '取消' }).click()
  await expect(remove).toBeVisible()
  await remove.click()
  await page.getByRole('button', { name: '确认删除' }).click()
  const undo = page.getByRole('button', { name: '撤销删除' })
  await expect(undo).toBeFocused()
  await expect(page.getByText('配置检查通过')).toBeVisible()
  const button = await undo.boundingBox()
  const bar = await page.locator('.admin-publishbar').boundingBox()
  expect(button.y + button.height).toBeLessThanOrEqual(bar.y)
  await expect(page.locator('.admin-repeatable-item')).toHaveCount(0)
  await page.getByRole('button', { name: '新增社交链接' }).click()
  const first = page.locator('#admin-field-profile-social_links-0-name')
  await first.fill('Other')
  await undo.click()
  await expect(first).toHaveValue('GitHub')
  await expect(page.locator('#admin-field-profile-social_links-1-name')).toHaveValue('Other')
  await expect(undo).toHaveCount(0)
})

test('the site image picker is lazy, recovers from errors and preserves manual friend URLs', async ({
  page
}) => {
  let requests = 0
  await page.route('**/admin-images.json', route => (++requests === 1 ? route.abort() : route.fallback()))
  await openAdmin(page)
  const input = page.getByLabel('头像地址', { exact: true })
  const manual = 'https://example.com/avatar.png'
  await input.fill(manual)
  expect(requests).toBe(0)
  const trigger = page.getByRole('button', { name: '选择图片' })
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: '选择图片' })
  await dialog.getByRole('button', { name: '重试' }).click()
  await expect(dialog.locator('.media-tile')).toHaveCount(24)
  await dialog.getByRole('button', { name: '下一页' }).click()
  await expect(dialog.locator('.media-pager')).toContainText('2 /')
  const search = dialog.getByRole('searchbox')
  await search.fill('nothing-matches-this-string')
  await expect(dialog).toContainText('没有找到图片')
  await search.fill('vue.svg')
  await dialog.getByRole('button', { name: 'icons/friends/vue.svg' }).click()
  await page.keyboard.press('Escape')
  await expect(input).toHaveValue(manual)
  await expect(trigger).toBeFocused()
  await trigger.click()
  await dialog.getByLabel('图片分类').selectOption('icons/')
  const image = dialog.getByRole('button', { name: 'icons/friends/vue.svg' })
  await expect.poll(() => image.locator('img').evaluate(node => node.naturalWidth)).toBeGreaterThan(0)
  await image.click()
  await dialog.getByRole('button', { name: '使用图片' }).click()
  await expect(input).toHaveValue('icons/friends/vue.svg')
})

test('search and publish review focus the cover library for image list changes', async ({ page }) => {
  const state = await openAdmin(page, true)
  state.files = withCustomCoverPool()
  await page.reload()
  const search = page.getByRole('searchbox', { name: '查找页面或设置' })
  const library = page.getByRole('region', { name: '封面库' })
  await search.fill('封面库')
  await search.press('Enter')
  await expect(library).toBeFocused()
  await library.getByRole('button', { name: '编辑图片地址' }).click()
  const editor = page.getByRole('dialog', { name: '编辑 travel 图片地址' })
  await editor.getByRole('button', { name: '编辑第 1 张封面' }).click()
  await editor.getByLabel('单张封面地址').fill('/images/travel.png')
  await editor.getByRole('button', { name: '写入封面草稿' }).click()
  await page.getByRole('button', { name: /检查并发布/u }).click()
  await page.getByRole('button', { name: /编辑封面库.*travel/u }).click()
  await expect(library).toBeFocused()
  expect(state.submissions).toHaveLength(0)
})

test('a cover list diagnostic points to the library and describes the error', async ({ page }) => {
  const state = await openAdmin(page, true)
  state.files = withCustomCoverPool()
  state.validation = {
    valid: false,
    diagnostics: [{ level: 'error', path: 'cover.source_urls.travel[0]', message: '封面地址不可用' }]
  }
  await page.reload()
  await page.getByRole('button', { name: '修改个人资料' }).click()
  await page.locator('#admin-field-profile-tagline').fill('保留我的草稿')
  await page.getByRole('button', { name: '定位问题' }).click()
  const library = page.getByRole('region', { name: '封面库' })
  await expect(library).toBeFocused()
  await expect(library).toHaveAccessibleDescription('封面地址不可用')
  await expect(page.getByRole('button', { name: /检查并发布/u })).toBeDisabled()
})

test('the mobile cover pool picker appends multiple images once, including across searches', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const state = await openAdmin(page, true)
  state.files = withCustomCoverPool()
  await page.reload()
  await mobileSelect(page, /文章封面/u)
  await expect(page.getByRole('button', { name: /图片库/u })).toHaveCount(1)
  await page.getByRole('button', { name: '编辑图片地址' }).click()
  const editor = page.getByRole('dialog', { name: '编辑 travel 图片地址' })
  const pool = editor.getByLabel('封面图片链接')
  await expect(pool).toBeHidden()
  await editor.getByText('批量编辑链接', { exact: true }).click()
  const previous = await pool.inputValue()
  await pool.fill(previous + '\n./images/covers/alpine.webp')
  await editor.getByRole('button', { name: '从图库添加' }).click()
  const dialog = page.getByRole('dialog', { name: '选择图片' })
  await expect(dialog.getByRole('button', { name: 'images/covers/alpine.webp' })).toBeDisabled()
  await dialog.getByRole('button', { name: 'images/covers/dawn.webp' }).click()
  await dialog.getByRole('searchbox').fill('violet.webp')
  await dialog.getByRole('button', { name: 'images/covers/violet.webp', exact: true }).click()
  await dialog.getByRole('button', { name: '添加 (2)' }).click()
  await expect(pool).toHaveValue(
    previous + '\n./images/covers/alpine.webp\n/images/covers/dawn.webp\n/images/covers/violet.webp'
  )
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await editor.getByRole('button', { name: '写入封面草稿' }).click()
  await expect(page.locator('.cover-source')).toContainText('4 张')
})

test('the admin back button returns to the previous panel after a reload and keeps drafts', async ({
  page
}) => {
  const state = await openAdmin(page, true)
  const back = page.getByRole('button', { name: '返回上一页', exact: true })
  await expect(back).toHaveCount(0)
  await page.locator('.admin-navigation').getByRole('button', { name: '友情链接' }).click()
  await page.locator('.admin-navigation').getByRole('button', { name: '站点设置' }).click()
  await page.getByRole('button', { name: '个人资料' }).click()
  const profile = page.locator('#admin-field-profile-tagline')
  await profile.fill('仍在编辑')
  await page.reload()
  await expect(profile).toHaveValue('仍在编辑')
  await back.click()
  await expect(page.locator('#admin-field-site-title')).toBeVisible()
  await back.click()
  await expect(page.getByRole('button', { name: '编辑 Vue.js' })).toBeVisible()
  await page.goForward()
  await expect(page.locator('#admin-field-site-title')).toBeVisible()
  await page.goForward()
  await expect(profile).toHaveValue('仍在编辑')
  expect(state.submissions).toHaveLength(0)
})

test('direct admin links have an in-panel parent without adding duplicate entries on reload', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openAdmin(page, true)
  await page.goto(sitePath('/'))
  const base = sitePath('/admin/config')
  await page.goto(base + '?section=profile')
  await expect(page.locator('#admin-field-profile-display_name')).toBeVisible()
  await page.reload()
  await expect(page.locator('#admin-field-profile-display_name')).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(new RegExp(base + '\\?section=site$', 'u'))
  await expect(page.locator('#admin-field-site-title')).toBeVisible()
  await page.getByRole('button', { name: '返回上一页', exact: true }).click()
  await expect(page.locator('.admin-metrics')).toBeVisible()
  await page.goto(base + '?section=links')
  await expect(page.getByRole('button', { name: '编辑 Vue.js' })).toBeVisible()
  await page.goBack()
  await expect(page.locator('.admin-metrics')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('back from a plugin reuses the list entry instead of returning to the same detail again', async ({
  page
}) => {
  await openAdmin(page, true)
  const nav = page.locator('.admin-navigation')
  await nav.getByRole('button', { name: '友情链接' }).click()
  await nav.getByRole('button', { name: '扩展功能' }).click()
  const comment = page.locator('.admin-plugin-settings').filter({ hasText: '文章评论' })
  await comment.click()
  await page.getByRole('button', { name: '全部扩展' }).click()
  await expect(comment).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('button', { name: '编辑 Vue.js' })).toBeVisible()
  await page.goForward()
  await expect(comment).toBeVisible()
})

test('the gallery opens inside the workspace and returns to the editor with its draft intact', async ({
  page
}) => {
  await openAdmin(page, true)
  const nav = page.locator('.admin-navigation')
  const gallery = page.getByRole('region', { name: '站点图片' })
  const back = page.getByRole('button', { name: '返回上一页' })
  const tagline = page.locator('#admin-field-profile-tagline')
  await nav.getByRole('button', { name: '站点设置' }).click()
  await page.getByRole('button', { name: '个人资料' }).click()
  await tagline.fill('未提交的介绍')
  await expect(page.getByRole('button', { name: '打开图片库' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '选择图片' })).toBeVisible()
  await nav.getByRole('button', { name: '图片库', exact: true }).click()
  await expect(gallery).toBeVisible()
  await expect(nav.getByRole('button', { name: '图片库' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('link', { name: '在 GitHub 上传' })).toHaveAttribute(
    'href',
    'https://github.com/demo/blog/upload/main/public/images'
  )
  await gallery.getByRole('searchbox').fill('dawn')
  await expect(page).toHaveURL(/section=gallery.*q=dawn/u)
  await expect(gallery.locator('article')).toHaveCount(1)
  await page.reload()
  await expect(gallery.getByRole('searchbox')).toHaveValue('dawn')
  await expect(gallery.locator('article')).toHaveCount(1)
  await back.click()
  await expect(tagline).toHaveValue('未提交的介绍')
  await page.getByRole('button', { name: '编辑源码' }).click()
  await nav.getByRole('button', { name: '图片库' }).click()
  await expect(gallery.getByRole('searchbox')).toHaveValue('dawn')
  await page.goBack()
  await expect(page.locator('.admin-toml-editor')).toHaveValue(/未提交的介绍/u)
  await nav.getByRole('button', { name: '文章封面' }).click()
  await nav.getByRole('button', { name: '图片库' }).click()
  await expect(gallery).toBeVisible()
  await back.click()
  await expect(page).toHaveURL(/section=cover/u)
  expect(page.context().pages()).toHaveLength(1)
})

test('gallery filters and pagination share one history entry, with preview and copy in place', async ({
  page
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async text => {
          window.copiedImage = text
        }
      }
    })
  })
  await openAdmin(page, true)
  const search = page.getByRole('searchbox', { name: '查找页面或设置' })
  await search.fill('相册')
  await search.press('Enter')
  const gallery = page.getByRole('region', { name: '站点图片' })
  const cards = gallery.locator('article')
  await expect(cards).toHaveCount(24)
  await gallery.getByLabel('筛选来源').selectOption({ label: 'MWM 图片整合包' })
  await gallery.getByLabel('筛选授权状态').selectOption('unverified')
  const firstName = await cards.first().locator('strong').innerText()
  await gallery.getByRole('button', { name: '下一页' }).click()
  await expect(page).toHaveURL(/page=2/u)
  const name = await cards.first().locator('strong').innerText()
  expect(name).not.toBe(firstName)
  await page.reload()
  await expect(cards.first()).toContainText(name)
  const image = cards.first().locator('img')
  await expect(image).toHaveAttribute('src', /gallery-thumbnails\/.+\.webp$/u)
  await expect.poll(() => image.evaluate(node => node.naturalWidth)).toBeGreaterThan(0)
  const path = sitePath('/images') + 'covers/mwm/' + name
  const original = new URL(path, page.url()).href
  await cards.first().getByRole('button', { name: '复制直链' }).click()
  expect(await page.evaluate(() => window.copiedImage)).toBe(original)
  const trigger = cards.first().getByRole('button', { name: /预览/u })
  await trigger.click()
  const preview = page.getByRole('dialog')
  await expect(preview.locator('img')).toHaveAttribute('src', path)
  await expect(preview).toContainText('授权待确认')
  await preview.getByRole('button', { name: '复制 Markdown' }).click()
  expect(await page.evaluate(() => window.copiedImage)).toBe('![](' + original + ')')
  await page.goBack()
  await expect(preview).toBeHidden()
  await expect(trigger).toBeFocused()
  await expect(page).toHaveURL(/page=2/u)
  await gallery.getByLabel('筛选授权状态').selectOption('unknown')
  await expect(gallery).toContainText('没有符合条件的图片')
  await gallery.getByRole('button', { name: '清除筛选' }).click()
  await expect(cards).toHaveCount(24)
  await expect(page).toHaveURL(/\?section=gallery$/u)
  await page.goBack()
  await expect(page.locator('.admin-metrics')).toBeVisible()
})

test('mobile gallery shares the picker catalog, retries loading and stays in the same tab', async ({
  page
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  let requests = 0
  await page.route('**/admin-images.json', route => (++requests === 1 ? route.abort() : route.fallback()))
  await openAdmin(page, true)
  expect(requests).toBe(0)
  await page.getByRole('button', { name: '图片库', exact: true }).click()
  const gallery = page.getByRole('region', { name: '站点图片' })
  await expect(page.getByRole('button', { name: '图片库', exact: true })).toHaveCount(0)
  await gallery.getByRole('button', { name: '重试' }).click()
  await expect(gallery.locator('article')).toHaveCount(24)
  await gallery.getByRole('searchbox').fill('dawn')
  await gallery.getByRole('button', { name: /预览/u }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: '关闭预览' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await mobileSelect(page, /个人资料/u)
  await page.getByRole('button', { name: '选择图片' }).first().click()
  await expect(page.locator('.media-dialog .media-tile')).toHaveCount(24)
  expect(requests).toBe(2)
  await page.keyboard.press('Escape')
  await mobileSelect(page, /图片库/u)
  await expect(gallery.getByRole('searchbox')).toHaveValue('dawn')
  await gallery.getByRole('button', { name: '刷新图片库' }).click()
  await expect.poll(() => requests).toBe(3)
  expect(page.context().pages()).toHaveLength(1)
})

test('standalone gallery bookmarks still support legacy return links', async ({ page }) => {
  await openAdmin(page, true)
  await page.goto(sitePath('/images') + '?admin=profile')
  await page.getByRole('link', { name: '返回管理后台' }).click()
  await expect(page.locator('#admin-field-profile-tagline')).toBeVisible()
  await page.goto(sitePath('/images'))
  await expect(page.getByRole('link', { name: '← Filling' })).toHaveAttribute('href', '../')
})

test('one malformed file can be restored and repaired without locking other settings', async ({ page }) => {
  const state = await openAdmin(page, true)
  const bad = '[[friend_links]\n'
  state.files = allFiles.map(file => (file.key === 'links' ? { ...file, content: bad } : file))
  await page.reload()
  await page.getByRole('button', { name: '修改个人资料' }).click()
  await page.locator('#admin-field-profile-tagline').fill('仍可编辑')
  await expect(page.getByRole('button', { name: '检查并发布' })).toBeDisabled()
  await page.getByRole('button', { name: '定位问题' }).click()
  const source = page.locator('.admin-toml-editor')
  await expect(source).toBeFocused()
  await expect(source).toHaveValue(bad)
  await expect(page.locator('.admin-diagnostics')).toContainText('第 1 行')
  await expect(page.getByRole('button', { name: '返回表单' })).toBeDisabled()
  await source.fill(state.content)
  await page.getByRole('button', { name: '还原整个文件 blog/config/links.toml' }).click()
  await page.getByRole('button', { name: '还原整个文件', exact: true }).click()
  await expect(source).toHaveValue(bad)
  await page.getByRole('button', { name: '恢复修改' }).click()
  await page.getByRole('button', { name: '返回表单' }).click()
  await page.locator(nameField).fill('Fixed')
  await page.getByRole('button', { name: '检查并发布' }).click()
  await expect(page.getByRole('dialog')).toContainText('已修复原文件')
  await page.getByRole('button', { name: '确认发布', exact: true }).click()
  await expect.poll(() => state.submissions.length).toBe(1)
  expect(state.submissions[0].files.find(file => file.key === 'links').content).toContain('Fixed')
  expect(state.submissions[0].files.find(file => file.key === 'profile').content).toContain('仍可编辑')
})

test('matching tab edits release a conflict and advance the draft baseline', async ({ page, context }) => {
  await openAdmin(page)
  await page.locator(nameField).fill('Shared')
  const other = await context.newPage()
  await openAdmin(other, false, 'Shared')
  await expect(other.locator(nameField)).toHaveValue('Shared')
  const conflict = other.getByText(/另一个标签页改过/u)
  await page.locator(nameField).fill('Different')
  await expect(conflict).toBeVisible()
  await page.locator(nameField).fill('Shared')
  await expect(conflict).toBeHidden()
  await expect(other.getByRole('button', { name: '检查并发布' })).toBeEnabled()
  await other.locator(nameField).fill('Synced')
  await expect(page.getByText(/另一个标签页改过/u)).toBeVisible()
  await expect(conflict).toBeHidden()
  await other.close()
})

for (const width of [1280, 390]) {
  test(
    'browser Back dismisses a picker or review before leaving its editor at ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      await openAdmin(page, true)
      await page.getByRole('button', { name: '修改个人资料' }).click()
      const field = page.locator('#admin-field-profile-tagline')
      await field.fill('草稿不会随弹窗关闭')
      const picker = page.getByRole('button', { name: '选择图片' }).first()
      await picker.click()
      await expect(page.getByRole('dialog', { name: '选择图片' })).toBeVisible()
      await page.goBack()
      await expect(picker).toBeFocused()
      await expect(page).toHaveURL(/section=profile/u)
      const review = page.getByRole('button', { name: '检查并发布' })
      await review.click()
      await expect(page.getByRole('dialog', { name: '确认发布修改' })).toBeVisible()
      await page.goBack()
      await expect(review).toBeFocused()
      await expect(page).toHaveURL(/section=profile/u)
      await expect(field).toHaveValue('草稿不会随弹窗关闭')
      await page.goBack()
      await expect(page.locator('.admin-metrics')).toBeVisible()
      await page.goForward()
      await expect(field).toHaveValue('草稿不会随弹窗关闭')
    }
  )
}

test('returning to friends restores the filter and the edited entry across sections', async ({ page }) => {
  await openAdmin(page, true)
  const nav = page.locator('.admin-navigation')
  await nav.getByRole('button', { name: '友情链接' }).click()
  const search = page.getByRole('searchbox', { name: '搜索友链' })
  await search.fill('Pinia')
  await page.getByRole('button', { name: '编辑 Pinia' }).click()
  const description = page.locator('#admin-field-links-friend_links-2-description')
  await description.fill('仍在编辑')
  await nav.getByRole('button', { name: '站点设置' }).click()
  await page.getByRole('button', { name: '返回上一页' }).click()
  await expect(search).toHaveValue('Pinia')
  await expect(page.locator('.friends-item')).toHaveCount(1)
  await expect(description).toHaveValue('仍在编辑')
})

test('gallery previews repository uploads, keeps unrelated drafts and confirms cross-page removal', async ({
  page,
  browserName
}) => {
  if (browserName === 'webkit') test.setTimeout(60_000)
  const state = await openAdmin(page, true)
  state.files = withCustomCoverPool()
  await page.reload()
  const images = sampleImages.slice(1)
  let applied = 0
  let removing = false
  state.media = (request, respond) => {
    if (request.url().endsWith('/images')) return respond({ version: 'v' + applied, images })
    if (request.url().endsWith('/preview'))
      return respond({
        files: removing
          ? ['/images/covers/alpine.webp', '/images/covers/mwm/21.webp']
          : ['/images/uploads/new.png'],
        pools: [],
        blocked: [],
        token: 'checked'
      })
    if (request.url().endsWith('/apply')) {
      applied++
      if (!removing) images.unshift({ path: 'images/uploads/new.png', source: '测试' })
      return respond({ changed: true, headOid: 'image-' + applied })
    }
    return respond({}, 404)
  }
  await page.getByRole('button', { name: '修改个人资料' }).click()
  const tagline = page.locator('#admin-field-profile-tagline')
  await tagline.fill('保留我的草稿')
  await page.locator('.admin-navigation').getByRole('button', { name: '图片库' }).click()
  await page.getByRole('button', { name: '上传图片', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '上传图片' })
  await dialog
    .getByLabel('选择上传文件')
    .setInputFiles({ name: 'new.png', mimeType: 'image/png', buffer: pixel })
  await expect(dialog.getByLabel('同时加入封面库')).toHaveValue('')
  await dialog.getByRole('button', { name: '预览操作' }).click()
  await expect(dialog).toContainText('public/images/uploads/')
  expect(applied).toBe(0)
  await dialog.getByRole('button', { name: '确认上传' }).click()
  await expect(dialog).toBeHidden()
  expect(applied).toBe(1)
  await expect(page.locator('.gallery-card').first()).toContainText('new.png')
  removing = true
  await page.getByRole('button', { name: '批量管理' }).click()
  const boxes = page.locator('.gallery-check input')
  await boxes.nth(1).check()
  await page.getByRole('button', { name: '下一页' }).click()
  await boxes.first().check()
  await expect(page.getByText('已选 2 张')).toBeVisible()
  await page.getByRole('button', { name: '删除所选' }).click()
  await expect(page.getByRole('dialog')).toContainText('永久删除 2 张')
  expect(applied).toBe(1)
  await page.getByRole('button', { name: '确认删除' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(applied).toBe(2)
  expect(state.submissions).toHaveLength(0)
  await page.getByRole('button', { name: '返回上一页' }).click()
  await expect(tagline).toHaveValue('保留我的草稿')
})

test('repository cards support editing and replacing an image in place and previewing single deletion', async ({
  page
}) => {
  const state = await openAdmin(page, true)
  const image = { path: 'images/uploads/old.png', source: '相册', licenseStatus: 'original' }
  const saved = []
  await page.route('**/images/uploads/old.png', route =>
    route.fulfill({ contentType: 'image/png', body: pixel })
  )
  state.media = (request, respond) => {
    if (request.url().endsWith('/images')) return respond({ version: 'v' + saved.length, images: [image] })
    if (request.url().endsWith('/preview'))
      return respond({ files: ['/' + image.path], pools: [], blocked: [], token: 'preview' })
    if (request.url().endsWith('/apply')) {
      saved.push(request.postDataBuffer().toString())
      image.source = '本人拍摄'
      return respond({ changed: true, headOid: 'image-1' })
    }
    return respond({}, 404)
  }
  await page.locator('.admin-navigation').getByRole('button', { name: '图片库' }).click()
  const card = page.locator('.gallery-card')
  await page.setViewportSize({ width: 360, height: 800 })
  const actions = card.locator('.gallery-actions button')
  await expect(actions).toHaveCount(4)
  for (const name of ['编辑', '复制直链', '复制 Markdown', '删除']) {
    const action = card.getByRole('button', { name, exact: true })
    await expect(action.locator('svg')).toBeVisible()
    await expect(action).toHaveText('')
  }
  expect(
    await actions.evaluateAll(nodes => new Set(nodes.map(button => button.getBoundingClientRect().top)).size)
  ).toBe(1)
  await card.getByRole('button', { name: '编辑' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('图片来源')).toHaveValue('相册')
  await dialog.getByLabel('图片来源').fill('本人拍摄')
  await dialog
    .getByLabel('选择替换文件')
    .setInputFiles({ name: 'new.png', mimeType: 'image/png', buffer: pixel })
  await dialog.getByRole('button', { name: '预览操作' }).click()
  await expect(dialog).toContainText('所有引用这个地址的位置都将显示新图')
  expect(saved).toHaveLength(0)
  await dialog.getByRole('button', { name: '确认保存' }).click()
  await expect(dialog).toBeHidden()
  expect(saved).toHaveLength(1)
  expect(saved[0]).toContain('"action":"edit"')
  expect(saved[0]).toContain('"paths":["images/uploads/old.png"]')
  expect(saved[0]).toContain('filename="new.png"')
  await expect(card).toContainText('本人拍摄')
  await card.getByRole('button', { name: '删除' }).click()
  await expect(dialog.getByRole('button', { name: '确认删除' })).toBeVisible()
  await dialog.getByRole('button', { name: '取消' }).click()
  await expect(card).toContainText('old.png')
  expect(saved).toHaveLength(1)
})

test('external links can be added, edited and removed directly from cards without a configured host', async ({
  page
}) => {
  const state = await openAdmin(page, true)
  let images = []
  const saved = []
  await page.route('https://cdn.example.com/**', route =>
    route.fulfill({ contentType: 'image/png', body: pixel })
  )
  state.media = (request, respond) => {
    if (request.url().endsWith('/image-hosts'))
      return respond({ hosts: [], images, attempts: [], defaultId: '' })
    if (request.url().endsWith('/records')) {
      const data = request.postDataJSON()
      if (!data.token)
        return respond({ record: data.record, paths: data.paths, affected: [], token: 'preview' })
      images = data.action === 'remove' ? [] : [data.record]
      saved.push(data)
      return respond({ path: data.record?.path, count: 1 })
    }
    return respond({}, 404)
  }
  await page.locator('.admin-navigation').getByRole('button', { name: '图片库' }).click()
  await page.getByRole('button', { name: '外部图床' }).click()
  const card = page.locator('.gallery-card')
  const dialog = page.getByRole('dialog')
  for (const [action, name] of [
    ['添加链接', 'first'],
    ['编辑', 'second']
  ]) {
    await (name === 'first' ? page : card).getByRole('button', { name: action, exact: true }).click()
    await dialog.getByLabel('图片地址').fill('https://cdn.example.com/' + name + '.png')
    await dialog.getByLabel('图片名称').fill(name)
    await dialog.getByRole('button', { name: '预览操作' }).click()
    await expect(dialog).toContainText('不关联图床')
    await dialog.getByRole('button', { name: '确认保存' }).click()
    await expect(dialog).toBeHidden()
    await expect(card).toHaveCount(1)
    await expect(card).toContainText(name)
  }
  expect(saved[1].previousPath).toBe('https://cdn.example.com/first.png')
  expect(saved[1].record.hostId).toBe('')
  await card.getByRole('button', { name: '移除' }).click()
  await dialog.getByRole('button', { name: '确认移除' }).click()
  await expect(card).toHaveCount(0)
  expect(saved.map(item => item.action)).toEqual(['add', 'edit', 'remove'])
  expect(saved[2].paths).toEqual(['https://cdn.example.com/second.png'])
})

test('external image records keep full HTTPS links in pickers and can be removed without deleting remotely', async ({
  page
}) => {
  const state = await openAdmin(page)
  const url = 'https://cdn.example.com/flower.png?size=lg'
  const host = { id: 'host', name: '示例图床', enabled: true }
  const images = [{ path: url, hostId: host.id, name: 'flower.png' }]
  const calls = []
  await page.route('https://cdn.example.com/**', route =>
    route.fulfill({ contentType: 'image/png', body: pixel })
  )
  state.media = (request, respond) => {
    if (request.url().endsWith('/image-hosts'))
      return respond({ hosts: [host], images, attempts: [], defaultId: host.id })
    if (request.url().endsWith('/records')) {
      const data = request.postDataJSON()
      calls.push(data)
      if (!data.token) return respond({ paths: [url], affected: [], token: 'preview' })
      images.pop()
      return respond({ count: 1 })
    }
    return respond({}, 404)
  }
  await page.getByRole('button', { name: '选择图片' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '外部图床' }).click()
  await dialog.getByRole('button', { name: 'flower.png' }).click()
  await dialog.getByRole('button', { name: '使用图片' }).click()
  await expect(page.getByLabel('头像地址', { exact: true })).toHaveValue(url)
  await page.locator('.admin-navigation').getByRole('button', { name: '图片库' }).click()
  await page.getByRole('button', { name: '外部图床' }).click()
  await page.getByLabel('筛选图床').selectOption(host.id)
  await page.locator('.gallery-thumb').click()
  await dialog.getByRole('button', { name: '移除记录' }).click()
  await expect(dialog).toContainText('远端原图及现有链接都会保留')
  await dialog.getByRole('button', { name: '确认移除' }).click()
  await expect(page.locator('.gallery-card')).toHaveCount(0)
  expect(calls.map(item => item.token)).toEqual([undefined, 'preview'])
  expect(calls[1].paths).toEqual([url])
})

test('mobile image host profiles save privately, without entering configuration drafts', async ({ page }) => {
  const state = await openAdmin(page, true)
  const hosts = []
  let received = false
  state.media = (request, respond) => {
    if (request.method() === 'PUT') {
      const input = request.postDataJSON()
      received =
        input.token === 'test-token' &&
        input.fields.folder === 'blog' &&
        input.urlPath === 'data.url' &&
        input.name === 'PicDock' &&
        input.authHeader === 'Authorization' &&
        !input.provider &&
        !input.id
      hosts.push({ name: input.name, endpoint: input.endpoint, id: 'profile', configured: true })
      return respond({ id: 'profile' })
    }
    return respond({ hosts, images: [], attempts: [], defaultId: '' })
  }
  await page.setViewportSize({ width: 360, height: 800 })
  await mobileSelect(page, /^图床$/u)
  await expect(page.getByRole('region', { name: '图床管理' })).not.toContainText('PicDock')
  await expect(page.getByRole('region', { name: '封面库' })).toHaveCount(0)
  await expect(page.locator('.host-profile')).toHaveCount(0)
  await page.getByRole('button', { name: '添加图床' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('图床名称')).toHaveValue('')
  await dialog.getByLabel('图床名称').fill('PicDock')
  await dialog.getByLabel('认证头（可选）', { exact: true }).fill('Authorization')
  await dialog.getByLabel('认证前缀').fill('Bearer')
  await dialog.getByLabel('上传接口').fill('https://example.com/upload')
  await dialog.getByLabel('访问令牌').fill('test-token')
  await dialog.getByLabel('附加表单参数', { exact: false }).fill('{"folder":"blog"}')
  await dialog.getByRole('button', { name: '保存为待测试' }).click()
  await expect(page.getByText(/凭据已配置/u)).toBeVisible()
  await expect(page.locator('.host-profile')).toHaveCount(1)
  await expect(page.locator('.host-profile')).toContainText('PicDock')
  await expect(page.getByRole('button', { name: '编辑上传配置' })).toBeEnabled()
  await expect(page.getByRole('button', { name: '删除上传配置' })).toBeEnabled()
  await expect(page.getByRole('button', { name: '导出备份' })).toBeHidden()
  await page.getByText('迁移和备份', { exact: true }).click()
  await expect(page.getByRole('button', { name: '导出备份' })).toBeEnabled()
  await expect(page.getByRole('button', { name: '导入备份' })).toBeEnabled()
  expect(received).toBeTruthy()
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('test-token')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy()
  await expect(page.locator('.admin-publishbar')).toHaveCount(0)
})

test('cover libraries support creation from the gallery, renaming, switching and safe removal', async ({
  page,
  browserName
}) => {
  if (browserName === 'webkit') test.setTimeout(60_000)
  const state = await openAdmin(page, true)
  state.files = withCustomCoverPool()
  await page.reload()
  const button = (root, name) => root.getByRole('button', { name, exact: true })
  await button(page.locator('.admin-navigation'), '图片库').click()
  await button(page, '封面库').click()
  const cards = page.locator('.cover-source')
  await expect(cards).toHaveCount(1)
  await button(page, '新建封面库').click()
  const editor = page.getByRole('dialog', { name: '新建封面库' })
  await editor.getByLabel('封面库名称').fill('夏日')
  await editor.getByLabel('配置标识').fill('travel')
  await expect(editor).toContainText('标识与已有封面库冲突')
  await editor.getByLabel('配置标识').fill('summer')
  await button(editor, '从图库添加').click()
  const picker = page.getByRole('dialog', { name: '选择图片' })
  await button(picker, 'images/covers/dawn.webp').click()
  await button(picker, 'images/covers/violet.webp').click()
  await button(picker, '添加 (2)').click()
  await button(editor, '写入封面草稿').click()
  await expect(cards).toHaveCount(2)
  await button(page, '使用封面库 夏日').click()
  await expect(button(page, '使用封面库 夏日')).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(button(page, '使用封面库 夏日')).toHaveAttribute('aria-pressed', 'true')
  await button(cards.filter({ hasText: '夏日' }), '编辑图片地址').click()
  const edit = page.getByRole('dialog', { name: '编辑 夏日 图片地址' })
  await button(edit, '编辑第 1 张封面').click()
  await edit.getByLabel('单张封面地址').fill('/images/winter.webp')
  await expect(button(edit, '写入封面草稿')).toBeEnabled()
  await edit.getByLabel('封面库名称').fill('冬日')
  await edit.getByLabel('配置标识').fill('winter')
  await button(edit, '编辑第 2 张封面').click()
  await button(edit, '移出封面库').click()
  await edit.getByText('批量编辑链接', { exact: true }).click()
  await expect(edit.getByLabel('封面图片链接')).toHaveValue('/images/winter.webp')
  await button(edit, '写入封面草稿').click()
  await expect(button(page, '使用封面库 冬日')).toHaveAttribute('aria-pressed', 'true')
  await button(page, '编辑源码').click()
  const saved = parseToml(await page.locator('.admin-toml-editor').inputValue())
  expect(saved.seeded_style).toBe('winter')
  expect(saved.labels).toEqual({ winter: '冬日' })
  expect(saved.source_urls).toEqual({
    travel: ['https://album.example.org/blog/photo.jpg'],
    winter: ['/images/winter.webp']
  })
  await button(page, '返回表单').click()
  const winter = cards.filter({ hasText: '冬日' })
  await button(winter, '删除封面库').click()
  const remove = page.getByRole('dialog', { name: '删除封面库' })
  await expect(button(remove, '确认删除')).toBeDisabled()
  await button(remove, '取消').click()
  await expect(winter).toHaveCount(1)
  await button(winter, '删除封面库').click()
  await remove.getByLabel('替代封面库').selectOption('travel')
  await button(remove, '确认删除').click()
  await expect(button(page, '使用封面库 travel')).toHaveAttribute('aria-pressed', 'true')
  await expect(cards).toHaveCount(1)
  await expect(page.locator('.admin-publishbar')).toHaveCount(0)
  expect(state.submissions).toHaveLength(0)
})

test('mobile cover library lets admins remove the final source and choose a new editable preset', async ({
  page
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  const state = await openAdmin(page, true)
  state.files = withCustomCoverPool()
  await page.reload()
  await mobileSelect(page, /文章封面/u)
  await page.getByRole('button', { name: '删除封面库' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('替代封面库').selectOption({ label: '取消默认封面库' })
  await dialog.getByRole('button', { name: '确认删除' }).click()
  await expect(page.locator('.cover-source')).toHaveCount(0)
  await expect(page.locator('#admin-field-cover-fallback')).toHaveValue('none')
  await page.getByRole('button', { name: '新建封面库' }).click()
  await dialog.getByLabel('封面类型').selectOption('picsum')
  await dialog.getByLabel('动态图片地址').fill('https://cdn.example.com/{seed}.jpg')
  await dialog.getByRole('button', { name: '写入封面草稿' }).click()
  await page.getByRole('button', { name: '使用封面库 Picsum 摄影' }).click()
  await expect(page.locator('.cover-source')).toHaveCount(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await submit(page)
  await expect.poll(() => state.submissions.length).toBe(1)
  const model = parseToml(state.submissions[0].files[0].content)
  expect(model.seeded_style).toBe('picsum')
  expect(model.source_urls).toEqual({ picsum: 'https://cdn.example.com/{seed}.jpg' })
})

test('only article covers edit saved link lists, without creating or changing any upload profile', async ({
  page
}) => {
  const state = await openAdmin(page, true)
  const urls = ['https://static.example.org/i/one.png?size=lg', 'https://static.example.org/i/two.jpg']
  state.files = allFiles.map(file =>
    file.key === 'cover'
      ? {
          ...file,
          content:
            'seeded_style = "picdock"\n[source_urls]\ngithub = ["/images/other.png"]\npicdock = ' +
            JSON.stringify(urls) +
            '\ntravel = ["https://album.example.org/blog/photo.jpg"]\n'
        }
      : file
  )
  await page.reload()
  const nav = page.locator('.admin-navigation')
  await nav.getByRole('button', { name: '扩展功能' }).click()
  await page.locator('.admin-plugin-settings').filter({ hasText: '图床' }).click()
  await expect(page.getByRole('region', { name: '图床管理' })).not.toContainText('PicDock')
  await expect(page.getByRole('button', { name: '编辑图片地址' })).toHaveCount(0)
  await nav.getByRole('button', { name: '文章封面' }).click()
  const sources = page.getByRole('region', { name: '封面库' })
  const card = sources.locator('.cover-source').filter({ hasText: 'PicDock' })
  await expect(sources.locator('.cover-source')).toHaveCount(3)
  await expect(sources.getByRole('button', { name: '编辑图片地址' })).toHaveCount(3)
  await expect(sources).toContainText('仓库图片')
  await expect(card).toContainText('https://static.example.org/i/')
  await expect(card).toContainText('2 张')
  await card.getByRole('button', { name: '编辑图片地址' }).click()
  const dialog = page.getByRole('dialog', { name: '编辑 PicDock 图片地址' })
  await dialog.getByText('批量编辑链接', { exact: true }).click()
  await expect(dialog.getByLabel('封面图片链接')).toHaveValue(urls.join('\n'))
  await dialog.getByLabel('图片地址前缀').fill('https://cdn.example.org/new')
  await expect(dialog).toContainText('将替换 2 条')
  await expect(dialog).toContainText('https://cdn.example.org/new/one.png?size=lg')
  await dialog.getByRole('button', { name: '写入封面草稿' }).click()
  await expect(card).toContainText('https://cdn.example.org/new/')
  await expect(sources).toContainText('https://album.example.org/blog/')
  await page.getByText('高级选项', { exact: true }).click()
  await expect(page.locator('[id^="admin-field-cover-source_urls"]')).toHaveCount(0)
  await card.getByRole('button', { name: '编辑图片地址' }).click()
  await dialog.getByText('批量编辑链接', { exact: true }).click()
  await expect(dialog.getByLabel('封面图片链接')).toHaveValue(
    'https://cdn.example.org/new/one.png?size=lg\nhttps://cdn.example.org/new/two.jpg'
  )
  expect(state.submissions).toHaveLength(0)
})

test('cover links are independent of upload defaults and can be collected by source or domain', async ({
  page
}) => {
  const state = await openAdmin(page, true)
  const hosts = [
    { id: 'legacy', provider: 'picdock', name: 'PicDock', enabled: true },
    { id: 'other', name: '相册', enabled: true },
    { id: 'secondary', name: 'PicDock', enabled: true }
  ]
  const a = 'https://a.example.org/1.jpg'
  const b = 'https://b.example.org/2.jpg'
  const files = [
    '[source_urls]',
    'album = ["' + a + '", "' + b + '", "/images/repo.jpg"]',
    'other = ["' + b + '"]',
    'github = ["/images/repo.jpg"]'
  ]
  state.files = allFiles.map(file => (file.key === 'cover' ? { ...file, content: files.join('\n') } : file))
  const calls = []
  const images = [{ path: b, hostId: 'other' }]
  state.media = (request, respond) => {
    if (request.url().endsWith('/image-hosts'))
      return respond({ hosts, images, attempts: [], defaultId: 'legacy' })
    if (request.url().endsWith('/records')) {
      const data = request.postDataJSON()
      calls.push(data)
      if (!data.token) return respond({ paths: [a], token: 'preview' })
      images.push({ path: a, hostId: data.hostId })
      return respond({ count: 1 })
    }
    return respond({}, 404)
  }
  await page.route(/https:\/\/[ab]\.example\.org\//u, route =>
    route.fulfill({ contentType: 'image/png', body: pixel })
  )
  await page.reload()
  await page.locator('.admin-navigation').getByRole('button', { name: '图片库' }).click()
  await page.getByRole('button', { name: '外部图床' }).click()
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: '上传图片' }).click()
  await expect(dialog.getByLabel('上传到')).toHaveValue('legacy')
  await dialog.getByLabel('上传到').selectOption({ label: 'PicDock (2)' })
  await expect(dialog.getByLabel('上传到')).toHaveValue('secondary')
  await dialog.getByRole('button', { name: '取消' }).click()
  const discard = page.getByRole('dialog', { name: '放弃上传图片的修改？' })
  await discard.getByRole('button', { name: '放弃修改' }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: '收录封面链接' }).click()
  const source = dialog.getByLabel('封面来源')
  const target = dialog.getByLabel('关联图床')
  await expect(source).toHaveValue('')
  await expect(source.locator('option')).toHaveCount(3)
  await source.selectOption('album')
  await expect(target).toHaveValue('')
  await dialog.getByLabel('图片域名').selectOption('https://a.example.org')
  await target.selectOption('other')
  await dialog.getByRole('button', { name: '预览操作' }).click()
  await expect(dialog).toContainText('相册')
  expect(calls[0]).toMatchObject({
    action: 'pool',
    poolKey: 'album',
    origin: 'https://a.example.org',
    hostId: 'other'
  })
  await dialog.getByRole('button', { name: '返回修改' }).click()
  await source.selectOption('other')
  await expect(target).toHaveValue('')
  await source.selectOption('album')
  await expect(dialog.getByLabel('图片域名')).toHaveValue('')
  await dialog.getByRole('button', { name: '预览操作' }).click()
  await expect(dialog).toContainText('不关联图床')
  await dialog.getByRole('button', { name: '确认收录' }).click()
  await expect(dialog).toHaveCount(0)
  expect(calls[2]).toMatchObject({
    action: 'pool',
    poolKey: 'album',
    origin: '',
    hostId: '',
    token: 'preview'
  })
  await expect(page.locator('.gallery-card')).toHaveCount(2)
  await page.getByLabel('筛选图床').selectOption({ label: '未关联图床' })
  await expect(page.locator('.gallery-card')).toHaveCount(1)
  await expect(page.locator('.gallery-card')).toContainText('未关联图床')
  expect(state.submissions).toHaveLength(0)
})

test('links can be collected with no upload profile and use saved cover data only', async ({ page }) => {
  const state = await openAdmin(page, true)
  state.files = withCustomCoverPool()
  await page.reload()
  const calls = []
  state.media = (request, respond) => {
    if (request.url().endsWith('/image-hosts'))
      return respond({ hosts: [], images: [], attempts: [], defaultId: '' })
    if (request.url().endsWith('/records')) {
      calls.push(request.postDataJSON())
      return respond({ paths: [], token: 'preview' })
    }
    return respond({}, 404)
  }
  const nav = page.locator('.admin-navigation')
  await nav.getByRole('button', { name: '文章封面' }).click()
  await page.getByRole('button', { name: '编辑图片地址' }).click()
  const coverEditor = page.getByRole('dialog', { name: '编辑 travel 图片地址' })
  await coverEditor.getByRole('button', { name: '编辑第 1 张封面' }).click()
  await coverEditor.getByLabel('单张封面地址').fill('/images/local.png')
  await coverEditor.getByRole('button', { name: '写入封面草稿' }).click()
  await nav.getByRole('button', { name: '图片库' }).click()
  await page.getByRole('button', { name: '外部图床' }).click()
  await page.getByRole('button', { name: '收录封面链接' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('封面来源 · travel')
  await expect(dialog).toContainText('不关联任何上传图床')
  await expect(dialog.getByLabel('关联图床')).toHaveCount(0)
  await dialog.getByRole('button', { name: '预览操作' }).click()
  await expect(dialog).toContainText('所选链接都已收录')
  await expect(dialog.getByRole('button', { name: '确认收录' })).toBeDisabled()
  expect(calls).toEqual([{ action: 'pool', poolKey: 'travel', hostId: '', origin: '' }])
  expect(state.submissions).toHaveLength(0)
})
