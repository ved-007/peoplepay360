import { z } from 'zod'
export const roles = [
  'Employee',
  'HR Manager',
  'HR Payroll User',
  'HR Payroll Manager',
  'Admin',
] as const
export const kinds = ['Full-time', 'Part-time', 'Contract', 'Intern'] as const
export const categories = [
  'Basic',
  'Allowance',
  'Gross',
  'Deduction',
  'Contribution',
  'Net',
] as const
export const weekdays = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
]
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/)
const label = z.string().trim().min(1).max(100)
const note = z.string().trim().max(500).default('')
const email = z.email().max(180).toLowerCase()
const amount = z.coerce.number().positive().max(100000000).multipleOf(0.01)
const date = z.iso
  .date()
  .min(10)
  .refine((s) => s >= '1900-01-01' && s < '2200-01-01', 'Choose a year from 1900 to 2199')
const time = z.iso.time({ precision: -1 })
const range = { start: date, end: date }
const person = { employee: id }
const active = { active: z.boolean() }
const decision = {
  ...person,
  ...range,
  type: id,
  reason: note,
  status: z.enum(['Pending', 'Approved', 'Refused']),
  approver: note,
}
const job = { department: id, position: label, schedule: id, kind: z.enum(kinds) }
const shift = z.object({
  day: z.coerce.number().int().min(0).max(6),
  start: time,
  end: time,
  rest: z.coerce.number().int().min(0).max(720),
})
export const schemas = {
  departments: z.object({ name: label }),
  schedules: z.object({
    name: label,
    type: z.enum(['Standard', 'Flexible', 'Shift']),
    days: z.array(shift).min(1).max(7),
    ...active,
  }),
  employees: z.object({
    name: label,
    email,
    ...job,
    manager: id.or(z.literal('')),
    location: note,
    phone: note,
    bank: z.string().regex(/^(\d{4})?$/, 'Use the last four digits only'),
    ...active,
  }),
  contracts: z.object({
    ...person,
    ...job,
    start: date,
    end: date.or(z.literal('')),
    wage: amount,
    structure: id,
    ...active,
    notes: note,
  }),
  attendance: z.object({
    ...person,
    date,
    in: time.or(z.literal('')),
    out: time.or(z.literal('')),
    notes: note,
    manual: z.boolean(),
    openedAt: z.number().int().optional(),
  }),
  types: z.object({
    name: label,
    unit: z.enum(['Days', 'Hours']),
    allocation: z.boolean(),
    approval: z.enum(['Manager', 'Automatic']),
    paid: z.boolean(),
    ...active,
  }),
  allocations: z.object({ ...decision, quantity: amount }),
  requests: z.object({
    ...decision,
    quantity: amount,
    allocation: z.string().max(64),
    charges: z.array(z.object({ allocation: id, quantity: amount })).optional(),
  }),
  structures: z.object({ name: label, ...active }),
  rules: z.object({
    structure: id,
    name: label,
    code: z.string().regex(/^[A-Z][A-Z0-9_]{0,30}$/, 'Use an uppercase code'),
    sequence: z.coerce.number().int().min(1).max(9999),
    category: z.enum(categories),
    method: z.enum(['Fixed', 'Percentage', 'Formula']),
    value: z.string().trim().min(1).max(200),
    base: z.string().max(32).default('WAGE'),
  }),
  users: z.object({ ...person, email, roles: z.array(z.enum(roles)).min(1).max(5), ...active }),
}
export const scopeSchema = z.object({
  ...range,
  structure: id,
  kind: z.enum(kinds).or(z.literal('')),
  department: id.or(z.literal('')),
})
export type Scope = z.infer<typeof scopeSchema>
export type Key = keyof typeof schemas
type Revision<K extends 'schedules' | 'types'> = {
  until: string
  value: z.infer<(typeof schemas)[K]>
}
export type RecordOf<K extends Key> = z.infer<(typeof schemas)[K]> & { id: string } & (K extends
    'schedules' | 'types'
    ? { history?: Revision<K>[] }
    : {})
export type Employee = RecordOf<'employees'>
export type User = RecordOf<'users'>
export type Schedule = RecordOf<'schedules'>
export type Rule = RecordOf<'rules'>
export type Line = {
  name: string
  code: string
  category: Rule['category']
  amount: number
  expression: string
}
export type Slip = {
  id: string
  employee: string
  contract: string
  name: string
  departmentId: string
  department: string
  kind: string
  position: string
  email: string
  bank: string
  wage: number
  days: number
  expected: number
  hours: number
  unpaid: number
  lines: Line[]
  warnings: string[]
  net: number
  gross: number
  delivery?: string
}
export type Run = Scope & {
  id: string
  name: string
  structureName: string
  status: 'Draft' | 'Computed' | 'Validated' | 'Paid'
  slips: Slip[]
  paidAt?: string
}
export type State = { [K in Key]: RecordOf<K>[] } & { runs: Run[] }
export type ScopedState = State & {
  workPatterns?: Pick<RecordOf<'contracts'>, 'employee' | 'schedule' | 'start' | 'end'>[]
}
export type View = ScopedState & {
  serverTime: number
  me: User
  minPasswordLength: number
  managerName: string
  version: number
  today: string
  mail: string
  activity: { at: string; actor: string; action: string; record: string }[]
}
export function rank(u: User) {
  return Math.max(...u.roles.map((r) => roles.indexOf(r)))
}
export const blank = (): State => ({
  employees: [],
  departments: [],
  schedules: [],
  contracts: [],
  attendance: [],
  types: [],
  allocations: [],
  requests: [],
  structures: [],
  rules: [],
  users: [],
  runs: [],
})
export const iso = (d: Date) => d.toISOString().slice(0, 10)
export const plus = (day: string, n: number) => iso(new Date(Date.parse(day) + 86400000 * n))
export const monthStart = (day: string, n = 0) =>
  iso(new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1 + n, 1)))
