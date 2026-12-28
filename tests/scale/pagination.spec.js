import { expect, test } from '@playwright/test'
import { installCoverFixture, sitePath } from './helpers.js'

test('100 posts hydrate from one page and load the remaining covers once on demand', async ({ page }) => {
  const issues = []
  const loads = []
  page.on('console', message => {
    if (/hydrat|mismatch/iu.test(message.text())) issues.push(message.text())
  })
  page.on('pageerror', error => issues.push(error.message))
  page.on('request', request => {
    if (
      /\/(?:cover-assignments-|contentIndex\.generated-|searchIndex\.generated-|articleFiles-)/u.test(
        request.url()
      )
    ) {
      loads.push(request.url())
    }
  })
  await installCoverFixture(page, '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="320"/>')
  await page.goto(sitePath())
  await expect(page.locator('#app:not([data-vue-prerendered])')).toBeVisible()
  const cards = page.locator('.article-feed-card')
  const rows = () => cards.evaluateAll(list => list.map(card => [card.href, card.querySelector('img')?.src]))
  await expect(cards).toHaveCount(8)
  const first = await rows()
  expect(loads).toEqual([])
  await page.getByRole('button', { name: '下一页' }).click()
  await expect(page.locator('.pagination-summary')).toContainText('第 2 /')
  const second = await rows()
  expect(second).toHaveLength(8)
  expect(second[0][0]).not.toBe(first[0][0])
  for (const [, url] of second) expect(url).toMatch(/^https:\/\/images\.example\.org\//u)
  await page.getByRole('button', { name: '上一页' }).click()
  await expect(page.locator('.pagination-summary')).toContainText('第 1 /')
  expect(await rows()).toEqual(first)
  await page.goBack()
  await expect(page.locator('.pagination-summary')).toContainText('第 2 /')
  expect(await rows()).toEqual(second)
  expect(loads.filter(url => url.includes('cover-assignments-'))).toHaveLength(1)
  expect(loads.filter(url => url.includes('contentIndex.generated-'))).toHaveLength(1)
  expect(loads).toHaveLength(2)
  await page.reload()
  await expect(page.locator('.pagination-summary')).toContainText('第 2 /')
  expect(await rows()).toEqual(second)
  expect(issues).toEqual([])
})
