import { expect, test } from '@playwright/test'
import { parseToml } from '../../src/framework/utils/tomlParser.js'
import { mobileSelect, mockImages, openAdmin, submit } from './adminFixture.js'

test.beforeEach(({ page }) => mockImages(page))

async function pick(page, name, path) {
  await page.getByRole('button', { name }).click()
  const dialog = page.getByRole('dialog', { name: '选择图片' })
  await dialog.getByRole('button', { name: path }).click()
  await dialog.getByRole('button', { name: '使用图片' }).click()
}

test('edit the selected cover from a filtered article list and return to the same search', async ({
  page
}) => {
  const state = await openAdmin(page, true)
  await page.getByRole('button', { name: '全部文章' }).click()
  const search = page.getByRole('searchbox', { name: '搜索文章' })
  await search.fill('内容页面与写作')
  const shortcut = page.getByRole('button', { name: '为《内容页面与写作》设置封面' })
  await shortcut.click()
  const select = page.getByLabel('选择文章', { exact: true })
  await expect(select).toHaveValue('config-content-and-pages')
  await pick(page, '更换封面', 'images/covers/dawn.webp')
  await page.getByRole('button', { name: '编辑源码' }).click()
  await page.goBack()
  await expect(search).toHaveValue('内容页面与写作')
  await shortcut.click()
  await expect(select).toHaveValue('config-content-and-pages')
  await expect(page.getByLabel('单篇封面地址')).toHaveValue('images/covers/dawn.webp')
  await submit(page)
  await expect.poll(() => state.submissions.length).toBe(1)
  const { files } = state.submissions[0]
  expect(files.map(file => file.key)).toEqual(['cover'])
  expect(parseToml(files[0].content).article_covers).toEqual({
    'config-content-and-pages': 'images/covers/dawn.webp'
  })
})

test('recent articles and the mobile article list open the cover of the chosen article', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 })
  await openAdmin(page, true)
  const select = page.getByLabel('选择文章', { exact: true })
  await page.getByRole('button', { name: '为《内容页面与写作》设置封面' }).click()
  await expect(select).toHaveValue('config-content-and-pages')
  await page.goBack()
  await page.getByRole('button', { name: '全部文章' }).click()
  const shortcut = page.getByRole('button', { name: '为《站点、主题与封面配置》设置封面' })
  await expect(shortcut.getByText('设置封面')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await shortcut.click()
  await expect(select).toHaveValue('config-site-and-theme')
  await expect(page.getByRole('button', { name: '更换封面' })).toBeInViewport()
})

test('publish avatar and per-article covers in one configuration-only change', async ({ page }) => {
  const state = await openAdmin(page, true)
  const nav = page.locator('.admin-navigation')
  await page.getByRole('button', { name: '修改个人资料' }).click()
  await pick(page, '更换头像', 'icons/friends/vue.svg')
  await expect(page.getByLabel('头像地址', { exact: true })).toHaveValue('icons/friends/vue.svg')
  await expect(page.locator('.admin-profile-preview > img')).toHaveAttribute(
    'src',
    /icons\/friends\/vue.svg$/u
  )
  await nav.getByRole('button', { name: '文章封面' }).click()
  const select = page.getByLabel('选择文章', { exact: true })
  const field = page.getByLabel('单篇封面地址')
  await select.selectOption('config-site-and-theme')
  const original = await field.inputValue()
  await pick(page, '更换封面', 'images/covers/dawn.webp')
  await expect(field).toHaveValue('images/covers/dawn.webp')
  await expect(page.getByAltText('所选文章的封面预览')).toHaveAttribute('src', /images\/covers\/dawn.webp$/u)
  await page.getByRole('button', { name: '恢复文章设置' }).click()
  await expect(field).toHaveValue(original)
  await expect(page.getByRole('button', { name: '恢复文章设置' })).toBeDisabled()
  await field.fill('images/covers/alpine.webp')
  await select.selectOption('config-content-and-pages')
  await field.fill('images/covers/violet.webp')
  await page.getByRole('button', { name: '自动分配', exact: true }).click()
  await expect(field).toHaveValue('')
  await select.selectOption('config-site-and-theme')
  await expect(field).toHaveValue('images/covers/alpine.webp')
  await submit(page)
  await expect.poll(() => state.submissions.length).toBe(1)
  const configs = Object.fromEntries(
    state.submissions[0].files.map(file => [file.key, parseToml(file.content)])
  )
  expect(Object.keys(configs).sort()).toEqual(['cover', 'profile'])
  expect(configs.profile.avatar_url).toBe('icons/friends/vue.svg')
  expect(configs.cover.article_covers).toEqual({
    'config-site-and-theme': 'images/covers/alpine.webp',
    'config-content-and-pages': ''
  })
})

test('mobile gallery shortcut preserves a cover draft', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 })
  await openAdmin(page, true)
  await mobileSelect(page, /文章封面/u)
  const select = page.getByLabel('选择文章', { exact: true })
  await select.selectOption('config-content-and-pages')
  const field = page.getByLabel('单篇封面地址')
  await field.fill('images/covers/alpine.webp')
  await expect(page.getByRole('button', { name: '更换封面' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await page.getByRole('button', { name: '去图库上传' }).click()
  await expect(page.getByRole('region', { name: '站点图片' })).toBeVisible()
  await page.goBack()
  await expect(select).toHaveValue('config-content-and-pages')
  await expect(field).toHaveValue('images/covers/alpine.webp')
})

test('cover validation focuses the affected article and describes the issue', async ({ page }) => {
  const state = await openAdmin(page, true)
  state.validation = {
    valid: false,
    diagnostics: [
      { level: 'error', path: 'cover.article_covers.config-content-and-pages', message: '封面地址不可用' }
    ]
  }
  await page.getByRole('button', { name: '修改个人资料' }).click()
  await page.locator('#admin-field-profile-tagline').fill('新介绍')
  await page.getByRole('button', { name: '定位问题' }).click()
  await expect(page.getByLabel('选择文章', { exact: true })).toHaveValue('config-content-and-pages')
  const field = page.getByLabel('单篇封面地址')
  await expect(field).toBeFocused()
  await expect(field).toHaveAccessibleDescription('封面地址不可用')
})
