# PeoplePay360

A private HR and payroll portfolio application for a fictional Indian company. React and TypeScript provide the interface, Express handles requests, and Node's SQLite driver stores records. All five roles use the same server. This build is designed for a hackathon demonstration with synthetic data.

[Engineering walkthrough and interview guide](EXPLAINER.md) · [Deployment guide](DEPLOY.md) · [Five-minute walkthrough](DEMO.md) · [Design decisions](DESIGN.md)

## Hosted portfolio

[Open the private deployment](https://peoplepay360-one.vercel.app) with your authorized Vercel account. The sample credentials below work only on localhost. See the [release instructions](DEPLOY.md) for the private storage and backup setup.

## Run locally

Use Node.js 24.12 or newer and npm. The app was developed with Node 26.12.1. In PowerShell, run these commands from the project directory.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Open [the local app](http://127.0.0.1:3600). To use a different port, set `$env:PORT = '3610'` before starting the server. For development use `npm.cmd run dev` to serve Vite and the API together.

The sign-in screen pre-fills a demo account. The role picker selects another set of credentials. The server always checks the email and password and loads the assigned permissions from SQLite.

| Account | Role | Permissions |
|---|---|---|
| admin@peoplepay.test | Admin | All operations, user access and change history |
| manager@peoplepay.test | HR Payroll Manager | HR, payroll configuration and removal of unfinished runs or slips |
| payroll@peoplepay.test | HR Payroll User | HR, payroll processing, read-only salary configuration |
| hr@peoplepay.test | HR Manager | HR, attendance, leave approvals and HR reports |
| employee@peoplepay.test | Employee | Own profile, attendance, leave requests and balances |

All five seeded accounts use the demo password `PeoplePay360!`. Accounts are created and maintained by an administrator through the avatar menu. The strongest assigned role determines access. An administrator cannot change their own role. A second administrator can reset another user's password.

**Use fictional data only.** Keep the server local. This demo intentionally exposes the sample credentials in the sign-in screen. It does not transfer money, calculate statutory tax, file returns or check regulatory compliance.

## Build and verification sequence

1. Define the shared entities, field validation, dates and work calendar in `shared/model.ts`.
2. Enforce permissions, linked records, leave approval and HR changes in `server/operations.ts`. A transaction in `server/store.ts` reads the current records, checks the revision, applies the change, verifies references and writes an activity entry. A stale client must refresh before retrying.
3. Evaluate salary components and protect finalized snapshots in `server/payroll.ts`. Produce PDFs and separate messages in `server/delivery.ts`.
4. Serve authenticated records through `server/main.ts`. The React modules under `src` use the same employee IDs and routes. Filters and detail pages can be opened by link. The dashboard refreshes after successful writes. Reload to see another session's changes.
5. Verify the server, run the browser scenarios and inspect screen layouts.

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run smoke
npm.cmd run test:priority
npm.cmd run test:a11y
npm.cmd run rehearse
```

The priority browser suite uses a separate temporary database on port 3681. It reconciles a department rename against the dashboard and exported CSV, follows the duplicate link, edits computed pay runs, checks a 21-day request across two allocations and compares employee attendance with HR. The rehearsal command paces the two demo scenarios over five minutes on port 3680, then checks the remaining roles. All browser suites use local outbox delivery.

The smoke test uses installed Chrome in headless mode, a new database under `tmp`, an isolated loopback server on port 3678 and local email delivery. It checks the two demo scenarios, role boundaries and mobile navigation. Set `CHROME_CHANNEL` to `msedge` to test with installed Edge. With a running demo, `node tests/check.ts` saves screen captures for several viewport sizes under `tmp/screens`. Use the same PORT environment value as the server.

## Data and operating assumptions

- Local files live under `data` by default. A new empty database seeds 32 fictional employees and six payroll months relative to the first start. A new `DATA_DIR` creates a separate demo without erasing existing work. The SQLite schema stores validated JSON records keyed by entity and ID, plus credentials, sessions and activity tables. This small deployment reads the workspace into memory for each operation and checks links in application code.
- Time is India Standard Time. A workday has one interval and an optional break. One attendance record per employee and date is allowed. Full shifts and punches longer than six hours deduct the configured break. Recorded punches use minute precision. The live timer measures elapsed time from check-in, and Worked today deducts applicable breaks. Employee views receive their contract schedule dates and schedule IDs without contract wages. Authorized staff can record absences and correct times. Attendance health is completed entries divided by recorded entries, including absences and open punches in the denominator. Shift coverage counts recorded scheduled shifts through today, including explicit absences. It excludes approved full days off, future dates and days outside assigned contract periods. A previous day's open punch is overdue.
- Leave uses scheduled workdays or hours within one shift. An allocation becomes usable after approval. An allocation must cover the complete requested interval to contribute to a request. Approval draws from eligible balances in earliest-expiry order and records each deduction. The request links to each contributing allocation. A pending request does not spend any balance. Approved requests consume balance through their stored allocation link. Removing an approved request restores each charged balance. Hourly unpaid leave keeps fractional days through salary calculation. Overlapping requests for the same person are rejected, including two hourly requests on the same day.
- Pay periods may be full or partial months. A single contract must cover the chosen period. Split the run at a contract change. The wage is prorated by scheduled days in the month. By default a salaried worker receives their monthly wage, adjusted for approved unpaid leave and overtime. Absent or incomplete attendance is available for review. Missing bank details block validation. Only the last four digits are stored in this demo.
- Draft runs reserve employee dates. Duplicate or overlapping selections are blocked both in the wizard and on the server. Compute generates component lines. Use Edit pay run on a draft or computed run to revise the period, structure or selection. Payroll users can add employees. Managers and administrators can also remove them. Saving checks eligibility, clears stale amounts and returns the same run to Draft. Validation checks for changed inputs and locks the snapshot. Mark paid records a status and date. Correct HR records and recompute before validation. A paid or validated run cannot be deleted or recomputed.
- The dashboard groups monthly paid slips by employee for the average salary. The chart, department filter and CSV use saved department IDs. A rename preserves the original name on issued slips. Older records resolve the ID from the saved scope, original label or referenced contract on read, then store it on the next successful write. Attendance filters use the contract for each date. Leave filters use the period start. Both fall back to the employee profile. Headcount reflects current active staff. Leave balances show current consumption against allocations covering the selected period. Reports supports department CSV export.

## Salary rules

A structure contains rules with distinct sequence numbers and codes. Rules run in ascending order. A fixed rule takes an INR amount. A percentage rule uses an input or an earlier code as its base. Formula rules accept decimal numbers, parentheses, arithmetic and uppercase identifiers. No user scripts are run.

| Input | Meaning |
|---|---|
| MONTHLY, WAGE | Contract wage and scheduled period wage |
| EXPECTED, DAYS | Scheduled workdays and days with complete attendance |
| HOURS, OVERTIME | Completed worked hours and overtime hours |
| UNPAID | Approved unpaid days, including hourly fractions |
| EARNINGS | Accumulated basic salary and allowances |
| DEDUCTIONS, CONTRIBUTIONS | Accumulated employee deductions and employer costs |

Each component is rounded to two decimal places using decimal arithmetic. Configure one Basic, Gross and Net component. Gross must reconcile to earnings, and Net must be last and reconcile to gross less deductions. Employer contributions are disclosed separately. For example, the demo formula `WAGE * UNPAID / EXPECTED` computes the unpaid leave deduction. Schedule and leave policy edits take effect from the current calendar date in India. Earlier dates use the last saved version for that day. Edits from before version tracking cannot be reconstructed. The sample savings, overtime and meal rules are fictional company policies.

## PDF and email

Print payslip opens a PDF from a computed or finalized run. The browser can print or save it. Send payslips works on validated or paid runs. The default **Local outbox** writes one MIME message with one attached PDF per employee under `data/outbox`. Open a distributed payslip to download its email. Repeated distribution skips successful recipients. Failed deliveries are shown per slip.

For a controlled SMTP test, use a separate directory and test addresses only. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `SMTP_USER` and `SMTP_PASS` in a local, untracked `.env` file and restart with `npm.cmd start`. Port 465 uses implicit TLS. Other ports require STARTTLS. The action asks for confirmation before sending. SMTP acceptance does not verify final inbox delivery. The automated SMTP test uses a private STARTTLS server on loopback with temporary test credentials and a test-only certificate. It checks each PDF's employee name and retries a rejected recipient. No external inbox is used.

## Roadmap

1. Add a production setup with no sample credentials, managed identity, account recovery, stronger session controls and independently reviewed permissions.
2. Normalize the data into relational tables with database-level constraints, migrations, paginated APIs, historical schedule versions, recovery tests and a persistent delivery queue.
3. Add holiday calendars, overnight shifts, correction runs, and reviewed jurisdiction-specific pay policies.
4. Expand accessibility testing with screen readers, add multilingual PDF fonts and introduce an employee portal for secure payslip pickup.
