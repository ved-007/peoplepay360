# PeoplePay360 | How an HR and payroll application works

## What is PeoplePay360?

PeoplePay360 is a web application for human resources (HR) and payroll staff. It is a demonstration project for a fictional Indian company.

**HR** keeps records about employees, their contracts and their time at work. **Payroll** is the process that a company uses to calculate how much it must pay each employee.

PeoplePay360 connects these two activities. It uses the records that HR maintains to calculate salaries. It also shows how the system calculated each amount.

## Why would a company use it?

Suppose an employee asks, “Why does my payslip show ₹57,700 when my contract says ₹60,000?”

If HR keeps contracts, attendance and leave in separate files, a payroll officer must compare those files. The officer must also find the salary rules that apply to the employee.

In PeoplePay360, the officer can open the **payslip**. This document shows the earnings and deductions for one employee for one period.

| What the employee wants to know | Where the answer comes from |
|---|---|
| What is my monthly salary? | The contract specifies ₹60,000. |
| Did the company deduct money for leave? | The leave records show no approved unpaid leave for this period. |
| Why did I receive ₹2,300 less? | The salary rules deduct ₹1,800 for savings and ₹500 for meals. |
| How much is due to me? | The payslip shows ₹60,000 − ₹2,300 = **₹57,700**. |

The application calculates the amount due. It can record a payment date. It does not transfer money to a bank account.

