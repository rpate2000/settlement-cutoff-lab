# Settlement cutoff decision memo

## Decision

Pilot earliest-cutoff triage on a simulated stress day, keep the cash validation gate hard, and test staffing separately from additional liquidity. Do not roll out the liquidity-aware rule as modeled just because it sounds sophisticated.

## Evidence

At three analysts and ₹40 lakh opening cash in the combined disruption, every rule faces the same 60 simulated days.

| Dispatch rule | Median misses | P90 misses | Average fewer misses vs FIFO | Better / worse days vs FIFO |
|---|---:|---:|---:|---:|
| Ready-time FIFO | 56.5 | 64.0 | 0 | Baseline |
| Earliest cutoff | 56.0 | 63.2 | 1.17 | 33 / 16 |
| Liquidity-aware | 63.5 | 69.0 | −6.25 | 4 / 51 |

Ties account for the remaining paired days. A 90th percentile is a tail outcome across days, not a confidence interval. These are simulated results, not an estimate for a real employer or market.

### Compare one change at a time

Using earliest cutoff in the same combined disruption:

- **One more analyst, same ₹40 lakh:** median 44.0 and P90 55.2.
- **₹25 lakh more opening cash, same three analysts:** median 54.0 and P90 62.0.

Staffing changes the result more in this particular simulation. No relative cost comparison was modeled. With four analysts, FIFO's P90 of 55.1 is marginally lower than earliest cutoff's 55.2, despite earliest cutoff's better median. That is a reason not to hide tail results.

### Follow the replay

The independent replay seed (942) records **47** misses under earliest cutoff: 15 not ready by cutoff, five cash unavailable, 19 waiting for an analyst, eight still in service. The replay ends with **₹4 lakh available**, exactly reconciled in Excel to opening cash less signed, successfully processed debits. The recorded last gate is an operational signal, not an independently established root cause.

## What to validate with stakeholders next

- Operations: verify actual cutoff rules, staffing calendars, routing, matching queues and escalation ownership.
- Treasury: confirm reservations, receipt finality and segregation of cash pools. Never credit expected receipts before confirmation.
- Technology: trace source status, clock origin, cutoff decision and cancellation semantics for each missed instruction.
- Controls: agree how to label exceptions, post manual repair approvals, and record discrepancies between the simulation and test evidence.
