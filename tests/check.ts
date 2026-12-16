import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
mkdirSync('tmp/screens', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 940 } })
page.on('pageerror', (e) => console.error(e))
page.on('console', (m) => {
  if (m.type() === 'error') console.error(m.text())
})
await page.goto('http://127.0.0.1:' + (process.env.PORT || '3600'))
await page.getByText('Welcome back').waitFor({ timeout: 5000 })
await page.evaluate(() => document.fonts.ready)
async function shot(name: string) {
  await page.screenshot({ path: 'tmp/screens/' + name + '.png' })
}
await shot('signin')
await page.getByRole('button', { name: 'Sign in' }).click()
await page.getByText('Payroll dashboard').waitFor({ timeout: 6000 })
await page.waitForTimeout(1000)
await shot('dashboard')
for (const [width, height] of [
  [375, 812],
  [844, 390],
  [768, 1024],
  [1180, 780],
  [1366, 768],
]) {
  await page.setViewportSize({ width, height })
  await shot('dashboard' + width)
  console.log(width, await page.evaluate(() => document.documentElement.scrollWidth))
}
await browser.close()
