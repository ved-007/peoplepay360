# Five-minute PeoplePay360 walkthrough

For a repeatable rehearsal, run `npm.cmd run build` followed by `npm.cmd run rehearse`. Chrome runs the two scenarios in a fresh temporary database on port 3680 with local email only. The script logs timed cues and checks the dashboard increase, allocation balance and employee access within the five-minute window. Additional role checks run after that window.

Use a fresh demo workspace with local email delivery. Select Admin, sign in and keep the dashboard on the current month. The sample accounting rules are fictional.

## 0:00–0:35 · Start with the dashboard

Show net salary paid, generated payslips, attendance and pending requests. Select Engineering, explain that the chart and payroll totals change with the selected department, then restore all departments. Note the current net salary total.

## 0:35–1:40 · Hire an employee

1. Choose Employees, then Employees. Switch between the card and list views. Choose New employee.
2. Enter Demo Patel, demo.patel@peoplepay.test, Engineering, Software engineer, Full-time, Standard week and bank digits 1234. Create the employee.
3. Open Contracts from the new profile. Choose New contract. Enter ₹60,000 for the monthly wage and choose the first day of this month. Leave the end date empty. Check Regular salary and save.
4. Point out that the employee profile links directly to the other HR records. In Employees, open Working schedules and inspect the five daily shifts and calculated 40-hour week.

## 1:40–3:10 · Turn the contract into a payslip

1. Return to Dashboard and select New pay run. Keep Regular salary and the current month. Continue to employee selection.
2. Show the duplicate warning and the link to the existing pay run for already-paid employees. Search for Demo Patel and select just that employee. Create pay run.
3. Choose Compute. Open the payslip to show basic salary of ₹36,000, allowances of ₹24,000, deductions of ₹2,300 and net salary of ₹57,700. The employer match is separate. With no time entries, the demo flags attendance for review. Its monthly wage remains payable under the sample policy.
4. Follow the pay run link back. Validate and confirm. Mark paid and confirm. Choose Send payslips, then Create emails in local outbox mode.
5. Open the payslip. Show Print payslip and Download email. Return to Dashboard and verify the total increased by ₹57,700.

## 3:10–4:35 · Allocate and consume leave

1. Open Time off, then Allocations. Create an Annual leave allocation of 8 days for Demo Patel with the default validity dates. Open it and approve it.
2. Open Time off, then Requests. Choose New request and select Demo Patel. Use Annual leave for one weekday inside the allocation period. Use the same start and end date.
3. Save and approve the request. Follow the allocation link on the approved request and show 8 allocated, 1 taken and 7 remaining.
4. Show the approval record in the activity log through the account menu.

## 4:35–5:00 · Verify the role boundary

Sign out. Select Employee and sign in again. Show personal balances, check in, then reopen the clock to show the timer and worked time. This role cannot open company payroll or user administration. Close with the roadmap for production identity, reviewed payroll policies and historical corrections.
