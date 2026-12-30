import { expect, test } from '@playwright/test'
import { mockImages, openAdmin, pixel, sampleImages, withCustomCoverPool } from './adminFixture.js'
import { sitePath } from './helpers.js'

const admin = sitePath('/admin/config')
const button = (root, name) => root.getByRole('button', { name, exact: true })
const article = 'config-content-and-pages'

test.beforeEach(async ({ page }) => {
  await mockImages(page)
  await page.route('https://images.example.org/**', route =>
    route.fulfill({ contentType: 'image/png', body: pixel })
  )
})

test('failed logout keeps the current draft, and a successful retry exits', async ({ page }) => {
  const state = await openAdmin(page, true)
  state.logoutStatus = 502
  await button(page, '修改个人资料').click()
  const input = page.locator('#admin-field-profile-tagline')
  await input.fill('保留草稿')
  await button(page, '退出登录').click()
  await button(page, '离开后台').click()
  await expect(page.getByRole('alert')).toContainText('退出失败')
  await expect(input).toHaveValue('保留草稿')
  await expect(page.locator('.admin-login')).toHaveCount(0)
  state.logoutStatus = 200
  await button(page, '重新退出').click()
  await button(page, '离开后台').click()
  await expect(page.locator('.admin-login')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('deployment errors persist on both pages and older records survive a failed refresh', async ({
  page
}) => {
  const state = await openAdmin(page, true)
  state.deploymentStatus = 502
  await page.reload()
  const error = page.getByRole('alert')
  await expect(error).toContainText('读取发布记录失败')
  await expect(page.getByText('暂无发布记录')).toHaveCount(0)
  await button(page, '查看记录').click()
  await expect(error).toContainText('读取发布记录失败')
  await expect(page.getByText('暂无发布记录')).toHaveCount(0)
  state.deploymentStatus = 200
  state.runs = [
    { id: 1, status: 'completed', conclusion: 'success', title: '上次构建', url: 'https://example.org/run' }
  ]
  await button(page, '重试').click()
  await expect(error).toHaveCount(0)
  await expect(page.getByText('上次构建')).toBeVisible()
  state.deploymentStatus = 502
  await button(page, '刷新记录').click()
  await expect(error).toBeVisible()
  await expect(page.getByText('上次构建')).toBeVisible()
  state.deploymentStatus = 200
  state.runs = []
  await button(page, '重试').click()
  await expect(page.getByText('暂无发布记录')).toBeVisible()
  await expect(error).toHaveCount(0)
})

async function mockRelogin(page, section) {
  const callback = new URL(admin + '?auth=success&section=' + section, page.url()).href
  await page.route('**/auth/github?section=' + section, route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<script>location.replace(' + JSON.stringify(callback) + ')</script>'
    })
  )
}

test('intentional re-login restores the section and saved draft without an unload prompt', async ({
  page
}) => {
  const state = await openAdmin(page, true)
  state.validationStatus = 401
  await button(page, '修改个人资料').click()
  const input = page.locator('#admin-field-profile-tagline')
  await input.fill('登录后继续')
  const link = page.getByRole('link', { name: '重新登录' })
  await expect(link).toHaveAttribute('href', /\/auth\/github\?section=profile$/u)
  const warnings = []
  page.on('dialog', async dialog => {
    warnings.push(dialog.type())
    await dialog.accept()
  })
  await mockRelogin(page, 'profile')
  state.validationStatus = 200
  await link.click()
  await expect(page.locator('.admin-toast')).toContainText('已恢复')
  await expect(input).toHaveValue('登录后继续')
  expect(warnings).toEqual([])
  expect(
    await page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })))
  ).toBe(true)
})

test('re-login restores the selected cover article once without sending its ID to the login service', async ({
  page
}) => {
  const state = await openAdmin(page, true)
  state.validationStatus = 401
  await page.goto(admin + '?section=cover&article=' + article)
  const field = page.getByLabel('单篇封面地址')
  await field.fill('images/covers/dawn.webp')
  const link = page.getByRole('link', { name: '重新登录' })
  await expect(link).toHaveAttribute('href', /\/auth\/github\?section=cover$/u)
  await mockRelogin(page, 'cover')
  state.validationStatus = 200
  await link.click()
  await expect(page.locator('.admin-toast')).toContainText('已恢复')
  const select = page.getByLabel('选择文章', { exact: true })
  await expect(select).toHaveValue(article)
  await expect(page).toHaveURL(/article=config-content-and-pages/u)
  await expect(field).toHaveValue('images/covers/dawn.webp')
  await page.goto(admin + '?section=cover&auth=success')
  await expect(select).toHaveValue('config-optional-features')
})

