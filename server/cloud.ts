import type { IncomingMessage, ServerResponse } from 'node:http'
import { createApp } from './app.ts'
import { backupWorkspace, loadWorkspace, latestBackup } from './snapshot.ts'

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  const origin = process.env.PUBLIC_ORIGIN
  if (!origin || process.env.NODE_ENV !== 'production') {
    res.writeHead(403).end()
    return
  }
  const url = new URL(req.url || '/', origin)
  const route = url.searchParams.get('route') || url.pathname.split('/').at(-1)
  const productionHost = origin === 'https://' + req.headers.host
  const cronHost =
    route === 'backup' && process.env.VERCEL_URL && req.headers.host === process.env.VERCEL_URL
  if (!productionHost && !cronHost) {
    res.writeHead(403).end()
    return
  }
  if (
    !route ||
    ![
      'config',
      'state',
      'session',
      'action',
      'password',
      'login',
      'logout',
      'email',
      'pdf',
      'backup',
      'healthz',
    ].includes(route)
  ) {
    res.writeHead(404).end()
    return
  }
  url.searchParams.delete('route')
  req.url = '/api/' + route + url.search
  res.setHeader('Content-Type', 'application/json')
  if (route === 'config') {
    res.end('{"demo":false}')
    return
  }
  try {
    if (route === 'backup') {
      if (
        !process.env.CRON_SECRET ||
        req.headers.authorization !== 'Bearer ' + process.env.CRON_SECRET
      ) {
        res.writeHead(403).end()
        return
      }
      await backupWorkspace()
      console.info('Daily backup integrity and restore verified')
      res.end('{"verified":true}')
      return
    }
    const w = await loadWorkspace()
    let closed = false
    function close() {
      if (!closed) {
        closed = true
        w.close()
      }
    }
    res.once('finish', close)
    res.once('close', close)
    if (route === 'healthz') {
      w.db.version()
      const last = await latestBackup()
      const ok = !!last && Date.now() - last.getTime() < 36 * 3600000
      res.statusCode = ok ? 200 : 503
      res.end(JSON.stringify({ ok, lastBackup: last }))
      return
    }
    res.removeHeader('Content-Type')
    createApp(w.db, w.dir, true, origin, w.commit)(req, res)
  } catch (e) {
    console.error('Workspace unavailable', e instanceof Error ? e.name : 'Error')
    res.writeHead(503).end('{"error":"Workspace temporarily unavailable. Retry in a moment."}')
  }
}
