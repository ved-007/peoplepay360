import express from 'express'
import { resolve } from 'node:path'
import { mkdirSync, existsSync } from 'node:fs'
import { Store } from './store.ts'
import { createApp } from './app.ts'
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
const app = createApp(db, dir, hosted, origin)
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
          '**/.vercel/**',
          '**/.codex-attachments/**',
          '**/tmp/**',
        ],
      },
    },
    appType: 'spa',
  })
  app.use(vite.middlewares)
} else app.use(express.static('dist'))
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