test('changed cover rules and unavailable assignments are labeled as examples', async ({ page }) => {
  await openAdmin(page, true)
  await page.goto(admin + '?section=cover')
  const label = page.locator('.article-covers > [role=status]')
  await expect(label).toContainText('当前已发布')
  await button(page, '使用封面库 GitHub').click()
  await expect(label).toContainText('示例')
  await expect(page.locator('.cover-preview img')).toHaveAttribute('src', /\/images\/sample\.webp$/u)
  await button(page, '使用封面库 PicDock').click()
  await expect(label).toContainText('当前已发布')
  await page.route('**/cover-assignments-*.json', route => route.abort())
  await page.reload()
  await expect(label).toContainText('示例')
  await expect(page.locator('.cover-preview img')).toBeVisible()
})

test('cover search, assigned preview, review title and selected article survive reload and navigation', async ({
  page
}) => {
  await openAdmin(page, true)
  const response = page.waitForResponse('**/cover-assignments-*.json')
  await page.goto(admin + '?section=cover&article=absent')
  const assignments = await (await response).json()
  const select = page.getByLabel('选择文章', { exact: true })
  await expect(select).toHaveValue('config-optional-features')
  const preview = page.locator('.cover-preview img')
  const label = page.locator('.article-covers > [role=status]')
  await expect(label).toContainText('自动分配（当前已发布）')
  await expect(preview).toHaveAttribute('src', assignments['config-optional-features'])
  await page.reload()
  await expect(label).toContainText('自动分配（当前已发布）')
  await expect(preview).toHaveAttribute('src', assignments['config-optional-features'])
  await button(page, '搜索文章').click()
  const dialog = page.getByRole('dialog', { name: '搜索文章' })
  await dialog.getByRole('searchbox').fill('内容页面与写作')
  await expect(dialog.locator('.article-results img')).toHaveAttribute('src', assignments[article])
  await dialog.locator('.article-results button').click()
  await expect(preview).toHaveAttribute('src', assignments[article])
  await expect(select).toHaveValue(article)
  await expect(page).toHaveURL(/article=config-content-and-pages/u)
  const field = page.getByLabel('单篇封面地址')
  await field.fill('images/covers/dawn.webp')
  await page.reload()
  await expect(select).toHaveValue(article)
  await expect(field).toHaveValue('images/covers/dawn.webp')
  await button(page, '检查并发布').click()
  await button(page, '编辑单篇封面 / 《内容页面与写作》').click()
  await expect(field).toBeFocused()
  await button(page.locator('.admin-navigation'), '图片库').click()
  await page.goBack()
  await expect(select).toHaveValue(article)
  await expect(field).toHaveValue('images/covers/dawn.webp')
})

test('mobile review counts edits within one section and shows both full long values', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await openAdmin(page, true)
  await page.goto(admin + '?section=site')
  const title = page.locator('#admin-field-site-title')
  const before = await title.inputValue()
  const after = 'A'.repeat(120) + '标题末尾'
  await title.fill(after)
  await page.locator('#admin-field-site-subtitle').fill('新的副标题')
  await button(page, '检查并发布').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('1 个分区 · 2 项修改')
  const values = dialog.locator('.review-values').first()
  await expect(values.locator('del')).toContainText(before)
  await expect(values.locator('ins')).toContainText(after)
  expect(
    await values.evaluate(
      el => el.scrollWidth <= el.clientWidth && el.querySelector('ins').scrollWidth <= el.clientWidth
    )
  ).toBe(true)
  expect(
    await values.evaluate(
      el =>
        el.querySelector('ins').getBoundingClientRect().top >=
        el.querySelector('del').getBoundingClientRect().bottom
    )
  ).toBe(true)
})

