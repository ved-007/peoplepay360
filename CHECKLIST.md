# PeoplePay360 project checklist

Updated 16 December 2026. The first three sections cover the confirmed defects and project requirements. Production extensions are tracked separately.

## 1. Fix confirmed defects first

- [x] **Correct hourly unpaid leave deductions.** Passed one-hour, multiple-entry and partial-period tests. One hour at ₹96,200 over 23 eight-hour days deducts ₹522.83. [Tests](tests/priority1.test.ts)
- [x] **Make employee and HR attendance agree.** Employee views now receive only their effective schedule dates and schedule IDs. HR and employee tests agree on 8.5 worked hours, one overtime hour and scheduled leave days. [Tests](tests/priority1.test.ts)
- [x] **Keep historical payroll visible after a department rename.** Stable department IDs now drive filters, charts and CSV. Legacy slips resolve their original department on read and retain the saved label. Tested renaming and reuse of the previous name. [Tests](tests/priority1.test.ts)
- [x] **Match the leave balance shown to what can be approved.** Approval now splits requests across eligible allocations, earliest expiry first. A 21-day request used 2 + 19 days and reversal restored both balances. [Tests](tests/priority1.test.ts)

## 2. Complete or clarify the project requirements

- [x] **Draft payroll edits.** Draft and computed runs accept scope and employee changes, recheck eligibility and reset to Draft. Only managers and admins can remove people. Validated and paid runs remain locked. [Tests](tests/priority2.test.ts)
- [x] **Dashboard exceptions.** Duplicate warnings link to the original run. The dashboard separates current open punches and overdue check-outs. Coverage counts scheduled shifts through today, excluding approved whole days off. [Tests](tests/priority2.test.ts)
- [x] **Monthly average salary.** The monthly KPI combines split periods by employee and divides the paid total by the distinct paid headcount. [Tests](tests/priority2.test.ts)
- [x] **Time clock details.** The time clock shows a checked-in indicator, elapsed shift timer and worked time after breaks. Completed shifts use stored punches. [Tests](tests/priority2.test.ts)
- [x] **Verify local SMTP delivery.** Two fictional inboxes were tested over authenticated STARTTLS on loopback. PDF contents matched each recipient. One forced rejection was reported as failed, and retry delivered only the failed message. No external provider was contacted. [SMTP test](tests/smtp.test.ts)
- [x] **Rehearse the five-minute demonstration.** The [paced Chrome rehearsal](tests/browser.ts) completed both scenarios at 4 minutes 59 seconds on a fresh database. It verified the ₹57,700 dashboard increase, the balance change from 8 to 7 days, employee payroll restrictions and a running timer. All five roles passed. [Walkthrough](DEMO.md)

## 3. Strengthen reliability and delivery

- [x] Two signed-in users raced to update the same department. One change committed and the stale write was rejected. [Tests](tests/reliability.test.ts)
- [x] Renaming, deleting, moving or reordering a referenced salary rule fails before saving. [Tests](tests/reliability.test.ts)
- [x] Schedule and leave edits take effect on the current India calendar date. Tests verify old punches, same-day edits and unpaid leave spanning a change. [Tests](tests/reliability.test.ts)
- [x] HTTP tests cover user creation, downgrade, password reset, deactivation and immediate session revocation. [Tests](tests/reliability.test.ts)
- [x] Keyboard navigation, accessible field names, enlarged text and 375px mobile layouts passed Chrome and automated axe checks for the schedule editor and both pay-run steps. No manual screen-reader session was run. [Test](tests/accessibility.ts)
- [x] Private GitHub repository and GitHub Actions checks for type checking, production build, tests, browser flows, accessibility and Docker startup. Local data, secrets and attachments are excluded. [Workflow](.github/workflows/checks.yml)

## Private portfolio release

- [x] Hosted sign-in has no demo picker or shared credentials. Password rotation, inactivity expiry, administrator recovery and session revocation are covered by tests.
- [x] Hosted email stays local even if SMTP settings are present. Tests use a temporary HTTPS reverse proxy and fictional data.
- [x] Backup and restore drill checks database consistency, local attachments, session clearing and corruption rejection.
- [x] Deploy the private portfolio on Vercel Hobby with HTTPS and Vercel Authentication on all deployments. Anonymous production and deployment requests redirect to sign-in.
- [x] Persist the fictional SQLite workspace and local-only outbox in a private Blob store. Verified stale write rejection, login across requests, dashboard data, PDF download and logout on the live site.
- [x] Schedule a daily 03:15 UTC backup to seven rotating private objects outside the function filesystem. Triggered the protected backup route manually and verified the restored copy. The authenticated health endpoint reports backup age. The first unattended invocation remains to be observed.
- [x] Configure a separate daily anonymous perimeter check in GitHub Actions. [Operations guide](DEPLOY.md)

## 4. Optional extensions for real-world use

These are outside the required local demo. Prioritize them according to the intended deployment.

- [ ] Independently review identity, privileges and sensitive records before considering real staff data.
- [ ] Plan database migrations and a durable external email queue if the scope changes beyond the private demo.
- [ ] Add holiday calendars, overnight and split shifts, multiple hourly leave requests on a day, and automatic splitting when contracts change mid-month.
- [ ] Add audited adjustments and reversals for finalized payroll. Review statutory calculations for the target jurisdiction before using real salaries.
- [ ] Integrate actual payment and reconciliation services if required. Mark paid currently records a status and date.

## Already present

- [x] Five roles, admin-managed accounts, employee cards and lists, linked profiles, contracts and schedules.
- [x] Attendance punches and corrections, leave types, allocations, approvals, refusals and balance tracking.
- [x] Two-step pay-run creation, duplicate protection, ordered fixed, percentage and formula rules, validation, paid history and printable PDFs.
- [x] Dashboard filters, charts, department CSV export, local email generation, [setup instructions and roadmap](README.md).

**Verification.** All 28 tests, TypeScript, the production build and four browser suites passed locally, including the private HTTPS workflow. The [priority browser suite](tests/priority-browser.ts) checks CSV reconciliation, duplicate links, draft changes, split salary and leave, role-based attendance, overdue check-outs and mobile layout. Test writes used isolated databases. An earlier read-only check reconciled all 136 existing paid slips over six runs against department totals. Email tests used a local SMTP inbox only.
