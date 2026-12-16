import { get, list, put, BlobPreconditionFailedError } from '@vercel/blob'
import { gzipSync, gunzipSync } from 'node:zlib'
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
  existsSync,
  mkdtempSync,
  rmSync,
} from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Store } from './store.ts'
import { WriteConflict } from './app.ts'
import { validateState } from './operations.ts'

export const live = 'private/workspace-v1.gz'
export function pack(db: Store, dir: string) {
  db.db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  const out = join(dir, 'outbox')
  const files: Record<string, string> = {}
  if (existsSync(out))
    for (const name of readdirSync(out)) {
      if (/^[a-z0-9_-]+\.eml$/i.test(name)) files[name] = readFileSync(join(out, name), 'base64')
    }
  const bytes = gzipSync(
    JSON.stringify({ db: readFileSync(join(dir, 'hosted.db'), 'base64'), files }),
  )
  if (bytes.length > 12000000) throw Error('Demo capacity reached')
  return bytes
}
export function unpack(bytes: Buffer) {
  const data = JSON.parse(gunzipSync(bytes, { maxOutputLength: 64000000 }).toString())
  const dir = mkdtempSync(join(tmpdir(), 'pp360-'))
  const dispose = () => rmSync(dir, { recursive: true, force: true })
  try {
    const file = join(dir, 'hosted.db')
    writeFileSync(file, Buffer.from(data.db, 'base64'))
    mkdirSync(join(dir, 'outbox'))
    for (const [name, body] of Object.entries<string>(data.files)) {
      if (!/^[a-z0-9_-]+\.eml$/i.test(name)) throw Error('Invalid message name')
      writeFileSync(join(dir, 'outbox', name), Buffer.from(body, 'base64'))
    }
    const db = new Store(file, '', { email: '', password: '' })
    return {
      db,
      dir,
      close: () => {
        db.db.close()
        dispose()
      },
    }
  } catch (e) {
    dispose()
    throw e
  }
}
export async function loadWorkspace(path = live) {
  const result = await get(path, { access: 'private', useCache: false })
  if (!result?.stream || !result.blob.etag) throw Error('Missing workspace')
  const workspace = unpack(Buffer.from(await new Response(result.stream).arrayBuffer()))
  const commit = async () => {
    try {
      await put(path, pack(workspace.db, workspace.dir), {
        access: 'private',
        addRandomSuffix: false,
        ifMatch: result.blob.etag,
        contentType: 'application/gzip',
      })
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError) throw new WriteConflict()
      throw e
    }
  }
  return { ...workspace, commit }
}
export async function backupWorkspace() {
  const w = await loadWorkspace()
  try {
    validateState(w.db.state())
    w.db.db.exec('PRAGMA secure_delete=ON; DELETE FROM sessions; VACUUM;')
    const bytes = pack(w.db, w.dir)
    const path = 'recovery/day-' + new Date().getUTCDay() + '.gz'
    await put(path, bytes, {
      access: 'private',
      allowOverwrite: true,
      addRandomSuffix: false,
      contentType: 'application/gzip',
    })
    const copy = await loadWorkspace(path)
    try {
      validateState(copy.db.state())
      if (
        copy.db.version() !== w.db.version() ||
        copy.db.db.prepare('SELECT user FROM sessions').get() ||
        copy.db.db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok'
      )
        throw Error('Verification failed')
    } finally {
      copy.close()
    }
  } finally {
    w.close()
  }
}

export async function latestBackup() {
  const result = await list({ prefix: 'recovery/day-' })
  return result.blobs.sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime())[0]?.uploadedAt
}
