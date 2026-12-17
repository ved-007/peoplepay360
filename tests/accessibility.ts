import { chromium } from 'playwright'
import { AxeBuilder } from '@axe-core/playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync } from 'node:fs'
mkdirSync('tmp', { recursive: true })
const child = spawn(process.execPath, ['server/main.ts'], {
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'inherit'],
  env: { ...process.env, PORT: '3684', DATA_DIR: mkdtempSync('tmp/a11y-'), SMTP_HOST: '' },
})
await once(child.stdout, 'data')
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
const ctx = await browser.newContext({
  viewport: { width: 375, height: 812 },
  reducedMotion: 'reduce',
})
const page = await ctx.newPage()
page.setDefaultTimeout(5000)
const dialog = page.getByRole('dialog')
const press = (key: string) => page.keyboard.press(key)
const url = 'http://127.0.0.1:3684/'
async function scan(name: string) {
  await page.screenshot({ path: 'tmp/' + name + '.png' })
  const violations = (
    await new AxeBuilder({ page })
      .include('dialog, [role="dialog"]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze()
  ).violations
  console.log(
    name,
    violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]),
  )
  assert.equal(violations.length, 0)
  assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth))
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375)
}
try {
  await page.goto(url)
  await page.getByLabel('Work email').focus()
  await press('Enter')
  await page.locator('header').waitFor()
  const nav = page.getByRole('button', { name: 'Navigation', exact: true })
  await nav.focus()
  await press('Enter')
  const drawer = page.getByRole('dialog', { name: 'Workspace navigation' })
  await drawer.waitFor()
  await scan('workspace-navigation')
  await press('Escape')
  await drawer.waitFor({ state: 'hidden' })
  assert.ok(await nav.evaluate((el) => document.activeElement === el))
  await press('Enter')
  await drawer.getByRole('button', { name: 'Payroll', exact: true }).click()
  await drawer.getByRole('link', { name: 'Pay runs', exact: true }).click()
  await drawer.waitFor({ state: 'hidden' })
  await page.getByRole('heading', { name: 'Pay runs', exact: true }).waitFor()
  await nav.click()
  await drawer.getByRole('link', { name: 'Dashboard', exact: true }).click()
  await drawer.waitFor({ state: 'hidden' })
  const period = page.getByRole('button', { name: /Reporting period/ })
  const original = await period.innerText()
  const salary = await page.locator('.salary b').innerText()
  await period.click()
  await scan('reporting-month')
  await dialog.getByRole('button', { name: 'Previous year' }).click()
  await press('Escape')
  assert.equal(await period.innerText(), original)
  assert.ok(await period.evaluate((el) => document.activeElement === el))
  await press('Enter')
  await dialog.getByLabel('Year', { exact: true }).selectOption('2001')
  await dialog.getByRole('button', { name: 'June 2001' }).click()
  assert.equal(await period.innerText(), 'June 2001')
  assert.equal(await page.locator('.salary b').innerText(), '₹0')
  await page.setViewportSize({ width: 1440, height: 900 })
  await period.click()
  await page.screenshot({ path: 'tmp/desktop-month.png' })
  await press('ArrowRight')
  await press('Enter')
  assert.equal(await period.innerText(), 'July 2001')
  await period.click()
  await page.locator('h1').click()
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(await period.innerText(), 'July 2001')
  await period.click()
  await dialog.getByRole('button', { name: 'This month' }).click()
  assert.equal(await period.innerText(), original)
  assert.equal(await page.locator('.salary b').innerText(), salary)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.addStyleTag({
    content:
      'html{font-size:21px} input,select,button,label,option{font-size:20px!important}',
  })
  await page.goto(url + '#schedules/new')
  const start = dialog.getByLabel('Monday start')
  await start.waitFor()
  assert.ok((await dialog.ariaSnapshot()).includes('Monday break in minutes'))
  await scan('schedule-editor')
  await press('Tab')
  assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'INPUT')
  await press('Tab')
  assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'SELECT')
  await press('Alt+ArrowDown')
  await page.screenshot({ path: 'tmp/picker.png' })
  await press('ArrowDown')
  await press('Enter')
  await press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await page.goto(url + '#runs/new')
  await dialog.waitFor()
  await scan('wizard')
  assert.equal(await dialog.getByRole('combobox').count(), 3)
  for (let i = 0; i < 30; i++) {
    if (await page.evaluate(() => document.activeElement?.textContent?.trim() === 'Continue'))
      break
    await press('Tab')
  }
  await press('Enter')
  await dialog.getByRole('searchbox').waitFor()
  await scan('selection')
  await press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  console.log('Keyboard, mobile, large text and accessibility tree checks passed')
} finally {
  await browser.close()
  child.kill()
}
