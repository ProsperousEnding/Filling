import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { distDir, landingPath, prefix } from './site-output.mjs'

export async function initialRequests() {
  const server = await preview({
    configFile: false,
    base: prefix,
    build: { outDir: distDir },
    preview: { host: '127.0.0.1', port: 0 }
  })
  let browser
  try {
    browser = await chromium.launch()
    const page = await browser.newPage()
    const origin = `http://127.0.0.1:${server.httpServer.address().port}`
    const scripts = new Set()
    const styles = new Set()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => {
      if (/hydration|mismatch/iu.test(message.text())) errors.push(message.text())
    })
    await page.route('**/*', route => {
      const request = route.request()
      const url = new URL(request.url())
      // Never send analytics events or query third-party image hosts from CI.
      if (url.origin !== origin) return route.abort()
      if (request.resourceType() === 'script' || /\.(?:m?js|json)$/iu.test(url.pathname)) {
        scripts.add(url.pathname)
      }
      if (request.resourceType() === 'stylesheet') styles.add(url.pathname)
      return route.continue()
    })
    await page.goto(origin + prefix + landingPath.slice(1))
    await page.waitForSelector('#app:not([data-vue-prerendered]) .theme-content-column')
    await page.waitForLoadState('networkidle')
    // Exercise idle callbacks and delayed warmups without any user interaction.
    await page.evaluate(() => new Promise(resolve => requestIdleCallback(() => resolve())))
    await page.waitForTimeout(1200)
    assert.deepEqual(errors, [], 'Landing page failed to hydrate cleanly')
    for (const url of scripts) {
      assert.doesNotMatch(
        url,
        /\/(?:contentIndex|searchIndex|coverPools)\.generated-|\/(?:articleFiles|contentService|cover-assignments)-/u,
        'Full content loaded before interaction: ' + url
      )
    }
    return { scripts, styles }
  } finally {
    await browser?.close()
    await server.close()
  }
}
