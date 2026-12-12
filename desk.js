(() => {
  const $=s=>document.getElementById(s);
  const num=n=>Number(n).toLocaleString('en-IN',{maximumFractionDigits:2});
  const pct=n=>n.toFixed(1)+'%';
  const rupee=n=>'₹'+num(n)+'L';
  const label=(id)=>$(id).selectedOptions[0].textContent;
  const time=t=>t===null?'Not started':String(9+Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const table=(headers,rows,caption='')=>'<table>'+(caption?'<caption>'+esc(caption)+'</caption>':'')+'<thead><tr>'+
    headers.map(s=>'<th scope="col">'+esc(s)+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(r=>'<tr><th scope="row">'+esc(r[0])+'</th>'+r.slice(1).map(s=>'<td>'+esc(s)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  const policies=['Ready-time FIFO','Earliest cutoff','Liquidity-aware'];
  let scenario, selected, previousCSV=null, timer=null;
  const updateSource=()=>{
    if(!window.SETTLEMENT){$('takeaway').textContent='The simulation data did not load. Please refresh or use the source repository.';return;}
    const key=['scenario','staff','cash'].map(id=>$(id).value).join('-');
    scenario=window.SETTLEMENT[key]; selected=scenario[$('policy').value];
    const base=scenario['0'];
    const best=Object.entries(scenario).sort((a,b)=>a[1].median-b[1].median || a[1].p90-b[1].p90)[0];
    const bm=best[1].median;
    const n=selected.median;
    $('score').textContent=num(n);
    $('takeaway').textContent=policies[Number(best[0])]+' had the lowest typical misses here: '+num(bm)+' of 124.';
    const pick=label('policy');
    const paired=selected.mean_gain;
    $('p90-score').textContent=num(selected.p90);
    $('paired-score').textContent=pick===policies[0]?'Baseline':num(selected.improved)+' / 60';
    $('paired-note').textContent=pick===policies[0]?'Other rules are compared with FIFO':
      'days better · '+selected.worse+' worse · '+(60-selected.improved-selected.worse)+' tied';
    $('context').textContent=pick+' had a median of '+num(n)+' misses and '+num(selected.p90)+' on a high-miss day. '+
      (pick===policies[0]?'This is the baseline for paired comparisons.':
      'Versus FIFO ('+num(base.median)+' median), the selected rule had fewer misses on '+
      selected.improved+' of 60 matched days and more on '+selected.worse+'. Its paired average was '+num(Math.abs(paired))+
      (paired>0?' fewer misses.':paired<0?' more misses.':' misses different (no net change).'));
    const max=Math.max(10,Math.ceil(Math.max(...Object.values(scenario).map(r=>r.p90))/10)*10);
    $('comparison').innerHTML=Object.values(scenario).map((r,i)=>{
      const active=String(i)===$('policy').value;
      return '<div class="comparison-row'+(active?' selected':'')+'"><button type="button" data-policy="'+i+
        '" aria-pressed="'+active+'">'+policies[i]+'</button><div class="track" aria-hidden="true" style="--med:'+(100*r.median/max)+
        '%;--p90:'+(100*r.p90/max)+'%"><i class="base"></i><i class="pairline"></i><i class="hollow"></i><i class="solid"></i></div><span>'+
        num(r.median)+' / '+num(r.p90)+'</span></div>';}).join('')+
      '<div class="axis" aria-hidden="true"><span></span><div class="ticks">'+
      [0,1,2,3,4].map(i=>'<span>'+num(i*max/4)+'</span>').join('')+'</div><span>Median / P90</span></div>';
    const currentStaff=Number($('staff').value), currentCash=Number($('cash').value), si=$('scenario').value, pi=$('policy').value;
    const cashLevels=[20,40,65], staffLevels=[2,3,4];
    const keyFor=(a,cash)=>[si,a,cash].join('-');
    const medAt=(a,cash)=>window.SETTLEMENT[keyFor(a,cash)][pi].median;
    const vals=staffLevels.flatMap(a=>cashLevels.map(cash=>medAt(a,cash)));
    const lo=Math.min(...vals),hi=Math.max(...vals);
    const matrixCells=staffLevels.map(a=>'<tr><th scope="row">'+a+'</th>'+cashLevels.map(cash=>{
      const v=medAt(a,cash),shade=hi===lo?2:Math.round(4*(hi-v)/(hi-lo));
      const active=a===currentStaff&&cash===currentCash;
      return '<td><button type="button" class="heat h'+shade+'" data-staff="'+a+'" data-cash="'+cash+
        '" aria-pressed="'+active+'" aria-label="'+a+' analysts, '+cash+' lakh opening cash: '+num(v)+' median misses">'+num(v)+'</button></td>';
    }).join('')+'</tr>').join('');
    $('matrix-caption').textContent='Median misses under '+pick+'. Select a cell to test that setup.';
    $('matrix-grid').innerHTML='<table class="heat-table"><caption class="sr-only">Median daily misses by analyst count and opening cash</caption>'+
      '<thead><tr><th scope="col">Analysts</th>'+cashLevels.map(cash=>'<th scope="col">'+rupee(cash)+'</th>').join('')+
      '</tr></thead><tbody>'+matrixCells+'</tbody></table>';
    const nextStaff=[2,3,4].find(v=>v>currentStaff);
    const nextCash=[20,40,65].find(v=>v>currentCash);
    const resource=(type, next, key, name)=>{
      if(!next)return '<article><span>'+type+'</span><strong>At tested maximum</strong></article>';
      const trial=window.SETTLEMENT[key][pi], change=trial.median-n;
      return '<article><span>'+type+'</span><strong>'+num(trial.median)+' median misses</strong><small>'+name+
        '; '+(change===0?'no median change':num(Math.abs(change))+(change>0?' more':' fewer')+' than current setup')+'.</small></article>';
    };
    $('resource-cards').innerHTML=resource('Increase staffing',nextStaff,[si,nextStaff,currentCash].join('-'),nextStaff+' analysts, same opening cash')+
      resource('Increase opening cash',nextCash,[si,currentStaff,nextCash].join('-'),rupee(nextCash)+' opening, same staff');
    $('policy-table').innerHTML=table(['Rule','Median misses','90th percentile misses','Median missed notional','90th percentile missed notional','Paired mean fewer misses vs FIFO'],
      Object.values(scenario).map((r,i)=>[policies[i],num(r.median),num(r.p90),rupee(r.value_median),rupee(r.value_p90),num(r.mean_gain)]),
      'Missed notional is exposure in the simulated instruction book, not realized loss.');
    if(previousCSV)URL.revokeObjectURL(previousCSV);
    const keys=['id','venue','type','booked','ready','cutoff','start','end','cash','value','issue','status','reason'];
    const headings=['instruction','venue','type','booked_time','ready_time','cutoff_time','start_time','closed_time','signed_debit_lakh','notional_lakh','issue','status','reason'];
    const rows=selected.replay.trades.map(r=>keys.map(k=>['booked','ready','cutoff','start','end'].includes(k)?time(r[k]):r[k]).join(','));
    previousCSV=URL.createObjectURL(new Blob([[headings.join(','),...rows].join('\n')+'\n'],{type:'text/csv;charset=utf-8'}));
    $('download').href=previousCSV;
    drawReplay();
  };
  function chart(id,series,key,t){
    const ink=key==='cash'?'#0758c9':'#08788a';
    const W=Math.max(230,Math.round($(id).clientWidth)),H=133,L=33,R=15,T=12,B=24,max=Math.max(4,...series.map(p=>p[key]));
    const x=v=>L+v/510*(W-L-R), y=v=>H-B-v/max*(H-T-B);
    const grid=[0,.5,1].map(v=>'<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(v*max)+'" y2="'+y(v*max)+
      '" stroke="#dce5f1"/><text x="'+(L-6)+'" y="'+(y(v*max)+4)+'" text-anchor="end">'+num(v*max)+'</text>').join('');
    const deadlines=[[300,'14:00'],[420,'16:00'],[510,'17:30']].map(([v,l])=>
      '<path d="M '+x(v)+' '+T+' V '+(H-B)+'" stroke="#9d4154" stroke-dasharray="3 4"/>'+
      '<text x="'+x(v)+'" y="'+(H-7)+'" text-anchor="'+(v===510?'end':'middle')+'">'+l+'</text>').join('');
    const points=series.map((p,i)=>i?(' H '+x(p.minute)+' V '+y(p[key])):'M '+x(p.minute)+' '+y(p[key])).join('');
    const current=series[t/15];
    const marks='<path d="M '+x(t)+' '+T+' V '+(H-B)+'" stroke="#23334d"/><circle cx="'+x(t)+'" cy="'+y(current[key])+'" r="5" fill="#23334d"><title>'+
      time(t)+' : '+current[key]+'</title></circle>';
    $(id).innerHTML='<svg role="img" aria-label="'+(key==='cash'?'Cash available ': 'Ready queue ')+'at '+time(t)+': '+current[key]+
      (key==='cash'?' lakh rupees':' instructions')+'" viewBox="0 0 '+W+' '+H+'" fill="#415675">'+
      grid+deadlines+'<text x="'+L+'" y="'+(H-7)+'">09:00</text>'+
      '<path d="'+points+' L '+x(510)+' '+(H-B)+' H '+L+' Z" fill="'+ink+'" fill-opacity=".13"/>'+
      '<path d="'+points+'" fill="none" stroke="'+ink+'" stroke-width="2"/>'+marks+'</svg>';
  }
  function drawReplay(){
    if(!selected)return;
    const t=Number($('minute').value), series=selected.replay.series, s=series[t/15];
    $('time').textContent=time(t);
    $('minute').setAttribute('aria-valuetext',time(t));
    $('cash-now').textContent=rupee(s.cash);
    $('busy').textContent=s.busy+' / '+$('staff').value;
    $('waiting').textContent=num(s.queue);
    $('blocked').textContent=num(s.cash_blocked);
    chart('cash-chart',series,'cash',t); chart('queue-chart',series,'queue',t);
    $('venue-board').innerHTML=[['Atlas',300],['Meridian',420],['Harbor',510]].map(([venue,cutoff])=>{
      const booked=selected.replay.trades.filter(r=>r.venue===venue&&r.booked<=t);
      const counts=[
        booked.filter(r=>r.end<=t&&r.status==='On time').length,
        booked.filter(r=>r.end>t).length,
        booked.filter(r=>r.end<=t&&r.status==='Missed').length
      ];
      return '<div class="venue"><div class="venue-head"><strong>'+venue+'</strong><time>'+time(cutoff)+
        '</time></div><div class="venue-bar" aria-hidden="true">'+counts.map(n=>'<i style="width:'+
        (booked.length?100*n/booked.length:0)+'%"></i>').join('')+
        '</div><div class="venue-stats"><span>'+counts[0]+' settled</span><span>'+counts[1]+' open</span><span>'+
        counts[2]+' missed</span></div></div>';
    }).join('');
    const closed=selected.replay.trades.filter(r=>r.end<=t && r.status==='Missed');
    const labels=Object.keys(selected.replay.causes);
    $('causes').innerHTML=labels.map(l=>'<div><strong>'+closed.filter(r=>r.reason===l).length+'</strong>'+esc(l)+'</div>').join('');
    const filter=$('filter').value;
    const visible=selected.replay.trades.filter(r=>r.booked<=t).map(r=>{
      const status=r.end<=t?r.status:r.start!==null&&r.start<=t?'In service':r.ready<=t?'Ready and waiting':'Upstream hold';
      return {...r, visible_status:status, visible_reason:r.end<=t?(r.reason||'—'):'Not resolved at this time'};
    }).filter(r=>filter==='Missed only'?r.visible_status==='Missed':
      filter==='Open at replay time'?!['Missed','On time'].includes(r.visible_status):true)
      .sort((a,b)=>a.cutoff-b.cutoff||b.value-a.value||a.id.localeCompare(b.id));
    $('table-caption').textContent=closed.length+' misses recorded by '+time(t)+'. '+visible.length+
      ' instructions match this snapshot filter. The download contains all 124 full-day instructions.';
    $('instructions').innerHTML=visible.length?table(['Instruction','Venue','Type','Cutoff','Notional','Status at '+time(t),'Block at cutoff'],
      visible.map(r=>[r.id,r.venue,r.type,time(r.cutoff),rupee(r.value),r.visible_status,r.visible_reason])):
      '<p class="small">No matching instructions at this point. Try a later time or another filter.</p>';
  }
  for(const id of ['scenario','staff','cash','policy'])$(id).addEventListener('change',updateSource);
  for(const id of ['minute','filter'])$(id).addEventListener(id==='minute'?'input':'change',drawReplay);
  function stopReplay(){
    if(timer!==null)clearInterval(timer);
    timer=null;
    $('play').textContent='Play replay';
  }
  $('play').addEventListener('click',()=>{
    if(timer!==null){stopReplay();return;}
    if(Number($('minute').value)===510){$('minute').value=0;drawReplay();}
    $('play').textContent='Pause replay';
    timer=setInterval(()=>{
      const next=Math.min(510,Number($('minute').value)+15);
      $('minute').value=next;drawReplay();
      if(next===510)stopReplay();
    },450);
  });
  $('minute').addEventListener('input',stopReplay);
  $('jump-close').addEventListener('click',()=>{stopReplay();$('minute').value=510;drawReplay();});
  $('comparison').addEventListener('click',e=>{
    const button=e.target.closest('[data-policy]');
    if(button){const p=button.dataset.policy;$('policy').value=p;updateSource();document.querySelector('[data-policy="'+p+'"]').focus({preventScroll:true});}
  });
  $('matrix-grid').addEventListener('click',e=>{
    const cell=e.target.closest('[data-staff][data-cash]');
    if(!cell)return;
    const {staff,cash}=cell.dataset;
    $('staff').value=staff;$('cash').value=cash;updateSource();
    $('matrix-grid').querySelector('[aria-pressed="true"]').focus({preventScroll:true});
  });
  const art=$('settlement-art'), scene=$('settlement-scene');
  const canTilt=matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const resetArt=()=>{scene.style.removeProperty('--art-x');scene.style.removeProperty('--art-y');};
  art.addEventListener('pointermove',e=>{
    if(!canTilt.matches||e.pointerType==='touch')return;
    const r=art.getBoundingClientRect();
    const x=(e.clientX-r.left)/r.width-.5, y=(e.clientY-r.top)/r.height-.5;
    scene.style.setProperty('--art-x',(-10*y).toFixed(2)+'deg');
    scene.style.setProperty('--art-y',(13*x).toFixed(2)+'deg');
  });
  art.addEventListener('pointerleave',resetArt);
  canTilt.addEventListener('change',resetArt);
  let lastWidth=0;
  new ResizeObserver(([entry])=>{
    const w=Math.round(entry.contentRect.width);
    if(w===lastWidth||!selected)return;
    lastWidth=w;
    const t=Number($('minute').value);
    chart('cash-chart',selected.replay.series,'cash',t);
    chart('queue-chart',selected.replay.series,'queue',t);
  }).observe($('cash-chart'));
  updateSource();
})();
