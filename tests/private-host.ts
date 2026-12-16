import { chromium } from 'playwright'
import { createServer } from 'node:https'
import { request } from 'node:http'
import { once } from 'node:events'
import { generate } from 'selfsigned'
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import assert from 'node:assert/strict'

const cert = await generate([{ name: 'commonName', value: 'localhost' }])
const origin = 'https://127.0.0.1:3691'
const proxy = createServer({ cert: cert.cert, key: cert.private }, (req, res) => {
  const upstream = request(
    { hostname: '127.0.0.1', port: 3690, path: req.url, method: req.method, headers: req.headers },
    (response) => {
      res.writeHead(response.statusCode!, response.headers)
      response.pipe(res)
    },
  )
  upstream.on('error', () => {
    res.writeHead(502)
    res.end()
  })
  req.pipe(upstream)
})
mkdirSync('tmp', { recursive: true })
const email = 'owner@example.test'
const secret = () => randomBytes(24).toString('hex')
const password = secret(),
  next = secret()
const child = spawn(process.execPath, ['server/main.ts'], {
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'inherit'],
  env: {
    ...process.env,
    NODE_ENV: 'production',
    PORT: '3690',
    DATA_DIR: mkdtempSync('tmp/private-'),
    ADMIN_EMAIL: email,
    ADMIN_PASSWORD: password,
    PUBLIC_ORIGIN: origin,
    SMTP_HOST: '',
  },
})
const browserPromise = chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  await Promise.race([
    once(child.stdout, 'data'),
    once(child, 'exit').then(() => {
      throw Error('Startup failed')
    }),
  ])
  proxy.listen(3691, '127.0.0.1')
  await once(proxy, 'listening')
  const browser = await browserPromise
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true })
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && m.text().includes('Content Security Policy')) errors.push(m.text())
  })
  await page.goto(origin)
  const user = page.getByLabel('Work email')
  await user.waitFor()
  assert.equal(await user.inputValue(), '')
  assert.equal(await page.getByLabel('Demo account').count(), 0)
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  async function login(pass: string) {
    await user.fill(email)
    await page.getByLabel('Password', { exact: true }).fill(pass)
    await click('Sign in')
    await page.getByText('Payroll dashboard').waitFor()
  }
  await login(password)
  const cookie = (await ctx.cookies()).find((c) => c.name === 'pp360')!
  assert.ok(cookie.secure && cookie.httpOnly && cookie.sameSite === 'Strict')
  await click('Account menu')
  await click('Change password')
  await page.getByLabel('Current password').fill(password)
  await page.getByLabel('New password (16+ characters)').fill(next)
  await page.getByLabel('Confirm new password').fill(next)
  await click('Change password and sign out')
  await user.waitFor()
  await login(next)
  await click('Account menu')
  await click('Sign out')
  await user.waitFor()
  assert.equal(
    (await ctx.cookies()).some((c) => c.name === 'pp360'),
    false,
  )
  assert.deepEqual(errors, [])
  console.log('Private HTTPS demo passed sign-in, secure cookie, password rotation and logout')
} finally {
  child.kill()
  proxy.close()
  await (await browserPromise).close()
}
