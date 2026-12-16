import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { request } from 'node:http'
test('Hosted entrypoint requires configuration, rejects demo credentials and persists its own administrator', async () => {
  mkdirSync('tmp', { recursive: true })
  const dir = mkdtempSync('tmp/hosted-')
  const email = 'owner@example.test',
    password = randomBytes(20).toString('hex')
  const origin = 'https://app.example.test'
  const start = (secret: string) =>
    spawn(process.execPath, ['server/main.ts'], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        NODE_ENV: 'production',
        DATA_DIR: dir,
        PORT: '3685',
        ADMIN_EMAIL: email,
        ADMIN_PASSWORD: secret,
        PUBLIC_ORIGIN: origin,
        SMTP_HOST: '',
      },
    })
  assert.equal((await once(start(''), 'exit'))[0], 1)
  function call(path: string, body?: object, site = origin) {
    return new Promise<{ code: number; cookie: string; text: string }>((resolve, reject) => {
      const req = request(
        {
          hostname: '127.0.0.1',
          port: 3685,
          path,
          method: body ? 'POST' : 'GET',
          headers: { Host: 'app.example.test', Origin: site, 'Content-Type': 'application/json' },
        },
        (res) => {
          let text = ''
          res.on('data', (part) => (text += part))
          res.on('end', () =>
            resolve({ code: res.statusCode!, cookie: res.headers['set-cookie']?.[0] ?? '', text }),
          )
        },
      )
      req.on('error', reject)
      req.end(body ? JSON.stringify(body) : undefined)
    })
  }
  for (const secret of [password, randomBytes(20).toString('hex')]) {
    const child = start(secret)
    try {
      await Promise.race([
        once(child.stdout, 'data'),
        once(child, 'exit').then(() => {
          throw Error('Startup failed')
        }),
      ])
      assert.equal((await call('/healthz')).code, 200)
      assert.equal(JSON.parse((await call('/api/config')).text).demo, false)
      assert.equal(
        (await call('/api/login', { email: 'admin@peoplepay.test', password: 'PeoplePay360!' }))
          .code,
        401,
      )
      assert.equal(
        (await call('/api/login', { email, password }, 'https://other.example.test')).code,
        400,
      )
      const login = await call('/api/login', { email, password })
      assert.equal(login.code, 200)
      assert.match(login.cookie, /Secure/)
    } finally {
      if (child.exitCode === null) {
        const stopped = once(child, 'exit')
        child.kill()
        await stopped
      }
    }
  }
})
