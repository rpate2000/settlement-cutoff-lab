import fs from 'node:fs/promises';
import path from 'node:path';
import {Workbook,SpreadsheetFile} from '@oai/artifact-tool';
const target=path.resolve(process.argv[2]||'.');
const input=JSON.parse(await fs.readFile(path.join(target,'workbook-input.json'),'utf8'));
const wb=Workbook.create();
const summary=wb.worksheets.add('Controls');
const trades=wb.worksheets.add('Instructions');
const clock=wb.worksheets.add('Cash Timeline');
const ink='#233B50',rule='#BFCCD2',pale='#EAF0F2', font='Helvetica Neue';
const cell=(s,a,v)=>s.getRange(a).values=[[v]];
const formula=(s,a,v)=>s.getRange(a).formulas=[[v]];
function base(s,title,last,widths,lastRow){
  s.showGridLines=false;
  s.getRange('A:A').format.columnWidth=2.83203125;
  s.getRange('B2:'+last+lastRow).format.font={name:font,size:10,color:'#232A31'};
  s.getRange('B2:'+last+lastRow).format.verticalAlignment='center';
  for(const [c,w] of Object.entries(widths))s.getRange(c+':'+c).format.columnWidth=w;
  cell(s,'B2',title); cell(s,'B3',s.name);
  s.getRange('B2:'+last+'2').format.borders={bottom:{style:'thin',color:rule}};
  s.getRange('B2').format.font={name:font,size:14,bold:true,color:ink};
  s.getRange('B3').format.font={name:font,size:10,color:ink};
}
function header(s,r){s.getRange(r).format={fill:ink,font:{name:font,size:10,bold:true,color:'#FFFFFF'},
  horizontalAlignment:'center',verticalAlignment:'center',wrapText:true,rowHeight:24};}
function band(s,row,label,lastCol){cell(s,'A'+row,'x');s.getRange('A'+row).format.font={name:font,size:10,color:'#BFC8CC'};
    cell(s,'B'+row,label);s.getRange('B'+row+':'+lastCol+row).format={fill:pale,font:{name:font,size:10,bold:true,color:ink}};}
const ee=7+input.replay.trades.length, ce=7+input.replay.series.length;
base(trades,'Settlement replay instructions','M',{B:15,C:15,D:17,E:13,F:13,G:13,H:13,I:13,J:17,K:16,L:15,M:30},ee);
cell(trades,'B5','Time columns are minutes after 09:00. Amounts are in ₹ lakh.');
trades.getRange('B7:M7').values=[['Instruction','Venue','Flow','Booked min','Ready min','Cutoff min',
  'Start min','Close min','Signed debit','Notional','Outcome','Last block at cutoff']];
