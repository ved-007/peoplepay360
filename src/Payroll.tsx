import { useState } from 'react'
import {
  Plus,
  ArrowLeft,
  Printer,
  Send,
  ChevronRight,
  Calculator,
  Check,
  FileText,
  LockKeyhole,
  Wallet,
} from 'lucide-react'
import {
  format,
  monthEnd,
  monthStart,
  kinds,
  contractAt,
  conflictingRun,
  eligibility,
  type Run,
  type Slip,
  type Scope,
} from '../shared/model'
import {
  Modal,
  Table,
  Title,
  SearchBox,
  Person,
  Badge,
  Info,
  Confirm,
  Hint,
  money,
  go,
  link,
  useApp,
} from './ui'

export function Payroll() {
  const { s, id, page } = useApp()
  const [q, set] = useState(''),
    [status, filter] = useState('')
  const mode = page === 'runs'
  const run = s.runs.find((r) => (mode ? r.id === id : r.slips.some((p) => p.id === id)))
  const list = s.runs.filter((r) => !status || r.status === status)
  const match = (str: string) => str.toLowerCase().includes(q.trim().toLowerCase())
  const runs = list.filter((r) => match(r.name + ' ' + r.structureName))
  const slips = list
    .flatMap((r) => r.slips.map((p) => ({ r, p })))
    .filter(({ r, p }) => match(r.name + ' ' + p.name + ' ' + p.department))
  return (
    <>
      <Title
        title={mode ? 'Pay runs' : 'Payslips'}
        sub={
          mode
            ? 'Prepare a payroll batch, review calculated amounts, and record payment.'
            : 'Find an employee’s salary breakdown, review warnings, and open their payslip.'
        }
      >
        <button className="primary" onClick={() => go('runs', 'new')}>
          <Plus />
          New pay run
        </button>
      </Title>
      <div className="toolbar payroll-filters">
        <SearchBox
          value={q}
          set={set}
          placeholder={mode ? 'Search pay runs' : 'Search payslips'}
        />
        <select value={status} aria-label="Status" onChange={(e) => filter(e.target.value)}>
          <option value="">All statuses</option>
          {['Draft', 'Computed', 'Validated', 'Paid'].map((st) => (
            <option key={st}>{st}</option>
          ))}
        </select>
      </div>
      <section className="panel">
        {mode ? (
          <Table
            headers={[
              'Pay run',
              'Period',
              'Structure',
              'People',
              'Net salary',
              'Warnings',
              'Status',
            ]}
            rows={runs.map((r) => [
              <strong>{r.name}</strong>,
              period(r),
              r.structureName,
              r.slips.length,
              total(r),
              r.slips.filter((p) => p.warnings.length).length,
              <Badge>{r.status}</Badge>,
            ])}
            empty="No pay runs match. Try a different status or search."

            open={(i) => go('runs', runs[i].id)}
          />
        ) : (
          <Table
            headers={[
              'Employee',
              'Pay run',
              'Department',
              'Gross',
              'Net salary',
              'Warnings',
              'Status',
            ]}
            rows={slips.map(({ r, p }) => [
              p.name,
              r.name,
              p.department,
              money(p.gross),
              money(p.net),
              p.warnings.join(', ') || '—',
              <Badge>{r.status}</Badge>,
            ])}
            empty="No payslips match. Try a different status or search."
            open={(i) => go('slips', slips[i].p.id)}
          />
        )}
      </section>
      {mode && id === 'new' ? (
        <Wizard />
      ) : run ? (
        mode ? (
          <Processing key={run.id} r={run} />
        ) : (
          <Payslip r={run} p={run.slips.find((x) => x.id === id)!} />
        )
      ) : null}
    </>
  )
}
const total = (r: Run) => money(r.slips.reduce((n, p) => n + p.net, 0))
const period = (r: Run) => format(r.start) + ' – ' + format(r.end)
function Wizard({ original, back }: { original?: Run; back?: () => void }) {
  const { s, busy, act, close, clear, level } = useApp()
  const cancel = () => {
    clear()
    ;(back ?? close)()
  }
  const previous = original?.slips.map((p) => p.employee) ?? []
  const retained = (id: string) => level < 3 && previous.includes(id)
  const [scope, set] = useState<Scope>({
    structure: original?.structure ?? s.structures.find((x) => x.active)?.id ?? '',
    kind: original?.kind ?? '',
    department: original?.department ?? '',
    start: original?.start ?? monthStart(s.today),
    end: original?.end ?? monthEnd(s.today),
  })
  const [step, next] = useState(false),
    [picked, choose] = useState<string[]>(previous),
    [q, search] = useState('')
  const valid =
    scope.end >= scope.start &&
    scope.start.length === 10 &&
    scope.end.length === 10 &&
    scope.start.slice(0, 7) === scope.end.slice(0, 7) &&
    s.structures.some((x) => x.id === scope.structure && x.active)
  const issueFor = (e: (typeof s.employees)[number]) => eligibility(s, scope, e, original?.id)
  const excluded = s.employees.filter((e) => picked.includes(e.id) && issueFor(e))
  const removed = previous.filter((id) => !picked.includes(id))
  const candidates = s.employees
    .map((e) => ({
      e,
      c: contractAt(s, e.id, scope.start),
      issue: issueFor(e),
    }))
    .filter(
      (x) =>
        (picked.includes(x.e.id) ||
          !['Outside scope', 'Inactive employee', 'Different salary structure'].includes(
            x.issue,
          )) &&
        x.e.name.toLowerCase().includes(q.toLowerCase()),
    )
    .sort((a, b) => Number(!!a.issue) - Number(!!b.issue))
  const eligible = candidates.filter((x) => !x.issue && !retained(x.e.id)).map((x) => x.e.id)
  const every = eligible.length > 0 && eligible.every((x) => picked.includes(x))
  return (
    <Modal title={original ? 'Edit pay run' : 'New pay run'} wide={step} onClose={cancel}>
      <ol className="wizard-progress" aria-label="Pay run setup">
        <li aria-current={step ? undefined : 'step'} className={step ? 'done' : ''}>
          <span>{step ? <Check aria-hidden="true" /> : '1'}</span>
          <div>
            <strong>Payroll scope</strong>
            <small>Period and salary rules</small>
          </div>
        </li>
        <li aria-current={step ? 'step' : undefined}>
          <span>2</span>
          <div>
            <strong>Select employees</strong>
            <small>Review eligibility</small>
          </div>
        </li>
      </ol>
      {!step ? (
        <div className="formgrid">
          {original && (
            <Hint>
              Saving returns this run to Draft. Compute it again before validation.
              {level < 3 && ' Only a payroll manager or admin can remove existing employees.'}
            </Hint>
          )}
          <label className="full">
            Salary structure
            <select
              aria-label="Salary structure"
              value={scope.structure}
              onChange={(e) => set({ ...scope, structure: e.target.value })}
            >
              {s.structures
                .filter((x) => x.active)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Department
            <select
              value={scope.department}
              onChange={(e) => set({ ...scope, department: e.target.value })}
            >
              <option value="">All departments</option>
              {s.departments.map((x) => (
                <option value={x.id} key={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Employee type
            <select
              value={scope.kind}
              onChange={(e) => set({ ...scope, kind: e.target.value as Scope['kind'] })}
            >
              <option value="">All types</option>
              {kinds.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label className="full">
            Payroll month
            <input
              type="month"
              value={scope.start.slice(0, 7)}
              onChange={(e) => {
                if (e.target.value) {
                  const start = e.target.value + '-01'
                  set({ ...scope, start, end: monthEnd(start) })
                }
              }}
            />
          </label>
          <label>
            Period start
            <input
              type="date"
              value={scope.start}
              onChange={(e) => set({ ...scope, start: e.target.value })}
            />
          </label>
          <label>
            Period end
            <input
              type="date"
              value={scope.end}
              onChange={(e) => set({ ...scope, end: e.target.value })}
            />
          </label>
          {!valid && <Hint>Choose an active structure and a period within one month.</Hint>}
        </div>
      ) : (
        <div className="padding candidate-list">
          {excluded.length > 0 && (
            <Hint>
              Ineligible selection — {excluded.map((e) => e.name).join(', ')}.
              {level >= 3 ? (
                <button
                  onClick={() =>
                    choose(picked.filter((id) => !excluded.some((e) => e.id === id)))
                  }
                >
                  Deselect ineligible
                </button>
              ) : (
                ' Go back and adjust the scope.'
              )}
            </Hint>
          )}
          {removed.length > 0 && (
            <Hint>
              Saving removes{' '}
              {original?.slips
                .filter((p) => removed.includes(p.employee))
                .map((p) => p.name)
                .join(', ')}{' '}
              from this run.
            </Hint>
          )}
          <div className="toolbar">
            <SearchBox value={q} set={search} placeholder="Search employees" />
            <label className="tick">
              <input
                type="checkbox"
                checked={every}
                disabled={!eligible.length}
                onChange={() =>
                  choose(
                    every
                      ? picked.filter((id) => !eligible.includes(id))
                      : [...new Set([...picked, ...eligible])],
                  )
                }
              />
              Select eligible ({eligible.length})
            </label>
          </div>
          <Table
            headers={['Include', 'Employee', 'Schedule', 'Monthly wage', 'Eligibility']}
            rows={candidates.map(({ e, c, issue }) => [
              <input
                type="checkbox"
                aria-label={e.name}
                disabled={retained(e.id) || (!!issue && !picked.includes(e.id))}
                checked={picked.includes(e.id)}
                onChange={() =>
                  choose(
                    picked.includes(e.id)
                      ? picked.filter((x) => x !== e.id)
                      : [...picked, e.id],
                  )
                }
              />,
              <Person e={e} />,
              s.schedules.find((x) => x.id === c?.schedule)?.name || '—',
              c ? money(c.wage) : '—',
              issue === 'Duplicate payslip' ? (
                <a href={link('runs', conflictingRun(s, scope, e.id, original?.id)!.id)}>
                  Duplicate payslip · Open run
                </a>
              ) : (
                issue || (!e.bank ? 'Missing bank details' : 'Eligible')
              ),
            ])}
            limit={7}
          />
        </div>
      )}
      <footer>
        <button
          onClick={() => {
            if (step) {
              next(false)
              search('')
              clear()
            } else cancel()
          }}
        >
          {step ? 'Back' : 'Cancel'}
        </button>
        <span className="grow" />
        {step ? (
          <button
            className="primary"
            disabled={busy || !picked.length || !!excluded.length}
            onClick={async () => {
              const id = await act(
                original ? 'editRun' : 'createRun',
                { id: original?.id, data: { ...scope, employees: picked } },
                original
                  ? 'Draft saved. Compute again to review amounts.'
                  : 'Pay run created',
              )
              if (id) {
                if (back) back()
                else go('runs', id)
              }
            }}
          >
            {original ? 'Save draft' : 'Create pay run'} ({picked.length})
          </button>
        ) : (
          <button className="primary" disabled={!valid} onClick={() => next(true)}>
            Continue
            <ChevronRight />
          </button>
        )}
      </footer>
    </Modal>
  )
}
const phases = [
  { name: 'Draft', label: 'Prepare', icon: FileText, detail: 'Select people and scope' },
  {
    name: 'Computed',
    label: 'Compute',
    icon: Calculator,
    detail: 'Review figures and warnings',
  },
  { name: 'Validated', label: 'Validate', icon: LockKeyhole, detail: 'Amounts are locked' },
  { name: 'Paid', label: 'Record payment', icon: Wallet, detail: 'Payment date is recorded' },
] as const

function RunProgress({ status }: { status: Run['status'] }) {
  const current = phases.findIndex((phase) => phase.name === status)
  return (
    <ol className="run-progress" aria-label="Pay run progress">
      {phases.map(({ name, label, icon: Icon, detail }, i) => (
        <li
          key={name}
          aria-current={i === current ? 'step' : undefined}
          className={i < current ? 'done' : ''}
        >
          <span>
            {i < current ? <Check aria-hidden="true" /> : <Icon aria-hidden="true" />}
          </span>
          <div>
            <strong>{label}</strong>
            <small>{detail}</small>
          </div>
        </li>
      ))}
    </ol>
  )
}
function Processing({ r }: { r: Run }) {
  const { s, level, busy, act, close } = useApp()
  const locked = ['Paid', 'Validated'].includes(r.status)
  const pending = r.slips.filter(
    (p) => p.delivery !== 'Sent' && (s.mail === 'SMTP' || p.delivery !== 'Saved locally'),
  )
  const [mail, setMail] = useState(false)
  const [editing, edit] = useState(false)
  if (editing && !locked) return <Wizard original={r} back={() => edit(false)} />
  return (
    <Modal title={r.name + ' pay run'} wide>
      <div className="padding">
        <div className="run-overview">
          <div>
            <small>{r.status === 'Draft' ? 'Not calculated yet' : 'Total net salary'}</small>
            <h2>{r.status === 'Draft' ? 'Ready to compute' : total(r)}</h2>
          </div>
          <Badge>{r.status}</Badge>
        </div>
        <RunProgress status={r.status} />
        <Info
          pairs={[
            ['Period', period(r)],
            ['Salary structure', r.structureName],
            ['Employees', r.slips.length],
            ['Paid on', r.paidAt ? format(r.paidAt) : '—'],
          ]}
        />
        <div className="actions runactions">
          {!locked && (
            <button disabled={busy} onClick={() => edit(true)}>
              Edit pay run
            </button>
          )}
          {!locked && (
            <button
              disabled={busy}
              className={r.status === 'Draft' ? 'primary' : ''}
              onClick={() => act('compute', { id: r.id }, 'Payslips computed')}
            >
              <Calculator />
              {r.status === 'Draft' ? 'Compute' : 'Recompute'}
            </button>
          )}
          {r.status === 'Computed' && (
            <Confirm
              label="Validate"
              disabled={busy}
              onClick={() => act('validate', { id: r.id }, 'Pay run validated')}
            />
          )}
          {r.status === 'Validated' && (
            <Confirm
              label="Mark paid"
              disabled={busy}
              onClick={() => act('pay', { id: r.id }, 'Marked paid')}
            />
          )}
          {locked && (
            <button disabled={busy || !pending.length} onClick={() => setMail(!mail)}>
              <Send />
              {pending.length ? 'Send payslips' : 'Distribution complete'}
            </button>
          )}
          {!locked && level >= 3 && (
            <Confirm
              label="Delete run"
              danger
              disabled={busy}
              onClick={async () => {
                if (await act('removeRun', { id: r.id }, 'Run removed')) close()
              }}
            />
          )}
        </div>
        {mail && pending.length > 0 && (
          <Hint>
            {s.mail === 'SMTP'
              ? 'Email the payslip PDFs to ' +
                pending.length +
                ' employee addresses via SMTP?'
              : 'Local outbox mode. Create ' +
                pending.length +
                ' separate email files with PDF attachments. No messages will leave this device.'}{' '}
            <button
              disabled={busy}
              onClick={async () => {
                if (
                  await act(
                    'send',
                    { id: r.id },
                    'Distribution finished. Check each delivery status.',
                  )
                )
                  setMail(false)
              }}
            >
              {busy ? 'Processing…' : s.mail === 'SMTP' ? 'Send emails' : 'Create emails'}
            </button>
          </Hint>
        )}
        {!locked && r.slips.some((p) => p.warnings.length) && (
          <Hint>
            Review warnings before validation. Missing bank details must be fixed. Recompute
            after editing records.
          </Hint>
        )}
        <h3>Payslips</h3>
        <Table
          headers={['Employee', 'Worked days', 'Gross', 'Net salary', 'Warnings', 'Delivery']}
          rows={r.slips.map((p) => [
            p.name,
            p.days,
            money(p.gross),
            money(p.net),
            p.warnings.join(', ') || '—',
            p.delivery ? <Badge>{p.delivery}</Badge> : '—',
          ])}
          open={(i) => go('slips', r.slips[i].id)}
        />
      </div>
    </Modal>
  )
}
function Payslip({ r, p }: { r: Run; p: Slip }) {
  const { act, level, busy } = useApp()
  return (
    <Modal title={p.name + ' · Payslip'} wide>
      <div className="padding">
        <div className="row">
          <a className="inline" href={link('runs', r.id)}>
            <ArrowLeft />
            {r.name} pay run
          </a>
          <Badge>{r.status}</Badge>
        </div>
        <div className="run-overview">
          <div>
            <small>Take-home pay</small>
            <h2>{r.status === 'Draft' ? 'Not calculated yet' : money(p.net)}</h2>
          </div>
          <span className="slip-mark">
            <Wallet aria-hidden="true" />
          </span>
        </div>
        <Info
          pairs={[
            ['Period', period(r)],
            ['Structure', r.structureName],
            ['Department', p.department],
            ['Position', p.position],
            ['Worked days', String(p.days) + ' of ' + p.expected],
            ['Worked hours', String(p.hours)],
            ['Unpaid days', String(Number(p.unpaid.toFixed(6)))],
            ['Net salary', money(p.net)],
          ]}
        />
        {p.warnings.length > 0 && <Hint>{p.warnings.join(' · ')}</Hint>}
        <Table
          headers={['Component', 'Code', 'Category', 'Calculation', 'Amount']}
          rows={p.lines.map((l) => [
            l.name,
            l.code,
            l.category,
            l.expression,
            (l.category === 'Deduction' && l.amount ? '−' : '') + money(l.amount),
          ])}
          empty="Compute the pay run to see the salary breakdown."
        />
        <p>Employer contributions are separate from take-home pay.</p>
      </div>
      <footer>
        {level >= 3 && ['Draft', 'Computed'].includes(r.status) && (
          <Confirm
            label="Remove payslip"
            danger
            disabled={busy}
            onClick={async () => {
              if (
                await act('removeSlip', { id: r.id, data: { slip: p.id } }, 'Payslip removed')
              )
                go('runs', r.id)
            }}
          />
        )}
        <span className="grow" />
        {p.delivery === 'Saved locally' && (
          <a className="button" href={'/api/email?id=' + p.id}>
            Download email
          </a>
        )}
        {r.status !== 'Draft' && (
          <a
            className="button primary"
            target="_blank"
            rel="noopener"
            href={'/api/pdf?id=' + p.id}
          >
            <Printer />
            Print payslip
          </a>
        )}
      </footer>
    </Modal>
  )
}
