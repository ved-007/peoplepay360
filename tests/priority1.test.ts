import test from 'node:test'
import assert from 'node:assert/strict'
import { access, command, operate, validateState } from '../server/operations.ts'
import { createRun, processRun } from '../server/payroll.ts'
import { seed } from '../server/seed.ts'
import { Store } from '../server/store.ts'
import { availableLeave, balance, leaveCharges } from '../shared/model.ts'
import { contractAt, punchInfo, shiftFor, type State } from '../shared/model.ts'

const day = '2026-12-16'
const base = seed(day)
test('Legacy department totals survive renaming and reuse of the old name', () => {
  const db = new Store(':memory:', day)
  try {
    const s = db.state()
    const d = s.departments[0]
    const original = s.runs[0].slips.filter((p) => p.departmentId === d.id)
    const expected = original.reduce((sum, p) => sum + p.net, 0)
    assert.ok(expected > 0)
    for (const r of s.runs) for (const p of r.slips) Reflect.deleteProperty(p, 'departmentId')
    db.persist(s)
    db.change(
      s.users[0],
      command.parse({
        version: db.version(),
        key: 'departments',
        action: 'save',
        id: d.id,
        data: { name: 'Field operations' },
      }),
      day,
      '11:00',
    )
    db.change(
      s.users[0],
      command.parse({
        version: db.version(),
        key: 'departments',
        action: 'save',
        data: { name: d.name },
      }),
      day,
      '11:00',
    )
    const current = db.state()
    const slips = current.runs[0].slips.filter((p) => p.departmentId === d.id)
    assert.equal(
      slips.reduce((sum, p) => sum + p.net, 0),
      expected,
    )
    assert.ok(slips.every((p) => p.department === d.name))
    assert.ok(current.runs.every((r) => r.slips.every((p) => p.departmentId)))
  } finally {
    db.db.close()
  }
})
test('Approved leave can use multiple valid allocations and reverse every charge', () => {
  const s = structuredClone(base)
  const baseRequest = { employee: 'e0', type: 'annual', start: '2027-01-04', end: '2027-02-01' }
  const old = s.allocations.find((a) => a.id === 'annual0')!
  const issue = (quantity: number, end: string) => {
    const id = change(s, 'save', 'allocations', {
      ...baseRequest,
      start: '2026-12-01',
      end,
      quantity,
    })
    change(s, 'approve', 'allocations', {}, id)
    return s.allocations.find((a) => a.id === id)!
  }
  const early = issue(2, '2027-03-01')
  issue(40, '2027-01-31')
  const available = () =>
    availableLeave(s, 'e0', 'annual', baseRequest.start, baseRequest.end).total
  const id = change(s, 'save', 'requests', {
    ...baseRequest,
    charges: [{ allocation: early.id, quantity: 1 }],
  })
  assert.equal(available(), 22)
  change(s, 'approve', 'requests', {}, id)
  assert.deepEqual(leaveCharges(s.requests[0]), [
    { allocation: early.id, quantity: 2 },
    { allocation: old.id, quantity: 19 },
  ])
  assert.equal(available(), 1)
  assert.equal(balance(s, early).remaining, 0)
  assert.equal(balance(s, old).remaining, 1)
  change(s, 'delete', 'requests', {}, id)
  assert.equal(available(), 22)
  assert.equal(balance(s, early).remaining, 2)
  assert.equal(balance(s, old).remaining, 20)
})
const scope = {
  structure: 'regular',
  department: '',
  kind: '',
  employees: ['e27'],
  start: '2026-12-01',
  end: '2026-12-31',
}
function change(s: State, action: string, key: string, data: object = {}, id?: string) {
  const result = operate(
    s,
    s.users[0],
    command.parse({ action, key, data, id, version: 1 }),
    day,
    '09:00',
  )
  validateState(s)
  return result
}
for (const [name, hours, end, deduction] of [
  ['one eighth of a day', [1], scope.end, 522.83],
  ['two fractional entries', [1, 1.5], scope.end, 1307.07],
  ['partial month', [1, 1.5], '2026-12-01', 522.83],
] as const) {
  test('Unpaid leave preserves precision for ' + name, () => {
    const s = structuredClone(base)
    const type = change(s, 'save', 'types', {
      name: 'Unpaid hours',
      paid: false,
      approval: 'Manager',
      unit: 'Hours',
      active: true,
      allocation: false,
    })
    hours.forEach((quantity, i) => {
      const start = '2026-12-0' + (1 + i)
      const id = change(s, 'save', 'requests', {
        type,
        employee: 'e27',
        start,
        end: start,
        quantity,
      })
      change(s, 'approve', 'requests', {}, id)
    })
    const run = createRun(s, { ...scope, end })
    processRun(s, run, 'compute', day)
    const p = run.slips[0]
    assert.equal(
      p.unpaid,
      end === scope.end ? hours.reduce<number>((sum, n) => sum + n / 8, 0) : 0.125,
    )
    assert.equal(p.lines.find((l) => l.code === 'LOP')?.amount, deduction)
    processRun(s, run, 'validate', day)
  })
}
test('Employee and HR punches and leave previews agree without sharing contracts', () => {
  const s = structuredClone(base)
  const e = s.users[4]
  const c = contractAt(s, e.employee, day)!
  c.schedule = 'flex'
  const punch = {
    id: 'example',
    date: day,
    employee: e.employee,
    in: '09:00',
    out: '18:00',
    notes: '',
    manual: false,
  }
  const self = access(s, e)
  assert.deepEqual(self.contracts, [])
  assert.ok(
    self.workPatterns!.every(
      (p) => p.employee === e.employee && !('wage' in p) && !('structure' in p),
    ),
  )
  assert.deepEqual(punchInfo(self, punch), { hours: 8.5, overtime: 1, status: 'Present' })
  assert.deepEqual(punchInfo(self, punch), punchInfo(s, punch))
  const schedule = s.schedules.find((x) => x.id === c.schedule)!
  schedule.days = schedule.days.filter((x) => x.day !== 3)
  assert.equal(shiftFor(self, e.employee, day), undefined)
  assert.equal(shiftFor(s, e.employee, day), undefined)
  c.end = '2026-12-15'
  assert.equal(shiftFor(access(s, e), e.employee, day)?.start, '09:00')
})