test('landscape picker shows a complete row and clears hidden single selections', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 })
  const state = await openAdmin(page, true)
  state.media = (request, respond) =>
    request.url().endsWith('/image-hosts')
      ? respond({ images: [], hosts: [], attempts: [] })
      : respond({ images: sampleImages.slice(1), version: 'v1' })
  await button(page, '修改个人资料').click()
  await page.getByRole('button', { name: /更换头像/u }).click()
  const picker = page.getByRole('dialog', { name: '选择图片' })
  const tile = picker.locator('.media-tile').first()
  await expect(tile).toBeVisible()
  const row = await tile.boundingBox()
  const footer = await picker.locator('footer').boundingBox()
  expect(row.y + row.height).toBeLessThanOrEqual(footer.y)
  expect(footer.y + footer.height).toBeLessThanOrEqual(320)
  expect(await picker.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await button(picker, 'images/covers/dawn.webp').click()
  const use = button(picker, '使用图片')
  await expect(use).toBeEnabled()
  await button(picker, '外部图床').click()
  await expect(picker).toContainText('这里还没有图片')
  await expect(use).toBeDisabled()
  await button(picker, '仓库图片').click()
  await expect(use).toBeDisabled()
})

test('cover library multiple selection preserves both repository and external choices', async ({ page }) => {
  const state = await openAdmin(page, true)
  state.files = withCustomCoverPool()
  const url = 'https://images.example.org/other.png'
  state.media = (request, respond) =>
    request.url().endsWith('/image-hosts')
      ? respond({ images: [{ path: url }], hosts: [], attempts: [] })
      : respond({ images: sampleImages.slice(1), version: 'v1' })
  await page.goto(admin + '?section=cover')
  await button(page, '编辑图片地址').click()
  const editor = page.getByRole('dialog', { name: '编辑 travel 图片地址' })
  await editor.getByText('批量编辑链接', { exact: true }).click()
  await button(editor, '从图库添加').click()
  const picker = page.getByRole('dialog', { name: '选择图片' })
  await button(picker, 'images/covers/dawn.webp').click()
  await button(picker, '外部图床').click()
  await button(picker, url).click()
  await button(picker, '添加 (2)').click()
  await expect(editor.getByLabel('封面图片链接')).toHaveValue(
    /\/images\/covers\/dawn\.webp\nhttps:\/\/images\.example\.org\/other\.png$/u
  )
})

for (const [section, label, field] of [
  ['profile', '头像', '头像地址'],
  ['cover', '封面', '单篇封面地址']
]) {
  test(
    'upload to ' + section + ' protects the draft on Back, error and cancel and asks before applying',
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      const state = await openAdmin(page, true)
      const path = 'images/uploads/new.png'
      let fails = true
      state.media = (request, respond) => {
        if (request.url().endsWith('/images')) return respond({ images: [{ path }], version: 'v1' })
        if (request.url().endsWith('/preview'))
          return respond({ files: ['/' + path], firstAdded: path, pools: [], blocked: [], token: 'checked' })
        if (fails) return respond({ message: '保存图片失败' }, 422)
        return respond({ changed: true, headOid: 'new' })
      }
      await page.route('**/' + path, route => route.fulfill({ contentType: 'image/png', body: pixel }))
      await page.goto(admin + '?section=' + section + (section === 'cover' ? '&article=' + article : ''))
      const input = page.getByLabel(field, { exact: true })
      await input.fill('images/covers/violet.webp')
      const upload = button(page, '去图库上传')
      const editor = page.getByRole('dialog', { name: '上传图片' })
      await upload.click()
      await expect(editor).toBeVisible()
      await page.goBack()
      await expect(editor).toBeHidden()
      await expect(input).toHaveValue('images/covers/violet.webp')
      for (const apply of [false, true]) {
        await upload.click()
        const file = editor.getByLabel('选择上传文件')
        await file.setInputFiles({ name: 'new.png', mimeType: 'image/png', buffer: pixel })
        await button(editor, '预览操作').click()
        await button(editor, '确认上传').click()
        if (fails) {
          await expect(editor.getByRole('alert')).toContainText('保存图片失败')
          await expect(input).toHaveValue('images/covers/violet.webp')
          fails = false
          await button(editor, '确认上传').click()
        }
        const choice = page.getByRole('dialog', { name: '用作' + label + '？' })
        await button(choice, apply ? '用作' + label : '取消').click()
        await expect(input).toHaveValue(apply ? path : 'images/covers/violet.webp')
      }
      await expect(input).toBeFocused()
      expect(state.submissions).toHaveLength(0)
    }
  )
}
