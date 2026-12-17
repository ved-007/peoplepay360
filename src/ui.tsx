import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronRight, Search, X, ChevronLeft, Inbox } from 'lucide-react'
import { gsap } from 'gsap'
import { useGSAP } from '@gsap/react'
import { type View, type Key, type Employee } from '../shared/model'
gsap.registerPlugin(useGSAP)
export const names = {
  employees: 'Employees',
  departments: 'Departments',
  schedules: 'Working schedules',
  contracts: 'Contracts',
  attendance: 'Attendance',
  requests: 'Requests',
  allocations: 'Allocations',
  types: 'Time off types',
  structures: 'Salary structures',
  rules: 'Salary rules',
  users: 'User access',
  runs: 'Pay runs',
  slips: 'Payslips',
  reports: 'Reports',
  dashboard: 'Dashboard',
  history: 'Activity log',
  clock: 'Time clock',
  leave: 'Time off overview',
  profile: 'My profile',
  alerts: 'Notifications',
}
export type Page = keyof typeof names
export const singular: Record<Key, string> = {
  employees: 'employee',
  departments: 'department',
  schedules: 'schedule',
  contracts: 'contract',
  attendance: 'attendance record',
  requests: 'request',
  allocations: 'allocation',
  types: 'time off type',
  structures: 'structure',
  rules: 'rule',
  users: 'user',
}
export type Mutation = (
  action: string,
  opts?: { key?: Key; id?: string; data?: object },
  message?: string,
) => Promise<string | undefined>
export const AppContext = createContext<{
  s: View
  act: Mutation
  level: number
  busy: boolean
  error: string
  clear: () => void
  page: Page
  id: string
  filter: string
  close: () => void
}>(null!)
export const useApp = () => useContext(AppContext)
export const money = (n: number) =>
  '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 })
export const link = (page: Page, id = '', filter = '') =>
  '#' + page + (id ? '/' + id : '') + (filter ? '?' + filter : '')
