import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, appendFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { Store } from '../server/store.ts'
import { send, mode } from '../server/delivery.ts'

test('Live backup and isolated restore preserve payroll and email, invalidate sessions and reject corruption', async (t) => {
  mkdirSync('tmp', { recursive: true })
  const root = mkdtempSync('tmp/recovery-')
  const cfg = { email: 'owner@example.test', password: randomBytes(20).toString('hex') }
  const db = new Store(root + '/hosted.db', '2026-12-16', cfg)
  t.after(() => db.db.close())
  const token = db.authenticate(cfg.email, cfg.password)!
  assert.ok(token)
  assert.notEqual(db.db.prepare('select token from sessions').get()?.token, token)
  db.db.exec('UPDATE sessions SET last_seen=0')
  assert.equal(db.session(token, db.state()), undefined)
  const active = db.authenticate(cfg.email, cfg.password)!
  const run = db.state().runs[0]
  assert.equal(mode, 'Local outbox')
  await send(db, root, run, cfg.email)
  function command(action: string, src: string, dst: string) {
    return spawnSync(process.execPath, ['server/recovery.ts', action, src, dst], {
      encoding: 'utf8',
    })
  }
  const saved = command('backup', root, root + '/copy')
  assert.equal(saved.status, 0, saved.stderr)
  const restore = command('restore', root + '/copy', root + '/restored')
  assert.equal(restore.status, 0, restore.stderr)
  const recovered = new Store(root + '/restored/hosted.db', '2026-12-16', cfg)
  t.after(() => recovered.db.close())
  assert.deepEqual(recovered.state(), db.state())
  assert.ok(db.session(active, db.state()))
  assert.equal(recovered.session(active, recovered.state()), undefined)
  assert.ok(recovered.authenticate(cfg.email, cfg.password))
  for (const p of run.slips)
    assert.deepEqual(
      readFileSync(root + '/outbox/' + p.id + '.eml'),
      readFileSync(root + '/restored/outbox/' + p.id + '.eml'),
    )
  assert.notEqual(command('restore', root + '/copy', root).status, 0)
  appendFileSync(root + '/copy/hosted.db', 'changed')
  assert.notEqual(command('restore', root + '/copy', root + '/invalid').status, 0)
  const replacement = randomBytes(24).toString('hex')
  const reset = spawnSync(process.execPath, ['server/reset-admin.ts'], {
    env: {
      ...process.env,
      DATA_DIR: root + '/restored',
      RECOVERY_EMAIL: cfg.email,
      RECOVERY_PASSWORD: replacement,
    },
    encoding: 'utf8',
  })
  assert.equal(reset.status, 0, reset.stderr)
  assert.equal(recovered.authenticate(cfg.email, cfg.password), undefined)
  assert.ok(recovered.authenticate(cfg.email, replacement))
  assert.ok(db.authenticate(cfg.email, cfg.password))
})
