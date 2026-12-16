import test from 'node:test'
import assert from 'node:assert/strict'
import { SMTPServer } from 'smtp-server'
import { generate } from 'selfsigned'
import { getCACertificates, setDefaultCACertificates } from 'node:tls'
import { inflateSync } from 'node:zlib'
import { Store } from '../server/store.ts'
import { command } from '../server/operations.ts'

// Decode text operators in the PDFKit test fixture, independently of the email envelope.
function pdfText(message: string) {
  const part = message.split(/Content-Type: application\/pdf/i)
  assert.equal(part.length, 2)
  const bytes = Buffer.from(part[1].split('\r\n\r\n')[1].split('\r\n--')[0], 'base64')
  assert.equal(bytes.subarray(0, 4).toString(), '%PDF')
  const stream = bytes.toString('latin1').match(/\nstream\r?\n([\s\S]*?)\r?\nendstream/)
  assert.ok(stream)
  const ops = inflateSync(Buffer.from(stream[1], 'latin1')).toString('latin1')
  return [...ops.matchAll(/<([a-f0-9]+)>/gi)]
    .map((m) => Buffer.from(m[1], 'hex').toString('latin1'))
    .join('')
}

test('Local STARTTLS inbox receives only the matching PDF and retries only a failed recipient', async (t) => {
  const creds = await generate([{ name: 'commonName', value: 'localhost' }], {
    extensions: [
      {
        name: 'subjectAltName',
        altNames: [
          { type: 7, ip: '127.0.0.1' },
          { type: 2, value: 'localhost' },
        ],
      },
    ],
  })
  const original = getCACertificates()
  setDefaultCACertificates([creds.cert])
  t.after(() => setDefaultCACertificates(original))
  const db = new Store(':memory:', '2026-12-16')
  t.after(() => db.db.close())
  const admin = db.state().users[0]
  function action(data: object) {
    return db.change(
      admin,
      command.parse({ version: db.version(), ...data }),
      '2026-12-16',
      '09:00',
    )
  }
  const id = action({
    action: 'createRun',
    data: {
      employees: ['e27', 'e28'],
      structure: 'regular',
      start: '2026-12-01',
      end: '2026-12-31',
      department: '',
      kind: '',
    },
  })
  action({ action: 'compute', id })
  action({ action: 'validate', id })
  const batch = () => db.state().runs.find((r) => r.id === id)!
  const [a, b] = batch().slips
  const inbox: { to: string; message: string; secure: boolean }[] = []
  let reject = true
  const server = new SMTPServer({
    name: 'localhost',
    cert: creds.cert,
    key: creds.private,
    logger: false,
    disableReverseLookup: true,
    onAuth(auth, _session, done) {
      if (auth.username === 'test' && auth.password === 'fixture') done(null, { user: 'test' })
      else done(new Error('Invalid test credentials'))
    },
    onRcptTo(address, _session, done) {
      if (reject && address.address === b.email) done(new Error('Simulated mailbox failure'))
      else done()
    },
    onData(stream, session, done) {
      let message = ''
      stream.on('data', (chunk) => {
        message += chunk.toString()
      })
      stream.on('end', () => {
        inbox.push({
          to: session.envelope.rcptTo.map((x) => x.address).join(','),
          message,
          secure: session.secure,
        })
        done()
      })
    },
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  t.after(() => new Promise<void>((resolve) => server.close(resolve)))
  const address = server.server.address()
  assert.ok(address && typeof address !== 'string' && address.address === '127.0.0.1')
  // The test process never uses the host's real SMTP configuration.
  Object.assign(process.env, {
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: String(address.port),
    SMTP_USER: 'test',
    SMTP_PASS: 'fixture',
    SMTP_FROM: 'payroll@peoplepay.test',
  })
  const { send, mode } = await import('../server/delivery.ts')
  assert.equal(mode, 'SMTP')
  await send(db, '', batch(), admin.email)
  assert.deepEqual(
    batch().slips.map((p) => p.delivery),
    ['Sent', 'Failed'],
  )
  assert.equal(inbox.length, 1)
  reject = false
  await send(db, '', batch(), admin.email)
  assert.deepEqual(
    batch().slips.map((p) => p.delivery),
    ['Sent', 'Sent'],
  )
  await assert.rejects(send(db, '', batch(), admin.email), /already distributed/)
  assert.deepEqual(
    inbox.map((item) => item.to),
    [a.email, b.email],
  )
  for (const [i, p] of [a, b].entries()) {
    const { message, secure } = inbox[i]
    assert.equal(secure, true)
    assert.ok(message.includes('To: ' + p.email))
    const text = pdfText(message)
    assert.ok(text.includes(p.name))
    assert.ok(!text.includes([b, a][i].name))
  }
})
