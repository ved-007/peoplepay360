import test from 'node:test'
import assert from 'node:assert/strict'
import { seed } from '../server/seed.ts'
import { createRun, processRun } from '../server/payroll.ts'
import { operate, command } from '../server/operations.ts'
import { conflictingRun, eligibility, contractAt, punchInfo } from '../shared/model.ts'
import {
  attendanceReport,
  averagePerEmployee,
  duplicateRuns,
  clockTotals,
  clockText,
} from '../shared/reporting.ts'
const day = '2026-12-16'
const base = seed(day)
const period = {
  start: '2026-12-01',
  end: '2026-12-31',
  kind: '',
  department: '',
  structure: 'regular',
  employees: ['e27'],
} as const
test('Edit a computed run in place, reset totals and reject overlapping, invalid or locked edits', () => {
  const s = structuredClone(base)
  const r = createRun(s, period)
  const edit = (data: object, user = s.users[0]) =>
    operate(s, user, command.parse({ action: 'editRun', data, id: r.id, version: 1 }), day, '12:00')
  const id = r.id,
    slip = r.slips[0].id
  processRun(s, r, 'compute', day)
  const original = structuredClone(r)
  assert.throws(() => edit({ ...period, employees: ['e0'] }), /Duplicate/)
  assert.throws(() => edit({ ...period, employees: ['e27', 'e27'] }), /Duplicate/)
  assert.throws(() => edit({ ...period, structure: 'consultant' }), /structure/)
  assert.throws(() => edit(period, s.users[2]), /role/)
  assert.throws(() => edit({ ...period, employees: ['e28'] }, s.users[3]), /remove employees/)
  assert.deepEqual(r, original)
  const shorter = { ...period, employees: ['e27', 'e28'], end: '2026-12-10' }
  edit(shorter, s.users[3])
  assert.equal(r.id, id)
  assert.equal(r.slips[0].id, slip)
  assert.equal(r.status, 'Draft')
  assert.equal(r.slips.length, 2)
  assert.ok(r.slips.every((p) => !p.net && !p.lines.length))
  assert.throws(() => processRun(s, r, 'validate', day), /Compute/)
  processRun(s, r, 'compute', day)
  assert.ok(r.slips[0].net < original.slips[0].net)
  edit({ ...period, structure: 'consultant', employees: ['e29'] }, s.users[1])
  assert.equal(r.structureName, s.structures[1].name)
  processRun(s, r, 'compute', day)
  processRun(s, r, 'validate', day)
  assert.throws(() => edit(period), /locked/)
  processRun(s, r, 'pay', day)
  assert.throws(() => edit(period), /locked/)
})
test('Duplicate warnings identify the existing run without blocking non-overlapping periods', () => {
  const s = structuredClone(base)
  const first = createRun(s, { ...period, end: '2026-12-15' })
  const second = createRun(s, { ...period, start: '2026-12-16' })
  assert.equal(eligibility(s, first, s.employees[27], first.id), '')
  assert.equal(conflictingRun(s, second, 'e27')?.id, second.id)
  assert.equal(duplicateRuns(s.runs, () => true).length, 0)
  second.start = '2026-12-15'
  assert.equal(duplicateRuns(s.runs, () => true)[0].other.id, first.id)
  assert.equal(duplicateRuns(s.runs, (p) => p.employee !== 'e27').length, 0)
})
test('Average combines separate periods for the same employee', () => {
  const [a, b] = base.runs[0].slips
  assert.equal(averagePerEmployee([]), 0)
  assert.equal(
    averagePerEmployee([
      { ...a, net: 10000 },
      { ...a, net: 30000 },
      { ...b, net: 60000 },
    ]),
    50000,
  )
})
test('Coverage separates open and overdue shifts, missing records, leave and future days', () => {
  const s = structuredClone(base)
  const employee = 'e0'
  s.employees = [s.employees[0]]
  s.attendance = ['2026-12-10', '2026-12-11', day].map((date) => ({
    employee,
    date,
    in: date === '2026-12-10' ? '' : '09:00',
    out: '',
    manual: false,
    notes: '',
    id: date,
  }))
  s.requests = [
    {
      employee,
      type: 'annual',
      start: '2026-12-14',
      end: '2026-12-14',
      quantity: 1,
      status: 'Approved',
      approver: 'Manager',
      reason: '',
      allocation: 'annual0',
      id: 'test',
    },
  ]
  const report = attendanceReport(s, day, { ...period, start: '2026-12-10' })
  assert.deepEqual(
    [report.expected, report.covered, report.coverage, report.open, report.overdue.length],
    [4, 3, 75, 1, 1],
  )
  assert.equal(report.overdue[0].date, '2026-12-11')
  const c = contractAt(s, employee, day)!
  c.end = '2026-12-14'
  s.contracts.push({ ...c, id: 'new', start: '2026-12-15', end: '', department: 'd3' })
  const engineering = attendanceReport(s, day, { ...period, start: '2026-12-10', department: 'd3' })
  assert.deepEqual([engineering.expected, engineering.covered, engineering.coverage], [2, 1, 50])
})
test('Clock handles an open shift, break, closed shift and no punch', () => {
  const a = { id: 'x', date: day, employee: 'e0', in: '09:00', out: '', manual: false, notes: '' }
  assert.equal(clockText(clockTotals(base, a, '10:12:03').elapsed), '01:12:03')
  assert.equal(clockText(clockTotals(base, a, '17:00:00').worked), '07:00:00')
  a.out = '18:00'
  assert.equal(clockTotals(base, a, '22:00:05').worked, punchInfo(base, a).hours * 3600)
  assert.deepEqual(clockTotals(base, undefined, '09:00:15'), { worked: 0, elapsed: 0 })
})