export const monthEnd = (day: string) => plus(monthStart(day, 1), -1)
export const format = (
  day: string,
  opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' },
) => (day ? new Date(day).toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' }) : 'Ongoing')
export const monthName = (day: string) => format(day, { month: 'long', year: 'numeric' })
export const overlaps = (a: { start: string; end: string }, b: { start: string; end: string }) =>
  a.start <= (b.end || '9999') && b.start <= (a.end || '9999')
export const minutes = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3)
export const round = (n: number) => Math.round(n * 100) / 100
export const duration = (s: Schedule['days'][number]) => minutes(s.end) - minutes(s.start) - s.rest
export const weekly = (s: Schedule) => round(s.days.reduce((n, d) => n + duration(d), 0) / 60)
export function calendar(start: string, end: string) {
  const result: string[] = []
  for (let d = start; d <= end; d = plus(d, 1)) result.push(d)
  return result
}
export function contractAt(s: State, employee: string, day: string) {
  return s.contracts.find(
    (c) => c.employee === employee && c.active && c.start <= day && (!c.end || c.end >= day),
  )
}
export function patternAt(schedule: Schedule, date: string) {
  return schedule.history?.find((x) => date < x.until)?.value ?? schedule
}
export function policyAt(type: RecordOf<'types'>, date: string) {
  return type.history?.find((x) => date < x.until)?.value ?? type
}
export function shiftFor(s: ScopedState, employee: string, date: string) {
  const schedule =
    s.workPatterns?.find(
      (c) => c.employee === employee && c.start <= date && (!c.end || c.end >= date),
    )?.schedule ||
    contractAt(s, employee, date)?.schedule ||
    s.employees.find((e) => e.id === employee)?.schedule
  const record = s.schedules.find((x) => x.id === schedule)
  return record && patternAt(record, date).days.find((x) => x.day === new Date(date).getUTCDay())
}
export function workedSeconds(
  day: Schedule['days'][number] | undefined,
  start: string,
  end: string,
  elapsed: number,
) {
  const full = day && minutes(start) <= minutes(day.start) && minutes(end) >= minutes(day.end)
  const rest = day && (full || minutes(end) - minutes(start) > 360) ? day.rest * 60 : 0
  return Math.max(0, elapsed - rest)
}
export function punchInfo(s: State, a: RecordOf<'attendance'>) {
  const day = shiftFor(s, a.employee, a.date)
  const elapsed = a.out && a.in ? minutes(a.out) - minutes(a.in) : 0
  const worked = workedSeconds(day, a.in, a.out, elapsed * 60) / 60
  const status = !a.in
    ? 'Absent'
    : !a.out
      ? 'Checked in'
      : day && minutes(a.in) > minutes(day.start)
        ? 'Late'
        : 'Present'
  return {
    status,
    hours: round(worked / 60),
    overtime: round(Math.max(0, worked - (day ? duration(day) : 0)) / 60),
  }
}
// Pre-split requests stored a single allocation ID. Keep them readable without rewriting history.
export function leaveCharges(r: RecordOf<'requests'>) {
  return r.charges ?? (r.allocation ? [{ allocation: r.allocation, quantity: r.quantity }] : [])
}
export function balance(s: State, a: RecordOf<'allocations'>) {
  const taken = round(
    s.requests
      .filter((r) => r.status === 'Approved')
      .flatMap(leaveCharges)
      .reduce((n, charge) => n + (charge.allocation === a.id ? charge.quantity : 0), 0),
  )
  return { taken, remaining: a.status === 'Approved' ? round(a.quantity - taken) : 0 }
}
export function availableLeave(
  s: State,
  employee: string,
  type: string,
  start: string,
  end: string,
) {
  const funds = s.allocations
    .filter(
      (a) =>
        a.employee === employee &&
        a.type === type &&
        a.status === 'Approved' &&
        a.start <= start &&
        a.end >= end &&
        start <= end,
    )
    .map((a) => ({ id: a.id, end: a.end, remaining: balance(s, a).remaining }))
    .filter((a) => a.remaining > 0)
    .sort((a, b) => a.end.localeCompare(b.end) || a.id.localeCompare(b.id))
  return { funds, total: round(funds.reduce((sum, a) => sum + a.remaining, 0)) }
}
export function conflictingRun(s: State, scope: Scope, employee: string, ignore = '') {
  return s.runs.find(
    (r) => r.id !== ignore && overlaps(r, scope) && r.slips.some((p) => p.employee === employee),
  )
}
export function eligibility(s: State, scope: Scope, e: Employee, ignore = '') {
  const c = contractAt(s, e.id, scope.start)
  if (!e.active) return 'Inactive employee'
  if (!c || (c.end && c.end < scope.end)) return 'No contract covering the period'
  if (c.structure !== scope.structure) return 'Different salary structure'
  if (
    (scope.kind && scope.kind !== c.kind) ||
    (scope.department && scope.department !== c.department)
  )
    return 'Outside scope'
  if (conflictingRun(s, scope, e.id, ignore)) return 'Duplicate payslip'
  return ''
}
