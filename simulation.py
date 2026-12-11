"""Synthetic settlement operations decision lab. Core requires only Python 3.10+."""
from dataclasses import dataclass
from collections import Counter
from pathlib import Path
from statistics import mean, median, quantiles
import csv
import json
import math
import random
import sqlite3

ROOT=Path(__file__).parent
VENUES={'Atlas':300,'Meridian':420,'Harbor':510}
SCENARIOS=('Normal day','Late incoming cash','Combined disruption')
POLICIES=('Ready-time FIFO','Earliest cutoff','Liquidity-aware')
STAFF=(2,3,4)
CASH=(20,40,65)
REPLAY_SEED=942
REPS=60
TYPES=('Receive','Deliver','Entitlement')
CAUSES=('Not ready by cutoff','Cash unavailable','Analyst queue','In service at cutoff')

@dataclass(frozen=True, slots=True)
class Task:
    id: str
    venue: str
    kind: str
    booked: int
    ready: int
    cutoff: int
    estimated: int
    actual: int
    debit: int
    value: int
    issue: str

def fixtures(seed):
    rng=random.Random(seed)
    data=[]
    for i in range(124):
        venue=rng.choices(list(VENUES),[.41,.35,.24])[0]
        cut=VENUES[venue]
        kind=rng.choices(TYPES,[.40,.48,.12])[0]
        booked=max(15,min(cut-3,round(rng.gauss(cut-119,67))))
        issue=rng.choices(['Standard validation','Matching repair','Instruction enrichment'],[.56,.28,.16])[0]
        matching=rng.randint(5,30) if issue=='Matching repair' else rng.randint(1,13)
        est=rng.randint(5,13)+(8 if issue=='Matching repair' else 2 if issue=='Instruction enrichment' else 0)
        cash=rng.randint(1,13) if kind!='Entitlement' else 0
        val=cash if kind!='Entitlement' else rng.randint(2,20)
        base=(f'SC-{i+1:03d}',1,venue,kind,booked,matching,est,cash,val,issue,0,
              rng.randint(-3,9),rng.randint(35,105),rng.random(),rng.random(),rng.randint(8,55))
        if i%15==2:
            data.append(base[:7]+(max(0,cash-1),)+base[8:])
            data.append((base[0],2)+base[2:])
        else:
            data.append(base)
    last=data[-1]
    data.append(('VOID-01',1)+last[2:10]+(1,)+last[11:])
    return data

def load_fixture(seed):
    with sqlite3.connect(':memory:') as db:
        db.row_factory=sqlite3.Row
        db.execute('CREATE TABLE dim_venue(venue TEXT PRIMARY KEY,cutoff_min INTEGER)')
        db.executemany('INSERT INTO dim_venue VALUES(?,?)',VENUES.items())
        db.execute('''CREATE TABLE instruction_feed(trade_id,version,venue,kind,booked_min,
         match_delay,service_estimate,cash_lakh,notional_lakh,issue,cancelled,service_jitter,
         cash_delay,cash_coin,match_coin,extra_delay)''')
        db.executemany('INSERT INTO instruction_feed VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',fixtures(seed))
        rows=[dict(row) for row in db.execute((ROOT/'stage.sql').read_text())]
        if any(r['validation_error'] for r in rows): raise ValueError('Invalid booking fixture')
        return rows

def make_tasks(rows, scenario):
    tasks=[]
    for i in rows:
        r=i['booked_min']+i['match_delay']
        svc=max(2,i['service_estimate']+i['service_jitter'])
        if scenario!='Normal day' and i['kind']=='Receive' and i['cash_coin']<.67:
            r+=i['cash_delay']
        if scenario=='Combined disruption' and i['match_coin']<.56:
            r+=i['extra_delay']
            if i['issue']=='Matching repair':
                svc+=8
        tasks.append(Task(i['trade_id'],i['venue'],i['kind'],i['booked_min'],r,i['cutoff_min'],
                          i['service_estimate'],svc,i['signed_debit'],i['notional_lakh'],i['issue']))
    return tasks

