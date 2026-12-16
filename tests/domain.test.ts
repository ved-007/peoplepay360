import test from 'node:test'
import assert from 'node:assert/strict'
import { Store } from '../server/store.ts'
import { formula, calculate, createRun, processRun } from '../server/payroll.ts'
import { access, operate, validateState, command } from '../server/operations.ts'
import { seed } from '../server/seed.ts'
import { balance, weekly, punchInfo, contractAt } from '../shared/model.ts'
import { Decimal } from 'decimal.js'
const date = '2026-12-15',
  s = seed(date)
const scope = {
  structure: 'regular',
  department: '',
  kind: '',
  start: '2026-12-01',
  end: '2026-12-31',
  employees: ['e27'],
}
test('monthly contract boundary and breaks', () => {
  assert.equal(contractAt(s, 'e0', '2026-08-31')?.id, 'old0')
  assert.equal(contractAt(s, 'e0', '2026-09-01')?.id, 'c0')
  assert.equal(weekly(s.schedules[0]), 40)
  assert.equal(
    punchInfo(s, {
      id: 'x',
      date,
      in: '09:00',
      out: '19:30',
      employee: 'e0',
      notes: '',
      manual: false,
    }).overtime,
    1.5,
  )
  const copy = structuredClone(s)
  copy.contracts.push({ ...copy.contracts[0], id: 'second' })
  assert.throws(() => validateState(copy), /overlap/)
})
test('formulas, order, percentage, rounding and employer costs', () => {
  const env = new Map([['A', new Decimal(20)]])
  assert.equal(formula('(A + 5) * 2 - 3 / 2', env).toNumber(), 48.5)
  for (const x of ['missing', '1/0', 'A()', 'x.y', 'A +']) assert.throws(() => formula(x, env))
  const rules = s.rules.filter((r) => r.structure === 'regular').reverse()
  const inputs = { WAGE: 60000, EXPECTED: 20, UNPAID: 1, OVERTIME: 2 }
  const result = calculate(rules, inputs)
  assert.equal(result.gross, 60300)
  assert.equal(result.net, 55000)
  assert.equal(result.lines.find((x) => x.code === 'MATCH')?.amount, 1800)
  assert.throws(
    () =>
      calculate(
        rules.filter((r) => r.code !== 'BASIC'),
        inputs,
      ),
    /base/,
  )
})
test('explicit selection, duplicate detection and stale validation', () => {
  const state = structuredClone(s)
  const r = createRun(state, scope)
  assert.deepEqual(
    r.slips.map((p) => p.employee),
    ['e27'],
  )
  assert.throws(() => createRun(state, scope), /Duplicate/)
  assert.throws(() => processRun(state, r, 'pay', date), /Validate/)
  processRun(state, r, 'compute', date)
  state.contracts.find((c) => c.employee === 'e27')!.wage += 1000
  assert.throws(() => processRun(state, r, 'validate', date), /changed/)
  processRun(state, r, 'compute', date)
  processRun(state, r, 'validate', date)
  processRun(state, r, 'pay', date)
  assert.throws(() => processRun(state, r, 'compute', date), /locked/)
})
test('bank detail warnings block validation', () => {
  const state = structuredClone(s)
  const r = createRun(state, { ...scope, structure: 'consultant', employees: ['e31'] })
  processRun(state, r, 'compute', date)
  assert.throws(() => processRun(state, r, 'validate', date), /bank/)
})
test('server scopes employee records and enforces role hierarchy', () => {
  const [admin, manager, hr, payroll, employee] = s.users
  const own = access(s, employee)
  assert.ok(own.attendance.every((a) => a.employee === employee.employee))
  assert.deepEqual(
    [
      own.employees.length,
      own.users.length,
      own.contracts.length,
      own.rules.length,
      own.runs.length,
    ],
    [1, 0, 0, 0, 0],
  )
  assert.equal(access(s, hr).runs.length, 0)
  const attempt = (u: typeof admin, action: string, key: string, id: string) =>
    operate(structuredClone(s), u, command.parse({ action, key, id, version: 1 }), date, '12:00')
  assert.throws(() => attempt(employee, 'delete', 'employees', 'e27'), /role/)
  assert.throws(() => attempt(hr, 'compute', 'rules', s.runs[0].id), /role/)
  assert.throws(() => attempt(payroll, 'delete', 'rules', s.rules[0].id), /role/)
  assert.throws(() => attempt(manager, 'delete', 'users', 'u4'), /role/)
  assert.throws(() => attempt(admin, 'delete', 'users', 'u0'), /own access/)
})
test('leave is charged on approval only and repeated decisions fail', () => {
  const state = structuredClone(s)
  const row = state.requests.find((r) => r.employee === 'e14')!
  const allocation = state.allocations.find((a) => a.id === 'annual14')!
  const approve = () =>
    operate(
      state,
      s.users[2],
      command.parse({ action: 'approve', id: row.id, key: 'requests', version: 1 }),
      date,
      '12:00',
    )
  assert.equal(balance(state, allocation).remaining, 20)
  approve()
  assert.equal(balance(state, allocation).remaining, 19)
  assert.equal(row.allocation, allocation.id)
  assert.throws(approve, /already/)
  validateState(state)
})
test('SQLite rollback, session identity, optimistic concurrency and leave limits', () => {
  const db = new Store(':memory:', date)
  try {
    const user = db.state().users[0]
    const token = db.authenticate(user.email, 'PeoplePay360!')!
    assert.equal(db.session(token, db.state())?.id, user.id)
    assert.equal(db.authenticate(user.email, 'incorrect'), undefined)
    const change = (data: object) =>
      db.change(user, command.parse({ version: db.version(), ...data }), date, '12:00')
    const version = db.version()
    assert.throws(() => change({ action: 'delete', key: 'departments', id: 'd0' }), /missing/)
    assert.equal(db.version(), version)
    const id = change({
      action: 'save',
      key: 'requests',
      data: { employee: 'e0', type: 'annual', start: '2027-01-01', end: '2027-02-28' },
    })
    assert.throws(() => change({ action: 'approve', key: 'requests', id }), /enough balance/)
    assert.equal(db.state().requests.find((r) => r.id === id)?.status, 'Pending')
    assert.throws(() => change({ action: 'punch', version }), /changed/)
  } finally {
    db.db.close()
  }
})
