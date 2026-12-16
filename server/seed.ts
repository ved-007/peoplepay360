import {
  blank,
  monthStart,
  monthEnd,
  plus,
  weekdays,
  calendar,
  roles,
  shiftFor,
  type Schedule,
  type Rule,
} from '../shared/model.ts'
import { createRun, processRun } from './payroll.ts'
import { validateState } from './operations.ts'

const names = [
  'Ananya Shah',
  'Rohan Patel',
  'Sara Khan',
  'Aarav Mehta',
  'Priya Nair',
  'Ishaan Roy',
  'Kavya Joshi',
  'Dev Sharma',
  'Maya Kapoor',
  'Arjun Singh',
  'Leena Patel',
  'Vihaan Shah',
  'Neha Rao',
  'Riya Verma',
  'Kabir Das',
  'Meera Iyer',
  'Yash Jain',
  'Sana Ali',
  'Aditya Reddy',
  'Tanvi Gupta',
  'Sam Wilson',
  'Nisha Shah',
  'Neil Thomas',
  'Aditi Bose',
  'Siddharth Rao',
  'Ira Desai',
  'Ravi Kumar',
  'Zoya Khan',
  'Anika Shah',
  'Dhruv Mehta',
  'Veda Gill',
  'Jay Vora',
]
export const demoEmails = ['admin', 'manager', 'hr', 'payroll', 'employee'].map(
  (n) => n + '@peoplepay.test',
)
export function seed(today: string) {
  const s = blank()
  const start = monthStart(today, -11)
  const from = monthStart(today),
    end = monthEnd(today)
  const weekday = (d: string) => ![0, 6].includes(new Date(d).getUTCDay())
  const days = calendar(from, end).filter(weekday)
  s.departments = ['Operations', 'Finance', 'People', 'Engineering', 'Design', 'Sales'].map(
    (name, i) => ({ id: 'd' + i, name }),
  )
  const pattern: Schedule['days'] = weekdays
    .slice(1, 6)
    .map((_, i) => ({ day: i + 1, start: '09:00', end: '18:00', rest: 60 }))
  s.schedules = [
    { id: 'standard', name: 'Standard week', type: 'Standard', days: pattern, active: true },
    {
      id: 'flex',
      name: 'Flexible week',
      type: 'Flexible',
      days: pattern.map((d) => ({ ...d, start: '10:00', rest: 30 })),
      active: true,
    },
  ]
  s.types = [
    {
      id: 'annual',
      name: 'Annual leave',
      unit: 'Days',
      allocation: true,
      approval: 'Manager',
      paid: true,
      active: true,
    },
    {
      id: 'sick',
      name: 'Sick leave',
      unit: 'Days',
      allocation: false,
      approval: 'Manager',
      paid: true,
      active: true,
    },
    {
      id: 'hourly',
      name: 'Personal hours',
      unit: 'Hours',
      allocation: true,
      approval: 'Manager',
      paid: true,
      active: true,
    },
    {
      id: 'unpaid',
      name: 'Unpaid leave',
      unit: 'Days',
      allocation: false,
      approval: 'Manager',
      paid: false,
      active: true,
    },
  ]
  s.structures = [
    { id: 'regular', name: 'Regular salary', active: true },
    { id: 'consultant', name: 'Consultant fees', active: true },
  ]
  function rule(
    structure: string,
    name: string,
    code: string,
    category: Rule['category'],
    sequence: number,
    method: Rule['method'],
    value: string,
    base = 'WAGE',
  ) {
    s.rules.push({
      structure,
      id: structure + code,
      name,
      code,
      category,
      sequence,
      method,
      value,
      base,
    })
  }
  for (const st of s.structures) {
    const id = st.id
    rule(id, 'Basic salary', 'BASIC', 'Basic', 10, 'Percentage', id === 'regular' ? '60' : '100')
    if (id === 'regular') {
      rule(id, 'Housing allowance', 'HRA', 'Allowance', 20, 'Percentage', '40', 'BASIC')
      rule(id, 'Flexible allowance', 'FLEX', 'Allowance', 30, 'Formula', 'WAGE - BASIC - HRA')
      rule(id, 'Overtime pay', 'OT', 'Allowance', 40, 'Formula', 'OVERTIME * 150')
    }
    rule(id, 'Gross salary', 'GROSS', 'Gross', 50, 'Formula', 'EARNINGS')
    rule(id, 'Unpaid leave', 'LOP', 'Deduction', 60, 'Formula', 'WAGE * UNPAID / EXPECTED')
    if (id === 'regular') {
      rule(id, 'Savings plan', 'SAVE', 'Deduction', 70, 'Percentage', '5', 'BASIC')
      rule(id, 'Meal plan', 'MEAL', 'Deduction', 75, 'Fixed', '500')
      rule(id, 'Employer match', 'MATCH', 'Contribution', 80, 'Percentage', '5', 'BASIC')
    }
    rule(id, 'Net salary', 'NET', 'Net', 90, 'Formula', 'GROSS - DEDUCTIONS')
  }
  names.forEach((name, i) => {
    const employee = 'e' + i,
      d = i < 4 ? [0, 1, 2, 1][i] : [3, 3, 4, 3, 0, 5, 1, 4, 5, 2][(i - 4) % 10]
    const structure = i >= 29 ? 'consultant' : 'regular'
    const job = {
      schedule: i % 6 === 5 ? 'flex' : 'standard',
      department: 'd' + d,
      position: [
        'Operations lead',
        'Finance analyst',
        'HR manager',
        'Software engineer',
        'Product designer',
        'Account executive',
      ][d],
      kind: structure === 'regular' ? ('Full-time' as const) : ('Contract' as const),
    }
    const email = demoEmails[i] || name.toLowerCase().replace(' ', '.') + '@peoplepay.test'
    s.employees.push({
      id: employee,
      name,
      email,
      ...job,
      manager: i ? 'e0' : '',
      location: 'Ahmedabad',
      phone: '',
      bank: String(1450 + i * 87),
      active: true,
    })
    if (i < 5)
      s.users.push({
        id: 'u' + i,
        employee,
        email,
        active: true,
        roles: [roles[[4, 3, 1, 2, 0][i]]],
      })
    const wage = 44000 + ((i * 13 + 9) % 19) * 2900
    const change = monthStart(today, -3)
    const contract = {
      employee,
      ...job,
      wage,
      structure,
      active: true,
      notes: 'Monthly salary',
      end: i === 30 ? end : '',
    }
    if (i < 8)
      s.contracts.push({
        ...contract,
        id: 'old' + i,
        start,
        end: plus(change, -1),
        wage: wage - 6000,
      })
    s.contracts.push({
      ...contract,
      id: 'c' + i,
      start: i < 8 ? change : i > 26 ? monthStart(today, -1) : start,
    })
    for (const type of ['annual', 'hourly'])
      s.allocations.push({
        id: type + i,
        employee,
        type,
        start,
        end: monthEnd(monthStart(today, 11)),
        quantity: type === 'annual' ? 20 : 12,
        status: 'Approved',
        reason: 'Joining entitlement',
        approver: names[2],
      })
    if (i >= 4 && i <= 12) {
      const day = days[i - 4],
        type = i === 7 ? 'sick' : 'annual'
      s.requests.push({
        id: 'r' + i,
        employee,
        type,
        start: day,
        end: day,
        quantity: 1,
        allocation: type === 'annual' ? type + i : '',
        reason: 'Personal appointment',
        status: 'Approved',
        approver: names[2],
      })
    }
    if ([14, 16, 19, 23].includes(i)) {
      const day = days.at(-1 - (i % 5))!
      s.requests.push({
        id: 'r' + i,
        employee,
        type: i === 16 ? 'sick' : 'annual',
        start: day,
        end: day,
        quantity: 1,
        allocation: '',
        status: 'Pending',
        reason: 'Personal appointment',
        approver: '',
      })
    }
    for (const date of calendar(monthStart(today, -5), today)) {
      const day = shiftFor(s, employee, date)
      if (
        !day ||
        (i > 26 && date < monthStart(today, -1)) ||
        (date === today && i < 5) ||
        s.requests.some(
          (r) => r.employee === employee && r.status === 'Approved' && r.start === date,
        )
      )
        continue
      const n = (i * 23 + +date.slice(8) * 3 + +date.slice(5, 7) * 17) % 51
      const absent = n < 2,
        late = n >= 2 && n < 7
      s.attendance.push({
        id: employee + date,
        employee,
        date,
        in: absent ? '' : day.start.slice(0, 3) + (late ? '18' : '00'),
        out: absent || (date === today && i % 4 === 2) ? '' : n % 7 === 0 ? '19:00' : '18:00',
        notes: '',
        manual: n === 18,
      })
    }
  })
  s.attendance.reverse()
  for (let i = -5; i <= 0; i++) {
    const date = monthStart(today, i)
    const count = [18, 22, 20, 25, 24, 27][i + 5]
    const run = createRun(s, {
      start: date,
      end: monthEnd(date),
      structure: 'regular',
      employees: s.employees.slice(0, count).map((e) => e.id),
      department: '',
      kind: '',
    })
    for (const action of ['compute', 'validate', 'pay'])
      processRun(s, run, action, i === 0 ? today : run.end)
  }
  s.employees[31].bank = ''
  validateState(s)
  return s
}