def priority(t,clock,policy,funding_blocked):
    if policy=='Ready-time FIFO':
        return t.ready,t.cutoff,t.id
    if policy=='Earliest cutoff':
        return t.cutoff,t.ready,t.id
    if policy!='Liquidity-aware':
        raise ValueError('Unknown dispatch policy')
    slack=t.cutoff-clock-t.estimated
    # Priority uses current cash gate and estimated duration, never future actuals.
    return (0 if (t.debit<0 and funding_blocked) else 1 if slack<=35 else 2,
            slack, -t.value,t.id)

def simulate(tasks,staff,opening_cash,policy,record=False):
    if staff<1 or opening_cash<0 or len({t.id for t in tasks})!=len(tasks):
        raise ValueError('Invalid staff, cash or instruction IDs')
    horizon=max((t.cutoff for t in tasks),default=0)
    waiting=sorted(tasks,key=lambda t:(min(t.ready,t.cutoff),t.id))
    pending=[]; active={}; outcome={}; started={}; gate={}
    available=opening_cash; low=opening_cash; samples=[]
    cursor=0; clock=0; next_tick=0
    def finish(t,reason):
        start=started.get(t.id)
        outcome[t.id]={'id':t.id,'venue':t.venue,'type':t.kind,'booked':t.booked,'ready':t.ready,
          'cutoff':t.cutoff,'start':start,'end':clock,'cash':t.debit,'value':t.value,
          'issue':t.issue,'status':'On time' if reason=='' else 'Missed','reason':reason}
    while clock<=horizon:
        # Completions at the exact cutoff count; expiry releases reserved debits.
        final=[k for k,(t,due) in active.items() if min(due,t.cutoff)<=clock]
        for k in sorted(final):
            t,due=active.pop(k)
            if due<=t.cutoff:
                if t.debit<0: available-=t.debit
                finish(t,'')
            else:
                if t.debit>0: available+=t.debit
                finish(t,'In service at cutoff')
        survivors=[]
        for t in pending:
            if t.cutoff<=clock: finish(t,gate.get(t.id,'Analyst queue'))
            else: survivors.append(t)
        pending=survivors
        while cursor<len(waiting) and min(waiting[cursor].ready,waiting[cursor].cutoff)<=clock:
            t=waiting[cursor];cursor+=1
            if t.ready>=t.cutoff: finish(t,'Not ready by cutoff')
            else: pending.append(t)
        while len(active)<staff:
            eligible=[t for t in pending if t.debit<=available]
            if not eligible: break
            blocked=len(eligible)<len(pending)
            chosen=min(eligible,key=lambda t:priority(t,clock,policy,blocked))
            pending.remove(chosen)
            if chosen.debit>0: available-=chosen.debit
            low=min(available,low)
            started[chosen.id]=clock
            active[chosen.id]=(chosen,clock+chosen.actual)
        blocked_count=0
        for t in pending:
            blocked=t.debit>available
            blocked_count+=int(blocked)
            gate[t.id]='Cash unavailable' if blocked else 'Analyst queue'
        if record and clock==next_tick:
            samples.append({'minute':clock,'cash':available,'busy':len(active),
                            'queue':len(pending),'cash_blocked':blocked_count})
            next_tick+=15
        if clock==horizon: break
        upcoming=[horizon]
        if cursor<len(waiting): upcoming.append(min(waiting[cursor].ready,waiting[cursor].cutoff))
        if pending: upcoming.append(min(t.cutoff for t in pending))
        if active: upcoming.append(min(min(t.cutoff,due) for t,due in active.values()))
        if record: upcoming.append(next_tick)
        clock=min(upcoming)
    assert len(outcome)==len(tasks) and min(low,available)>=0
    successful=[r for r in outcome.values() if r['status']=='On time']
    assert available==opening_cash-sum(r['cash'] for r in successful)
    missed=[r for r in outcome.values() if r['status']=='Missed']
    counts=Counter(r['reason'] for r in missed)
    return dict(count=len(tasks),missed=len(missed),value=sum(r['value'] for r in missed),low=low,
                causes={x:counts[x] for x in CAUSES},close=available,
                trades=list(outcome.values()) if record else [],series=samples)

