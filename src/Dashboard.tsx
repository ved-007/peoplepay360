import { useRef, useState } from 'react'
import { useGSAP } from '@gsap/react'
import { gsap } from 'gsap'
import {
  Plus,
  ArrowUpRight,
  FileText,
  Wallet,
  Palmtree,
  ChevronRight,
  TriangleAlert,
  Clock3,
  CalendarCheck,
  SlidersHorizontal,
  CircleCheck,
  Download,
  ArrowDownRight,
} from 'lucide-react'
import {
  balance,
  format,
  kinds,
  monthEnd,
  monthName,
  monthStart,
  overlaps,
  round,
  calendar,
  shiftFor,
  contractAt,
  type View,
  type Slip,
  type RecordOf,
} from '../shared/model'
import { Badge, Person, Title, Table, link, money, useApp, go } from './ui'
import { MonthPicker } from './MonthPicker'
import { Coast } from './Coast'
import { averagePerEmployee, attendanceReport, duplicateRuns } from '../shared/reporting'

function Trend({ values, months }: { values: number[]; months: string[] }) {
  const [focus, set] = useState<number | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const high = Math.max(...values, 1),
    step =
      Math.ceil(high / 4 / 10 ** Math.max(0, Math.floor(Math.log10(high)) - 1)) *
      10 ** Math.max(0, Math.floor(Math.log10(high)) - 1)
  const points = values.map((v, i) => ({
    x: i * 100,
    y: 168 - (160 * v) / (step * 4),
  }))
  const path = points.reduce(
    (d, p, i) =>
      !i
        ? 'M0 ' + p.y
        : d +
          ' C' +
          (p.x - 52) +
          ' ' +
          points[i - 1].y +
          ' ' +
          (p.x - 48) +
          ' ' +
          p.y +
          ' ' +
          p.x +
          ' ' +
          p.y,
    '',
  )
  useGSAP(
    () => {
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        gsap.fromTo(
          '.trendline',
          { clipPath: 'inset(0 100% 0 0)' },
          {
            clipPath: 'inset(0 0% 0 0)',
            duration: 0.65,
            ease: 'power2.out',
            clearProps: 'clipPath',
          },
        )
    },
    { scope: ref, dependencies: [path], revertOnUpdate: true },
  )
  const tick = (v: number) =>
    v >= 100000
      ? '₹' + round(v / 100000) + 'L'
      : v >= 1000
        ? '₹' + round(v / 1000) + 'k'
        : money(v)
  return (
    <div className="trend" ref={ref}>
      {[0, 1, 2, 3, 4].map((n) => (
        <div className="gridline" key={n} style={{ top: 8 + n * 40 + 'px' }}>
          <span>{tick((4 - n) * step)}</span>
        </div>
      ))}
      <svg className="trendline" viewBox="0 0 500 168" preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id="shade" x2="0" y2="1">
            <stop stopColor="#32bc99" stopOpacity=".28" />
            <stop offset="1" stopColor="#32bc99" stopOpacity=".01" />
          </linearGradient>
        </defs>
        <path fill="url(#shade)" d={path + ' L500 168 H0Z'} />
        <path
          className="line"
          fill="none"
          stroke="#0b907e"
          strokeWidth="3"
          vectorEffect="non-scaling-stroke"
          d={path}
        />
      </svg>
      {points.map(({ x, y }, i) => (
        <div className="point" style={{ left: x / 5 + '%', top: y }} key={i}>
          <button
            aria-label={monthName(months[i]) + ' ' + money(values[i])}
            onMouseEnter={() => set(i)}
            onFocus={() => set(i)}
            onMouseLeave={() => set(null)}
            onBlur={() => set(null)}
            onClick={() => set(i)}
          >
            <i />
          </button>
          {focus === i && <b className={i === 5 ? 'last' : ''}>{money(values[i])}</b>}
          <span style={{ top: 181 - y }}>{format(months[i], { month: 'short' })}</span>
        </div>
      ))}
    </div>
  )
}
function sum(list: number[]) {
  return round(list.reduce((a, b) => a + b, 0))
}
function leaveQty(s: View, r: RecordOf<'requests'>, start: string, end: string) {
  if (s.types.find((t) => t.id === r.type)?.unit === 'Hours') return r.quantity
  if (r.start >= start && r.end <= end) return r.quantity
  return calendar(r.start < start ? start : r.start, r.end > end ? end : r.end).filter((d) =>
    shiftFor(s, r.employee, d),
  ).length
}
export function Alerts({
  ids,
  start,
  end,
  report,
  matches,
}: {
  ids?: string[]
  start?: string
  end?: string
  report?: ReturnType<typeof attendanceReport>
  matches?: (p: Slip) => boolean
}) {
  const { s, level } = useApp()
  const people = ids || s.employees.map((e) => e.id)
  const period = {
    start: start || monthStart(s.today),
    end: end || monthEnd(s.today),
  }
  const alerts: [string, string][] = []
  const { overdue, expected, covered } =
    report ?? attendanceReport(s, s.today, { ...period, kind: '', department: '' })
  if (overdue.length)
    alerts.push([
      overdue.length + ' overdue check-out' + (overdue.length === 1 ? '' : 's'),
      link('attendance', overdue[0].id),
    ])
  if (expected > covered)
    alerts.push([
      expected - covered + ' scheduled shifts without records',
      link('attendance'),
    ])
  const requests = s.requests.filter(
    (r) =>
      people.includes(r.employee) &&
      r.status === 'Pending' &&
      (!start || overlaps(period, r)),
  )
  if (requests.length)
    alerts.push([requests.length + ' time off requests pending', link('requests')])
  if (level) {
    const contracts = s.contracts.filter(
      (c) =>
        c.active &&
        people.includes(c.employee) &&
        c.end &&
        c.end >= period.start &&
        c.end <= period.end,
    )
    if (contracts.length)
      alerts.push([contracts.length + ' contracts ending this month', link('contracts')])
    const missing = s.employees.filter(
      (e) => e.active && people.includes(e.id) && !contractAt(s, e.id, period.start),
    )
    if (missing.length)
      alerts.push([missing.length + ' without a contract at period start', link('contracts')])
  }
  if (level >= 2) {
    for (const issue of duplicateRuns(
      s.runs.filter((r) => overlaps(r, period)),
      matches ?? (() => true),
    )) {
      alerts.push([
        issue.employee + ' · Duplicate payslip · Open existing run',
        link('runs', issue.other.id),
      ])
    }
    for (const e of s.employees.filter((e) => e.active && people.includes(e.id) && !e.bank))
      alerts.push([e.name + ' needs bank details', link('employees', e.id)])
    for (const r of s.runs.filter((r) => r.status !== 'Paid' && overlaps(period, r))) {
      const slips = r.slips.filter(matches ?? ((p) => people.includes(p.employee)))
      if (slips.length)
        alerts.push([
          r.name +
            ' · ' +
            r.status +
            ' · ' +
            slips.filter((x) => x.warnings.length).length +
            ' with warnings',
          link('runs', r.id),
        ])
    }
  }
  return (
    <div className="alerts">
      {alerts.length ? (
        alerts.map(([label, url], i) => (
          <a key={i} href={url}>
            <TriangleAlert />
            {label}
            <ChevronRight />
          </a>
        ))
      ) : (
        <p className="clear-state">
          <CircleCheck aria-hidden="true" /> No pending reviews for this selection.
        </p>
      )}
    </div>
  )
}
export function Dashboard() {
  const { s, level, page } = useApp()
  const [start, when] = useState(monthStart(s.today)),
    [department, dep] = useState(''),
    [kind, type] = useState('')
  const end = monthEnd(start),
    range = { start, end },
    pay = level >= 2 && page !== 'leave',
    reports = page === 'reports',
    leave = page === 'leave'
  const ids = s.employees
    .filter((e) => {
      const c = contractAt(s, e.id, start)
      return (
        (!department || (c?.department || e.department) === department) &&
        (!kind || (c?.kind || e.kind) === kind)
      )
    })
    .map((e) => e.id)
  const selected = (x: { employee: string }) => ids.includes(x.employee)
  const match = (p: Slip) =>
    (!department || p.departmentId === department) && (!kind || p.kind === kind)
  const runs = s.runs.filter(
    (r) => r.start.slice(0, 7) === start.slice(0, 7) && r.slips.some(match),
  )
  const slips = runs.flatMap((r) => r.slips.filter(match))
  const paid = runs.filter((r) => r.status === 'Paid').flatMap((r) => r.slips.filter(match))
  const pays = (month: string) =>
    sum(
      s.runs
        .filter((r) => r.status === 'Paid' && monthStart(r.start) === month)
        .flatMap((r) => r.slips.filter(match).map((p) => p.net)),
    )
  const months = Array.from({ length: 6 }, (_, i) => monthStart(start, i - 5)),
    values = months.map(pays)
  const net = values[5],
    delta = values[4] ? round((net / values[4] - 1) * 100) : null
  const report = attendanceReport(s, s.today, {
    start,
    end,
    department,
    kind: kind as '' | (typeof kinds)[number],
  })
  const { entries, open, overdue, expected, covered, coverage } = report
  const requests = s.requests.filter((r) => selected(r) && overlaps(r, range))
  const days = sum(
    requests
      .filter(
        (r) =>
          r.status === 'Approved' && s.types.find((t) => t.id === r.type)?.unit === 'Days',
      )
      .map((r) => leaveQty(s, r, start, end)),
  )
  const pending = requests.filter((r) => r.status === 'Pending')
  const allocations = s.allocations.filter(
    (a) => selected(a) && a.status === 'Approved' && overlaps(range, a),
  )
  const present = entries.filter((x) => x.status === 'Present').length,
    late = entries.filter((x) => x.status === 'Late').length,
    absent = entries.filter((x) => x.status === 'Absent').length
  const n = entries.length || 1,
    health = entries.length ? Math.round((100 * (present + late)) / n) + '%' : '—'
  const segments = [
    ['Present', present],
    ['Late', late],
    ['Absent', absent],
    ['On shift', open],
    ['Overdue', overdue.length],
  ] as const
  const groups = s.departments
    .filter((d) => !department || d.id === department)
    .map((d) => ({
      name: d.name,
      count: s.employees.filter(
        (e) =>
          e.active &&
          ids.includes(e.id) &&
          (contractAt(s, e.id, start)?.department || e.department) === d.id,
      ).length,
      value: sum(paid.filter((p) => p.departmentId === d.id).map((p) => p.net)),
    }))
    .sort((a, b) => b.value - a.value)
  const self = s.employees.find((e) => e.id === s.me.employee)!
  function exportReport() {
    const rows = [
      ['Month', 'Department', 'Active employees', ...(pay ? ['Net salary paid (INR)'] : [])],
      ...groups.map((g) => [start.slice(0, 7), g.name, g.count, ...(pay ? [g.value] : [])]),
    ]
    const csv = rows
      .map((r) =>
        r
          .map(
            (v) =>
              '"' +
              String(v)
                .replace(/^([=+@-])/, "'$1")
                .replaceAll('"', '""') +
              '"',
          )
          .join(','),
      )
      .join('\r\n')
    const a = document.createElement('a')
    a.download = 'PeoplePay-' + start + '.csv'
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <>
      <Title
        title={
          leave
            ? 'Time off'
            : reports
              ? 'Reports'
              : pay
                ? 'Payroll dashboard'
                : level
                  ? 'HR dashboard'
                  : 'Welcome, ' + self.name.split(' ')[0]
        }

        sub={
          reports
            ? 'Compare departments and export a month of results.'
            : leave
              ? 'See requested time off, approvals, and remaining balances.'
              : pay
                ? 'Track payments, attendance, and exceptions for the selected month.'
                : level
                  ? 'Review your people, attendance, and time off in one place.'
                  : 'Review your own attendance and time off for the selected month.'
        }
      >
        {reports ? (
          <button className="primary" onClick={exportReport}>
            <Download />
            Export CSV
          </button>
        ) : (
          <a className="button primary" href={link(pay ? 'runs' : 'requests', 'new')}>
            <Plus />
            {pay ? 'New pay run' : 'New request'}
          </a>
        )}
      </Title>
      <div className="scope-bar" role="group" aria-label="Reporting filters">
        <div className="scope-caption">
          <SlidersHorizontal aria-hidden="true" />
          <strong>Report scope</strong>
        </div>
        <div className="scope-fields">
          <MonthPicker value={start} today={s.today} onChange={when} />
          {level > 0 && (
            <>
              <select
                aria-label="Department"
                value={department}
                onChange={(e) => dep(e.target.value)}
              >
                <option value="">All departments</option>
                {s.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Employee type"
                value={kind}
                onChange={(e) => type(e.target.value)}
              >
                <option value="">All types</option>
                {kinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </>
          )}
        </div>
      </div>
      <div className="snapshot-head">
        <h2>At a glance</h2>
        <span>{monthName(start)}</span>
      </div>
      <div className="metrics">
        <div className="salary">
          <Coast />
          <div className="metric-mark">
            <Wallet aria-hidden="true" />
          </div>
          <div>
            <span>
              {pay ? 'Net salary paid' : level ? 'Active employees' : 'Annual leave left'}
            </span>
            <b>
              {pay
                ? money(net)
                : level
                  ? groups.reduce((n, g) => n + g.count, 0)
                  : sum(
                      allocations
                        .filter((a) => a.type === 'annual')
                        .map((a) => balance(s, a).remaining),
                    ) + ' days'}
            </b>
            <small>
              {pay && delta !== null ? (
                <>
                  <strong>
                    {delta < 0 ? <ArrowDownRight /> : <ArrowUpRight />}
                    {Math.abs(delta)}%
                  </strong>{' '}
                  vs last month
                </>
              ) : (
                monthName(start)
              )}
            </small>
          </div>
        </div>
        {[
          [
            pay ? <FileText /> : <Clock3 />,
            pay ? 'Payslips generated' : 'Worked hours',
            pay ? slips.length : sum(entries.map((x) => x.hours)),
            pay
              ? paid.length + ' paid, ' + (slips.length - paid.length) + ' unpaid'
              : entries.length + ' attendance records',
          ],
          [
            pay ? <Wallet /> : <CalendarCheck />,
            pay ? 'Average salary' : 'Attendance health',
            pay ? money(averagePerEmployee(paid)) : health,
            pay ? 'Per paid employee' : present + late + ' completed entries',
          ],
          [
            <Palmtree />,
            'Approved time off',
            days + ' days',
            pending.length + ' pending requests',
          ],
        ].map(([icon, label, value, note], i) => (
          <div className="metric" key={i}>
            <div>
              <span className={'symbol ' + ['mint', 'lilac', 'apricot'][i]}>{icon}</span>
              {label}
            </div>
            <b>{value}</b>
            <small>{note}</small>
          </div>
        ))}
      </div>
      <div className="dashgrid">
        {pay && (
          <section className="panel chart">
            <div className="row">
              <h2>Net salary trend</h2>
              <span className="legend">Last 6 months</span>
            </div>
            <Trend values={values} months={months} />
          </section>
        )}
        {!pay && (
          <section className="panel chart">
            <div className="row">
              <h2>Leave balances</h2>
              <a href="#allocations">Allocations</a>
            </div>
            <Table
              headers={['Type', 'Allocated', 'Taken', 'Remaining']}
              rows={s.types
                .filter((t) => t.allocation)
                .map((t) => {
                  const a = allocations.filter((a) => a.type === t.id)
                  return [
                    t.name,
                    sum(a.map((x) => x.quantity)) + ' ' + t.unit.toLowerCase(),
                    sum(a.map((x) => balance(s, x).taken)),
                    sum(a.map((x) => balance(s, x).remaining)),
                  ]
                })}
            />
          </section>
        )}
        <section className="panel chart">
          <div className="row">
            <h2>Attendance overview</h2>
            <a className="square" aria-label="Open attendance" href="#attendance">
              <ArrowUpRight />
            </a>
          </div>
          <div className="attendance">
            <div
              className="ring"
              style={{
                background: entries.length
                  ? 'conic-gradient(#0d8977 0 ' +
                    (present / n) * 100 +
                    '%,#ffb569 0 ' +
                    ((present + late) / n) * 100 +
                    '%,#ef7976 0 ' +
                    ((present + late + absent) / n) * 100 +
                    '%,#8297a5 0 ' +
                    ((present + late + absent + open) / n) * 100 +
                    '%,#9368ab 0)'
                  : '#eaf0ee',
              }}
            >
              <div>
                <b>{health}</b>
                <small>Attendance</small>
              </div>
            </div>
            <div className="segments">
              {segments.map(([label, v], i) => (
                <div key={label}>
                  <i
                    style={{
                      background: ['#0d8977', '#ffb569', '#ef7976', '#8297a5', '#9368ab'][i],
                    }}
                  />
                  {label}
                  <strong>{v}</strong>
                </div>
              ))}
            </div>
          </div>
          <div
            className="coverage"
            title="Scheduled shifts with a record, including absences, through today. Full-day leave is excluded."
          >
            <span>
              Shift coverage <strong>{coverage === null ? '—' : coverage + '%'}</strong>
            </span>
            <span>
              {covered} of {expected} recorded
            </span>
          </div>
          <div className="summary">
            {sum(entries.map((e) => e.overtime))} h overtime{' '}
            <span>{entries.filter((e) => e.manual).length} manual entries</span>
          </div>
        </section>
        {pay && (
          <section className="panel chart">
            <div className="row">
              <h2>Salary by department</h2>
              <span className="muted">Net paid</span>
            </div>
            <div className="bars">
              {groups.map((g) => (
                <div key={g.name}>
                  <span>
                    {g.name} <small>({g.count})</small>
                  </span>
                  <div>
                    <i
                      style={{
                        width:
                          (groups[0].value ? (100 * g.value) / groups[0].value : 0) + '%',
                      }}
                    />
                  </div>
                  <strong>{money(g.value)}</strong>
                </div>
              ))}
            </div>
          </section>
        )}
        <section className="panel chart">
          <div className="row">
            <h2>Time off requests</h2>
            <a href="#requests">View all</a>
          </div>
          {pending.length ? (
            pending.slice(0, 4).map((r) => (
              <a className="request" key={r.id} href={link('requests', r.id)}>
                <Person
                  e={s.employees.find((e) => e.id === r.employee)!}
                  detail={
                    s.types.find((t) => t.id === r.type)?.name +
                    ' · ' +
                    format(r.start, { day: 'numeric', month: 'short' })
                  }
                />
                <Badge>{r.status}</Badge>
              </a>
            ))
          ) : (
            <p>No requests awaiting review.</p>
          )}
        </section>
        <section className="panel chart">
          <h2>Time off overview</h2>
          <Table
            headers={['Type', 'Approved', 'Pending', 'Balance']}
            rows={s.types.map((t) => {
              const req = requests.filter((r) => r.type === t.id)
              return [
                t.name,
                sum(
                  req
                    .filter((r) => r.status === 'Approved')
                    .map((r) => leaveQty(s, r, start, end)),
                ) +
                  ' ' +
                  t.unit.toLowerCase(),
                req.filter((r) => r.status === 'Pending').length,
                t.allocation
                  ? sum(
                      allocations
                        .filter((a) => a.type === t.id)
                        .map((a) => balance(s, a).remaining),
                    )
                  : '—',
              ]
            })}
          />
        </section>
        <section className="panel chart attention-card">
          <div className="row">
            <h2>Needs attention</h2>
            <span className="queue-icon">
              <TriangleAlert aria-hidden="true" />
            </span>
          </div>
          <Alerts ids={ids} start={start} end={end} report={report} matches={match} />
        </section>
        {pay && (
          <section className="panel chart full">
            <div className="row">
              <h2>Pay run status</h2>
              <a href="#runs">View all</a>
            </div>
            <Table
              headers={['Pay run', 'Structure', 'Payslips', 'Net salary', 'Status']}
              rows={runs.map((r) => [
                r.name,
                r.structureName,
                r.slips.filter(match).length,
                money(sum(r.slips.filter(match).map((p) => p.net))),
                <Badge>{r.status}</Badge>,
              ])}
              open={(i) => go('runs', runs[i].id)}
            />
          </section>
        )}
        {!pay && level > 0 && (
          <section className="panel chart">
            <h2>Department overview</h2>
            <Table
              headers={['Department', 'Active employees']}
              rows={groups.map((g) => [g.name, g.count])}
            />
          </section>
        )}
      </div>
    </>
  )
}
