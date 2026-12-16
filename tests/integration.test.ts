import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Store } from '../server/store.ts'
import { send, mode, outboxPath } from '../server/delivery.ts'
import { command } from '../server/operations.ts'
import { balance } from '../shared/model.ts'

const date = '2026-12-15'
test('two PDF messages, no external delivery, duplicate protection and durable snapshots', async () => {
  assert.equal(mode, 'Local outbox', 'Run the local tests with SMTP_HOST unset')
  mkdirSync('tmp', { recursive: true })
  const dir = mkdtempSync('tmp/mail-'),
    path = resolve(dir, 'test.db')
  const db = new Store(path, date)
  const admin = db.state().users[0]
  const change = (data: object) =>
    db.change(admin, command.parse({ version: db.version(), ...data }), date, '09:00')
  const id = change({
    action: 'createRun',
    data: {
      employees: ['e27', 'e28'],
      start: '2026-12-01',
      end: '2026-12-31',
      structure: 'regular',
      kind: '',
      department: '',
    },
  })
  for (const action of ['compute', 'validate', 'pay']) change({ action, id })
  const run = db.state().runs[0]
  await send(db, dir, run, admin.email)
  await assert.rejects(send(db, dir, db.state().runs[0], admin.email), /already distributed/)
  for (const p of run.slips) {
    const email = readFileSync(outboxPath(dir, p.id), 'utf8')
    assert.ok(email.includes('To: ' + p.email))
    assert.ok(!email.includes(run.slips.find((x) => x.id !== p.id)!.email))
    assert.match(email, /Content-Type: application\/pdf/)
  }
  const rule = db.state().rules.find((x) => x.id === 'regularMEAL')!
  change({ action: 'save', key: 'rules', id: rule.id, data: { ...rule, value: '750' } })
  db.db.close()
  const reopened = new Store(path, date)
  const historical = reopened.state().runs[0]
  assert.equal(historical.slips.filter((s) => s.delivery === 'Saved locally').length, 2)
  assert.equal(historical.slips[0].lines.find((l) => l.code === 'MEAL')?.amount, 500)
  reopened.db.close()
})
test('hourly leave, approval and refusal with scoped employee identity', () => {
  const db = new Store(':memory:', date)
  const [admin, , , , employee] = db.state().users
  const change = (data: object, who = admin) =>
    db.change(who, command.parse({ version: db.version(), ...data }), date, '09:00')
  const request = { employee: 'e0', type: 'hourly', start: date, end: date, quantity: 3 }
  const id = change({ action: 'save', key: 'requests', data: request }, employee)
  assert.equal(db.state().requests[0].employee, employee.employee)
  change({ action: 'refuse', key: 'requests', id })
  const again = change({ action: 'save', key: 'requests', data: request }, employee)
  change({ action: 'approve', key: 'requests', id: again })
  const s = db.state()
  assert.equal(
    balance(
      s,
      s.allocations.find((a) => a.id === 'hourly4')!,
    ).remaining,
    9,
  )
  assert.throws(
    () =>
      change(
        {
          action: 'save',
          key: 'requests',
          data: { ...request, start: '2026-12-16', end: '2026-12-16', quantity: 10 },
        },
        employee,
      ),
    /scheduled day/,
  )
  db.db.close()
})
test('check-in, check-out, same-day duplicate and manual correction restrictions', () => {
  const db = new Store(':memory:', date)
  const employee = db.state().users[4]
  const punch = (time: string) =>
    db.change(employee, command.parse({ action: 'punch', version: db.version() }), date, time)
  const id = punch('09:10')
  assert.throws(() => punch('09:10'), /one minute/)
  assert.equal(punch('17:30'), id)
  assert.throws(() => punch('18:00'), /already/)
  assert.throws(
    () =>
      db.change(
        employee,
        command.parse({ action: 'save', id, key: 'attendance', version: db.version() }),
        date,
        '18:00',
      ),
    /role/,
  )
  db.db.close()
})
