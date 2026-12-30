import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

export function testDirectory(name: string) {
  mkdirSync('tmp', { recursive: true })
  const dir = mkdtempSync(resolve('tmp', name + '-'))
  // Wait until test hooks and child servers have released their SQLite files.
  process.once('exit', () => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }))
  return dir
}
