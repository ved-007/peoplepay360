import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { pack, unpack } from '../server/snapshot.ts'
import { Store } from '../server/store.ts'

test('Serverless snapshots preserve committed WAL data and outbox across cold starts', (t) => {
  mkdirSync('tmp', { recursive: true })
  const dir = mkdtempSync('tmp/cloud-')
  const db = new Store(dir + '/hosted.db', '2026-12-16', {
    email: 'demo@example.test',
    password: randomBytes(24).toString('hex'),
  })
  t.after(() => db.db.close())
  db.log('System', 'Test snapshot', 'sample')
  mkdirSync(dir + '/outbox')
  writeFileSync(dir + '/outbox/sample.eml', 'fictional email')
  const bytes = pack(db, dir)
  const restored = unpack(bytes)
  t.after(() => restored.close())
  assert.equal(restored.db.version(), db.version())
  assert.deepEqual(restored.db.state(), db.state())
  assert.equal(readFileSync(restored.dir + '/outbox/sample.eml', 'utf8'), 'fictional email')
  assert.throws(() => unpack(bytes.subarray(0, 20)))
})
