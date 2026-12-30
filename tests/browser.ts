import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { testDirectory } from './test-directory.ts'
import { once } from 'node:events'
import { monthStart, plus, type View } from '../shared/model.ts'
import { setTimeout as pause } from 'node:timers/promises'
const rehearsal = process.argv.includes('--rehearse')
let started = 0
async function cue(seconds: number, description: string) {
  if (!rehearsal) return
  await pause(Math.max(0, seconds * 1000 - performance.now() + started))
  console.log(((performance.now() - started) / 1000).toFixed(1) + ' s  ' + description)
}
const dir = testDirectory('browser')
const port = rehearsal ? '3680' : '3678',
  url = 'http://127.0.0.1:' + port
const child = spawn(process.execPath, ['server/main.ts'], {
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'inherit'],
  env: { ...process.env, DATA_DIR: dir, PORT: port, SMTP_HOST: '' },
})
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 940 } })
const errors: string[] = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(6500)
const dialog = page.getByRole('dialog')
const btn = (name: string) => page.getByRole('button', { name, exact: true })
const click = async (name: string) => btn(name).click()
const field = (name: string) => dialog.getByLabel(name, { exact: true })
const visit = async (path: string) => {
  await page.goto(url + '/#' + path)
  await page.waitForFunction((path) => location.hash === '#' + path, path)
}
const state = async (): Promise<View> => (await page.request.get(url + '/api/state')).json()
async function settled() {
  await page.waitForFunction(() => !document.querySelector('dialog[open]'))
}
async function login(account: string) {
  await page.getByLabel('Demo account').selectOption(account)
  await click('Sign in')
  await page.locator('header').waitFor()
}
async function logout() {
  await click('Account menu')
  await click('Sign out')
  await page.getByText('Welcome back').waitFor()
}
try {
  if (!child.stdout.readableLength)
    await Promise.race([
      once(child.stdout, 'data'),
      once(child, 'exit').then(() => {
        throw Error('Server failed')
      }),
    ])
  await page.goto(url)
  await login('admin')
  const initial = await state()
  await page.locator('.trend').waitFor()
  started = performance.now()
  const paidTotal = async () =>
    Number((await page.locator('.salary b').innerText()).replace(/[^0-9.]/g, ''))
  const before = await paidTotal()
  await cue(0, 'Dashboard and attendance')
  await cue(12, 'Filter by Engineering')
  await page.getByLabel('Department', { exact: true }).selectOption('d3')
  await page
    .locator('.bars')
    .getByText(/Engineering/)
    .waitFor()
  assert.equal(await page.locator('.bars>div').count(), 1)
  await cue(28, 'Restore all departments')
  await page.getByLabel('Department', { exact: true }).selectOption('')
  await cue(35, 'Employee cards and list')
  await click('Employees')
  await page.getByRole('link', { name: 'Employees', exact: true }).click()
  await click('List view')
  await click('Kanban view')
  await cue(45, 'Create employee')
  await click('New employee')
  await field('Full name').fill('Test Employee')
  await field('Work email').fill('fixture@peoplepay.test')
  await dialog.getByRole('combobox', { name: 'Department', exact: true }).selectOption('d3')
  await field('Job position').fill('Test engineer')
  await field('Bank account · last 4 digits').fill('1234')
  await cue(60, 'Inspect employee links')
  await click('Create employee')
  await dialog.getByText('Test Employee', { exact: true }).waitFor()
  await cue(67, 'Assign monthly contract')
  await dialog.getByRole('link', { name: /Contracts/ }).click()
  await click('New contract')
  await field('Monthly wage (₹)').fill('60000')
  await field('Start date').fill(monthStart(initial.today))
  await cue(82, 'Save contract')
  await click('Create contract')
  await settled()
  await visit('schedules')
  await page.getByRole('button', { name: 'Standard week' }).click()
  await dialog.getByText('40 hours per week').waitFor()
  await cue(99, 'Return to payroll dashboard')
  await click('Close')
  await settled()
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click()
  await cue(100, 'New pay run')
  await page.getByRole('link', { name: 'New pay run' }).click()
  await cue(110, 'Employee eligibility and duplicate protection')
  await click('Continue')
  assert.equal((await state()).runs.length, initial.runs.length)
  await field('Test Employee').check()
  assert.equal(await field('Ananya Shah').isDisabled(), true)
  assert.ok((await dialog.getByRole('link', { name: /Duplicate payslip/ }).count()) > 0)
  await cue(123, 'Create selected batch')
  await click('Create pay run (1)')
  await cue(129, 'Compute pay')
  await click('Compute')
  await btn('Validate').waitFor()
  await dialog.getByRole('button', { name: 'Test Employee' }).click()
  await dialog.getByText('₹57,700').first().waitFor()
  await cue(149, 'Review deductions and validate')
  await dialog.getByRole('link', { name: /pay run/ }).click()
  await click('Validate')
  await click('Confirm validate')
  await cue(157, 'Mark paid')
  await click('Mark paid')
  await click('Confirm mark paid')
  await click('Send payslips')
  await cue(165, 'Local outbox')
  await click('Create emails')
  await dialog.getByText('Saved locally').waitFor()
  const paid = (await state()).runs[0]
  assert.equal(paid.status, 'Paid')
  assert.equal(paid.slips.length, 1)
  assert.equal(paid.slips[0].net, 57700)
  await dialog.getByRole('button', { name: 'Test Employee' }).click()
  const pdf = await page.request.get(
    url + (await dialog.getByRole('link', { name: 'Print payslip' }).getAttribute('href')),
  )
  const bytes = await pdf.body()
  assert.equal(bytes.subarray(0, 4).toString(), '%PDF')
  writeFileSync('tmp/test-payslip.pdf', bytes)
  const mail = await page.request.get(url + '/api/email?id=' + paid.slips[0].id)
  assert.match(await mail.text(), /application\/pdf/)
  await cue(181, 'Confirm the net increase')
  await click('Close')
  await settled()
  await visit('dashboard')
  await page.locator('.trend').waitFor()
  assert.equal(Math.round(((await paidTotal()) - before) * 100), 5770000)
  console.log('Verified dashboard increase of INR 57,700')
  console.log(
    'Passed employee, contract, selection, computation, validation, paid, PDF and local delivery',
  )
  await cue(190, 'Create eight-day allocation')
  await click('Time off')
  await page.getByRole('link', { name: 'Allocations', exact: true }).click()
  await click('New allocation')
  const employee = (await state()).employees.find((e) => e.name === 'Test Employee')!
  await dialog.getByRole('combobox', { name: 'Employee', exact: true }).selectOption(employee.id)
  await field('Days').fill('8')
  await cue(203, 'Save allocation')
  await click('Create allocation')
  await settled()
  await page.getByRole('button', { name: 'Test Employee' }).click()
  await cue(213, 'Approve allocation')
  await click('Approve')
  await settled()
  await cue(221, 'Request leave')
  await click('Time off')
  await page.getByRole('link', { name: 'Requests', exact: true }).click()
  await click('New request')
  await dialog.getByRole('combobox', { name: 'Employee', exact: true }).selectOption(employee.id)
  let day = plus(initial.today, 1)
  while ([0, 6].includes(new Date(day).getUTCDay())) day = plus(day, 1)
  await field('Start date').fill(day)
  await field('End date').fill(day)
  await dialog.getByText(/8 days available/).waitFor()
  await cue(236, 'Save a one-day leave request')
  await click('Create request')
  await settled()
  await page.getByRole('button', { name: 'Test Employee' }).click()
  await cue(245, 'Approve one day')
  await click('Approve')
  await settled()
  const latest = await state()
  assert.equal(latest.requests[0].allocation, latest.allocations[0].id)
  await page.getByRole('button', { name: 'Test Employee' }).click()
  await dialog.getByRole('link', { name: /View allocation/ }).click()
  await dialog.getByText('7', { exact: true }).waitFor()
  await cue(258, 'Remaining balance is seven days')
  await click('Close')
  await settled()
  await visit('allocations?' + employee.id)
  await page.getByRole('cell', { name: '7', exact: true }).waitFor()
  console.log('Passed allocation, approval, leave request and automatic balance deduction')
  await click('Account menu')
  await page.getByRole('link', { name: 'Activity log' }).click()
  await page.getByText('approve requests', { exact: true }).first().waitFor()
  await cue(275, 'Switch to employee access')
  await visit('dashboard')
  await logout()
  await page.setViewportSize({ width: 375, height: 812 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.screenshot({ path: 'tmp/screens-mobile-login.png' })
  await login('employee')
  assert.equal((await state()).employees.length, 1)
  assert.equal((await state()).runs.length, 0)
  assert.equal((await page.request.get(url + '/api/pdf?id=' + paid.slips[0].id)).ok(), false)
  await click('Time clock')
  await cue(285, 'Personal attendance')
  await dialog.getByRole('button', { name: 'Check in', exact: true }).click()
  await settled()
  await page.locator('.clock.clocked').waitFor()
  await click('Time clock')
  const timer = dialog.getByRole('timer')
  const tick = await timer.innerText()
  await page.waitForFunction(
    (old) => document.querySelector('[role=timer]')?.textContent !== old,
    tick,
  )
  await click('Close')
  await settled()
  assert.ok(
    (await state()).attendance.some((a) => a.employee === 'e4' && a.date === initial.today && a.in),
  )
  await click('Navigation')
  await dialog.getByRole('link', { name: 'Attendance', exact: true }).click()
  await page.getByRole('heading', { name: 'Attendance' }).waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375)
  await cue(299, 'End of timed scenarios')
  if (rehearsal) assert.ok(performance.now() - started < 300000)
  await logout()
  await login('hr')
  assert.equal((await state()).runs.length, 0)
  await logout()
  await login('payroll')
  await visit('rules')
  await page.getByRole('button', { name: 'Basic salary' }).first().click()
  assert.equal(await dialog.getByRole('button', { name: 'Edit' }).count(), 0)
  await click('Close')
  await settled()
  await logout()
  await login('manager')
  await visit('rules')
  await page.getByRole('button', { name: 'Basic salary' }).first().click()
  await click('Edit')
  await field('Percentage').fill('55')
  await click('Save changes')
  await settled()
  assert.equal((await state()).rules.find((x) => x.id === 'regularBASIC')?.value, '55')
  assert.deepEqual(errors, [])
  console.log('Passed all five role sessions, attendance, mobile navigation and rule editing')
} catch (e) {
  console.error(
    page.url(),
    errors,
    await page
      .locator('body')
      .innerText()
      .then((t) => t.slice(-550))
      .catch(() => ''),
  )
  await page.screenshot({ path: 'tmp/browser-failure.png' }).catch(() => {})
  throw e
} finally {
  await browser.close()
  child.kill()
}
