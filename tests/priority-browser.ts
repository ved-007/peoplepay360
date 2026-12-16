import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync } from 'node:fs'
import { once } from 'node:events'
import { calendar, monthStart, monthEnd, plus, type View } from '../shared/model.ts'

mkdirSync('tmp', { recursive: true })
const dir = mkdtempSync('tmp/priority-')
const base = 'http://127.0.0.1:3681'
const child = spawn(process.execPath, ['server/main.ts'], {
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'inherit'],
  env: { ...process.env, PORT: '3681', DATA_DIR: dir, SMTP_HOST: '' },
})
const ready = Promise.race([
  once(child.stdout, 'data'),
  once(child, 'exit').then(() => {
    throw Error('Server exited')
  }),
])
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 940 } })
const errors: string[] = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(6000)
const dialog = page.getByRole('dialog')
const button = (name: string) => page.getByRole('button', { name, exact: true })
const click = async (name: string) => button(name).click()
const waitClosed = () => dialog.waitFor({ state: 'hidden' })
const visit = async (route: string) => {
  await page.goto(base + '/#' + route)
}
const state = async (): Promise<View> => (await page.request.get(base + '/api/state')).json()
const mutate = async (c: object) => {
  const version = (await state()).version
  const response = await page.request.post(base + '/api/action', { data: { ...c, version } })
  assert.ok(response.ok(), await response.text())
  return (await response.json()).id as string
}
const login = async (role: string) => {
  await page.getByLabel('Demo account').selectOption(role)
  await click('Sign in')
  await page.locator('header').waitFor()
}
const total = async () =>
  Number((await page.locator('.salary b').innerText()).replace(/[^0-9.]/g, ''))
