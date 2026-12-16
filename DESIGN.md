# PeoplePay360 design review

People who run payroll need to find exceptions quickly and verify totals before closing a month. Employees need a short route to their own time and leave.

```
A   [ horizontal module menus                             ]
    [ filters                                             ]
    [ equal metrics ][ equal metrics ][ equal metrics     ]

B   [ logo   ] [ search                 clock   profile ]
    [ team   ] [ period and scope             run action ]
    [ leave  ] [ net salary landscape ][ counts and deltas ]
    [ payroll] [ pay history          ][ attendance       ]
    [ access ] [ pay runs             ][ leave requests   ]
```

After reviewing the full brief, use the top navigation from A with the reporting layout from B. Keep time off and payroll grouped with their own submenus as in the flow. A generic strip of equal totals hides the number someone needs to reconcile. Give net salary its own illustrated space and show the supporting records directly below. Repeat the coastal landscape on the sign-in screen. Keep the rest of the interface quiet. Use sentence case and reveal record details on demand.

| Token | Colour |
|---|---|
| Ink | #152E31 |
| Harbour | #09685F |
| Sea glass | #DFF3EB |
| Canvas | #F5F8F7 |
| Paper | #FFFFFF |
| Sun | #FFAC68 |

Use locally packaged DM Sans with tabular figures and a compact type scale. Left align labels, right align currency. Use visible focus and text with status colours. Animate the chart and record opening with scoped GSAP and respect reduced motion. Stack panels on phones and contain wide tables within their region.

## Build sequence

1. Establish typed domain records, SQLite persistence, access rules and isolated tests.
2. Connect schedules, contracts, punches, requests and allocations with validations.
3. Implement selected-employee runs, ordered salary rules, snapshots and payslip printing.
4. Build the app shell, record forms, self-service views and filtered reporting.
5. Verify role boundaries, calculations and browser journeys, then document operation and limits.

