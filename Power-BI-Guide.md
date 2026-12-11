# Power BI implementation pack

This repository provides a **Power BI-ready semantic model specification**, sample facts, typed Power Query loader and DAX measures. It does not contain a prebuilt PBIX.

## Load the model

1. In Power BI Desktop, create a text parameter named **DataFolder** pointing to the directory containing the repo's CSV files.
2. Create the **LoadSettlementCsv** function from `Power-Query.m`. Create four queries using the invocation and types in that file: `FactSimulation`, `DimScenario`, `DimPolicy`, and optionally a **standalone** instruction replay page using `ReplayInstructions`.
3. Create single-direction, one-to-many joins **DimScenario[ScenarioKey] → FactSimulation[ScenarioKey]** and **DimPolicy[PolicyKey] → FactSimulation[PolicyKey]**. Put the seed on an audit page, not the default slicer. Set combined scenario/staff/cash to one selected ScenarioKey for valid paired comparisons. The replay instruction table is for the fixed demo day only; it is not linked to the other scenarios.
4. Add the measures in `measures.dax` one at a time. Build a selector panel with Scenario, Analysts and Opening cash; then use a policy matrix with median and P90 misses, and the paired percent of runs better/worse than FIFO. Use a stacked bar for last observed blocks if comparing cause counts across policies. Use the drill-through detail with replay statuses, clearly labeled as the fixed seeded example.

**Grain:** one row per scenario configuration × dispatch rule × random seed. There are 4,860 fact rows; every configuration–policy group includes 60 paired days. `MissedNotionalLakh` is notional exposure, not realized cash loss. Total and percentile measures across unmatched scenario combinations are suppressed where the interpretation would be misleading.

**Reconciliation example:** Combined disruption / 3 analysts / 40 lakh. Earliest cutoff median = 56, P90 = 63.2, paired mean improvement ≈ 1.17 instructions, number of paired days better = 33, worse = 16. The replay file for that configuration and rule contains 124 instructions: 77 on time and 47 missed.