[Use the application](#how-does-one-employee-go-through-the-system) · [Calculate pay](#how-does-the-system-calculate-pay) · [Understand the code](#how-does-the-software-work) · [Review problems](#which-problems-did-the-project-team-find) · [Explain the project](#how-do-i-explain-this-project-on-a-call)

## How does one employee go through the system?

Follow Demo Patel from the first day of employment to the first payslip.

### 1. HR creates an employee record

The record identifies Patel. It contains a name, an email address and other personal details. The system gives the record an ID.

**Why use an ID?** Two employees can have the same name. The ID lets the system select the correct person's attendance, leave and payslips.

### 2. HR adds a contract

The contract specifies the wage, the department, the work schedule and the salary structure. A **salary structure** is a set of rules that the system uses to calculate pay.

Patel has a monthly wage of ₹60,000 and the Regular salary structure. The contract covers the full month.

**Why keep the contract separate?** Patel can change jobs or receive a new wage. HR can record new terms and keep the same employee ID.

### 3. The employee records time and requests leave

A check-in records the start of work. A check-out records the end. The system uses the schedule and the recorded times to calculate work hours and overtime.

HR can assign eight days of annual leave to Patel. This is a **leave allocation**. If HR approves one full workday of leave, seven days remain.

**Does every absence reduce pay?** No. The leave policy specifies whether the leave is paid. The example salary rule deducts money for approved unpaid leave. A missing check-out gives a warning.

### 4. A payroll officer creates a pay run

A **pay run** is a group of payslips for a specified period. A run can contain one employee or many employees.

The officer selects the month, salary structure and employees. The server checks each employee before it creates the run.

- Is the employee active?
- Does one contract cover the full period?
- Does the contract match the selected structure and filters?
- Does another run already include this employee for any part of the period?

If Patel changes contracts during the month, the officer can use two separate periods. The application does not divide the month automatically.

### 5. The officer checks and approves the result

| Screen action | Result | Why this step is necessary |
|---|---|---|
| Create pay run | Draft | The officer can check the period and the employee list. |
| Compute | Computed | The officer can examine each amount and warning. |
| Validate | Validated | The server calculates the amounts again. It locks the run if the checks pass. |
| Mark paid | Paid | The server records the payment status and date. |

If the officer changes the employee list after computation, the run returns to Draft. The officer must calculate the amounts again.

### 6. The officer supplies the payslip and checks the total

The officer can print a PDF after computation. After validation, the officer can also create an email with the PDF attached.

The default configuration saves each email in a local folder. It does not send the email to an external address.

The dashboard shows the total net pay for paid runs. If Patel is the only new payment, the total must increase by ₹57,700. Use the same month and department for both checks.

## How does the system calculate pay?

**Gross pay** is the sum of earnings before employee deductions. **Net pay** is the amount due to the employee after deductions.

Use Patel's full month as an example. Assume no overtime and no unpaid leave. These sample rules are company policies for the demo.

| Step | Rule | Amount |
|---|---|---:|
| Basic salary | 60% of ₹60,000 | ₹36,000 |
| Housing allowance | 40% of the basic salary | ₹14,400 |
| Flexible allowance | ₹60,000 − ₹36,000 − ₹14,400 | ₹9,600 |
| **Gross pay** | ₹36,000 + ₹14,400 + ₹9,600 | **₹60,000** |
| Savings deduction | 5% of ₹36,000 | ₹1,800 |
| Meal deduction | Fixed amount | ₹500 |
| **Net pay** | ₹60,000 − ₹1,800 − ₹500 | **₹57,700** |

The employer also contributes ₹1,800 to the savings plan. The company pays this amount separately. A second deduction of ₹1,800 would give Patel too little money.

### What happens if HR approves one hour of unpaid leave?

Assume that Patel has 20 scheduled workdays. Each workday has eight work hours.

1. Calculate the daily wage. ₹60,000 ÷ 20 = ₹3,000.
2. Calculate the fraction of the workday. 1 ÷ 8 = 0.125.
3. Calculate the deduction. ₹3,000 × 0.125 = ₹375.
4. Calculate the new net pay. ₹57,700 − ₹375 = **₹57,325**.

This example shows why the payroll code needs the work schedule. One hour is a different fraction of a six-hour shift.

### What happens if the run covers only part of the month?

The system divides the scheduled days in the period by the scheduled days in the month. It multiplies the monthly wage by this fraction.

For 10 of 20 scheduled days, the period wage is ₹30,000. One unpaid day costs ₹30,000 ÷ 10 = ₹3,000. Use the days in the period for this second calculation.

### How can HR change the calculation?

A payroll manager can configure a fixed amount, a percentage or a formula. The [sample rules](server/seed.ts) define the initial values. The [payroll code](server/payroll.ts) applies the rules.

The order is important. The system must calculate the basic salary before it can calculate the housing allowance.

The function `formula` reads numbers, names, brackets and arithmetic operators. It does not execute a formula as JavaScript. The function `calculate` uses Decimal.js and rounds each amount to two decimal places.

The system also checks the result. Gross pay must equal total earnings. Net pay must be the last result and must equal gross pay minus deductions.

## How does the software work?

The project uses a **modular monolith**. This means that one server application contains separate modules for different tasks. The modules run together and use one database.

```text
Browser
  React displays forms, tables and payslips.
       │
       │ HTTP request and response
       ▼
Node.js server
  Express receives the request.
       │
       ├── Account and permission checks
       ├── Employee, attendance and leave operations
       ├── Payroll calculations
       └── PDF and email preparation
       │
       ▼
Storage
  SQLite stores records, accounts, sessions and change history.
  The local outbox stores email files.
```

### What is each technology for?

| Technology | Function in this project | Example |
|---|---|---|
| React | Displays data and collects user input. | The officer selects Patel and clicks Compute. |
| TypeScript | Checks the types of values during development. | The code defines which fields a payslip contains. |
| Vite | Builds the files that the browser loads. | The production build goes into the dist folder. |
| Node.js | Runs the server code. | It runs the salary calculation outside the browser. |
| Express | Directs HTTP requests to server code. | A request to /api/action can start a calculation. |
| Zod | Checks incoming values while the app runs. | The server checks the format of a login request. |
| SQLite | Saves data in a database file. | A saved run remains available after a restart if the file remains available. |
| PDFKit and Nodemailer | Create PDF documents and email messages. | Each employee's email contains that employee's payslip. |

### What is an API? Where does this project use one?

An application programming interface (API) specifies how one part of the software can request work from another part.

The React screen needs a salary calculation. It sends a request to the server. The server checks the request, calculates the salary and saves the result. React then requests the latest records.

| Request | Purpose |
|---|---|
| GET /api/config | Check whether the server uses demo mode. |
| POST /api/login | Check the email address and password. |
| GET /api/state | Get the records that the current user can see. |
| POST /api/action | Request an operation such as Compute, Validate or Approve. |
| GET /api/pdf | Get a payslip PDF for an authorized user. |

### What happens in the code when I click Compute?

1. [React](src/main.tsx) sends the action, the run ID and the current data version.
2. [Express](server/main.ts) checks the request and identifies the user.
3. [The store](server/store.ts) starts a database transaction. It checks the data version.
4. [The operations module](server/operations.ts) checks whether the user can process payroll.
5. [The payroll module](server/payroll.ts) calls `makeSlip` for each employee. This function collects contract, schedule, attendance and leave data.
6. The function `calculate` applies the salary rules. The run receives the Computed status.
7. The store checks the records, saves the changes and records the action in the history.
8. React requests the latest data. The officer can now open the payslip.

A **transaction** is a group of database operations that must succeed together. If a check fails, SQLite can cancel the changes in that transaction. This prevents a failed calculation from saving only part of a run.

### Why does Validate calculate the salary again?

Suppose a payroll officer calculates ₹57,700 for Patel. HR then approves the hour of unpaid leave from the previous example.

**First check: Is the screen current?** Both users started with version 42. The leave approval changed the version to 43. The server rejects a save from version 42. The officer must refresh the screen.

**Second check: Is the calculation current?** The screen now has version 43. The saved calculation can still show ₹57,700. Validation calculates ₹57,325 and detects the difference.

The officer must compute the run again and examine the new amount. Validation also checks that bank details are present.

The version check prevents an old screen from saving changes. The second calculation prevents approval of an old salary amount.

### How does the database organize the data?

| SQLite table | Contents |
|---|---|
| records | Business records in JSON format. Each record has a type and an ID. A run contains its payslips. |
| accounts | A password hash and a separate random value called a salt for each account. |
| sessions | A login token, account reference and expiry time. |
| history | The data version, user, action, record reference and time. |

The history identifies who changed a record. It does not contain every previous field value. A finalized payslip keeps the employee details and amounts that payroll approved.

### How does the system control access?

**Authentication** answers “Who is this user?” The server checks the password with scrypt. After login, the browser gets a cookie that identifies an eight-hour session.

**Authorization** answers “What can this user do?” The server checks the user's role when it supplies data and when it receives an action.

| Role | Example of permitted work |
|---|---|
| Employee | Check personal time records and request leave. |
| HR Manager | Correct attendance and approve leave. |
| HR Payroll User | Process payroll and read salary rules. |
| HR Payroll Manager | Change salary rules and remove unfinished runs. |
| Admin | Manage accounts and examine the activity history. |

The local role selector fills in login details. The server gets permissions from the account. It also checks PDF requests. Account changes cancel the affected user's existing sessions.

## Which problems did the project team find?

### 1. An hour of unpaid leave gave an incorrect deduction

The leave request used hours. The salary rule used days. The calculation must convert the hours to a fraction of the scheduled shift before it applies the rule.

The [test](tests/priority1.test.ts) uses a monthly wage of ₹96,200 and 23 eight-hour days. One unpaid hour must deduct ₹522.83. The test also checks partial periods and multiple entries.

### 2. HR and employees saw different attendance results

Both screens needed the applicable work schedule. The employee screen needed enough schedule data to calculate hours without access to private contract details.

The [test](tests/priority1.test.ts) compares both views. They must show 8.5 hours of work and one hour of overtime.

### 3. A department name change affected old reports

A name can change. Another department can also use the old name. The report now uses a stable department ID. The payslip keeps the original name.

The [test](tests/priority1.test.ts) changes the name and then uses the old name for another department.

### 4. The leave balance was sufficient, but approval failed

A request for 21 days needed two allocations. One had 2 days available. The other had 19 days available.

The approval code now uses the allocation that expires first. It then takes the remaining days from the next valid allocation. The [test](tests/priority1.test.ts) also checks that a reversal restores both balances.

### 5. The container check failed during deployment preparation

A **container** packages the application with the software it needs to run. Docker builds this package. GitHub Actions runs automated checks on the project. This process is called continuous integration (CI).

The local CI log in `tmp/ci.log` recorded error 56, “Connection reset by peer.” The test tried to contact the server after Docker started the container.

The application may still have been starting. The log does not prove the exact cause. The old check handled a refused connection. This failure was a connection reset.

Commit `0d246f3` changed the [workflow](.github/workflows/checks.yml). It permits up to 12 retries with a two-second delay. It also collects container logs on failure.

The workflow now checks three things separately.

1. Can the server read the database and answer a request to `/healthz`?
2. Does `/api/config` show that demo mode is off?
3. Does the home page return the expected HTML?

A successful health check cannot prove that the home page works. The server checks the requested host name after the health route. A wrong host name can cause a 403 response on the home page.

**What can I claim in an interview?** The CI check failed and the workflow changed. The available evidence does not confirm a public deployment or an outage for users.

## How would I deploy the application?

The [Dockerfile](Dockerfile) builds the React files and prepares the Node.js server. The [deployment guide](DEPLOY.md) gives the configuration steps for a private demo.

```text
Browser → HTTPS proxy → Node.js container → persistent storage
```

- The proxy receives HTTPS requests and passes them to the server. It must preserve the original host name.
- The server supplies the React files and the API. A static file host alone cannot run the salary calculation.
- The hosted application requires an HTTPS origin, a data directory and initial administrator credentials.
- The local demo uses peoplepay.db. The hosted application uses hosted.db. The initial credentials create an administrator in a new hosted database.
- A persistent volume keeps the database and the outbox when an operator replaces the container.

Use one server instance for this design. The application reads a large set of records for each operation. A change to one record can also force another user to refresh an unrelated screen.

For a larger deployment, I would separate the business records into database tables. I would add indexes and request only the records that each screen needs. I would also test recovery from backups.

## How do I explain this project on a call?

### A recruiter asks, “What did you build?”

> I built a web application that helps HR and payroll staff calculate employee salaries. HR records the contract, attendance and leave. The payroll officer selects a month and gets a payslip for each employee. The payslip shows how the system calculated the final amount.

Pause here. If the caller asks about the benefit, give the example below.

### “Why would someone use it?”

> Suppose an employee expects ₹60,000 but the payslip shows ₹57,700. The payroll officer can show the employee the two deductions that explain the difference. The officer can also check whether approved unpaid leave affected the amount.

### “What technologies did you use?”

> I used React and TypeScript for the screens. I used Node.js and Express for the API and salary calculations. SQLite stores the employee records and payroll results.

### “Can you explain the project technically?”

> I will use the Compute button as an example. React sends the pay run ID to the server. The server checks the user's permissions. It then reads each employee's contract, schedule, time records and approved leave.
>
> The payroll module applies the salary rules in order. It saves the payslips in a database transaction. Before approval, the server repeats the calculation. This catches changes that occurred after the officer reviewed the first result.

### “What was your contribution?”

Describe the work you personally did. Separate implementation, review and testing. If you used an AI tool, explain which work it assisted with. Use this structure with a real example.

> My responsibility was ____. I used ____ to help with ____. I checked the result by ____. The result was ____.

### “What was the most difficult problem?”

> One problem involved hourly leave. The leave form accepts hours, but the payroll formula expects days. The system has to use the employee's scheduled shift to convert the units. For an eight-hour shift, one hour is one eighth of a day. The regression test checks the deduction down to the last paisa.

### “Is this in production?”

> This is a demo with fictional employee data. The repository includes a Docker configuration and automated startup checks. It records payment status. It does not transfer money or calculate statutory taxes.

## What follow-up questions should I expect?

**Why use SQLite?**  
The demo runs on one server. SQLite provides transactions and permanent storage without a separate database service. I would consider PostgreSQL if several servers needed to update the same records.

**Why use TypeScript and Zod together?**  
TypeScript checks the code during development. Zod checks the actual values that arrive from the browser.

**How do you prevent duplicate payslips?**  
The server checks whether the same employee already has a slip for an overlapping period. It also checks the data version inside the transaction. Two separate periods are permitted.

**Why does a salary rule need a sequence number?**  
A later rule can use an earlier result. For example, the housing allowance needs the basic salary. The [reliability tests](tests/reliability.test.ts) check changes to rules that other rules use.

**What happens if only one email fails?**  
The system records the result for each payslip. A retry skips successful recipients. The [mail test](tests/smtp.test.ts) uses a local mail server and checks the PDF for each recipient.

**How do you calculate the average salary if one employee has two payslips?**  
Add the paid amounts. Divide the total by the number of different employees. The [reporting tests](tests/priority2.test.ts) check this case.

**How would you correct an error after payment?**  
The current application locks the run. I would add a separate adjustment record. It would identify the original slip, the reason, the approved difference and the person who authorized it.

**How would you check a wrong dashboard total?**  
Select the same month and department in each report. Add the net amounts on the paid slips. Compare the sum with the dashboard and the CSV file. Check department IDs if a name changed.

## How can I practise the explanation?

### Run the demonstration

Use Node.js 24.12 or later and Chrome. Run these commands in PowerShell from the project folder.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd run rehearse
```

The [rehearsal](tests/browser.ts) uses a temporary database and local email. For manual practice, open a new PowerShell session in the same folder after the build.

```powershell
$env:DATA_DIR = Join-Path $env:TEMP ("peoplepay-practice-" + [guid]::NewGuid())
$env:NODE_ENV = "development"
$env:PORT = "3600"
$env:SMTP_HOST = ""
node server/main.ts
```

Open [the local application](http://127.0.0.1:3600). Follow the [five-minute demonstration](DEMO.md) for the exact field values.

1. Sign in as Admin.
2. Record the current month's total net pay.
3. Create Demo Patel and the ₹60,000 contract.
4. Create a run for Patel only.
5. Explain each amount before you validate the run.
6. Mark the run as paid.
7. Check that the total increased by ₹57,700.
8. Create the local email and examine the attached payslip.
9. Approve one day of annual leave from an allocation of eight days.
10. Check that seven days remain.
11. Sign in with the sample Employee account. This account belongs to a different employee.
12. Show which records the employee can access.

### Find the code for each explanation

| If the interviewer asks about… | Open this file |
|---|---|
| Employee forms and payroll screens | [Records.tsx](src/Records.tsx) and [Payroll.tsx](src/Payroll.tsx) |
| Login and API calls | [Browser code](src/main.tsx) and [server code](server/main.ts) |
| Permissions and approvals | [operations.ts](server/operations.ts) |
| Contract coverage and schedule rules | [model.ts](shared/model.ts) |
| Salary calculations and approval checks | [payroll.ts](server/payroll.ts) |
| Database transactions | [store.ts](server/store.ts) |
| Dashboard totals | [Dashboard.tsx](src/Dashboard.tsx) and [reporting.ts](shared/reporting.ts) |
| Payslip files and mail | [delivery.ts](server/delivery.ts) |

### Check your understanding

Run `npm.cmd test` for the automated tests. After a build, use `npm.cmd run smoke` for browser tests. Use `npm.cmd run test:priority` for the main regression tests. Use `npm.cmd run test:a11y` for accessibility checks.

Close this guide. Explain what happens if HR approves one hour of unpaid leave after the officer clicks Compute. Include the old amount, the new amount and the reason the officer must review the slip again.
