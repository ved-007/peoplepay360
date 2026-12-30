import { Decimal } from 'decimal.js'
import {
  calendar,
  patternAt,
  policyAt,
  contractAt,
  duration,
  eligibility,
  monthEnd,
  monthStart,
  monthName,
  overlaps,
  punchInfo,
  round,
  scopeSchema,
  shiftFor,
  type Employee,
  type State,
  type Scope,
  type Run,
  type Slip,
  type Rule,
  type Line,
} from '../shared/model.ts'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'

export class Problem extends Error {}
export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Problem(message)
}
export const uid = () => randomUUID()
export const variables = [
  'WAGE',
  'MONTHLY',
  'DAYS',
  'EXPECTED',
  'HOURS',
  'OVERTIME',
  'UNPAID',
  'EARNINGS',
  'DEDUCTIONS',
  'CONTRIBUTIONS',
]

// Arithmetic only. Identifiers can reference inputs and already-computed rules.
export function formula(source: string, env: Map<string, Decimal>): Decimal {
  const tokens = source.match(/[A-Z][A-Z_0-9]*|\d+(?:\.\d+)?|[^\s]/g) ?? []
  let i = 0
  function atom(): Decimal {
    const t = tokens[i++]
    if (t === '(') {
      const n = sum()
      check(tokens[i++] === ')', 'Missing closing parenthesis')
      return n
    }
    if (t === '-') return atom().neg()
    if (t && /^\d/.test(t)) return new Decimal(t)
    const value = env.get(t)
    check(value, 'Unknown or out-of-order input ' + (t || 'at end of formula'))
    return value
  }
  function product() {
    let n = atom()
    while (['*', '/'].includes(tokens[i])) {
      const op = tokens[i++],
        v = atom()
      check(op !== '/' || !v.isZero(), 'Cannot divide by zero')
      n = op === '*' ? n.mul(v) : n.div(v)
    }
    return n
  }
  function sum() {
    let n = product()
    while (['+', '-'].includes(tokens[i]))
      n = tokens[i++] === '+' ? n.add(product()) : n.sub(product())
    return n
  }
  const result = sum()
  check(i === tokens.length, 'Unexpected symbol in formula')
  return result
}