header(trades,'B7:M7');
trades.getRange('B8:M'+ee).values=input.replay.trades.map(r=>[r.id,r.venue,r.type,r.booked,r.ready,r.cutoff,r.start,r.end,r.cash,r.value,r.status,r.reason||null]);
trades.getRange('E8:K'+ee).setNumberFormat('#,##0;(#,##0);0');
trades.freezePanes.freezeRows(7);
base(clock,'Intraday cash and analyst checkpoints','F',{B:14,C:17,D:17,E:17,F:17},ce);
cell(clock,'B5','Checkpoints every 15 minutes. Cash is available after reservations.');
clock.getRange('B7:F7').values=[['Replay time','Cash (₹ lakh)','Analysts busy','Ready queue','Cash gated']];
header(clock,'B7:F7');
clock.getRange('B8:F'+ce).values=input.replay.series.map(r=>[(540+r.minute)/1440,r.cash,r.busy,r.queue,r.cash_blocked]);
clock.getRange('B8:B'+ce).setNumberFormat('hh:mm');
clock.getRange('C8:F'+ce).setNumberFormat('#,##0');
clock.freezePanes.freezeRows(7);
base(summary,'Settlement cutoff controls','E',{B:35,C:20,D:4,E:67},32);
cell(summary,'B5','Scenario');
cell(summary,'C5',input.scenario);
cell(summary,'B6','Dispatch rule');
cell(summary,'C6',input.policy);
cell(summary,'E5','Fixed replay seed 942. These checks audit a replay, not a new simulation.');
summary.getRange('C5:C6').format.horizontalAlignment='center';
for(const r of ['C5','C6'])summary.getRange(r).format.font.bold=true;
band(summary,8,'Replay and cash bridge','E');
const labels={
  9:'Expected opening cash (₹ lakh)',10:'Analysts in shift',11:'Instructions in replay',
  12:'Completed by cutoff',13:'Missed cutoff',14:'Miss rate',15:'Missed instruction notional (₹ lakh)',
  16:'Signed debits on completed work (₹ lakh)',17:'Calculated cash at close (₹ lakh)',
  18:'Observed cash at close (₹ lakh)',19:'Close variance (₹ lakh)',
  21:'Not ready by cutoff',22:'Cash unavailable',23:'Analyst queue',24:'In service at cutoff',
  25:'Miss reason total',27:'Instruction counts reconcile',28:'Cash bridge reconciles',
  29:'Miss reasons reconcile',30:'Nonnegative cash at checkpoints',31:'Sampled analyst cap held'
};
for(const [r,v] of Object.entries(labels))cell(summary,'B'+r,v);
cell(summary,'C9',input.opening);cell(summary,'C10',input.staff);
const sRef=(c)=>"'Instructions'!$"+c+"$8:$"+c+"$"+ee;
const set=(n,expression)=>formula(summary,'C'+n,expression);
set(11,'=COUNTA('+sRef('B')+')');
set(12,'=COUNTIFS('+sRef('L')+',"On time")');
set(13,'=COUNTIFS('+sRef('L')+',"Missed")');
set(14,'=IFERROR(C13/C11,"n.a.")');
set(15,'=SUMIFS('+sRef('K')+','+sRef('L')+',"Missed")');
set(16,'=SUMIFS('+sRef('J')+','+sRef('L')+',"On time")');
set(17,'=C9-C16');set(18,"='Cash Timeline'!C"+ce);set(19,'=C17-C18');
band(summary,20,'Reason counts','E');band(summary,26,'Control checks','E');
for(let i=21;i<=24;i++)set(i,'=COUNTIFS('+sRef('M')+',B'+i+','+sRef('L')+',"Missed")');
set(25,'=SUM(C21:C24)');
set(27,'=IF(C11=0,"NO DATA",IF(C12+C13=C11,"PASS","CHECK"))');
set(28,'=IF(C19=0,"PASS","CHECK")');
set(29,'=IF(C25=C13,"PASS","CHECK")');
set(30,"=IF(MIN('Cash Timeline'!C8:C"+ce+")>=0,\"PASS\",\"CHECK\")");
set(31,"=IF(MAX('Cash Timeline'!D8:D"+ce+")<=C10,\"PASS\",\"CHECK\")");
summary.getRange('C9:C31').format.horizontalAlignment='right';
summary.getRange('C9:C31').setNumberFormat('#,##0;(#,##0);0');
summary.getRange('C14').setNumberFormat('0.0%');
summary.getRange('C27:C31').conditionalFormats.addCustom('=C27="CHECK"',{fill:'#FDE6E0',font:{color:'#8E321A',bold:true}});
cell(summary,'E15','Notional in missed instructions is not a realized cash loss.');
cell(summary,'E16','Completed receipts are negative debits. Missed items do not enter this sum.');
cell(summary,'E17','Opening available cash less signed completed debits.');
cell(summary,'E18','Reported by the final simulation checkpoint.');
cell(summary,'E21','Last recorded gate, not a confirmed root cause.');
cell(summary,'E30','This workbook checks 15-minute snapshots; the Python model checks event-level cash.');
for(const row of [5,15,16,17,18,21,30])summary.getRange('E'+row).format.font.italic=true;
wb.recalculate();
const orig=summary.getRange('C18:C19').values.map(r=>r[0]);
if(orig[0]!==input.replay.close||orig[1]!==0||summary.getRange('C13').values[0][0]!==input.replay.missed)
  throw Error('Cash and missed instruction check failed '+JSON.stringify(orig));
cell(clock,'C'+ce,orig[0]+1);
wb.recalculate();
if(summary.getRange('C28').values[0][0]!=='CHECK')throw Error('Expected changed close to flag mismatch');
cell(clock,'C'+ce,orig[0]);
wb.recalculate();
if(summary.getRange('C28').values[0][0]!=='PASS')throw Error('Closing balance not restored');
const f=await SpreadsheetFile.exportXlsx(wb);await f.save(path.join(target,'Settlement-Control-Workbook.xlsx'));
const r=await wb.render({sheetName:'Controls',range:'A1:E32',scale:1.1,format:'png'});
await fs.writeFile(path.join(target,'controls-preview.png'),new Uint8Array(await r.arrayBuffer()));
console.log('Workbook saved:',summary.getRange('C9:C31').values.map(r=>r[0]));
