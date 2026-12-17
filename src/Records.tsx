import { useState, type ReactNode, type FormEvent } from 'react'
import { Plus, LayoutGrid, List, ArrowUpRight, ChevronRight } from 'lucide-react'
import {
  roles,
  kinds,
  weekdays,
  categories,
  balance,
  leaveCharges,
  availableLeave,
  format,
  weekly,
  monthStart,
  monthEnd,
  punchInfo,
  duration,
  round,
  calendar,
  shiftFor,
  type Key,
  type RecordOf,
  type Schedule,
} from '../shared/model'
import {
  Badge,
  Hint,
  Modal,
  Table,
  Person,
  Info,
  SearchBox,
  Title,
  Confirm,
  Avatar,
  go,
  link,
  money,
  names,
  singular,
  useApp,
} from './ui'

const descriptions: Record<Key, string> = {
  employees: 'Find people and open their employment, attendance, and leave records.',
  departments: 'Organize people and payroll reports by team.',
  contracts: 'Maintain employment terms, salary structures, and contract history.',
  schedules: 'Set working days, hours, and breaks used for attendance and pay.',
  attendance: 'Review daily punches, worked hours, and attendance exceptions.',
  requests: 'Track time off from submission through approval.',
  allocations: 'Review leave allowances, balances, and validity dates.',
  types: 'Set the units, approval process, and payroll treatment for time off.',
  structures: 'Group salary rules for different types of employment.',
  rules: 'Define the earnings, deductions, and totals calculated in each pay run.',
  users: 'Manage login access and workspace roles.',
}