export function calculate(rules: Rule[], inputs: Record<string, number | Decimal>) {
  const env = new Map(variables.map((k) => [k, new Decimal(inputs[k] ?? 0)]))
  const lines: Line[] = []
  // Later rules can use earlier results, so sequence matters.
  const ordered = rules.slice().sort((a, b) => a.sequence - b.sequence)
  for (const rule of ordered) {
    const { name, category, code, value, method, base } = rule
    check(!env.has(code), 'Duplicate or reserved rule code ' + code)
    let amount: Decimal
    if (method === 'Formula') amount = formula(value, env)
    else {
      check(/^\d+(\.\d+)?$/.test(value), 'Use a positive number for ' + name)
      amount = new Decimal(value)
      if (method === 'Percentage') {
        const v = env.get(base)
        check(v, 'Missing or out-of-order base ' + base)
        amount = amount.mul(v).div(100)
      }
    }
    amount = amount.toDecimalPlaces(2)
    check(
      amount.isFinite() && amount.abs().lt(1e10) && !amount.isNegative(),
      'Invalid or negative amount for ' + name,
    )
    // Save the rounded amount for later rules and update its category total.
    env.set(code, amount)
    const bucket = {
      Basic: 'EARNINGS',
      Allowance: 'EARNINGS',
      Deduction: 'DEDUCTIONS',
      Contribution: 'CONTRIBUTIONS',
      Net: '',
      Gross: '',
    }[category]
    if (bucket) env.set(bucket, env.get(bucket)!.add(amount))
    lines.push({
      name,
      code,
      category,
      amount: amount.toNumber(),
      expression: method === 'Percentage' ? value + '% of ' + base : value,
    })
  }
  // Check that gross and take-home pay match earnings and deductions.
  for (const cat of ['Basic', 'Gross', 'Net'])
    check(
      lines.filter((x) => x.category === cat).length === 1,
      'Configure one ' + cat + ' rule before computing.',
    )
  check(lines.at(-1)?.category === 'Net', 'Net must be the last rule.')
  const gross = lines.find((x) => x.category === 'Gross')!.amount,
    net = lines.at(-1)!.amount
  check(env.get('EARNINGS')!.eq(gross), 'Gross must equal Basic plus allowances.')
  check(
    new Decimal(gross).sub(env.get('DEDUCTIONS')!).eq(net),
    'Net must equal Gross minus deductions. Contributions are employer costs.',
  )
  return { lines, gross, net }
}
function makeSlip(
  s: State,
  scope: Scope,
  e: Employee,
  compute: boolean,
  runId: string,
  slipId: string = uid(),
): Slip {
  const issue = eligibility(s, scope, e, runId)
  check(!issue, e.name + ' — ' + issue)
  const c = contractAt(s, e.id, scope.start)!
  const schedule = s.schedules.find((x) => x.id === c.schedule)!
  const scheduled = (day: string) =>
    patternAt(schedule, day).days.some((x) => x.day === new Date(day).getUTCDay())
  // Count scheduled workdays in the whole month and in the selected pay period.
  const full = calendar(monthStart(scope.start), monthEnd(scope.start)).filter(scheduled)
  const period = full.filter((d) => d >= scope.start && d <= scope.end)
  check(period.length, 'Choose a period with scheduled working days for ' + e.name)
  const punches = s.attendance.filter(
    (a) => a.employee === e.id && a.date >= scope.start && a.date <= scope.end,
  )
  // Use completed attendance entries to total days, hours, and overtime.
  const closed = punches.filter((x) => x.out)
  const hours = round(closed.reduce((n, x) => n + punchInfo(s, x).hours, 0))
  const overtime = round(closed.reduce((n, x) => n + punchInfo(s, x).overtime, 0))
  const days = closed.length
  const leave = s.requests.filter(
    (r) => r.employee === e.id && r.status === 'Approved' && overlaps(r, scope),
  )
  // Count approved unpaid leave in workdays, including partial days for hourly leave.
  let unpaid = new Decimal(0)
  for (const r of leave) {
    const type = s.types.find((t) => t.id === r.type)!
    if (type.unit === 'Days') {
      unpaid = unpaid.add(
        period.filter((d) => d >= r.start && d <= r.end && !policyAt(type, d).paid).length,
      )
    } else {
      if (policyAt(type, r.start).paid) continue
      const shift = shiftFor(s, e.id, r.start)
      check(
        shift && r.quantity * 60 <= duration(shift),
        'Review unpaid hours for ' + e.name + ' on ' + r.start + ' after the schedule change.',
      )
      unpaid = unpaid.add(new Decimal(r.quantity).mul(60).div(duration(shift)))
    }
  }
  // Prorate monthly wage by the share of scheduled workdays in the pay period.
  const wage = new Decimal(c.wage).mul(period.length).div(full.length).toDecimalPlaces(2).toNumber()
  const warnings: string[] = []
  if (!e.bank) warnings.push('Missing bank details')
  if (punches.some((a) => a.in && !a.out)) warnings.push('Missing check-out')
  if (!days) warnings.push('No completed attendance')
  if (s.requests.some((r) => r.employee === e.id && overlaps(r, scope) && r.status === 'Pending'))
    warnings.push('Pending leave')
  // Drafts show inputs and warnings. Computing applies the salary rules.
  const result = compute
    ? calculate(
        s.rules.filter((r) => r.structure === scope.structure),
        {
          WAGE: wage,
          MONTHLY: c.wage,
          DAYS: days,
          EXPECTED: period.length,
          HOURS: hours,
          OVERTIME: overtime,
          UNPAID: unpaid,
        },
      )
    : { lines: [], gross: 0, net: 0 }
  return {
    id: slipId,
    employee: e.id,
    contract: c.id,
    name: e.name,
    departmentId: c.department,
    department: s.departments.find((d) => d.id === c.department)!.name,
    kind: c.kind,
    position: c.position,
    email: e.email,
    bank: e.bank,
    wage,
    days,
    expected: period.length,
    hours,
    unpaid: unpaid.toNumber(),
    warnings,
    ...result,
  }
}
function prepareRun(s: State, data: unknown, previous?: Run) {
  const { employees, ...scope } = scopeSchema
    .extend({ employees: z.array(z.string()).min(1) })
    .parse(data)
  check(
    scope.start <= scope.end && scope.start.slice(0, 7) === scope.end.slice(0, 7),
    'Choose an ordered period within one month.',
  )
  check(new Set(employees).size === employees.length, 'Duplicate employee selection.')
  const structure = s.structures.find((x) => x.id === scope.structure && x.active)
  check(structure, 'Choose an active structure.')
  const id = previous?.id ?? uid()
  const slips = employees.map((emp) => {
    const e = s.employees.find((x) => x.id === emp)
    check(e, 'Employee not found.')
    const existing = previous?.slips.find((p) => p.employee === emp)
    return makeSlip(s, scope, e, false, id, existing?.id)
  })
  const run: Run = {
    ...scope,
    id,
    name: monthName(scope.start),
    structureName: structure.name,
    status: 'Draft',
    slips,
  }
  return run
}
export function createRun(s: State, data: unknown) {
  const run = prepareRun(s, data)
  s.runs.unshift(run)
  return run
}
export function editRun(s: State, run: Run, data: unknown, canRemove: boolean) {
  check(['Draft', 'Computed'].includes(run.status), 'Finalized runs are locked.')
  const replacement = prepareRun(s, data, run)
  check(
    canRemove ||
      run.slips.every((p) => replacement.slips.some((next) => next.employee === p.employee)),
    'Only a payroll manager or administrator can remove employees from a run.',
  )
  // Only replace after every employee has passed eligibility. Discard all stale amounts.
  Object.assign(run, replacement)
}
export function processRun(s: State, run: Run, action: string, when: string) {
  if (action === 'pay') {
    check(run.status === 'Validated', 'Validate the run first.')
    run.status = 'Paid'
    run.paidAt = when
    return
  }
  check(['Draft', 'Computed'].includes(run.status), 'Finalized runs are locked.')
  check(
    s.structures.some((x) => x.id === run.structure && x.active),
    'The salary structure is inactive.',
  )
  const computed = run.slips.map((p) => {
    const e = s.employees.find((x) => x.id === p.employee)
    check(e, 'Missing employee')
    return makeSlip(s, run, e, true, run.id, p.id)
  })
  // Recalculate before approval to check that reviewed payslips are still current.
  if (action === 'validate') {
    check(run.status === 'Computed', 'Compute the run first.')
    check(
      JSON.stringify(computed) === JSON.stringify(run.slips),
      'Inputs have changed. Recompute and review this run.',
    )
    check(
      computed.every((p) => p.bank),
      'Complete missing bank details and recompute.',
    )
    run.status = 'Validated'
  } else {
    check(action === 'compute', 'Unknown payroll action.')
    run.slips = computed
    run.status = 'Computed'
  }
}