export const go = (...args: Parameters<typeof link>) => {
  location.hash = link(...args)
}
export function Brand() {
  return (
    <span className="brand">
      <img src="/mark.svg" width="36" height="36" alt="" />
      PeoplePay<span>360</span>
    </span>
  )
}
export function Avatar({ name }: { name: string }) {
  const colors = ['mint', 'apricot', 'lilac', 'sky', 'rose']
  return (
    <span
      aria-hidden
      className={'avatar ' + colors[(name.charCodeAt(0) + name.length) % colors.length]}
    >
      {name
        .split(' ')
        .map((p) => p[0])
        .slice(0, 2)
        .join('')}
    </span>
  )
}
export function Person({ e, detail }: { e: Employee; detail?: string }) {
  return (
    <span className="person">
      <Avatar name={e.name} />
      <span>
        <strong>{e.name}</strong>
        {detail && <small>{detail}</small>}
      </span>
    </span>
  )
}
export function Badge({ children }: { children: string }) {
  const theme = [
    'Active',
    'Present',
    'Approved',
    'Paid',
    'Running',
    'Sent',
    'Checked in',
  ].includes(children)
    ? 'mint'
    : ['Pending', 'Late', 'Computed', 'Missing check-out', 'Expiring'].includes(children)
      ? 'apricot'
      : ['Absent', 'Failed', 'Refused', 'Missing', 'Expired'].includes(children)
        ? 'rose'
        : ['Validated', 'Saved locally'].includes(children)
          ? 'sky'
          : 'gray'
  return <span className={'badge ' + theme}>{children}</span>
}
export function Modal({
  title,
  children,
  wide = false,
  onClose,
}: {
  title: string
  children: ReactNode
  wide?: boolean
  onClose?: () => void
}) {
  const { close, error, clear } = useApp()
  const ref = useRef<HTMLDialogElement>(null)
  const err = useRef<HTMLParagraphElement>(null)
  const dismiss = () => {
    clear()
    ;(onClose || close)()
  }
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  useEffect(() => {
    if (error) err.current?.focus()
  }, [error])
  useGSAP(
    () => {
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        gsap.from(ref.current, {
          y: 10,
          autoAlpha: 0,
          duration: 0.18,
          ease: 'power2.out',
          clearProps: 'all',
        })
    },
    { scope: ref },
  )
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
      onClick={(e) => {
        if (e.target === ref.current) dismiss()
      }}
    >
      <div className="sheet">
        <div className="modalhead">
          <h2 id="dialog-title">{title}</h2>
          <button type="button" aria-label="Close" className="icon" onClick={dismiss}>
            <X />
          </button>
        </div>
        {error && (
          <p className="error" tabIndex={-1} role="alert" ref={err}>
            {error}
          </p>
        )}
        {children}
      </div>
    </dialog>
  )
}
export function Title({
  title,
  children,
  sub,
}: {
  title: string
  children?: ReactNode
  sub?: ReactNode
}) {
  return (
    <div className="title">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      <div className="actions">{children}</div>
    </div>
  )
}
export function SearchBox({
  value,
  set,
  placeholder,
}: {
  value: string
  set: (s: string) => void
  placeholder: string
}) {
  return (
    <label className="search">
      <Search />
      <input
        type="search"
        placeholder={placeholder}
        aria-label={placeholder}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  )
}
export function Table({
  headers,
  rows,
  open,
  empty = 'No records match this view.',
  limit = 12,
}: {
  headers: string[]
  rows: ReactNode[][]
  open?: (i: number) => void
  empty?: string
  limit?: number
}) {
  const [p, set] = useState(0)
  const page = Math.max(0, Math.min(p, Math.ceil(rows.length / limit) - 1)),
    start = page * limit
  return (
    <>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {headers.map((h) => (
                <th scope="col" key={h}>
                  {h}
                </th>
              ))}
              {open && <th aria-label="Open" />}
            </tr>
          </thead>
          <tbody>
            {rows.slice(start, start + limit).map((cells, j) => (
              <tr
                key={j}
                className={open ? 'clickable' : ''}
                onClick={open ? () => open(start + j) : undefined}
              >
                {cells.map((cell, i) => (
                  <td key={i}>
                    {i === 0 && open ? (
                      <button type="button" className="plain cell">
                        {cell}
                      </button>
                    ) : (
                      cell
                    )}
                  </td>
                ))}
                {open && (
                  <td>
                    <ChevronRight size={16} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <p className="empty table-empty">
            <span>
              <Inbox aria-hidden="true" />
            </span>
            {empty}
          </p>
        )}
      </div>
      {rows.length > limit && (
        <div className="pager">
          {start + 1}–{Math.min(start + limit, rows.length)} of {rows.length}
          <button
            className="icon"
            aria-label="Previous page"
            disabled={!page}
            onClick={() => set(page - 1)}
          >
            <ChevronLeft />
          </button>
          <button
            className="icon"
            aria-label="Next page"
            disabled={start + limit >= rows.length}
            onClick={() => set(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </>
  )
}
export function Hint({ children }: { children: ReactNode }) {
  return <div className="hint">{children}</div>
}
export function Info({ pairs }: { pairs: [string, ReactNode][] }) {
  return (
    <dl className="info">
      {pairs.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v === 0 ? 0 : v || '—'}</dd>
        </div>
      ))}
    </dl>
  )
}
export function Confirm({
  label,
  onClick,
  danger = false,
  disabled = false,
}: {
  label: string
  onClick: () => void
  danger?: boolean
  disabled?: boolean
}) {
  const [confirm, set] = useState(false)
  return (
    <button
      type="button"
      disabled={disabled}
      onBlur={() => set(false)}
      className={danger ? 'danger' : 'primary'}
      onClick={() => {
        if (confirm) {
          set(false)
          onClick()
        } else set(true)
      }}
    >
      {confirm ? 'Confirm ' + label.toLowerCase() : label}
    </button>
  )
}
