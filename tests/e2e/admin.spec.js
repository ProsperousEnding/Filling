import { expect, test } from '@playwright/test'
import { CONFIG_FILE_DEFINITIONS } from '../../src/framework/config/configManifest.js'
import { sitePath } from './helpers.js'

const nameField = '#admin-field-links-friend_links-0-name'
const links = CONFIG_FILE_DEFINITIONS.find((file) => file.key === 'links')

async function openAdmin(page) {
  const state = {
    content: '[[friend_links]]\nname = "Vue"\nurl = "https://vuejs.org"\n',
    version: 1,
    validationStatus: 200,
    submissions: []
  }
  const errors = []
  page.on('console', (message) => {
    if (/hydration/iu.test(message.text())) errors.push(message.text())
  })
  await page.route(/\/(?:auth\/session|api\/(?:config(?:\/validate)?|deployments))$/u, async (route) => {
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
    if (request.url().endsWith('/deployments')) return respond({ runs: [] })
    if (request.url().endsWith('/validate')) return respond({ valid: true }, state.validationStatus)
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
      files: [{ ...links, content: state.content }]
    })
  })
  await page.goto(sitePath('/admin/config'))
  await expect(page.locator(nameField)).toHaveValue('Vue')
  await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')
  expect(errors).toEqual([])
  return state
}

async function submit(page) {
  await page.getByRole('button', { name: '发布配置', exact: true }).click()
  await page.getByRole('button', { name: '确认发布', exact: true }).click()
}

test('admin preserves tag newlines and edits made while publishing', async ({ page }) => {
  const state = await openAdmin(page)
  let release
  state.hold = new Promise((resolve) => {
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
  await expect(page.getByRole('button', { name: '发布配置' })).toBeDisabled()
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
