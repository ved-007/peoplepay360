import {
  workedSeconds,
  calendar,
  contractAt,
  minutes,
  overlaps,
  punchInfo,
  shiftFor,
  type ScopedState,
  type RecordOf,
  type Slip,
  type Scope,
  type Run,
} from './model.ts'

export function averagePerEmployee(slips: Slip[]) {
  const people = new Set(slips.map((p) => p.employee))
  const total = slips.reduce((n, p) => n + Math.round(p.net * 100), 0)
  return people.size ? Math.round(total / people.size) / 100 : 0
}

export function duplicateRuns(runs: Run[], matches: (p: Slip) => boolean) {
  const seen = new Map<string, Run[]>()
  const issues: { employee: string; first: Run; other: Run }[] = []
  // Runs are stored newest first. Link to the earlier reservation.
  for (const run of runs.toReversed()) {
    for (const p of run.slips) {
      if (!matches(p)) continue
      const prior = seen.get(p.employee) ?? []
      const other = prior.find((r) => overlaps(r, run))
      if (other) issues.push({ employee: p.name, first: run, other })
      prior.push(run)
      seen.set(p.employee, prior)
    }
  }
  return issues
}
type Range = Omit<Scope, 'structure'>
export function attendanceReport(s: ScopedState, today: string, range: Range) {
  const { start, end, kind, department } = range
  const people = new Map(s.employees.map((e) => [e.id, e]))
  function selected(employee: string, date: string) {
    const job = contractAt(s, employee, date) ?? people.get(employee)
    return job && (!kind || kind === job.kind) && (!department || department === job.department)
  }
  const entries = s.attendance
    .filter(
      (a) => a.date >= start && a.date <= end && a.date <= today && selected(a.employee, a.date),
    )
    .map((a) => ({ ...a, ...punchInfo(s, a) }))
  const recorded = new Set(entries.map((a) => a.employee + '/' + a.date))
  const wholeDays = new Set(s.types.filter((t) => t.unit === 'Days').map((t) => t.id))
  const approved = s.requests.filter(
    (r) => r.status === 'Approved' && wholeDays.has(r.type) && overlaps(r, range),
  )
  let expected = 0,
    covered = 0
  const dates = calendar(start, end < today ? end : today)
  for (const e of s.employees) {
    const patterns = s.workPatterns ?? s.contracts.filter((c) => c.active)
    const hasContract = patterns.some((c) => c.employee === e.id)
    for (const date of dates) {
      if (!selected(e.id, date)) continue
      if (
        hasContract
          ? !patterns.some(
              (c) => c.employee === e.id && c.start <= date && (!c.end || date <= c.end),
            )
          : !e.active
      )
        continue
      if (!shiftFor(s, e.id, date)) continue
      if (approved.some((r) => r.employee === e.id && r.start <= date && date <= r.end)) continue
      expected++
      if (recorded.has(e.id + '/' + date)) covered++
    }
  }
  const overdue = entries.filter((a) => a.status === 'Checked in' && a.date < today)
  const open = entries.filter((a) => a.status === 'Checked in' && a.date === today).length
  return {
    entries,
    expected,
    covered,
    overdue,
    open,
    coverage: expected ? Math.round((covered / expected) * 100) : null,
  }
}
export function clockTotals(
  s: ScopedState,
  punch: RecordOf<'attendance'> | undefined,
  indiaTime: string,
) {
  if (!punch?.in) return { elapsed: 0, worked: 0 }
  const end = punch.out || indiaTime.slice(0, 5)
  const seconds = punch.out ? 0 : Number(indiaTime.slice(6, 8))
  const elapsed = Math.max(0, (minutes(end) - minutes(punch.in)) * 60 + seconds)
  const shift = shiftFor(s, punch.employee, punch.date)
  return { elapsed, worked: workedSeconds(shift, punch.in, end, elapsed) }
}
export function clockText(seconds: number) {
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}
