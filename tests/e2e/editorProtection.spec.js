import { expect, test } from '@playwright/test'
import { mockImages, openAdmin, pixel, withCustomCoverPool } from './adminFixture.js'
import { sitePath } from './helpers.js'

test.beforeEach(({ page }) => mockImages(page))

test('Back dismisses the nested picker, confirmation and cover editor in order', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await openAdmin(page, true)
  await page.goto(sitePath('/admin/config') + '?section=cover')
  const original = page.url()
  await page.getByRole('button', { name: '新建封面库' }).click()
  const editor = page.locator('.media-modal[open]')
  const field = editor.getByLabel('配置标识')
  await field.fill('!invalid')
  const add = editor.getByRole('button', { name: '从图库添加' })
  await add.click()
  await expect(page.getByRole('dialog', { name: '选择图片' })).toBeVisible()
  await page.goBack()
  await expect(add).toBeFocused()
  await expect(page).toHaveURL(original)
  await page.goBack()
  const confirm = page.locator('.admin-confirm[open]')
  await expect(confirm).toContainText('放弃封面库的修改')
  await page.goBack()
  await expect(confirm).toHaveCount(0)
  await expect(field).toHaveValue('!invalid')
  await expect(field).toBeFocused()
  await editor.getByRole('button', { name: '关闭', exact: true }).click()
  await confirm.getByRole('button', { name: '取消' }).click()
  await expect(field).toBeFocused()
  await page.keyboard.press('Escape')
  await confirm.getByRole('button', { name: '放弃修改' }).click()
  await expect(editor).toHaveCount(0)
  await expect(page).toHaveURL(original)
  await page.getByRole('button', { name: '新建封面库' }).click()
  await editor.getByRole('button', { name: '取消' }).click()
  await expect(editor).toHaveCount(0)
  await expect(confirm).toHaveCount(0)
})

for (const host of [false, true]) {
  test(`protects raw ${host ? 'upload profile' : 'external image'} fields across cancellation and saves`, async ({
    page
  }) => {
    const state = await openAdmin(page, true)
    let release
    const hold = new Promise(resolve => {
      release = resolve
    })
    state.media = async (request, respond) => {
      if (request.method() === 'GET') return respond({ hosts: [], images: [], attempts: [], defaultId: '' })
      await hold
      return respond({ message: '请检查输入' }, 422)
    }
    const section = host ? 'imageHosts' : 'gallery&library=external'
    await page.goto(sitePath('/admin/config') + '?section=' + section)
    const trigger = page.getByRole('button', { name: host ? '添加图床' : '添加链接' })
    await trigger.click()
    const editor = page.locator('.media-modal[open]')
    const field = host ? editor.getByLabel('附加表单参数') : editor.getByLabel('图片地址')
    const invalid = host ? '{' : 'https://'
    await field.fill(invalid)
    expect(
      await page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })))
    ).toBe(true)
    await editor.getByRole('button', { name: '取消' }).click()
    const confirm = page.locator('.admin-confirm[open]')
    await expect(confirm).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(field).toHaveValue(invalid)
    await expect(field).toBeFocused()
    await field.fill(host ? '{}' : 'https://images.example.org/test.jpg')
    await editor.getByRole('button', { name: host ? '保存为待测试' : '预览操作' }).click()
    await expect(editor).toHaveAttribute('data-busy', 'true')
    await page.keyboard.press('Escape')
    await page.goBack()
    await expect(editor).toBeVisible()
    await expect(confirm).toHaveCount(0)
    release()
    await expect(editor.getByRole('alert')).toBeVisible()
    await page.goBack()
    await confirm.getByRole('button', { name: '放弃修改' }).click()
    await expect(editor).toHaveCount(0)
    await expect(trigger).toBeVisible()
  })
}

test('repository upload and external collection find a legacy cover library', async ({ page }) => {
  const state = await openAdmin(page, true)
  state.files = withCustomCoverPool().map(file =>
    file.key === 'cover'
      ? { ...file, content: file.content.replace('[source_urls]', '[source_urls]\n[style_urls]') }
      : file
  )
  state.media = (request, respond) =>
    request.url().endsWith('/image-hosts')
      ? respond({ hosts: [], images: [], attempts: [], defaultId: '' })
      : respond({ images: [], version: 'v1' })
  await page.goto(sitePath('/admin/config') + '?section=gallery')
  await page.getByRole('button', { name: '上传图片' }).click()
  const editor = page.getByRole('dialog')
  await expect(editor.getByLabel('同时加入封面库').locator('option[value=travel]')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '外部图床' }).click()
  await page.getByRole('button', { name: '收录封面链接' }).click()
  await expect(editor).toContainText('封面来源 · travel')
})

const sampleFile = name => ({ name, mimeType: 'image/png', buffer: pixel })
const blocksReload = page =>
  page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })))

