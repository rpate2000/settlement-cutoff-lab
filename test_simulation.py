import unittest
from simulation import *

def task(id, *, kind='Deliver', booked=0, ready=0, cutoff=20, estimated=5, actual=5, debit=3):
    return Task(id,'Atlas',kind,booked,ready,cutoff,estimated,actual,debit,abs(debit) or 10,'Standard validation')

class SettlementControls(unittest.TestCase):
    def test_revision_processing_and_cancel(self):
        raw=fixtures(REPLAY_SEED); rows=load_fixture(REPLAY_SEED)
        self.assertGreater(len(raw),124)
        self.assertEqual(len(rows),124)
        self.assertEqual({x['trade_id']:x['version'] for x in rows}['SC-003'],2)
        self.assertNotIn('VOID-01',{x['trade_id'] for x in rows})

    def test_unavailable_receipt_not_used_to_fund_delivery(self):
        rows=[task('D',debit=5),task('R',kind='Receive',debit=-5,ready=9,actual=4)]
        z=simulate(rows,2,0,POLICIES[0],True)
        d=next(r for r in z['trades'] if r['id']=='D')
        self.assertEqual(d['start'],13)
        self.assertEqual(z['close'],0)

    def test_failed_reservation_released_and_receipt_never_credited(self):
        d=task('D',actual=15,debit=8,cutoff=10)
        r=task('R',kind='Receive',actual=40,debit=-99,cutoff=15)
        z=simulate([d,r],2,10,POLICIES[1],True)
        self.assertEqual(z['close'],10)
        self.assertEqual(z['low'],2)
        self.assertEqual(z['causes']['In service at cutoff'],2)

    def test_cutoff_boundary(self):
        z=simulate([task('exact',actual=6,cutoff=6)],1,5,POLICIES[0],True)
        self.assertEqual(z['missed'],0)
        self.assertEqual(z['trades'][0]['end'],6)

    def test_ready_at_cutoff_is_not_ready(self):
        z=simulate([task('late',ready=10,cutoff=10)],1,99,POLICIES[0],True)
        self.assertEqual(z['causes']['Not ready by cutoff'],1)
        self.assertIsNone(z['trades'][0]['start'])

    def test_unaffordable_case_cannot_consume_cash(self):
        z=simulate([task('fundinghold',debit=6,cutoff=15),task('allowed',debit=2,cutoff=15)],1,3,POLICIES[1],True)
        self.assertEqual(z['close'],1)
        self.assertEqual(z['causes']['Cash unavailable'],1)
        self.assertGreaterEqual(z['low'],0)

    def test_policies_do_not_use_actual_service_for_priority(self):
        a=task('x',actual=9); b=task('x',actual=19)
        self.assertEqual(priority(a,3,POLICIES[2],False),priority(b,3,POLICIES[2],False))

    def test_replay_capacity_and_causes_reconcile(self):
        t=make_tasks(load_fixture(REPLAY_SEED),SCENARIOS[2])
        for p in POLICIES:
            r=simulate(t,3,40,p,True)
            self.assertEqual(r['count'],124)
            self.assertEqual(sum(r['causes'].values()),r['missed'])
            self.assertTrue(all(s['busy']<=3 and s['cash']>=0 and s['queue']>=s['cash_blocked'] for s in r['series']))

    def test_counterfactuals_use_same_inventory(self):
        rows=load_fixture(REPLAY_SEED)
        a,b=(make_tasks(rows,s) for s in (SCENARIOS[0],SCENARIOS[2]))
        self.assertEqual([(r.id,r.value,r.cutoff) for r in a],[(r.id,r.value,r.cutoff) for r in b])
        self.assertTrue(any(r.ready!=s.ready for r,s in zip(a,b)))
