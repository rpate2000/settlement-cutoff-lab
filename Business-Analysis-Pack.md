# Business Analysis & UAT Pack

## Scope and process

**In scope:** one currency and shared cash pool, one shift, three fictional venues, cash receipts/deliveries and entitlement workflow tasks. Booking revisions are resolved before the model runs. The model represents queue and funding constraints, not clearinghouse rules or securities inventory.

**To-be flow:** booking → latest noncancelled revision → validation → matching or enrichment hold → ready queue → analyst assignment plus cash reservation for debits → on-time completion or cutoff release → audit and reconciliation.

| ID | Functional requirement | Acceptance evidence |
|---|---|---|
| BR-01 | Select latest booking revision; exclude cancelled instructions. | SC-003 uses revision 2; VOID-01 excluded. `test_revision_processing_and_cancel`. |
| BR-02 | Credit a receipt only after timely completion. | An unfunded delivery cannot start until receipt completion. `test_unavailable_receipt_not_used_to_fund_delivery`. |
| BR-03 | Reject dispatch when current available cash cannot fund a debit. | Cash never negative; affordable work continues while blocked work waits. `test_unaffordable_case_cannot_consume_cash`. |
| BR-04 | Treat completion exactly at cutoff as timely; reject items that become ready at cutoff. | Boundary fixture covers both cases. `test_cutoff_boundary`, `test_ready_at_cutoff_is_not_ready`. |
| BR-05 | Release a debit reservation on expiry and never credit an expired receipt. | Cutoff fixtures reconcile closing cash to opening cash. `test_failed_reservation_released_and_receipt_never_credited`. |
| BR-06 | Dispatch rules cannot look at future service durations. | Identical current inputs but different future duration yield the same priority. `test_policies_do_not_use_actual_service_for_priority`. |
| BR-07 | Show cause counts and matched comparisons without changing input books. | Counts reconcile; counterfactuals preserve IDs, cutoff and notional. `test_replay_capacity_and_causes_reconcile`, `test_counterfactuals_use_same_inventory`. |
| BR-08 | Publish reproducible evidence and distinguish a replay from aggregate outcomes. | Scenario keys, 60 seeds per policy, full-day CSV, business workbook checks. |

## Operating playbook

1. **Identify impact.** Note time, venue and number of booked instructions near cutoff. Separate upstream holds, cash-gated deliveries, queued work, and jobs already in service.
2. **Preserve evidence.** Capture instruction ID/revision, source status and timestamps, venue cutoff, dispatch time, funding balance and confirmation references. Flag any mismatch in clock/timezone or source sequence.
3. **Assign ownership.** Route matching breaks to Settlement Ops, finality or liquidity to Treasury, processing discrepancies to Technology, and unresolved deadline risk to the shift lead.
4. **Contain without bypassing controls.** Keep the funding gate active, prioritize confirmed receipts or near-cutoff work only within the agreed policy, and record every override with authorizer, reason, timing and evidence.
5. **Close and reconcile.** Verify settled vs. missed, release unused reservations, rerun the cash bridge, and document what is confirmed versus still unknown.

### Example handoff note (simulated)

> Combined disruption replay, earliest-cutoff policy, three analysts, ₹40 lakh opening. At close, 77 of 124 instructions completed on time and 47 missed. Fifteen were not ready before cutoff. Please check the matching-status trail for that cohort before attributing a cause. Treasury should confirm the five cash-gated misses against receipt-finality and reservation logs. Workbook close control reconciles at ₹4 lakh.

**Nonfunctional acceptance:** controls remain usable at 320 CSS pixels and by keyboard; results label replay versus aggregate; exact counts are available in text and CSV; model is deterministic for a fixed seed. No personal or employer data is used.