try {
  await ready
  await page.goto(base)
  await login('admin')
  const initial = await state()
  const today = initial.today
  const month = monthStart(today)
  const ops = initial.departments.find((d) => d.name === 'Operations')!
  const original = initial.runs
    .filter((r) => r.start === month && r.status === 'Paid')
    .flatMap((r) => r.slips)
  const expected = original
    .filter((p) => p.departmentId === ops.id)
    .reduce((n, p) => n + Math.round(p.net * 100), 0)
  await visit('departments')
  await click('Operations')
  await click('Edit')
  await dialog.getByLabel('Department name').fill('Field operations')
  await click('Save changes')
  await waitClosed()
  await visit('reports')
  await page.getByLabel('Department', { exact: true }).selectOption(ops.id)
  await page
    .locator('.bars')
    .getByText(/Field operations/)
    .waitFor()
  assert.equal(Math.round((await total()) * 100), expected)
  const download = page.waitForEvent('download')
  await click('Export CSV')
  const csv = readFileSync(await (await download).path(), 'utf8')
  assert.ok(csv.includes('Field operations'))
  assert.equal(
    Math.round(Number(csv.trim().split(',').at(-1)!.replaceAll('"', '')) * 100),
    expected,
  )
  console.log('Department rename reconciles in chart, filtered KPI and downloaded CSV')
  await visit('runs/new')
  await click('Continue')
  await dialog
    .getByRole('link', { name: /Duplicate payslip/ })
    .first()
    .click()
  await dialog.getByText('Paid', { exact: true }).waitFor()
  assert.equal(await button('Edit pay run').count(), 0)
  await click('Close')
  await waitClosed()
  await click('New pay run')
  await click('Continue')
  const [first, second] = initial.employees.slice(27, 29)
  await dialog.getByLabel(first.name).check()
  await click('Create pay run (1)')
  await click('Compute')
  await button('Validate').waitFor()
  const prior = (await state()).runs[0]
  await click('Edit pay run')
  const until = plus(month, 13)
  await dialog.getByLabel('Period end').fill(until)
  await click('Continue')
  assert.ok(await dialog.getByLabel(first.name).isChecked())
  await dialog.getByLabel(second.name).check()
  await click('Save draft (2)')
  await button('Compute').waitFor()
  assert.equal(await button('Validate').count(), 0)
  const edited = (await state()).runs[0]
  assert.equal(edited.id, prior.id)
  assert.equal(edited.end, until)
  assert.equal(edited.slips.length, 2)
  assert.equal(edited.slips[0].net, 0)
  await click('Compute')
  await button('Validate').waitFor()
  await click('Edit pay run')
  await dialog.getByLabel('Salary structure').selectOption('consultant')
  await click('Continue')
  await click('Deselect ineligible')
  await dialog.getByLabel(initial.employees[29].name).check()
  await click('Save draft (1)')
  await click('Compute')
  await button('Validate').waitFor()
  assert.equal((await state()).runs[0].structure, 'consultant')
  await click('Close')
  await waitClosed()
  console.log(
    'Duplicate link, paid lock, employee additions, period and structure edits, recomputation passed',
  )
  // Pay the two disjoint halves for one employee, then verify the displayed denominator.
  const splitEmployee = first.id
  for (const [start, end] of [
    [month, until],
    [plus(until, 1), monthEnd(month)],
  ]) {
    const id = await mutate({
      action: 'createRun',
      data: {
        start,
        end,
        department: '',
        kind: '',
        structure: 'regular',
        employees: [splitEmployee],
      },
    })
    for (const action of ['compute', 'validate', 'pay']) await mutate({ action, id })
  }
  const allPaid = (await state()).runs
    .filter((r) => r.status === 'Paid' && r.start.slice(0, 7) === month.slice(0, 7))
    .flatMap((r) => r.slips)
  const employees = new Set(allPaid.map((p) => p.employee)).size
  assert.equal(employees, allPaid.length - 1)
  const average = Math.round(
    allPaid.reduce((sum, p) => sum + Math.round(p.net * 100), 0) / employees,
  )
  await visit('dashboard')
  await page.reload()
  const tile = page.locator('.metric').filter({ hasText: 'Average salary' })
  assert.equal(
    Math.round(Number((await tile.locator('b').innerText()).replace(/[^0-9.]/g, '')) * 100),
    average,
  )
  console.log('Split pay periods count the employee once in the monthly KPI')
  const start = monthStart(today, 1)
  const weekdays = calendar(start, monthEnd(monthStart(start, 1))).filter(
    (d) => ![0, 6].includes(new Date(d).getUTCDay()),
  )
  const data = { employee: 'e0', type: 'annual', start, end: weekdays[20], quantity: 2 }
  const allotment = await mutate({ action: 'save', key: 'allocations', data })
  await mutate({ action: 'approve', key: 'allocations', id: allotment })
  await page.reload()
  await visit('requests/new?e0')
  await dialog.getByLabel('Start date').fill(start)
  await dialog.getByLabel('End date').fill(weekdays[20])
  await dialog.getByText(/22 days available/).waitFor()
  await click('Create request')
  await waitClosed()
  const request = (await state()).requests[0]
  await visit('requests/' + request.id + '?e0')
  await click('Approve')
  await waitClosed()
  await visit('requests/' + request.id + '?e0')
  await dialog
    .getByRole('link', { name: /View allocation/ })
    .first()
    .waitFor()
  assert.equal(await dialog.getByRole('link', { name: /View allocation/ }).count(), 2)
  await click('Delete')
  await click('Confirm delete')
  await waitClosed()
  await visit('requests/new?e0')
  await dialog.getByLabel('Start date').fill(start)
  await dialog.getByLabel('End date').fill(weekdays[20])
  await dialog.getByText(/22 days available/).waitFor()
  await click('Close')
  await waitClosed()
  console.log('Leave preview, split approval, both allocation links and reversal passed')
  const c = initial.contracts.find((x) => x.employee === 'e4' && !x.end)!
  await mutate({ action: 'save', key: 'contracts', id: c.id, data: { ...c, schedule: 'flex' } })
  const date = calendar(month, monthEnd(month)).find(
    (d) => ![0, 6].includes(new Date(d).getUTCDay()),
  )!
  const existing = initial.attendance.find((x) => x.employee === 'e4' && x.date === date)
  const attendance = await mutate({
    action: 'save',
    key: 'attendance',
    id: existing?.id,
    data: { employee: 'e4', date, in: '09:00', out: '18:00' },
  })
  const lateDate = plus(today, -1)
  const oldRecord = initial.attendance.find((a) => a.employee === 'e0' && a.date === lateDate)
  const overdueId = await mutate({
    action: 'save',
    key: 'attendance',
    id: oldRecord?.id,
    data: { employee: 'e0', date: lateDate, in: '09:00', out: '' },
  })
  await visit('dashboard')
  await page.reload()
  await page.locator('.coverage').waitFor()
  if (lateDate >= month) {
    const alert = page.getByRole('link', { name: /overdue check-out/ })
    assert.equal(await alert.getAttribute('href'), '#attendance/' + overdueId)
    assert.match(await page.locator('.segments').innerText(), /Overdue\s+1/)
  }
  await page.waitForFunction(
    () => !document.querySelector<SVGElement>('.trendline')?.style.clipPath,
  )
  for (const [width, height] of [
    [1440, 940],
    [1024, 760],
    [375, 812],
  ]) {
    await page.setViewportSize({ width, height })
    await page.screenshot({ path: 'tmp/priority-' + width + '.png', fullPage: true })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
  }
  await visit('attendance/' + attendance)
  await dialog.getByText(/8.5 hours worked/).waitFor()
  await click('Close')
  await waitClosed()
  await click('Account menu')
  await click('Sign out')
  await login('employee')
  assert.equal((await state()).contracts.length, 0)
  await visit('attendance/' + attendance)
  await dialog.getByText(/8.5 hours worked/).waitFor()
  await click('Close')
  await waitClosed()
  await page.locator('header').getByRole('button', { name: 'Time clock' }).click()
  await dialog.getByText('Worked today').waitFor()
  await page.waitForFunction(
    () => getComputedStyle(document.querySelector('dialog')!).opacity === '1',
  )
  await page.screenshot({ path: 'tmp/priority-clock.png' })
  console.log(
    'Employee and HR attendance agree, no contract data returned to employee, viewport checks passed',
  )
  assert.deepEqual(errors, [])
} catch (e) {
  console.error(page.url(), errors, (await page.locator('body').innerText()).slice(-700))
  await page.screenshot({ path: 'tmp/priority-failure.png' })
  throw e
} finally {
  await browser.close()
  child.kill()
}
