import express from 'express'
import { resolve } from 'node:path'
import { mkdirSync, existsSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { z } from 'zod'
import { Store, demoPassword } from './store.ts'
import { access, command } from './operations.ts'
import { check, Problem } from './payroll.ts'
import { mode, send, pdf, outboxPath } from './delivery.ts'
import { rank } from '../shared/model.ts'

function now() {
  const d = new Date(Date.now() + 330 * 60000).toISOString()
  return { day: d.slice(0, 10), time: d.slice(11, 16) }
}
const port = Number(process.env.PORT || 3600)
const hosted = process.env.NODE_ENV === 'production'
const origin = process.env.PUBLIC_ORIGIN
const password = process.env.ADMIN_PASSWORD || ''
const initializing = hosted && !existsSync(resolve(process.env.DATA_DIR || 'data', 'hosted.db'))
if (
  hosted &&
  (!origin ||
    !origin.startsWith('https://') ||
    new URL(origin).origin !== origin ||
    !process.env.DATA_DIR ||
    (initializing && (!process.env.ADMIN_EMAIL || password.length < 16 || password.length > 128)) ||
    process.argv.includes('--dev'))
)
  throw new Error(
    'Hosted mode requires an HTTPS PUBLIC_ORIGIN, DATA_DIR, ADMIN_EMAIL and ADMIN_PASSWORD of at least 16 characters.',
  )
const dir = resolve(process.env.DATA_DIR || 'data')
mkdirSync(dir, { recursive: true })
const db = new Store(
  resolve(dir, hosted ? 'hosted.db' : 'peoplepay.db'),
  now().day,
  hosted ? { email: process.env.ADMIN_EMAIL!, password } : undefined,
)
const attempts = new Map<string, number[]>()
function limited(email: string) {
  const now = Date.now()
  for (const [key, times] of attempts) if (times.at(-1)! <= now - 60000) attempts.delete(key)
  for (const key of ['*', email.toLowerCase()]) {
    const recent = (attempts.get(key) ?? []).filter((t) => t > now - 60000)
    if (recent.length >= (key === '*' ? 60 : 8)) return true
    attempts.set(key, [...recent, now])
  }
  return false
}
const app = express()
app.use((_req, res, next) => {
  if (hosted)
    res.set({
      'Strict-Transport-Security': 'max-age=31536000',
      'Content-Security-Policy':
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
      'Permissions-Policy': 'camera=(),microphone=(),geolocation=()',
    })
  next()
})
app.disable('x-powered-by')
app.get('/healthz', (_req, res) => {
  db.version()
  res.json({ ok: true })
})
app.use((req, res, next) => {
  if (
    hosted
      ? req.get('host') !== new URL(origin!).host
      : !['127.0.0.1', 'localhost'].includes(req.hostname)
  )
    return res.sendStatus(403)
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
  })
  next()
})
app.get('/api/config', (_req, res) =>
  res
    .set('Cache-Control', 'no-store')
    .json(hosted ? { demo: false } : { demo: true, demoPassword }),
)
app.use('/api', express.json({ limit: '64kb' }), async (req, res) => {
  res.set('Cache-Control', 'no-store')
  try {
    const token = req.headers.cookie?.match(/(?:^|; *)pp360=([a-f0-9]+)/)?.[1] || ''
    const { day, time } = now()
    if (req.method === 'POST') {
      check(
        req.is('application/json') &&
          (hosted
            ? req.headers.origin === origin
            : !req.headers.origin || req.headers.origin === 'http://' + req.get('host')),
        'Use the local application to submit changes.',
      )
      if (req.path === '/login') {
        const { email, password } = z
          .object({ email: z.email().max(180), password: z.string().max(128) })
          .parse(req.body)
        if (hosted && limited(email))
          return res
            .status(429)
            .set('Retry-After', '60')
            .json({ error: 'Too many attempts. Try again in one minute.' })
        const secret = db.authenticate(email, password)
        if (!secret)
          return res.status(401).json({
            error: 'Check your work email and password or ask your administrator about access.',
          })
        return res
          .cookie('pp360', secret, {
            httpOnly: true,
            secure: hosted,
            sameSite: 'strict',
            maxAge: 28800000,
          })
          .json({ ok: true })
      }
      if (req.path === '/logout') {
        db.logout(token)
        return res.clearCookie('pp360', { secure: hosted }).json({ ok: true })
      }
    }
    if (!token)
      return req.path === '/state'
        ? res.json(null)
        : res.status(401).json({ error: 'Please sign in again.' })
    const s = db.state(),
      u = db.session(token, s)

    if (!u) return res.status(401).json({ error: 'Please sign in again.' })
    if (req.method === 'GET' && req.path === '/session') return res.json({ ok: true })
    if (hosted && req.method === 'POST' && req.path === '/password') {
      const { current, next } = z
        .object({ current: z.string().max(128), next: z.string().min(16).max(128) })
        .parse(req.body)
      if (limited(u.email)) return res.status(429).json({ error: 'Try again in one minute.' })
      check(
        current !== next && db.verify(u.email, current)?.id === u.id,
        'Check your existing password and choose a different new one.',
      )
      db.transaction(() => {
        db.setPassword(u.id, next)
        db.db.prepare('DELETE FROM sessions WHERE user=?').run(u.id)
        db.log(u.email, 'Password changed', u.id)
      })
      return res.clearCookie('pp360', { secure: true }).json({ ok: true })
    }
    if (req.method === 'GET' && req.path === '/state') {
      const activity =
        rank(u) === 4
          ? db.db.prepare('SELECT * FROM history ORDER BY version DESC LIMIT 100').all()
          : []
      const manager = s.employees.find((e) => e.id === u.employee)?.manager
      const managerName = s.employees.find((e) => e.id === manager)?.name || ''
      const payload = JSON.stringify({
        ...access(s, u),
        minPasswordLength: hosted ? 16 : 10,
        managerName,
        me: u,
        today: day,
        serverTime: Date.now(),
        version: db.version(),
        mail: mode,
        activity,
      })
      res.type('json')
      if (req.acceptsEncodings('gzip'))
        return res.set('Content-Encoding', 'gzip').send(gzipSync(payload))
      return res.send(payload)
    }
    if (req.method === 'GET' && ['/pdf', '/email'].includes(req.path)) {
      check(rank(u) >= 2, 'Payroll access required.')
      const run = s.runs.find((r) => r.slips.some((x) => x.id === req.query.id))
      check(run && run.status !== 'Draft', 'Compute the payslip first.')
      const slip = run.slips.find((p) => p.id === req.query.id)!
      if (req.path === '/email') {
        check(slip.delivery === 'Saved locally', 'Local message unavailable.')
        return res.download(outboxPath(dir, slip.id), 'Payslip.eml')
      }
      return res
        .set('Content-Disposition', 'inline; filename="Payslip-' + run.start + '.pdf"')
        .type('pdf')
        .send(await pdf(run, slip))
    }
    if (req.method === 'POST' && req.path === '/action') {
      const c = command.parse(req.body)
      if (c.action === 'send') {
        check(
          rank(u) >= 2 && c.version === db.version(),
          'Check your permissions and refresh this page.',
        )
        const run = s.runs.find((r) => r.id === c.id)
        check(run, 'Pay run not found.')
        await send(db, dir, run, u.email)
        return res.json({ id: run.id })
      }
      return res.json({ id: db.change(u, c, day, time) })
    }
    res.sendStatus(404)
  } catch (e) {
    if (e instanceof z.ZodError) {
      const issue = e.issues[0]
      return res.status(422).json({ error: issue.path.join(' ') + ' — ' + issue.message })
    }
    if (e instanceof Problem) return res.status(400).json({ error: e.message })
    console.error(e)
    res.status(500).json({ error: 'Could not complete this operation. Check the server log.' })
  }
})
if (process.argv.includes('--dev')) {
  const { createServer } = await import('vite')
  const vite = await createServer({
    server: {
      middlewareMode: true,
      fs: {
        deny: [
          '.env',
          '.env.*',
          '**/.git/**',
          '**/data/**',
          '**/.codex-attachments/**',
          '**/tmp/**',
        ],
      },
    },
    appType: 'spa',
  })
  app.use(vite.middlewares)
} else app.use(express.static('dist'))
app.use(
  (
    err: Error & { status?: number },
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    const status = err.status === 413 ? 413 : err.status === 400 ? 400 : 500
    res
      .status(status)
      .json({ error: status === 413 ? 'Request too large.' : 'Request could not be processed.' })
  },
)
const server = app.listen(port, hosted ? '0.0.0.0' : '127.0.0.1', () =>
  console.log(hosted ? 'Hosted PeoplePay360 ready' : 'PeoplePay360 at http://127.0.0.1:' + port),
)

function shutdown() {
  server.close(() => {
    db.db.close()
    process.exit(0)
  })
  setTimeout(() => process.exit(1), 30000).unref()
}
process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)
