import test from 'node:test'
import assert from 'node:assert/strict'
import { Store } from '../server/store.ts'
import { command } from '../server/operations.ts'
import { punchInfo, policyAt } from '../shared/model.ts'
import { createRun, processRun } from '../server/payroll.ts'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync } from 'node:fs'

test('Changing referenced salary rules rolls back, including deletion and reordering', (t) => {
  const db = new Store(':memory:', '2026-12-16')
  t.after(() => db.db.close())
  const s = db.state(),
    v = db.version()
  const basic = s.rules.find((r) => r.id === 'regularBASIC')!
  for (const patch of [
    { code: 'PAY' },
    { sequence: 99 },
    { structure: 'consultant', code: 'OTHER', sequence: 88 },
    null,
  ]) {
    assert.throws(
      () =>
        db.change(
          s.users[0],
          command.parse({
            version: v,
            key: 'rules',
            id: basic.id,
            action: patch ? 'save' : 'delete',
            data: { ...basic, ...patch },
          }),
          '2026-12-16',
          '09:00',
        ),
      /requires BASIC/,
    )
    assert.equal(db.version(), v)
  }
})
test('Historical punches and payroll use effective schedules and leave policy on each date', (t) => {
  const today = '2026-12-16',
    db = new Store(':memory:', today)
  t.after(() => db.db.close())
  const s = db.state()
  function save(key: string, data: object, id?: string) {
    return db.change(
      s.users[0],
      command.parse({ version: db.version(), action: 'save', key, data, id }),
      today,
      '09:00',
    )
  }
  const shift = s.schedules[0],
    leave = s.types.find((x) => x.id === 'sick')!
  save('schedules', { ...shift, days: shift.days.map((d) => ({ ...d, rest: 30 })) }, shift.id)
  save('schedules', { ...shift, days: shift.days.map((d) => ({ ...d, rest: 45 })) }, shift.id)
  save('types', { ...leave, paid: false, approval: 'Automatic' }, leave.id)
  const after = db.state()
  const punch = {
    employee: 'e27',
    in: '09:00',
    out: '18:00',
    notes: '',
    manual: false,
    id: 'demo',
    date: '2026-12-15',
  }
  assert.equal(punchInfo(after, punch).hours, 8)
  assert.equal(punchInfo(after, { ...punch, date: today }).hours, 8.25)
  assert.equal(
    policyAt(
      after.types.find((x) => x.id === leave.id)!,
      punch.date,
    ).paid,
    true,
  )
  const id = save('requests', { employee: 'e27', type: leave.id, start: punch.date, end: today })
  assert.equal(db.state().requests[0].status, 'Pending')
  db.change(
    s.users[0],
    command.parse({ action: 'approve', id, key: 'requests', version: db.version() }),
    today,
    '09:00',
  )
  const fresh = db.state()
  const run = createRun(fresh, {
    employees: ['e27'],
    structure: 'regular',
    start: '2026-12-01',
    end: '2026-12-31',
    kind: '',
    department: '',
  })
  processRun(fresh, run, 'compute', today)
  assert.equal(run.slips[0].unpaid, 1)
})
test('Concurrent HTTP writes and administrator access lifecycle', async (t) => {
  mkdirSync('tmp', { recursive: true })
  const child = spawn(process.execPath, ['server/main.ts'], {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, DATA_DIR: mkdtempSync('tmp/access-'), PORT: '3683', SMTP_HOST: '' },
  })
  t.after(() => {
    child.kill()
  })
  await once(child.stdout, 'data')
  const api = (path: string, cookie = '', body?: object) =>
    fetch('http://127.0.0.1:3683/api/' + path, {
      headers: { cookie, 'Content-Type': 'application/json' },
      method: body ? 'POST' : 'GET',
      body: JSON.stringify(body),
    })
  const login = async (email: string, password = 'PeoplePay360!') =>
    (
      await api('login', '', {
        email: email.includes('@') ? email : email + '@peoplepay.test',
        password,
      })
    ).headers
      .get('set-cookie')
      ?.split(';')[0]
  const [admin, manager] = await Promise.all([login('admin'), login('manager')])
  assert.ok(admin && manager)
  const view = async (cookie: string) => (await api('state', cookie)).json()
  const { version } = await view(admin)
  const results = await Promise.all(
    [admin, manager].map((cookie, i) =>
      api('action', cookie, {
        version,
        key: 'departments',
        id: 'd0',
        action: 'save',
        data: { name: 'Team ' + i },
      }),
    ),
  )
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 400])
  const winner = results.findIndex((r) => r.ok)
  assert.equal((await view(admin)).departments[0].name, 'Team ' + winner)
  const email = 'access@peoplepay.test'
  const save = async (roles: string[], active: boolean, password: string, id?: string) => {
    const res = await api('action', admin, {
      action: 'save',
      key: 'users',
      id,
      version: (await view(admin)).version,
      data: { employee: 'e20', email, password, active, roles },
    })
    assert.equal(res.status, 200)
    return (await res.json()).id
  }
  const id = await save(['HR Payroll Manager'], true, 'FirstLogin!1')
  const full = await login(email, 'FirstLogin!1')
  assert.ok(full && (await view(full)).runs.length)
  await save(['Employee'], true, '', id)
  assert.equal((await api('state', full)).status, 401)
  const own = await login(email, 'FirstLogin!1')
  assert.ok(own)
  assert.equal((await view(own)).runs.length, 0)
  await save(['Employee'], true, 'NewPassword!2', id)
  assert.equal((await api('state', own)).status, 401)
  assert.equal(await login(email, 'FirstLogin!1'), undefined)
  const newSession = await login(email, 'NewPassword!2')
  assert.ok(newSession)
  await save(['Employee'], false, '', id)
  assert.equal((await api('state', newSession)).status, 401)
  assert.equal(await login(email, 'NewPassword!2'), undefined)
})
