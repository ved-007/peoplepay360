import PDFDocument from 'pdfkit'
import nodemailer from 'nodemailer'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { format, type Slip, type Run } from '../shared/model.ts'
import type { Store } from './store.ts'
import { check } from './payroll.ts'

export const mode =
  process.env.NODE_ENV !== 'production' && process.env.SMTP_HOST ? 'SMTP' : 'Local outbox'
export function pdf(run: Run, p: Slip) {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 44, info: { Title: 'Payslip ' + run.name } })
    const chunks: Buffer[] = []
    doc
      .on('data', (c) => chunks.push(c))
      .on('error', reject)
      .on('end', () => resolve(Buffer.concat(chunks)))
    function label(
      text: string,
      x: number,
      y: number,
      size = 11,
      bold = false,
      width = 240,
      right = false,
    ) {
      doc
        .font(bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(size)
        .fillColor(bold ? '#09685f' : '#213c40')
        .text(text, x, y, {
          width,
          align: right ? 'right' : 'left',
          height: size * 1.4,
          ellipsis: true,
          lineBreak: false,
        })
    }
    function header() {
      label('PeoplePay360', 44, 45, 19, true)
      label('Payslip   /   ' + run.status, 300, 49, 12, true, 250, true)
      label(p.name, 44, 99, 19, true, 320)
      label(run.name, 370, 103, 13, true, 180, true)
      label(p.department + '   /   ' + p.position, 44, 127, 10, false, 284)
      label(format(run.start) + ' - ' + format(run.end), 330, 127, 10, false, 220, true)
      label(
        run.structureName +
          '    /    ' +
          p.days +
          ' worked days    /    ' +
          p.hours +
          ' hours    /    ' +
          Number(p.unpaid.toFixed(6)) +
          ' unpaid days',
        44,
        161,
        10,
        false,
        500,
      )
      doc.rect(44, 193, 507, 30).fill('#e0f1ea')
      label('Salary component', 54, 202, 10, true)
      label('Category', 283, 202, 10, true)
      label('Amount (INR)', 404, 202, 10, true, 136, true)
    }
    header()
    let y = 237
    for (const line of p.lines) {
      if (y > 690) {
        doc.addPage()
        header()
        y = 237
      }
      const bold = ['Net', 'Gross'].includes(line.category)
      label(line.name, 54, y, 11, bold, 222)
      label(line.category, 283, y, 10, false, 115)
      label(
        (line.category === 'Deduction' && line.amount ? '-' : '') +
          line.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 }),
        400,
        y,
        11,
        bold,
        140,
        true,
      )
      doc
        .moveTo(44, y + 21)
        .lineTo(551, y + 21)
        .strokeColor('#dfe8e7')
        .stroke()
      y += 33
    }
    label(
      'Net pay     INR ' + p.net.toLocaleString('en-IN', { minimumFractionDigits: 2 }),
      44,
      y + 20,
      16,
      true,
      500,
    )
    label(
      'Employer contributions are shown separately and do not reduce net pay.',
      44,
      y + 49,
      9,
      false,
      505,
    )
    doc.end()
  })
}
export function outboxPath(dir: string, id: string) {
  return join(dir, 'outbox', id + '.eml')
}
const active = new Set<string>()
export async function send(db: Store, dir: string, run: Run, actor: string) {
  check(['Paid', 'Validated'].includes(run.status), 'Validate before distribution.')
  check(!active.has(run.id), 'Distribution is already running.')
  const smtp = mode === 'SMTP'
  const sent = smtp ? 'Sent' : 'Saved locally'
  const pending = run.slips.filter((p) => p.delivery !== 'Sent' && p.delivery !== sent)
  check(pending.length, 'All payslips were already distributed.')
  if (smtp) check(process.env.SMTP_FROM, 'Set SMTP_FROM before sending.')
  else mkdirSync(join(dir, 'outbox'), { recursive: true })
  const transport = smtp
    ? nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_PORT === '465',
        requireTLS: true,
        auth: process.env.SMTP_USER
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
          : undefined,
        disableFileAccess: true,
        disableUrlAccess: true,
      })
    : nodemailer.createTransport({ streamTransport: true, buffer: true })
  active.add(run.id)
  try {
    for (const p of pending) {
      let status = 'Failed'
      try {
        const result = await transport.sendMail({
          from: process.env.SMTP_FROM || 'payroll@peoplepay.test',
          to: p.email,
          subject: 'Payslip for ' + run.name,
          text: 'Your payslip is attached. Contact your payroll team with questions.',
          attachments: [{ filename: 'Payslip.pdf', content: await pdf(run, p) }],
        })
        if (!smtp) writeFileSync(outboxPath(dir, p.id), result.message as Buffer)
        status = sent
      } catch {
        /* Record failures individually so the operator can retry. */
      }
      db.transaction(() => {
        const s = db.state()
        s.runs.find((r) => r.id === run.id)!.slips.find((x) => x.id === p.id)!.delivery = status
        db.persist(s)
        db.log(actor, status, p.id)
      })
    }
  } finally {
    active.delete(run.id)
    transport.close()
  }
}
