import { DatabaseSync } from 'node:sqlite'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { blank, type State, type User, rank } from '../shared/model.ts'
import { seed } from './seed.ts'
import { check } from './payroll.ts'
import { operate, validateState, type Command } from './operations.ts'
import { z } from 'zod'

export class Store {
  db: DatabaseSync
  constructor(path: string, today: string, bootstrap?: { email: string; password: string }) {
    this.db = new DatabaseSync(path)
    this.db.exec(`PRAGMA journal_mode=WAL;
     PRAGMA busy_timeout=3000;
     CREATE TABLE IF NOT EXISTS records(kind TEXT,id TEXT,body TEXT NOT NULL CHECK(json_valid(body)),position INTEGER,PRIMARY KEY(kind,id));
     CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,salt TEXT,secret BLOB);
     CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user TEXT REFERENCES accounts(id) ON DELETE CASCADE,expires INTEGER);
     CREATE TABLE IF NOT EXISTS history(version INTEGER PRIMARY KEY,at TEXT,actor TEXT,action TEXT,record TEXT);`)
    if (!this.version())
      this.transaction(() => {
        const s = seed(today)
        if (bootstrap) {
          const email = z.email().toLowerCase().parse(bootstrap.email)
          const admin = s.users[0]
          admin.email = email
          s.users = [admin]
          s.employees[0].email = email
          validateState(s)
          this.db.exec('PRAGMA user_version=1')
        }
        this.persist(s)
        for (const user of s.users)
          this.setPassword(user.id, bootstrap?.password ?? 'PeoplePay360!')
        this.log('System', 'Demo created', 'PeoplePay360')
      })
    if (bootstrap && this.db.prepare('PRAGMA user_version').get()?.user_version !== 1)
      throw new Error('Hosted mode cannot use an existing demo database.')
  }
  transaction<T>(fn: () => T) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      this.db.exec('COMMIT')
      return result
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }
  log(actor: string, action: string, record: string) {
    this.db
      .prepare('INSERT INTO history(at,actor,action,record) VALUES(?,?,?,?)')
      .run(new Date().toISOString(), actor, action, record)
  }
  version() {
    return Number(this.db.prepare('SELECT max(version) as n FROM history').get()?.n || 0)
  }
  state() {
    const s = blank()
    for (const row of this.db.prepare('SELECT kind,body FROM records ORDER BY position').all()) {
      s[row.kind as keyof State].push(JSON.parse(String(row.body)))
    }
    // Legacy slips have only the historical label. Resolve before any rename or reassignment.
    // The next successful transaction persists the ID alongside the original display name.
    for (const run of s.runs)
      for (const slip of run.slips) {
        if (!slip.departmentId) {
          const contract = s.contracts.find((c) => c.id === slip.contract)
          const original = s.departments.find((d) => d.name === slip.department)
          slip.departmentId = run.department || original?.id || contract?.department || ''
        }
      }
    return s
  }
  persist(s: State) {
    const existing = new Map(
      this.db
        .prepare('SELECT kind,id,position,body FROM records')
        .all()
        .map((row) => [row.kind + '/' + row.id, row]),
    )
    const save = this.db.prepare('INSERT OR REPLACE INTO records VALUES(?,?,?,?)')
    for (const [key, list] of Object.entries(s))
      list.forEach((row, i) => {
        const ref = key + '/' + row.id,
          old = existing.get(ref),
          body = JSON.stringify(row)
        if (old?.body !== body || old.position !== i) save.run(key, row.id, body, i)
        existing.delete(ref)
      })
    for (const row of existing.values())
      this.db
        .prepare('DELETE FROM records WHERE kind=? AND id=?')
        .run(String(row.kind), String(row.id))
  }
  setPassword(id: string, value: unknown) {
    const password = z.string().min(10).max(128).parse(value)
    const salt = randomBytes(16).toString('hex')
    this.db
      .prepare('INSERT OR REPLACE INTO accounts VALUES(?,?,?)')
      .run(id, salt, scryptSync(password, salt, 64))
  }
  authenticate(email: string, password: string) {
    const user = this.state().users.find((x) => x.email === email.toLowerCase() && x.active)
    const account = this.db.prepare('SELECT * FROM accounts WHERE id=?').get(user?.id || '')
    const digest = scryptSync(password, String(account?.salt), 64)
    if (
      !account ||
      !user ||
      !timingSafeEqual(digest, account.secret as Uint8Array) ||
      !this.state().employees.some((e) => e.id === user.employee && e.active)
    )
      return
    const token = randomBytes(32).toString('hex')
    this.db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now())
    this.db
      .prepare('INSERT INTO sessions VALUES(?,?,?)')
      .run(token, user.id, Date.now() + 8 * 3600000)
    return token
  }
  session(token: string, s: State) {
    const id = this.db
      .prepare('SELECT user FROM sessions WHERE token=? AND expires>?')
      .get(token, Date.now())?.user
    return s.users.find(
      (x) => x.id === id && x.active && s.employees.some((e) => e.id === x.employee && e.active),
    )
  }
  change(u: User, c: Command, day: string, time: string) {
    return this.transaction(() => {
      check(this.version() === c.version, 'Records changed. Refresh the page before saving.')
      const s = this.state()
      const actor = s.employees.find((e) => e.id === u.employee)!.name
      const id = operate(s, u, c, day, time)
      validateState(s)
      if (c.key === 'users' && ['save', 'delete'].includes(c.action)) {
        check(rank(u) === 4, 'Admin access required.')
        if (c.action === 'delete') this.db.prepare('DELETE FROM accounts WHERE id=?').run(id)
        else if (!c.id || c.data.password) this.setPassword(id, c.data.password)
        this.db.prepare('DELETE FROM sessions WHERE user=?').run(id)
      }
      if (c.key === 'employees' && c.action === 'save' && c.data.active === false) {
        const account = s.users.find((x) => x.employee === id)
        if (account) this.db.prepare('DELETE FROM sessions WHERE user=?').run(account.id)
      }
      this.persist(s)
      this.log(actor, c.action + ' ' + (c.key || ''), id)
      return id
    })
  }
}