export function Records() {
  const { s, page, id, filter, level } = useApp()
  const [q, search] = useState(''),
    [grid, layout] = useState(true),
    [status, select] = useState(''),
    [date, setDate] = useState('')
  if (page === 'history')
    return (
      <>
        <Title title="Activity log" sub="Last 100 changes" />
        <section className="panel">
          <Table
            headers={['Time', 'Account', 'Action', 'Record']}
            rows={s.activity.map((a) => [
              new Date(a.at).toLocaleString(),
              a.actor,
              a.action,
              a.record,
            ])}
          />
        </section>
      </>
    )
  const k = page as Key
  const dep = (id: string) => s.departments.find((d) => d.id === id)?.name
  const employee = (id: string) => s.employees.find((d) => d.id === id)!
  const structure = (id: string) => s.structures.find((d) => d.id === id)?.name
  const type = (id: string) => s.types.find((d) => d.id === id)!
  const cols: Record<Key, string[]> = {
    employees: ['Employee', 'Work email', 'Department', 'Position', 'Status'],
    departments: ['Name', 'Headcount'],
    contracts: ['Employee', 'Start', 'End', 'Monthly wage', 'Structure', 'Status'],
    schedules: ['Name', 'Type', 'Days / week', 'Hours / week', 'Status'],
    attendance: ['Employee', 'Date', 'Check in', 'Check out', 'Hours', 'Overtime', 'Status'],
    requests: ['Employee', 'Type', 'Start', 'End', 'Duration', 'Status'],
    allocations: [
      'Employee',
      'Type',
      'Allocated',
      'Taken',
      'Remaining',
      'Valid until',
      'Status',
    ],
    types: ['Type', 'Unit', 'Allocation', 'Approval', 'Payroll', 'Status'],
    structures: ['Name', 'Rules', 'Employees', 'Status'],
    rules: ['Rule', 'Code', 'Category', 'Structure', 'Sequence', 'Method'],
    users: ['Employee', 'Login email', 'Roles', 'Status'],
  }
  const rows: { id: string; term: string; cells: ReactNode[]; status: string }[] = []
  function add(id: string, cells: ReactNode[], person = '', state = '') {
    const e = person ? employee(person) : null
    if (filter && person && filter !== person) return
    if (
      status &&
      status !== state &&
      !cells.includes(status) &&
      !(k === 'users' && String(cells[1]).split(', ').includes(status))
    )
      return
    const term = [e?.name, e?.email, ...cells, state].join(' ').toLowerCase()
    if (!term.includes(q.trim().toLowerCase())) return
    rows.push({
      id,
      term,
      cells: [
        ...(e ? [<Person e={e} />] : []),
        ...cells,
        ...(state ? [<Badge>{state}</Badge>] : []),
      ],
      status: state,
    })
  }
  const active = (r: { active: boolean }) => (r.active ? 'Active' : 'Inactive')
  switch (k) {
    case 'employees':
      s.employees.forEach((r) =>
        add(r.id, [r.email, dep(r.department), r.position], r.id, active(r)),
      )
      break
    case 'departments':
      s.departments.forEach((r) =>
        add(r.id, [
          r.name,
          s.employees.filter((e) => e.department === r.id && e.active).length,
        ]),
      )
      break
    case 'contracts':
      s.contracts
        .slice()
        .sort((a, b) => b.start.localeCompare(a.start))
        .forEach((r) =>
          add(
            r.id,
            [format(r.start), format(r.end), money(r.wage), structure(r.structure)],
            r.employee,
            !r.active
              ? 'Inactive'
              : r.end && r.end < s.today
                ? 'Expired'
                : r.start > s.today
                  ? 'Upcoming'
                  : 'Running',
          ),
        )
      break
    case 'schedules':
      s.schedules.forEach((r) =>
        add(r.id, [r.name, r.type, r.days.length, weekly(r) + ' h'], '', active(r)),
      )
      break
    case 'attendance':
      s.attendance
        .filter((a) => !date || a.date === date)
        .sort((a, b) => b.date.localeCompare(a.date))
        .forEach((r) => {
          if (
            (filter && r.employee !== filter) ||
            (q && !employee(r.employee).name.toLowerCase().includes(q.toLowerCase()))
          )
            return
          const p = punchInfo(s, r)
          add(
            r.id,
            [format(r.date), r.in || '—', r.out || '—', p.hours, p.overtime],
            r.employee,
            p.status === 'Checked in' && r.date < s.today ? 'Missing check-out' : p.status,
          )
        })
      break
    case 'requests':
      s.requests.forEach((r) =>
        add(
          r.id,
          [
            type(r.type).name,
            format(r.start),
            format(r.end),
            r.quantity + ' ' + type(r.type).unit.toLowerCase(),
          ],
          r.employee,
          r.status,
        ),
      )
      break
    case 'allocations':
      s.allocations.forEach((r) => {
        const b = balance(s, r)
        add(
          r.id,
          [
            type(r.type).name,
            r.quantity + ' ' + type(r.type).unit.toLowerCase(),
            b.taken,
            b.remaining,
            format(r.end),
          ],
          r.employee,
          r.status,
        )
      })
      break
    case 'types':
      s.types.forEach((r) =>
        add(
          r.id,
          [
            r.name,
            r.unit,
            r.allocation ? 'Required' : 'None',
            r.approval,
            r.paid ? 'Paid' : 'Unpaid',
          ],
          '',
          active(r),
        ),
      )
      break
    case 'users':
      s.users.forEach((r) => add(r.id, [r.email, r.roles.join(', ')], r.employee, active(r)))
      break
    case 'structures':
      s.structures.forEach((r) =>
        add(
          r.id,
          [
            r.name,
            s.rules.filter((x) => x.structure === r.id).length,
            new Set(
              s.contracts
                .filter(
                  (x) =>
                    x.structure === r.id &&
                    x.active &&
                    x.start <= s.today &&
                    (!x.end || x.end >= s.today),
                )
                .map((x) => x.employee),
            ).size,
          ],
          '',
          active(r),
        ),
      )
      break
    case 'rules':
      s.rules
        .filter((r) => !filter || r.structure === filter)
        .sort((a, b) => a.sequence - b.sequence)
        .forEach((r) =>
          add(r.id, [
            r.name,
            r.code,
            r.category,
            structure(r.structure),
            r.sequence,
            r.method,
          ]),
        )
  }
  const filters =
    k === 'users'
      ? roles
      : k === 'contracts'
        ? ['Running', 'Upcoming', 'Expired', 'Inactive']
        : k === 'attendance'
          ? ['Present', 'Checked in', 'Missing check-out', 'Late', 'Absent']
          : k === 'requests' || k === 'allocations'
            ? ['Pending', 'Approved', 'Refused']
            : k === 'rules'
              ? s.structures.map((x) => x.name)
              : k === 'departments'
                ? []
                : ['Active', 'Inactive']
  const can = level >= 1 && (!['structures', 'rules'].includes(k) || level >= 3)
  const row = s[k].find((x) => x.id === id)
  const open = (record: string) => go(k, record, filter)
  const caption = filter ? (k === 'rules' ? structure(filter) : employee(filter)?.name) : ''
  return (
    <>
      <Title
        title={names[k]}
        sub={
          caption ? (
            <>
              <strong>{caption}</strong> · <a href={link(k)}>Clear filter</a>
            </>
          ) : (
            descriptions[k]
          )
        }
      >
        {(can || k === 'requests') && (
          <button className="primary" onClick={() => open('new')}>
            <Plus />
            New {singular[k]}
          </button>
        )}
        {k === 'attendance' && !level && (
          <button
            className="primary"
            onClick={() => document.querySelector<HTMLButtonElement>('.clock')?.click()}
          >
            Time clock
          </button>
        )}
      </Title>
      <div className="toolbar records-toolbar">
        <SearchBox
          value={q}
          set={search}
          placeholder={
            'Search ' + (k === 'attendance' ? 'employees' : names[k].toLowerCase())
          }
        />
        {filters.length > 0 && (
          <select
            aria-label="Filter records"
            value={status}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">
              All {k === 'users' ? 'roles' : k === 'rules' ? 'structures' : 'statuses'}
            </option>
            {filters.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        )}
        {k === 'attendance' && (
          <>
            <input
              type="date"
              aria-label="Attendance date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <button onClick={() => setDate(date ? '' : s.today)}>
              {date ? 'All dates' : 'Today'}
            </button>
          </>
        )}
        <span className="count">
          {rows.length} {rows.length === 1 ? 'record' : 'records'}
        </span>
        {k === 'employees' && (
          <div className="switch">
            <button aria-pressed={grid} aria-label="Kanban view" onClick={() => layout(true)}>
              <LayoutGrid />
            </button>
            <button aria-pressed={!grid} aria-label="List view" onClick={() => layout(false)}>
              <List />
            </button>
          </div>
        )}
      </div>
      {k === 'employees' && grid && rows.length ? (
        <div className="peoplegrid">
          {rows.map((r) => {
            const e = employee(r.id)
            return (
              <button key={r.id} className="personcard" onClick={() => open(r.id)}>
                <span className="row">
                  <Avatar name={e.name} />
                  <ArrowUpRight />
                </span>
                <span className="card-name">{e.name}</span>
                <span className="card-position">{e.position}</span>
                <span className="row card-meta">
                  <span>{dep(e.department)}</span>
                  <Badge>{active(e)}</Badge>
                </span>
              </button>
            )
          })}
        </div>
      ) : (
        <section className="panel">
          <Table
            headers={cols[k]}
            rows={rows.map((r) => r.cells)}
            open={(i) => open(rows[i].id)}
          />
        </section>
      )}
      {id && (row || (id === 'new' && (can || k === 'requests'))) && (
        <Editor key={id} k={k} row={row} can={can} />
      )}
    </>
  )
}

type Pair = [string, string]
type Choice = string | Pair
type Fields = Record<
  string,
  | string
  | boolean
  | number
  | string[]
  | Schedule['days']
  | NonNullable<RecordOf<'requests'>['charges']>
>
function Editor({ k, row, can }: { k: Key; row?: RecordOf<Key>; can: boolean }) {
  const { s, level, filter, close, busy, act } = useApp()
  const [editing, edit] = useState(!row)
  const defaults =
    k === 'contracts' && filter ? s.employees.find((e) => e.id === filter) : undefined
  const [v, set] = useState<Fields>(() => ({
    active: true,
    employee: filter || (!level ? s.me.employee : ''),
    department: '',
    kind: 'Full-time',
    manager: '',
    schedule: s.schedules[0]?.id || '',
    structure: k === 'rules' && filter ? filter : s.structures[0]?.id || '',
    start: s.today,
    end:
      k === 'contracts'
        ? ''
        : k === 'allocations'
          ? monthEnd(monthStart(s.today, 11))
          : s.today,
    date: s.today,
    type: k === 'schedules' ? 'Standard' : s.types[0]?.id || '',
    days: s.schedules[0]?.days || [],
    unit: 'Days',
    paid: true,
    approval: 'Manager',
    allocation: false,
    roles: ['Employee'],
    category: 'Basic',
    method: 'Percentage',
    base: 'WAGE',
    sequence: 10,
    quantity: 1,
    bank: '',
    in: '',
    out: '',
    email: '',
    ...(defaults
      ? {
          kind: defaults.kind,
          position: defaults.position,
          department: defaults.department,
          schedule: defaults.schedule,
        }
      : {}),
    ...Object.fromEntries(Object.entries(row ?? {}).filter(([key]) => key !== 'history')),
  }))
  const put = (key: string, value: Fields[string]) => {
    const next = { ...v, [key]: value }
    if (key === 'employee') {
      const e = s.employees.find((x) => x.id === value)
      if (e && k === 'contracts')
        Object.assign(next, {
          kind: e.kind,
          position: e.position,
          department: e.department,
          schedule: e.schedule,
        })
      if (e && k === 'users') next.email = e.email
    }
    set(next)
  }
  const field = (
    key: string,
    label: string,
    type = 'text',
    required = true,
    extra: object = {},
  ) => (
    <label>
      {label}
      <input
        type={type}
        required={required}
        step={type === 'number' ? '.01' : undefined}
        value={String(v[key] ?? '')}
        onChange={(e) => put(key, e.target.value)}
        {...extra}
      />
    </label>
  )
  const pick = (key: string, label: string, items: readonly Choice[], optional = false) => (
    <label>
      {label}
      <select
        aria-label={label}
        required={!optional}
        value={String(v[key] ?? '')}
        onChange={(e) => put(key, e.target.value)}
      >
        <option value="">{optional ? 'None' : 'Select…'}</option>
        {items.map((x) =>
          typeof x === 'string' ? (
            <option key={x}>{x}</option>
          ) : (
            <option value={x[0]} key={x[0]}>
              {x[1]}
            </option>
          ),
        )}
      </select>
    </label>
  )
  const options = (
    list: { name: string; id: string; active?: boolean }[],
    current?: unknown,
  ): Pair[] =>
    list
      .filter((x) => x.active !== false || x.id === current || !editing)
      .map((x) => [x.id, x.name])
  const tick = (key: string, label: string) => (
    <label className="tick">
      <input
        type="checkbox"
        checked={!!v[key]}
        onChange={(e) => put(key, e.target.checked)}
      />
      {label}
    </label>
  )
  const user = pick('employee', 'Employee', options(s.employees, v.employee))
  const structure = pick('structure', 'Salary structure', options(s.structures, v.structure))
  const job = (
    <>
      {pick('department', 'Department', options(s.departments))}
      {field('position', 'Job position')}
      {pick('kind', 'Employee type', kinds)}
      {pick('schedule', 'Working schedule', options(s.schedules, v.schedule))}
    </>
  )
  const dates = (
    <>
      {field('start', 'Start date', 'date')}
      {field('end', 'End date', 'date', k !== 'contracts')}
    </>
  )
  const active = tick('active', 'Active')
  const notes = (key = 'notes') => (
    <label className="full">
      {key === 'reason' ? 'Reason' : 'Notes'}
      <textarea
        maxLength={500}
        value={String(v[key] || '')}
        onChange={(e) => put(key, e.target.value)}
      />
    </label>
  )
  const type = s.types.find((x) => x.id === v.type)
  const available =
    k === 'requests' && type?.allocation
      ? availableLeave(s, String(v.employee), type.id, String(v.start), String(v.end))
      : null
  const leave = k === 'requests' || k === 'allocations'
  const decision = leave && v.status === 'Pending' && level > 0
  const days = v.days as Schedule['days']
  const related = (key: Key, label: string) => (
    <a key={key} href={link(key, '', row!.id)}>
      {label}{' '}
      <strong>
        {s[key].filter((x) => 'employee' in x && x.employee === row?.id).length}
      </strong>
      <ChevronRight />
    </a>
  )
  async function save(e: FormEvent) {
    e.preventDefault()
    const result = await act('save', { key: k, id: row?.id, data: v })
    if (result) {
      if (k === 'employees' || k === 'structures') {
        go(k, result, filter)
        edit(false)
      } else close()
    }
  }
  async function change(action: string) {
    if (
      await act(
        action,
        { key: k, id: row?.id },
        action === 'delete'
          ? 'Record removed'
          : action === 'approve'
            ? 'Approved'
            : 'Refused',
      )
    )
      close()
  }
  const title = row
    ? k === 'employees'
      ? String(v.name)
      : names[k] + ' · Details'
    : 'New ' + singular[k]
  const locked = !editing || (!can && !!row)
  const editable =
    can && !(k === 'users' && row?.id === s.me.id) && !(leave && v.status === 'Approved')
  const relatedRules = s.rules
    .filter((r) => r.structure === row?.id)
    .sort((a, b) => a.sequence - b.sequence)
  return (
    <Modal title={title} wide={k === 'schedules' || k === 'employees'}>
      <form onSubmit={save}>
        {row && k === 'employees' && (
          <div className="related">
            {level > 0 && related('contracts', 'Contracts')}
            {related('attendance', 'Attendance')}
            {related('requests', 'Time off')}
            {related('allocations', 'Allocations')}
          </div>
        )}
        {row && leave && (
          <div className="padding compact">
            <Badge>{String(v.status)}</Badge> {v.approver && 'Reviewed by ' + v.approver}
            {k === 'requests' &&
              leaveCharges(row as RecordOf<'requests'>).map((charge) => (
                <a key={charge.allocation} href={link('allocations', charge.allocation)}>
                  {' '}
                  · View allocation ({charge.quantity} {type?.unit.toLowerCase()})
                </a>
              ))}
            {k === 'allocations' && (
              <Info pairs={Object.entries(balance(s, row as RecordOf<'allocations'>))} />
            )}
          </div>
        )}
        <fieldset disabled={locked} className="formgrid">
          {row && editing && (k === 'schedules' || k === 'types') && (
            <Hint>
              Changes apply from {format(s.today)}. Earlier dates retain the previous
              settings.
            </Hint>
          )}
          {k === 'employees' && (
            <>
              {field('name', 'Full name')}
              {field('email', 'Work email', 'email')}
              {job}
              {level ? (
                pick(
                  'manager',
                  'Manager',
                  options(
                    s.employees.filter((x) => x.id !== row?.id),
                    v.manager,
                  ),
                  true,
                )
              ) : (
                <label>
                  Manager
                  <input value={s.managerName || 'None'} readOnly />
                </label>
              )}
              {field('location', 'Work location', 'text', false)}
              {field('phone', 'Phone', 'tel', false)}
              {field('bank', 'Bank account · last 4 digits', 'text', false, {
                pattern: '[0-9]{4}',
                maxLength: 4,
                inputMode: 'numeric',
              })}
              {active}
            </>
          )}
          {k === 'departments' && field('name', 'Department name')}
          {k === 'contracts' && (
            <>
              {user}
              {field('wage', 'Monthly wage (₹)', 'number')}
              {dates}
              {job}
              {structure}
              {active}
              {notes()}
            </>
          )}
          {k === 'attendance' && (
            <>
              {user}
              {field('date', 'Date', 'date')}
              {field('in', 'Check in', 'time', false)}
              {field('out', 'Check out', 'time', false)}
              {notes()}
              {row && (
                <Hint>
                  {punchInfo(s, row as RecordOf<'attendance'>).hours} hours worked ·{' '}
                  {punchInfo(s, row as RecordOf<'attendance'>).overtime} overtime hours
                </Hint>
              )}
              <Hint>
                Use India time. Leave both times empty for an absence.{' '}
                {v.manual ? 'Manually recorded.' : ''}
              </Hint>
            </>
          )}
          {k === 'schedules' && (
            <>
              {field('name', 'Schedule name')}
              {pick('type', 'Schedule type', ['Standard', 'Flexible', 'Shift'])}
              {active}
              <strong>{weekly({ days } as Schedule)} hours per week</strong>
              <div className="full shifts">
                {weekdays.map((name, index) => {
                  const day = days.find((d) => d.day === index)
                  const update = (part: object) =>
                    put(
                      'days',
                      days.map((d) => (d === day ? { ...d, ...part } : d)),
                    )
                  return (
                    <div className="shift" key={name}>
                      <label className="tick">
                        <input
                          type="checkbox"
                          checked={!!day}
                          onChange={() =>
                            put(
                              'days',
                              day
                                ? days.filter((d) => d !== day)
                                : [
                                    ...days,
                                    { day: index, start: '09:00', end: '18:00', rest: 60 },
                                  ],
                            )
                          }
                        />
                        {name}
                      </label>
                      {day && (
                        <>
                          {(['start', 'end'] as const).map((t) => (
                            <label key={t}>
                              {t === 'start' ? 'Start' : 'End'}
                              <input
                                aria-label={name + ' ' + t}
                                type="time"
                                required
                                value={day[t]}
                                onChange={(e) => update({ [t]: e.target.value })}
                              />
                            </label>
                          ))}
                          <label>
                            Break (min)
                            <input
                              aria-label={name + ' break in minutes'}
                              type="number"
                              min="0"
                              required
                              value={day.rest}
                              onChange={(e) => update({ rest: +e.target.value })}
                            />
                          </label>
                          <strong>{round(duration(day) / 60)} h</strong>
                        </>
                      )}
                    </div>
                  )
                })}
              </div>
            </>
          )}
          {k === 'types' && (
            <>
              {field('name', 'Type name')}
              {pick('unit', 'Unit', ['Days', 'Hours'])}
              {pick('approval', 'Approval', ['Manager', 'Automatic'])}
              {tick('allocation', 'Requires allocation')}
              {tick('paid', 'Paid leave')}
              {active}
            </>
          )}
          {leave && (
            <>
              {level > 0 ? user : null}
              {pick(
                'type',
                'Time off type',
                options(
                  s.types.filter((t) => k === 'requests' || t.allocation),
                  v.type,
                ),
              )}
              {dates}
              {k === 'allocations' || type?.unit === 'Hours' ? (
                field('quantity', type?.unit || 'Quantity', 'number')
              ) : (
                <Hint>
                  {v.start &&
                  v.end &&
                  Number.isFinite(Date.parse(String(v.start))) &&
                  Date.parse(String(v.end)) - Date.parse(String(v.start)) <= 365 * 86400000
                    ? calendar(String(v.start), String(v.end)).filter((d) =>
                        shiftFor(s, String(v.employee), d),
                      ).length
                    : 0}{' '}
                  scheduled days
                </Hint>
              )}
              {available && type && (
                <Hint>
                  {available.total} {type.unit.toLowerCase()} available for these dates.
                  {available.funds.length > 1 && ' Balances expiring soonest are used first.'}
                </Hint>
              )}
              {notes('reason')}
            </>
          )}
          {k === 'structures' && (
            <>
              {field('name', 'Structure name')}
              {active}
            </>
          )}
          {k === 'rules' && (
            <>
              {field('name', 'Rule name')}
              {field('code', 'Code')}
              {structure}
              {field('sequence', 'Sequence', 'number', true, { step: 1, min: 1 })}
              {pick('category', 'Category', categories)}
              {pick('method', 'Method', ['Fixed', 'Percentage', 'Formula'])}
              {field(
                'value',
                v.method === 'Formula'
                  ? 'Formula'
                  : v.method === 'Fixed'
                    ? 'Amount (₹)'
                    : 'Percentage',
                v.method === 'Formula' ? 'text' : 'number',
              )}
              {v.method === 'Percentage' && field('base', 'Base code')}
              <Hint>
                Use earlier rule codes or WAGE, MONTHLY, DAYS, EXPECTED, HOURS, OVERTIME,
                UNPAID, EARNINGS, DEDUCTIONS and CONTRIBUTIONS. Formulas support + − * / and
                parentheses.
              </Hint>
            </>
          )}
          {k === 'users' && (
            <>
              {user}
              {field('email', 'Login email', 'email')}
              {editing &&
                field(
                  'password',
                  row
                    ? 'New password (optional)'
                    : 'Password (' + s.minPasswordLength + '+ characters)',
                  'password',
                  !row,
                  { minLength: s.minPasswordLength, autoComplete: 'new-password' },
                )}
              {active}
              <div className="full checks">
                {roles.map((r) => {
                  const list = v.roles as string[]
                  return (
                    <label className="tick" key={r}>
                      <input
                        type="checkbox"
                        checked={list.includes(r)}
                        onChange={() =>
                          put(
                            'roles',
                            list.includes(r) ? list.filter((y) => y !== r) : [...list, r],
                          )
                        }
                      />
                      {r}
                    </label>
                  )
                })}
              </div>
            </>
          )}
        </fieldset>
        {k === 'structures' && row && (
          <div className="padding">
            <div className="row">
              <h3>Salary rules</h3>
              {can && <a href={link('rules', 'new', row.id)}>Add rule</a>}
            </div>
            <Table
              headers={['Rule', 'Sequence', 'Category']}
              rows={relatedRules.map((r) => [r.name, r.sequence, r.category])}
              open={(i) => go('rules', relatedRules[i].id, row.id)}
            />
          </div>
        )}
        <footer>
          {row && can && !(k === 'users' && row.id === s.me.id) && (
            <Confirm label="Delete" danger disabled={busy} onClick={() => change('delete')} />
          )}
          <span className="grow" />
          {decision && !editing && (
            <>
              <button type="button" disabled={busy} onClick={() => change('refuse')}>
                Refuse
              </button>
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={() => change('approve')}
              >
                Approve
              </button>
            </>
          )}
          {!editing && editable && (
            <button
              type="button"
              className={decision ? '' : 'primary'}
              onClick={(e) => {
                e.preventDefault()
                edit(true)
              }}
            >
              Edit
            </button>
          )}
          {editing && (
            <>
              <button type="button" onClick={close}>
                Cancel
              </button>
              <button disabled={busy} className="primary" type="submit">
                {busy ? 'Saving…' : row ? 'Save changes' : 'Create ' + singular[k]}
              </button>
            </>
          )}
        </footer>
      </form>
    </Modal>
  )
}
