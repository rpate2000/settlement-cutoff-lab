# Settlement Cutoff Lab

**A capital-markets operations case study in cash controls, decision analytics and business analysis.**

[Open the interactive simulator](https://rpate2000.github.io/settlement-cutoff-lab/) · [Read the decision memo](Decision-Memo.md) · [Open the Excel controls](Settlement-Control-Workbook.xlsx)

![Settlement Cutoff Lab dashboard preview](preview.webp)

## The problem

A desk receives a mixture of cash delivery, receipt and corporate-action entitlement instructions. Matching delays, late inbound cash and finite analyst capacity can result in missed fictional market cutoffs. Should the desk change its queue position rules, add staff, or carry more opening cash?

The analysis uses **124 synthetic instructions per day**, **60 matched days per setup**, and **4,860 policy–day outcomes**. The browser replays an independent fixed day while the policy comparison uses the other 60 days. All venue names, deadlines, instructions and balances are simulated.

### What the experiment found

With combined disruption, three analysts and ₹40 lakh in opening cash, **earliest cutoff** had 56 median misses and 63.2 at the 90th percentile. FIFO had 56.5 and 64. The liquidity-aware rule looked appealing but performed worse here: 63.5 median and 69 at the 90th percentile. On the same earliest-cutoff setup, adding an analyst reduced median misses to 44; adding ₹25 lakh instead brought the median to 54. No cost comparison was modeled.

## What the project demonstrates

| Skill area | Evidence |
|---|---|
| Capital markets and payments operations | Hard cutoffs, matching exceptions, cash reservations, finality before crediting a receipt, entitlement tasks, case-level escalation and a closing cash bridge |
| SQL and data quality | [Version-aware SQL staging](stage.sql), venue joins, exclusion of cancellations, [raw fixture](raw_booking_fixture.csv) and [dimension/fact files](Power-BI-Guide.md) |
| Python and quantitative analysis | [Discrete-event engine](simulation.py), seed-matched counterfactual comparisons, tail performance and [executable controls tests](test_simulation.py) |
| Excel and BI | [Formula-driven Excel workbook](Settlement-Control-Workbook.xlsx), [typed Power Query imports](Power-Query.m), [DAX measures](measures.dax), and a [Power BI-ready star schema](Power-BI-Guide.md). No PBIX is included. |
| Dashboard design and reporting | Median/P90 policy comparison, paired-day outcome counts, an interactive staffing × cash sensitivity matrix, linked intraday charts, time scrubber and playback, venue-by-venue cutoff board, exception filter and CSV evidence export |
| Business analysis, UAT and incident communication | [Requirements, UAT traceability, escalation playbook and stakeholder handoff](Business-Analysis-Pack.md), plus the [scenario decision memo](Decision-Memo.md) |

## Reproduce

Python 3.10+; the simulation and its tests use the standard library.

```bash
python -m unittest -v test_simulation
python simulation.py
python -m http.server 8080
```

Open `http://localhost:8080`. The Python run regenerates the browser data, Excel source JSON and BI data. The workbook provided is an audit of the fixed earliest-cutoff replay. It does not rerun the event simulator or represent the other scenarios. The source builder is `build-workbook.mjs`.

## Interpretation

Available cash cannot go negative; debits reserve cash when assigned, and expiry releases the reservation. A timely receipt credits funds at completion, not at booking. One analyst can handle one instruction at a time. Dispatch sees present gates and estimated service time, never realized duration. Missed notional is sized exposure, not a realized loss. No fees, partial settlements, multilateral netting, cash overdrafts, real cutoffs or actual market behavior are modeled.