def outcome_quantiles(values):
    return round(median(values),1),round(quantiles(values,n=10,method='inclusive')[-1],1)

def write_csv(path,rows,columns=None):
    with (ROOT/path).open('w',newline='',encoding='utf-8') as f:
        w=csv.DictWriter(f,fieldnames=columns or list(rows[0]))
        w.writeheader();w.writerows(rows)

def generate():
    seeds=list(range(710,710+REPS))
    source={seed:load_fixture(seed) for seed in [*seeds,REPLAY_SEED]}
    dimension=[]; fact=[]; report={}; example=None
    for si,scenario in enumerate(SCENARIOS):
        input_tasks={seed:make_tasks(rows,scenario) for seed,rows in source.items()}
        for staffing in STAFF:
            for liquidity in CASH:
                key=f'{si}-{staffing}-{liquidity}'
                dimension.append(dict(ScenarioKey=key,Scenario=scenario,Analysts=staffing,OpeningCashLakh=liquidity))
                runs={p:[simulate(input_tasks[seed],staffing,liquidity,p) for seed in seeds] for p in POLICIES}
                baseline=[r['missed'] for r in runs[POLICIES[0]]]
                target={}
                for pi,policy in enumerate(POLICIES):
                    results=runs[policy]
                    missed=[r['missed'] for r in results]
                    delta=[a-b for a,b in zip(baseline,missed)]
                    md,p90=outcome_quantiles(missed); valmed,val90=outcome_quantiles([r['value'] for r in results])
                    replay=simulate(input_tasks[REPLAY_SEED],staffing,liquidity,policy,True)
                    target[str(pi)]=dict(median=md,p90=p90,value_median=valmed,value_p90=val90,
                       improved=sum(x>0 for x in delta),worse=sum(x<0 for x in delta),mean_gain=round(mean(delta),2),replay=replay)
                    for seed,r,d in zip(seeds,results,delta):
                        fact.append(dict(ScenarioKey=key,PolicyKey=pi,Seed=seed,Instructions=r['count'],
                            Missed=r['missed'],MissedNotionalLakh=r['value'],MinCashLakh=r['low'],
                            NotReadyMisses=r['causes'][CAUSES[0]],CashGateMisses=r['causes'][CAUSES[1]],
                            StaffQueueMisses=r['causes'][CAUSES[2]],InServiceMisses=r['causes'][CAUSES[3]],
                            FewerMissesVsFIFO=d))
                    if key=='2-3-40' and pi==1: example=replay
                report[key]=target
        print('Completed:',scenario,flush=True)
    (ROOT/'scenario-data.js').write_text('window.SETTLEMENT='+json.dumps(report,separators=(',',':'))+';\n')
    write_csv('dim_scenario.csv',dimension)
    write_csv('dim_policy.csv',[dict(PolicyKey=i,Policy=p) for i,p in enumerate(POLICIES)])
    write_csv('fact_simulation.csv',fact)
    write_csv('replay_instructions.csv',example['trades'])
    write_csv('replay_clock.csv',example['series'])
    write_csv('dim_venue.csv',[dict(Venue=v,CutoffMinute=c) for v,c in VENUES.items()])
    keys=['trade_id','version','venue','kind','booked_min','match_delay','service_estimate',
          'cash_lakh','notional_lakh','issue','cancelled','service_jitter','cash_delay','cash_coin',
          'match_coin','extra_delay']
    write_csv('raw_booking_fixture.csv',[dict(zip(keys,x)) for x in fixtures(REPLAY_SEED)])
    (ROOT/'workbook-input.json').write_text(json.dumps({'opening':40,'staff':3,
            'scenario':SCENARIOS[2],'policy':POLICIES[1],'replay':example},ensure_ascii=False))
    print('Default scenario:',[(POLICIES[int(p)],q['median'],q['p90'],q['replay']['missed'],q['mean_gain'])
                                 for p,q in report['2-3-40'].items()],flush=True)
    print('Facts:',len(fact),flush=True)
if __name__=='__main__':
    generate()
