import { z } from 'zod'
import {
  balance,
  availableLeave,
  leaveCharges,
  round,
  calendar,
  duration,
  minutes,
  overlaps,
  rank,
  schemas,
  shiftFor,
  policyAt,
  type Key,
  type State,
  type ScopedState,
  type User,
  type RecordOf,
} from '../shared/model.ts'
import { check, createRun, editRun, processRun, uid, variables, formula } from './payroll.ts'
import { Decimal } from 'decimal.js'

export const command = z.object({
  action: z.enum([
    'save',
    'delete',
    'punch',
    'approve',
    'refuse',
    'createRun',
    'editRun',
    'compute',
    'validate',
    'pay',
    'removeSlip',
    'removeRun',
    'send',
  ]),
  key: z.enum(Object.keys(schemas) as [Key, ...Key[]]).optional(),
  id: z.string().optional(),
  data: z.record(z.string(), z.unknown()).default({}),
  version: z.number().int(),
})
export type Command = z.infer<typeof command>
export function access(s: State, u: User): ScopedState {
  const level = rank(u)
  if (level >= 2) return { ...s, users: level === 4 ? s.users : [] }
  const hr = {
    ...s,
    users: [],
    runs: [],
    rules: [],
    structures: s.structures.map((x) => ({ ...x })),
  }
  if (level === 1) return hr
  const mine = (r: { employee: string }) => r.employee === u.employee
  return {
    ...hr,
    structures: [],
    contracts: [],
    workPatterns: s.contracts
      .filter((c) => mine(c) && c.active)
      .map(({ employee, schedule, start, end }) => ({ employee, schedule, start, end })),
    employees: s.employees.filter((e) => e.id === u.employee),
    attendance: s.attendance.filter(mine),
    requests: s.requests.filter(mine),
    allocations: s.allocations.filter(mine),
  }
}
function ensureUnique(values: string[], what: string) {
  check(new Set(values).size === values.length, 'Duplicate ' + what + '. Choose another value.')
}
export function validateState(s: State) {
  const exists = (key: Key, id: string) =>
    check(
      s[key].some((x) => x.id === id),
      'A linked record in ' + key + ' is missing. Reassign its references first.',
    )
  for (const k of ['departments', 'schedules', 'types', 'structures'] as const)
    ensureUnique(
      s[k].map((x) => x.name.toLowerCase()),
      k + ' name',
    )
  ensureUnique(
    s.employees.map((x) => x.email),
    'work email',
  )
  ensureUnique(
    s.users.map((x) => x.email),
    'login email',
  )
  ensureUnique(
    s.users.map((x) => x.employee),
    'employee account',
  )
  for (const u of s.users) exists('employees', u.employee)
  check(
    s.users.some(
      (u) => u.active && rank(u) === 4 && s.employees.some((e) => e.id === u.employee && e.active),
    ),
    'Keep one active administrator.',
  )
  for (const x of s.schedules) {
    ensureUnique(
      x.days.map((d) => String(d.day)),
      'weekday',
    )
    for (const day of x.days)
      check(duration(day) > 0, 'End time must be after start time and break.')
  }
  for (const e of s.employees) {
    exists('schedules', e.schedule)
    exists('departments', e.department)
    const chain = new Set([e.id])
    let manager = e.manager
    while (manager) {
      exists('employees', manager)
      check(!chain.has(manager), 'Choose a manager outside this reporting chain.')
      chain.add(manager)
      manager = s.employees.find((x) => x.id === manager)!.manager
    }
  }
  for (const c of s.contracts) {
    exists('employees', c.employee)
    exists('schedules', c.schedule)
    exists('departments', c.department)
    exists('structures', c.structure)
    check(!c.end || c.start <= c.end, 'Contract ends before it starts.')
    check(
      !c.active ||
        !s.contracts.some(
          (y) => y.active && y.id !== c.id && y.employee === c.employee && overlaps(y, c),
        ),
      'Active contracts for this employee overlap.',
    )
  }
  ensureUnique(
    s.attendance.map((a) => a.employee + '/' + a.date),
    'daily attendance',
  )
  for (const a of s.attendance) {
    exists('employees', a.employee)
    check(!a.out || (a.in && a.out > a.in), 'Check-out must follow check-in on the same day.')
  }
  for (const a of [...s.allocations, ...s.requests]) {
    exists('types', a.type)
    exists('employees', a.employee)
    check(a.start <= a.end, 'End date precedes start date.')
  }
  for (const a of s.allocations) {
    check(
      s.types.find((t) => t.id === a.type)?.allocation,
      'This leave type does not use allocations.',
    )
    check(balance(s, a).remaining >= 0, 'Insufficient leave balance.')
  }
  for (const r of s.requests) {
    const t = s.types.find((x) => x.id === r.type)!
    if (r.status === 'Approved' && t.allocation) {
      const charges = leaveCharges(r)
      check(
        round(charges.reduce((sum, x) => sum + x.quantity, 0)) === r.quantity,
        'The allocated amount must match the approved request.',
      )
      for (const charge of charges)
        check(
          s.allocations.some(
            (a) =>
              a.id === charge.allocation &&
              a.employee === r.employee &&
              a.type === r.type &&
              a.status === 'Approved' &&
              a.start <= r.start &&
              a.end >= r.end,
          ),
          'An approved allocation must cover the whole leave period.',
        )
    }
    if (r.status !== 'Refused')
      check(
        !s.requests.some(
          (x) =>
            x.employee === r.employee && r.id !== x.id && x.status !== 'Refused' && overlaps(x, r),
        ),
        'A leave request already covers those dates.',
      )
  }
  ensureUnique(
    s.rules.map((x) => x.structure + '/' + x.code),
    'rule code',
  )
  ensureUnique(
    s.rules.map((x) => x.structure + '/' + x.sequence),
    'sequence',
  )
  for (const rule of s.rules) {
    exists('structures', rule.structure)
    check(!variables.includes(rule.code), 'This code is a built-in variable.')
    const refs =
      rule.method === 'Percentage'
        ? [rule.base]
        : rule.method === 'Formula'
          ? (rule.value.match(/[A-Z][A-Z0-9_]*/g) ?? [])
          : []
    for (const ref of refs)
      check(
        variables.includes(ref) ||
          s.rules.some(
            (prev) =>
              prev.structure === rule.structure &&
              prev.sequence < rule.sequence &&
              prev.code === ref,
          ),
        rule.name +
          ' requires ' +
          ref +
          ' earlier in this structure. Update dependent rules first.',
      )
    if (rule.method !== 'Formula')
      check(/^\d+(\.\d+)?$/.test(rule.value), 'Enter a number for this rule.')
    if (rule.method === 'Percentage')
      check(/^[A-Z][A-Z0-9_]*$/.test(rule.base), 'Enter a valid base code.')
  }
  for (const run of s.runs) {
    exists('structures', run.structure)
    for (const p of run.slips) {
      exists('departments', p.departmentId)
      exists('employees', p.employee)
      exists('contracts', p.contract)
    }
  }
}
function request(s: State, r: RecordOf<'requests'>) {
  const record = s.types.find((x) => x.id === r.type)
  const t = record && policyAt(record, r.start)
  check(t?.active, 'Choose an active leave type.')
  check(
    r.start <= r.end && Date.parse(r.end) - Date.parse(r.start) <= 365 * 86400000,
    'Use a valid leave period of up to one year.',
  )
  if (t.unit === 'Days') {
    r.quantity = calendar(r.start, r.end).filter((d) => shiftFor(s, r.employee, d)).length
    check(r.quantity, 'No scheduled days in this period.')
  } else {
    const shift = shiftFor(s, r.employee, r.start)
    check(
      r.start === r.end && shift && r.quantity * 60 <= duration(shift),
      'Hourly leave must fit one scheduled day.',
    )
  }
  r.allocation = ''
  delete r.charges
  if (t.allocation && r.status === 'Approved') {
    const { funds, total } = availableLeave(s, r.employee, r.type, r.start, r.end)
    check(
      total >= r.quantity,
      'There is not enough balance in approved allocations covering these dates.',
    )
    let left = r.quantity
    r.charges = []
    for (const fund of funds) {
      const quantity = Math.min(left, fund.remaining)
      r.charges.push({ allocation: fund.id, quantity })
      left = round(left - quantity)
      if (!left) break
    }
    r.allocation = r.charges[0].allocation
  }
}
export function operate(s: State, u: User, cmd: Command, today: string, time: string) {
  const { action, key, id, data } = cmd,
    level = rank(u)
  const allow = (n: number) => check(level >= n, 'Your role cannot perform this action.')
  if (action === 'punch') {
    const record = s.attendance.find((a) => a.employee === u.employee && a.date === today)
    check(!record?.out, 'You already completed today’s attendance.')
    if (record?.in) {
      check(minutes(time) > minutes(record.in), 'Check out at least one minute after check-in.')
      record.out = time
      return record.id
    }
    if (record) {
      record.in = time
      record.openedAt = Date.now()
      return record.id
    }
    const entry = {
      id: uid(),
      date: today,
      in: time,
      openedAt: Date.now(),
      out: '',
      employee: u.employee,
      notes: '',
      manual: false,
    }
    s.attendance.unshift(entry)
    return entry.id
  }
  if (action === 'createRun') {
    allow(2)
    return createRun(s, data).id
  }
  if (['editRun', 'compute', 'validate', 'pay', 'removeRun', 'removeSlip'].includes(action)) {
    allow(2)
    const run = s.runs.find((x) => x.id === id)
    check(run, 'Pay run not found.')
    if (action === 'editRun') editRun(s, run, data, level >= 3)
    else if (action === 'removeRun' || action === 'removeSlip') {
      allow(3)
      check(['Draft', 'Computed'].includes(run.status), 'Finalized runs are locked.')
      if (action === 'removeRun') s.runs = s.runs.filter((r) => r.id !== id)
      else {
        check(run.slips.length > 1, 'Remove the entire run to delete its last payslip.')
        check(
          run.slips.some((p) => p.id === data.slip),
          'Payslip not found.',
        )
        run.slips = run.slips.filter((p) => p.id !== data.slip)
      }
    } else processRun(s, run, action, today)
    return run.id
  }
  check(key, 'Select a record type.')
  const rows = s[key],
    index = rows.findIndex((r) => r.id === id)
  check(!id || index !== -1, 'Record not found.')
  if (action === 'approve' || action === 'refuse') {
    allow(1)
    check((key === 'requests' || key === 'allocations') && index >= 0, 'Choose a leave record.')
    const row = s[key][index]
    check(row.status === 'Pending', 'This request has already been reviewed.')
    row.status = action === 'approve' ? 'Approved' : 'Refused'
    row.approver = s.employees.find((e) => e.id === u.employee)!.name
    if ('allocation' in row) request(s, row)
    return row.id
  }
  const selfRequest = key === 'requests' && action === 'save' && !id
  if (!selfRequest) allow(key === 'users' ? 4 : ['rules', 'structures'].includes(key) ? 3 : 1)
  if (key === 'users') check(id !== u.id, 'You cannot modify your own access.')
  if (action === 'delete') {
    check(index !== -1, 'Select a record.')
    rows.splice(index, 1)
    return id!
  }
  check(action === 'save', 'Unknown action.')
  const values = { ...data }
  if (key === 'attendance') {
    values.manual = true
    delete values.openedAt
  }
  if (key === 'requests' || key === 'allocations') {
    if (!level) values.employee = u.employee
    if (id)
      check(
        s[key][index].status !== 'Approved',
        'Approved records are locked. Remove the approval record to reverse it first.',
      )
    values.status = 'Pending'
    values.approver = ''
    values.allocation = ''
    delete values.charges
    if (key === 'requests') {
      const record = s.types.find((t) => t.id === values.type)
      const t = record && policyAt(record, String(values.start))
      if (t?.unit === 'Days') values.quantity = 1
      if (t?.approval === 'Automatic') {
        values.status = 'Approved'
        values.approver = 'Automatic'
      }
    }
  }
  if (
    key === 'types' &&
    id &&
    (s.types[index].unit !== values.unit || s.types[index].allocation !== values.allocation)
  )
    check(
      ![...s.requests, ...s.allocations].some((x) => x.type === id),
      'Create a new type to change units or allocation policy after use.',
    )
  if (key === 'contracts' && id)
    check(
      !s.runs.some((run) =>
        run.slips.some((p) => p.contract === id && p.employee !== values.employee),
      ),
      'This contract already belongs to a payroll record.',
    )
  const row = { ...schemas[key].parse(values), id: id || uid() }
  // One version per India calendar date. Never accept client-supplied revision history.
  if (index >= 0 && (key === 'schedules' || key === 'types')) {
    const previous = s[key][index]
    const history = [...(previous.history ?? [])]
    const current = { until: today, value: schemas[key].parse(previous) }
    Object.assign(row, {
      history: history.at(-1)?.until === today ? history : [...history, current],
    })
  }
  if (key === 'requests') request(s, row as RecordOf<'requests'>)
  if (key === 'rules') {
    const rule = row as RecordOf<'rules'>
    const names = [
      ...variables,
      ...s.rules
        .filter((r) => r.structure === rule.structure && r.sequence < rule.sequence && r.id !== id)
        .map((r) => r.code),
    ]
    if (rule.method === 'Formula')
      formula(rule.value, new Map(names.map((n) => [n, new Decimal(1)])))
    if (rule.method === 'Percentage')
      check(
        names.includes(rule.base),
        'Choose a built-in variable or a rule earlier in the sequence.',
      )
  }
  if (index === -1) (rows as (typeof row)[]).unshift(row)
  else rows[index] = row
  return row.id
}
