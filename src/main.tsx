import { useState, useEffect, useRef, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronRight,
  LayoutDashboard,
  UsersRound,
  FileText,
  CalendarClock,
  CalendarDays,
  Wallet,
  ChartNoAxesColumn,
  Clock3,
  Menu,
  Bell,
  LogOut,
  UserRound,
  ShieldCheck,
  History,
  Check,
  X,
} from 'lucide-react'
import '@fontsource-variable/dm-sans'
import './styles.css'
import './workspace.css'
import { roles, rank, format, schemas, type View } from '../shared/model'
import {
  AppContext,
  Avatar,
  Brand,
  go,
  link,
  names,
  Modal,
  Hint,
  type Mutation,
  type Page,
  useApp,
  Info,
} from './ui'
import { Coast } from './Coast'
import { Records } from './Records'
import { Payroll } from './Payroll'
import { Dashboard, Alerts } from './Dashboard'
import { clockText, clockTotals } from '../shared/reporting'

async function api(path: string, data?: object) {
  const res = await fetch(
    '/api/' + path,
    data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      : {},
  )
  const result = await res.json()
  if (!res.ok) throw new Error(result.error || 'Request failed.')
  return result
}
let demoEnabled = false,
  demoPassword = ''
function SignIn({ refresh }: { refresh: () => Promise<void> }) {
  const [email, setEmail] = useState(demoEnabled ? 'admin@peoplepay.test' : ''),
    [password, setPassword] = useState(demoEnabled ? demoPassword : ''),
    [visible, show] = useState(false),
    [demo, setDemo] = useState('admin')
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [help, setHelp] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('login', { email, password })
      await refresh()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="login">
      <section className="loginleft">
        <Brand />
        <form className="signin" onSubmit={submit}>
          <span className="eyebrow">WORKSPACE SIGN IN</span>
          <h1>Welcome back</h1>
          <p>Sign in to your HR and payroll workspace.</p>
          <label>
            Work email
            <input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setDemo('')
              }}
            />
          </label>
          <div className="passlabel">
            <label htmlFor="pass">Password</label>
            <button type="button" className="text" onClick={() => setHelp(!help)}>
              Forgot password?
            </button>
          </div>
          <div className="password">
            <input
              id="pass"
              required
              type={visible ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="icon"
              aria-label={visible ? 'Hide password' : 'Show password'}
              onClick={() => show(!visible)}
            >
              {visible ? <EyeOff /> : <Eye />}
            </button>
          </div>
          {help && <Hint>Ask your administrator to reset your password in User access.</Hint>}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="primary signinbtn" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
            <ArrowRight />
          </button>
          {demoEnabled && (
            <>
              <div className="separator">Demo workspace</div>
              <label className="demo">
                <UserRound />
                <select
                  aria-label="Demo account"
                  value={demo}
                  onChange={(e) => {
                    const v = e.target.value
                    setDemo(v)
                    setEmail(v + '@peoplepay.test')
                    setPassword(demoPassword)
                    setError('')
                  }}
                >
                  <option value="" disabled>
                    Choose a demo account
                  </option>
                  {['admin', 'manager', 'payroll', 'hr', 'employee'].map((x, i) => (
                    <option key={x} value={x}>
                      {roles[4 - i]}
                    </option>
                  ))}
                </select>
                <ChevronDown />
              </label>
            </>
          )}
        </form>
        <small className="loginfoot">
          <ShieldCheck /> Accounts are managed by your administrator
        </small>
      </section>
      <div className="art login-art" aria-hidden="true">
        <Coast />
        <div className="art-content">
          <p className="art-tag">
            <span /> PEOPLE OPERATIONS
          </p>
          <h2>
            From first day
            <br /> to payday.
          </h2>
          <p>Employee records, attendance, and payroll in one workspace.</p>
          <div className="art-slip">
            <span className="art-icon">
              <Wallet size={20} />
            </span>
            <div>
              <strong>Payroll review</strong>
              <small>Illustrative workflow</small>
            </div>
            <span className="art-check">
              <Check size={17} />
            </span>
            <div className="art-pipeline">
              <span>
                <i /> Prepare
              </span>
              <span>
                <i /> Review
              </span>
              <span>
                <i /> Finalize
              </span>
            </div>
          </div>
        </div>
        <div className="art-index">
          HR / PAYROLL <span /> PEOPLEPAY360
        </div>
      </div>
    </main>
  )
}
function PasswordForm({ done }: { done: () => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="padding"
      onSubmit={async (e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        if (data.get('next') !== data.get('confirm'))
          return setError('The new passwords must match.')
        setBusy(true)
        try {
          await api('password', {
            current: data.get('current'),
            next: data.get('next'),
          })
          done()
        } catch (err) {
          setError((err as Error).message)
          setBusy(false)
        }
      }}
    >
      <label>
        Current password
        <input name="current" type="password" autoComplete="current-password" required />
      </label>
      <label>
        New password (16+ characters)
        <input
          name="next"
          minLength={16}
          maxLength={128}
          type="password"
          autoComplete="new-password"
          required
        />
      </label>
      <label>
        Confirm new password
        <input name="confirm" type="password" autoComplete="new-password" required />
      </label>
      <p>Changing your password signs you out on every device.</p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button className="primary" disabled={busy}>
        Change password and sign out
      </button>
    </form>
  )
}
function ClockReadout() {
  const { s } = useApp()
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const handle = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(handle)
  }, [])
  const time = now + serverOffset
  const india = new Date(time + 330 * 60000).toISOString()
  const punch = s.attendance.find((a) => a.employee === s.me.employee && a.date === s.today)
  const running = punch?.in && !punch.out
  const { elapsed, worked } = clockTotals(s, punch, india.slice(11, 19))
  const seconds =
    running && punch.openedAt
      ? Math.max(0, Math.floor((time - punch.openedAt) / 1000))
      : elapsed
  return (
    <div className="clockreadout">
      <div>
        <small>{running ? 'Elapsed time' : 'Shift length'}</small>
        <strong role="timer">{clockText(seconds)}</strong>
      </div>
      <div>
        <small>Worked today</small>
        <strong>{clockText(worked).slice(0, 5)}</strong>
      </div>
    </div>
  )
}
let serverOffset = 0
function Shell({ logout }: { logout: () => void }) {
  const { s, page, level, busy, act, error, id, clear } = useApp()
  const [menu, setMenu] = useState(''),
    [mobile, toggle] = useState(false)
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width: 900px)').matches)
  const [navGroup, setNavGroup] = useState('')
  const [panel, open] = useState('')
  const drawer = useRef<HTMLDialogElement>(null)
  const self = s.employees.find((e) => e.id === s.me.employee)!
  const punch = s.attendance.find((a) => a.employee === self.id && a.date === s.today)
  const clocked = !!punch?.in && !punch.out
  const groups: [string, Page[], typeof LayoutDashboard][] = [
    ['Dashboard', ['dashboard'], LayoutDashboard],
    ...(level
      ? ([
          ['Employees', ['employees', 'departments', 'schedules'], UsersRound],
          ['Contracts', ['contracts'], FileText],
        ] as [string, Page[], typeof LayoutDashboard][])
      : []),
    ['Attendance', ['attendance'], CalendarClock],
    [
      'Time off',
      level
        ? ['leave', 'requests', 'allocations', 'types']
        : ['leave', 'requests', 'allocations'],
      CalendarDays,
    ],
    ...(level >= 2
      ? ([['Payroll', ['runs', 'slips', 'structures', 'rules'], Wallet]] as [
          string,
          Page[],
          typeof LayoutDashboard,
        ][])
      : []),
    ...(level
      ? ([['Reports', ['reports'], ChartNoAxesColumn]] as [
          string,
          Page[],
          typeof LayoutDashboard,
        ][])
      : []),
  ]
  const section = groups.find(([, pages]) => pages.includes(page))?.[0]
  const shut = () => {
    setMenu('')
    toggle(false)
    drawer.current?.close()
  }
  useEffect(() => {
    const query = matchMedia('(max-width: 900px)')
    const resize = () => {
      setNarrow(query.matches)
      shut()
    }
    query.addEventListener('change', resize)
    return () => query.removeEventListener('change', resize)
  }, [])
  useEffect(() => {
    if (!narrow || !mobile) return
    const d = drawer.current
    if (d && !d.open) d.showModal()
    return () => d?.close()
  }, [narrow, mobile])
  useEffect(() => {
    const click = (e: MouseEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest('.workbar')) setMenu('')
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu('')
    }
    document.addEventListener('click', click)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('click', click)
      document.removeEventListener('keydown', key)
    }
  }, [])
  useEffect(() => {
    shut()
    setNavGroup('')
    open('')
  }, [page, id])
  function popup(p: string) {
    clear()
    shut()
    open(p)
  }
  const allowed =
    groups.some(([, pages]) => pages.includes(page)) ||
    (page === 'employees' && !level && id === self.id) ||
    (level === 4 && ['history', 'users'].includes(page))
  const nav = (
    <>
      <div className="rail-brand">
        <a href={link('dashboard')} onClick={shut} aria-label="PeoplePay360 dashboard">
          <Brand />
        </a>
        {narrow && (
          <button
            type="button"
            className="icon rail-close"
            aria-label="Close navigation"
            onClick={shut}
          >
            <X />
          </button>
        )}
      </div>
      <p className="rail-heading">Workspace</p>
      <nav className="rail-links" aria-label="Workspace navigation">
        {groups.map(([name, items, Icon]) => {
          const active = items.includes(page)
          const expanded = navGroup === name
          return (
            <div className={'rail-group' + (active ? ' rail-active' : '')} key={name}>
              {items.length === 1 ? (
                <a
                  href={link(items[0])}
                  className="rail-item"
                  aria-current={active ? 'page' : undefined}
                  onClick={shut}
                >
                  <Icon aria-hidden="true" />
                  <span>{name}</span>
                </a>
              ) : (
                <>
                  <button
                    type="button"
                    className="rail-item"
                    aria-expanded={expanded}
                    onClick={() => setNavGroup(expanded ? '' : name)}
                  >
                    <Icon aria-hidden="true" />
                    <span>{name}</span>
                    <ChevronDown className="rail-chevron" aria-hidden="true" />
                  </button>
                  {expanded && (
                    <div className="rail-children">
                      {items.map((item) => (
                        <a
                          key={item}
                          href={link(item)}
                          aria-current={item === page ? 'page' : undefined}
                          onClick={shut}
                        >
                          {names[item]}
                        </a>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )
        })}
      </nav>
      <div className="rail-status">
        <ShieldCheck aria-hidden="true" />
        <div>
          <strong>{demoEnabled ? 'Demo workspace' : 'Private workspace'}</strong>
          <span>{roles[level]}</span>
        </div>
      </div>
    </>
  )
  return (
    <div className="workspace">
      <a
        className="skip"
        href="#content"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('content')?.focus()
        }}
      >
        Skip to content
      </a>
      {narrow ? (
        <dialog
          className="nav-drawer"
          aria-label="Workspace navigation"
          id="workspace-navigation"
          ref={drawer}
          onCancel={(e) => {
            e.preventDefault()
            shut()
          }}
          onClick={(e) => {
            if (e.target === drawer.current) shut()
          }}
        >
          <div className="workspace-nav">{nav}</div>
        </dialog>
      ) : (
        <aside className="workspace-nav" id="workspace-navigation">
          {nav}
        </aside>
      )}
      <div className="workspace-body">
        <header className="workbar">
          <div className="work-where">
            <button
              type="button"
              className="icon nav-toggle"
              aria-label="Navigation"
              aria-expanded={mobile}
              aria-controls="workspace-navigation"
              onClick={() => toggle(true)}
            >
              <Menu />
            </button>
            <div className="crumbs">
              <span>
                {section && page !== 'dashboard' && section !== names[page]
                  ? section
                  : 'Workspace'}
              </span>
              <ChevronRight aria-hidden="true" />
              <strong>{names[page] || 'Workspace'}</strong>
            </div>
          </div>
          <div className="utility">
            <button
              className={clocked ? 'clock clocked' : 'clock'}
              aria-label="Time clock"
              title={clocked ? 'Checked in since ' + punch.in : 'Time clock'}
              onClick={() => popup('clock')}
            >
              <Clock3 />
              <span>{clocked ? 'Checked in' : punch?.out ? 'My hours' : 'Check in'}</span>
            </button>
            <button
              className="icon bell"
              aria-label="Notifications"
              onClick={() => popup('alerts')}
            >
              <Bell />
              {s.requests.some((r) => r.status === 'Pending') && <i />}
            </button>
            <div className="account">
              <button
                className="plain"
                aria-label="Account menu"
                aria-expanded={menu === 'account'}
                onClick={() => {
                  toggle(false)
                  setMenu(menu === 'account' ? '' : 'account')
                }}
              >
                <Avatar name={self.name} />
                <span className="account-name">{self.name}</span>
                <ChevronDown size={15} />
              </button>
              {menu === 'account' && (
                <div className="pop">
                  <strong>{self.name}</strong>
                  <small>{roles[level]}</small>
                  <a href={link('employees', self.id)} onClick={shut}>
                    <UserRound /> My profile
                  </a>
                  {level === 4 && (
                    <>
                      <a href="#users" onClick={shut}>
                        <ShieldCheck /> User access
                      </a>
                      <a href="#history" onClick={shut}>
                        <History /> Activity log
                      </a>
                    </>
                  )}
                  {!demoEnabled && (
                    <button onClick={() => popup('password')}>
                      <ShieldCheck />
                      Change password
                    </button>
                  )}
                  <button onClick={logout}>
                    <LogOut /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main id="content" tabIndex={-1} className="canvas">
          {error && !id && !panel && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {!allowed ? (
            <Hint>
              This page is unavailable for your role. <a href="#dashboard">Open dashboard</a>
            </Hint>
          ) : page in schemas || page === 'history' ? (
            <Records key={page} />
          ) : page === 'runs' || page === 'slips' ? (
            <Payroll key={page} />
          ) : (
            <Dashboard key={page} />
          )}
        </main>
      </div>
      {panel === 'password' && (
        <Modal title="Change password" onClose={() => open('')}>
          <PasswordForm done={() => location.replace('/')} />
        </Modal>
      )}
      {panel === 'clock' && (
        <Modal title="Time clock" onClose={() => open('')}>
          <div className="padding">
            <h3>{self.name}</h3>
            <p>{format(s.today)} · India time</p>
            <ClockReadout />
            <Info
              pairs={[
                ['Check in', punch?.in],
                ['Check out', punch?.out],
              ]}
            />
            {punch?.out ? (
              <Hint>Attendance is complete for today.</Hint>
            ) : (
              <button
                className="primary"
                disabled={busy}
                onClick={async () => {
                  if (await act('punch', {}, clocked ? 'Checked out' : 'Checked in')) open('')
                }}
              >
                <Clock3 />
                {clocked ? 'Check out' : 'Check in'}
              </button>
            )}
          </div>
        </Modal>
      )}
      {panel === 'alerts' && (
        <Modal title="Notifications" onClose={() => open('')}>
          <div
            className="padding"
            onClick={(e) => {
              if ((e.target as HTMLElement).closest('a')) open('')
            }}
          >
            <Alerts />
          </div>
        </Modal>
      )}
    </div>
  )
}
function App() {
  const [s, set] = useState<View | null>(),
    [hash, setHash] = useState(location.hash),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [toast, show] = useState('')
  const lock = useRef(false)
  useEffect(() => {
    if (!s || demoEnabled) return
    let last = Date.now()
    let active = false
    const touch = () => {
      last = Date.now()
      active = true
    }
    const interval = setInterval(async () => {
      if (Date.now() - last >= 30 * 60000) {
        set(null)
        await api('logout', {}).catch(() => {})
        return
      }
      if (!active) return
      active = false
      try {
        await api('session')
      } catch {
        set(null)
      }
    }, 30000)
    window.addEventListener('pointerdown', touch)
    window.addEventListener('keydown', touch)
    return () => {
      clearInterval(interval)
      window.removeEventListener('pointerdown', touch)
      window.removeEventListener('keydown', touch)
    }
  }, [s])
  const [route, filter = ''] = hash.slice(1).split('?'),
    [raw, id = ''] = route.split('/'),
    page = (raw || 'dashboard') as Page
  async function refresh() {
    const next = await api('state')
    if (next) serverOffset = next.serverTime - Date.now()
    set(next)
  }
  useEffect(() => {
    if (!s) return
    const timer = setInterval(() => {
      const date = new Date(Date.now() + serverOffset + 330 * 60000)
        .toISOString()
        .slice(0, 10)
      if (date !== s.today && !lock.current && !document.querySelector('form'))
        refresh().catch(() => set(null))
    }, 1000)
    return () => clearInterval(timer)
  }, [s])
  useEffect(() => {
    api('config')
      .then((config) => {
        demoEnabled = config.demo
        demoPassword = config.demoPassword ?? ''
        return refresh()
      })
      .catch(() => set(null))
    const update = () => {
      setError('')
      setHash(location.hash)
      if (!location.hash.includes('/')) window.scrollTo(0, 0)
    }
    addEventListener('hashchange', update)
    return () => removeEventListener('hashchange', update)
  }, [])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => show(''), 3000)
    return () => clearTimeout(t)
  }, [toast])
  useEffect(() => {
    document.title = (s ? names[page] || 'Workspace' : 'Sign in') + ' · PeoplePay360'
  }, [s, page])
  if (s === undefined)
    return (
      <div className="loading">
        <Brand />
      </div>
    )
  if (!s) return <SignIn refresh={refresh} />
  const act: Mutation = async (action, opts = {}, message = 'Changes saved') => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      const { id } = await api('action', {
        action,
        ...opts,
        version: s.version,
      })
      await refresh()
      show(message)
      return id
    } catch (e) {
      const m = (e as Error).message
      setError(m)
      if (m === 'Please sign in again.') set(null)
    } finally {
      setBusy(false)
      lock.current = false
    }
  }
  const close = () => go(!rank(s.me) && page === 'employees' ? 'dashboard' : page, '', filter)
  return (
    <AppContext.Provider
      value={{
        s,
        act,
        busy,
        error,
        level: rank(s.me),
        clear: () => setError(''),
        page,
        id,
        filter,
        close,
      }}
    >
      <Shell
        logout={async () => {
          await api('logout', {})
          set(null)
          setError('')
          location.hash = ''
        }}
      />
      {toast && (
        <div className="toast" role="status">
          <Check />
          {toast}
        </div>
      )}
    </AppContext.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
