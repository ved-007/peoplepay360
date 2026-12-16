import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { Store } from './store.ts'
import { check } from './payroll.ts'
import { rank } from '../shared/model.ts'

const { DATA_DIR, RECOVERY_EMAIL, RECOVERY_PASSWORD } = process.env
check(
  DATA_DIR && RECOVERY_EMAIL && RECOVERY_PASSWORD,
  'Supply DATA_DIR, RECOVERY_EMAIL and RECOVERY_PASSWORD through the operator environment.',
)
const path = resolve(DATA_DIR, 'hosted.db')
check(existsSync(path), 'Hosted database missing.')
const db = new Store(path, '', { email: '', password: '' })
try {
  db.transaction(() => {
    const s = db.state()
    const user = s.users.find(
      (u) => u.email === RECOVERY_EMAIL.trim().toLowerCase() && rank(u) === 4 && u.active,
    )
    check(
      user && s.employees.some((e) => e.id === user.employee && e.active),
      'No active administrator with this address.',
    )
    db.setPassword(user.id, RECOVERY_PASSWORD)
    db.db.prepare('DELETE FROM sessions WHERE user=?').run(user.id)
    db.log('System operator', 'Administrator recovery', user.id)
  })
  console.log('Administrator password reset. Previous sessions revoked.')
} finally {
  db.db.close()
}
