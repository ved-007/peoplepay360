import { backup, DatabaseSync } from 'node:sqlite'
import {
  renameSync,
  copyFileSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  existsSync,
  chmodSync,
} from 'node:fs'
import { resolve, join } from 'node:path'
import { createHash } from 'node:crypto'
import { parseArgs } from 'node:util'
import { check } from './payroll.ts'
import { readWorkspace } from './store.ts'
import { validateState } from './operations.ts'

const {
  positionals: [action, source, destination],
} = parseArgs({ allowPositionals: true })
check(
  ['backup', 'restore'].includes(action) && source && destination,
  'Usage: node server/recovery.ts backup|restore SOURCE_DIR NEW_DIR',
)
const src = resolve(source),
  dst = resolve(destination)
check(!existsSync(dst), 'Use a new, empty destination path. Existing files will never be replaced.')
const file = 'hosted.db'
const digest = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex')
const manifest =
  action === 'restore' ? JSON.parse(readFileSync(join(src, 'manifest.json'), 'utf8')) : null
if (action === 'restore')
  check(manifest && manifest[file] === digest(join(src, file)), 'Database checksum mismatch.')
const original = new DatabaseSync(join(src, file), { readOnly: true })
check(
  original.prepare('PRAGMA user_version').get()?.user_version === 1,
  'Expected a hosted workspace.',
)
mkdirSync(dst, { mode: 0o700 })
const target = join(dst, 'unverified.db')
await backup(original, target)
original.close()
chmodSync(target, 0o600)
const snapshot = new DatabaseSync(target)
snapshot.exec('PRAGMA secure_delete=ON; DELETE FROM sessions; VACUUM;')
check(
  snapshot.prepare('PRAGMA integrity_check').get()?.integrity_check === 'ok',
  'SQLite integrity check failed.',
)
check(!snapshot.prepare('PRAGMA foreign_key_check').all().length, 'Invalid account references.')
const state = readWorkspace(snapshot)
validateState(state)
check(
  state.users.every((u) => snapshot.prepare('SELECT id FROM accounts WHERE id=?').get(u.id)),
  'Account data missing.',
)
snapshot.close()
const hashes: Record<string, string> = { [file]: digest(target) }
mkdirSync(join(dst, 'outbox'), { mode: 0o700 })
for (const slip of state.runs.flatMap((r) => r.slips)) {
  if (slip.delivery !== 'Saved locally') continue
  check(/^[a-zA-Z0-9_-]+$/.test(slip.id), 'Invalid attachment ID.')
  const name = 'outbox/' + slip.id + '.eml'
  copyFileSync(join(src, name), join(dst, name))
  hashes[name] = digest(join(dst, name))
  if (manifest) check(manifest[name] === hashes[name], 'Outbox checksum mismatch.')
}
renameSync(target, join(dst, file))
if (!manifest)
  writeFileSync(join(dst, 'manifest.json'), JSON.stringify(hashes, null, 2), { mode: 0o600 })
console.log(
  action +
    ' verified. ' +
    state.employees.length +
    ' employees, ' +
    state.runs.length +
    ' runs, ' +
    (Object.keys(hashes).length - 1) +
    ' messages. Sessions cleared.',
)
