import { readFileSync } from 'node:fs'
import { expect } from '@playwright/test'
import { CONFIG_FILE_DEFINITIONS } from '../../src/framework/config/configManifest.js'
import { sitePath } from './helpers.js'

const nameField = '#admin-field-links-friend_links-0-name'
const links = CONFIG_FILE_DEFINITIONS.find(file => file.key === 'links')

const allFiles = CONFIG_FILE_DEFINITIONS.map(file => ({
  ...file,
  content: readFileSync(new URL('../../' + file.path, import.meta.url), 'utf8')
}))

// The repository's editable image pool must not act as a test fixture.
const pixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4////fwAJ+wP9tE6ukQAAAABJRU5ErkJggg==',
  'base64'
)
function withCustomCoverPool() {
  const content =
    'seeded_style = "travel"\n[source_urls]\ntravel = ["https://album.example.org/blog/photo.jpg"]\n'
  return allFiles.map(file => (file.key === 'cover' ? { ...file, content } : file))
}

const sampleImages = [
  { path: 'icons/friends/vue.svg' },
  ...['alpine', 'dawn', 'violet'].map(name => ({
    path: 'images/covers/' + name + '.webp',
    source: 'Filling',
    licenseStatus: 'unknown'
  })),
  ...Array.from({ length: 60 }, (_, i) => ({
    path: 'images/covers/mwm/' + i + '.webp',
    source: 'MWM 图片整合包',
    licenseStatus: 'unverified',
    thumbnail: 'gallery-thumbnails/fixture.webp'
  }))
]

async function mockImages(page) {
  await page.route('**/admin-images.json', route => route.fulfill({ json: sampleImages }))
  await page.route(
    /\/(?:gallery-thumbnails\/fixture|images\/covers\/(?:mwm\/\d+|alpine|dawn|violet))\.webp$/u,
    route => route.fulfill({ contentType: 'image/png', body: pixel })
  )
}

async function openAdmin(page, dashboard = false, initialName = 'Vue') {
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
  await page.route(
    /\/(?:auth\/(?:session|logout)|api\/(?:config(?:\/validate)?|images(?:\/(?:preview|apply))?|image-hosts(?:\/(?:upload|records))?|deployments))$/u,
    async route => {
      const request = route.request()
      const headers = {
        'Access-Control-Allow-Origin': new URL(page.url()).origin,
        'Access-Control-Allow-Credentials': 'true',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
      }
      const respond = (json, status = 200) => route.fulfill({ json, status, headers })
      if (request.method() === 'OPTIONS') return respond({})
      if (/\/api\/image/u.test(request.url())) {
        if (state.media) return state.media(request, respond)
        return respond({ message: '旧版管理服务' }, 404)
      }
      if (request.url().endsWith('/session')) return respond({ authenticated: true, user: { login: 'test' } })
      if (request.url().endsWith('/logout')) return respond({}, state.logoutStatus || 200)
      if (request.url().endsWith('/deployments'))
        return respond({ runs: state.runs || [] }, state.deploymentStatus || 200)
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
        files: dashboard ? state.files || allFiles : [{ ...links, content: state.content }]
      })
    }
  )
  await page.goto(sitePath('/admin/config'))
  await expect(page.locator('.admin-metrics')).toBeVisible()
  if (!dashboard) {
    await page.locator('.admin-navigation').getByRole('button', { name: '友情链接' }).click()
    await expect(page.locator(nameField)).toHaveValue(initialName)
  }
  await expect(page.locator('#app')).not.toHaveAttribute('data-vue-prerendered', 'true')
  expect(errors).toEqual([])
  return state
}

async function mobileSelect(page, name) {
  await page.getByRole('button', { name: /切换页面/u }).click()
  const sheet = page.getByRole('dialog', { name: '切换页面' })
  await sheet.getByRole('button', { name }).first().click()
  await expect(sheet).toBeHidden()
}

async function submit(page) {
  await page.getByRole('button', { name: /检查并发布/u }).click()
  await page.getByRole('button', { name: '确认发布', exact: true }).click()
}

export {
  nameField,
  allFiles,
  pixel,
  sampleImages,
  withCustomCoverPool,
  mockImages,
  openAdmin,
  mobileSelect,
  submit
}
