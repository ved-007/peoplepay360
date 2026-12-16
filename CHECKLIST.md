# PeoplePay360 project checklist

Updated 16 December 2026. The first two sections cover the confirmed defects and project requirements. Production extensions are tracked separately.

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

- [ ] Extend the existing stale revision tests to two simultaneous signed-in users editing the same record. Regression tests now cover the four defects, mid-month department changes and missing scheduled attendance.
- [ ] Validate dependent salary rules when renaming, deleting or reordering rules. Flag broken references before a payroll user starts computation.
- [ ] Keep historical working patterns and leave policies effective by date. Verify that editing a current schedule cannot change older attendance reports.
- [ ] Test user creation, deactivation, password resets and permissions changes end to end. Check that existing sessions lose access after a role downgrade.
- [ ] Check keyboard-only workflows, screen-reader labels, larger text, and phone layouts for the schedule editor and pay-run wizard.
- [ ] Establish a Git baseline and automated type, test, build and browser checks. The repository had no commits at review time. Keep the local database, attachments, generated emails and secrets excluded.

## 4. Optional extensions for real-world use

These are outside the required local demo. Prioritize them according to the intended deployment.

- [ ] Replace shared demo logins with individual onboarding and recovery. Add production session controls and review access to sensitive records.
- [ ] Add a hosted environment, backups, a restore drill, migrations, monitoring and a durable email queue.
- [ ] Add holiday calendars, overnight and split shifts, multiple hourly leave requests on a day, and automatic splitting when contracts change mid-month.
- [ ] Add audited adjustments and reversals for finalized payroll. Review statutory calculations for the target jurisdiction before using real salaries.
- [ ] Integrate actual payment and reconciliation services if required. Mark paid currently records a status and date.

## Already present

- [x] Five roles, admin-managed accounts, employee cards and lists, linked profiles, contracts and schedules.
- [x] Attendance punches and corrections, leave types, allocations, approvals, refusals and balance tracking.
- [x] Two-step pay-run creation, duplicate protection, ordered fixed, percentage and formula rules, validation, paid history and printable PDFs.
- [x] Dashboard filters, charts, department CSV export, local email generation, [setup instructions and roadmap](README.md).

**Verification.** All 22 tests, TypeScript, the production build, formatting checks and both Chrome suites passed. The [priority browser suite](tests/priority-browser.ts) checks CSV reconciliation, duplicate links, draft changes, split salary and leave, role-based attendance, overdue check-outs and mobile layout. Test writes used isolated databases. A separate read-only check reconciled all 136 existing paid slips over six runs against department totals. Email tests used a local SMTP inbox only.