test('a batch protects raw metadata, library and files through every dismissal and logout', async ({
  page
}) => {
  const state = await openAdmin(page, true)
  state.media = (request, respond) => respond({ images: [], version: 'v1' })
  await page.goto(sitePath('/admin/config') + '?section=gallery')
  const url = page.url()
  const open = page.getByRole('button', { name: '上传图片', exact: true })
  const editor = page.locator('.media-modal[open]')
  const confirm = page.locator('.admin-confirm[open]')
  await open.click()
  await editor.getByRole('button', { name: '取消' }).click()
  await expect(editor).toHaveCount(0)
  await open.click()
  const field = editor.getByLabel('图片来源')
  await field.fill('  ')
  await page.keyboard.press('Escape')
  await expect(confirm).toContainText('放弃上传图片的修改')
  await confirm.getByRole('button', { name: '取消' }).click()
  await expect(field).toBeFocused()
  await expect(field).toHaveValue('  ')
  await field.fill('个人上传')
  expect(await blocksReload(page)).toBe(false)
  const library = editor.getByLabel('同时加入封面库')
  await library.selectOption('github')
  expect(await blocksReload(page)).toBe(true)
  await library.selectOption('')
  await editor.getByLabel('选择上传文件').setInputFiles(sampleFile('keep.png'))
  expect(await blocksReload(page)).toBe(true)
  await editor.getByRole('button', { name: '关闭', exact: true }).click()
  await confirm.getByRole('button', { name: '取消' }).click()
  await field.fill('保留输入')
  await page.goBack()
  await expect(confirm).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(field).toBeFocused()
  await expect(page).toHaveURL(url)
  // Modal dialogs make the top bar inert. Exercise the logout handler directly.
  await page.locator('.admin-topbar [aria-label="退出登录"]').dispatchEvent('click')
  await expect(confirm).toContainText('放弃弹窗中的修改并离开')
  await confirm.getByRole('button', { name: '取消' }).click()
  await editor.evaluate(dialog => dialog.close())
  await expect(confirm).toBeVisible()
  await confirm.getByRole('button', { name: '取消' }).click()
  await expect(field).toHaveValue('保留输入')
  await expect(editor).toContainText('keep.png')
  await editor.getByRole('button', { name: '取消' }).click()
  await confirm.getByRole('button', { name: '放弃修改' }).click()
  await expect(editor).toHaveCount(0)
  expect(await blocksReload(page)).toBe(false)
})

test('in-flight batches stay open and a failed item survives until retry succeeds', async ({ page }) => {
  const state = await openAdmin(page, true)
  const hosts = [{ id: 'travel', name: '旅行', enabled: true }]
  let release
  const hold = new Promise(resolve => {
    release = resolve
  })
  const sent = []
  state.media = async (request, respond) => {
    if (request.url().endsWith('/image-hosts'))
      return respond({ hosts, images: [], attempts: [], defaultId: 'travel' })
    if (!request.url().endsWith('/upload')) return respond({}, 404)
    sent.push(
      request
        .postDataBuffer()
        .toString()
        .match(/filename="([^"]+)"/u)[1]
    )
    await hold
    if (sent.length === 2) return respond({ message: '上传失败', error: 'upload-failed' }, 422)
    return respond({ record: { path: 'https://images.example.org/' + sent.at(-1) } })
  }
  await page.goto(sitePath('/admin/config') + '?section=gallery&library=external')
  await page.getByRole('button', { name: '上传图片' }).click()
  const editor = page.locator('.media-modal[open]')
  const confirm = page.locator('.admin-confirm[open]')
  await editor.getByLabel('选择上传文件').setInputFiles([sampleFile('one.png'), sampleFile('two.png')])
  await editor.getByLabel('图片来源').fill('保留来源')
  await editor.getByRole('button', { name: '预览操作' }).click()
  await editor.getByRole('button', { name: '确认上传' }).click()
  await expect(editor).toHaveAttribute('data-busy', 'true')
  await expect(editor.getByRole('button', { name: '关闭' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await page.goBack()
  await expect(editor).toBeVisible()
  await expect(confirm).toHaveCount(0)
  expect(await blocksReload(page)).toBe(true)
  release()
  await expect(editor.getByRole('alert')).toContainText('成功 1 张')
  await editor.getByRole('button', { name: '完成' }).click()
  await confirm.getByRole('button', { name: '取消' }).click()
  await editor.getByRole('button', { name: '仅重试失败项' }).click()
  await expect(editor).not.toContainText('one.png')
  await expect(editor).toContainText('two.png')
  await expect(editor.getByLabel('图片来源')).toHaveValue('保留来源')
  await editor.getByRole('button', { name: '预览操作' }).click()
  await editor.getByRole('button', { name: '确认上传' }).click()
  await expect(editor).toHaveCount(0)
  expect(sent).toEqual(['one.png', 'two.png', 'two.png'])
  expect(await blocksReload(page)).toBe(false)
})

test('a backup selected before the dialog opens still counts as a draft', async ({ page }) => {
  const state = await openAdmin(page, true)
  state.media = (request, respond) =>
    request.url().endsWith('/records')
      ? respond({ hosts: ['旅行'], paths: [], token: 'preview' })
      : respond({ hosts: [], images: [], attempts: [], defaultId: '' })
  await page.goto(sitePath('/admin/config') + '?section=imageHosts')
  await page.getByText('迁移和备份').click()
  await page.locator('input[accept=".json"]').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":1,"hosts":[],"images":[]}')
  })
  const editor = page.locator('.media-modal[open]')
  await expect(editor).toContainText('新增图床模板')
  await page.keyboard.press('Escape')
  const confirm = page.locator('.admin-confirm[open]')
  await expect(confirm).toContainText('放弃导入图床备份的修改')
  await confirm.getByRole('button', { name: '放弃修改' }).click()
  await expect(editor).toHaveCount(0)
})
