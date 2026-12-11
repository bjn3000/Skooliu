import {actorFor,requireFinance,requireSchool} from '../core/access.mjs';
import {DomainError,deny} from '../core/errors.mjs';
import {workspaceScope,checkWorkspacePeriod} from '../core/workspace-scope.mjs';
import {financialReport,reportPeriods} from './reports.mjs';
import {listTreasury} from './treasury.mjs';

function scope(db,uid,sid){const actor=actorFor(db,uid);requireFinance(actor,'finance.reports');requireSchool(actor,sid);return actor;}
const safe=n=>{if(n>BigInt(Number.MAX_SAFE_INTEGER)||n<BigInt(Number.MIN_SAFE_INTEGER))throw new DomainError('INVALID_INPUT','إجمالي الصندوق أكبر من حد العرض الدقيق');return Number(n);};
export function cashMonitorOptions(db,uid,sid){
 scope(db,uid,sid);const c=workspaceScope.getStore();
 const accounts=listTreasury(db,uid,sid).items;
 return {treasuries:accounts.filter(t=>t.kind==='cash'),accounts,periods:reportPeriods(db,uid,sid).filter(p=>!c||c.userId!==uid||!!c.periodId&&p.start_date>=c.startDate&&p.end_date<=c.endDate)};
}
export function cashMonitor(db,uid,sid,input){
 if(input.mode==='daily')return dailyTreasuryMovement(db,uid,sid,input);
 return treasuryMonitor(db,uid,sid,input,false);
}
function treasuryMonitor(db,uid,sid,input,allowBank){
 scope(db,uid,sid);checkWorkspacePeriod(db,input.periodId);
 const treasury=listTreasury(db,uid,sid).items.find(t=>t.id===input.treasuryId&&(allowBank||t.kind==='cash'));if(!treasury)deny();
 const period=reportPeriods(db,uid,sid).find(p=>p.id===input.periodId);if(!period)throw new DomainError('INVALID_INPUT','اختر الفترة المالية');
 const report=financialReport(db,uid,sid,{periodId:period.id,branchId:treasury.branch_id,accountId:treasury.account_id,from:input.from,to:input.to});
 const statement=report.statement;
 let incoming=0n,outgoing=0n,pendingIn=0n,pendingOut=0n;
 for(const row of statement.rows){incoming+=BigInt(row.debit);outgoing+=BigInt(row.credit);}
 // A transfer may affect this cash account as the counter-account, not only as
 // the voucher's treasury. Count each draft once using its net cash effect.
 const rows=db.prepare(`SELECT r.id,r.number,r.voucher_kind,r.entry_date,r.payer,r.memo,r.amount,r.currency,r.original_amount,r.transaction_currency,
 r.counter_id,t.account_id AS treasury_account_id,u.name AS created_by_name
 FROM receipts r JOIN treasury_accounts t ON t.id=r.treasury_id LEFT JOIN users u ON u.id=r.created_by
 WHERE r.school_id=? AND r.period_id=? AND (? IS NULL OR r.branch_id=?) AND r.state='draft' AND r.entry_date<=?
 AND (t.account_id=? OR r.counter_id=?) ORDER BY r.entry_date,r.number`).all(sid,period.id,treasury.branch_id,treasury.branch_id,report.to,treasury.account_id,treasury.account_id);
 const pending=rows.map(r=>{
  const side=(r.treasury_account_id===treasury.account_id?1:0)-(r.counter_id===treasury.account_id?1:0);
  const delta=BigInt(r.amount)*BigInt(side)*(r.voucher_kind==='payment'?-1n:1n),included=r.currency===report.currency;
  if(included){if(delta>0n)pendingIn+=delta;else pendingOut-=delta;}
  return {id:r.id,number:r.number,kind:r.voucher_kind,date:r.entry_date,payer:r.payer,memo:r.memo,createdBy:r.created_by_name||'—',amount:r.amount,currency:r.currency,originalAmount:r.original_amount,originalCurrency:r.transaction_currency||r.currency,delta:safe(delta),included};
 });
 let excludedJournalCount=0;
 for(const [entries,lines] of [['opening_entries','opening_lines'],['daily_entries','daily_lines']]){
  excludedJournalCount+=db.prepare(`SELECT COUNT(DISTINCT e.id) AS n FROM ${entries} e JOIN ${lines} l ON l.entry_id=e.id WHERE e.school_id=? AND e.period_id=? AND (? IS NULL OR e.branch_id=?) AND e.state='draft' AND e.entry_date<=? AND l.account_id=?`).get(sid,period.id,treasury.branch_id,treasury.branch_id,report.to,treasury.account_id).n;
 }
 return {treasury:{id:treasury.id,name:treasury.name,code:treasury.code,active:!!treasury.active&&!!treasury.account_active},period,from:report.from,to:report.to,currency:report.currency,
  opening:statement.opening,postedIn:safe(incoming),postedOut:safe(outgoing),postedBalance:statement.closing,
  pendingIn:safe(pendingIn),pendingOut:safe(pendingOut),expectedBalance:safe(BigInt(statement.closing)+pendingIn-pendingOut),
  pendingFrom:period.start_date,excludedCurrencyCount:pending.filter(r=>!r.included).length,excludedJournalCount,
  posted:statement.rows.map(r=>({id:r.source_id,date:r.entry_date,kind:r.kind,reference:r.reference,memo:r.memo,debit:r.debit,credit:r.credit,balance:r.balance})),pending,generatedAt:new Date().toISOString()};
}

// Each account is reconciled from posted ledger lines, never from voucher totals.
// A transfer therefore affects both accounts but is not new external money.
export function dailyTreasuryMovement(db,uid,sid,input){
 const actor=scope(db,uid,sid);checkWorkspacePeriod(db,input.periodId);
 if(!input.from||input.from!==input.to)throw new DomainError('INVALID_INPUT','اختر يومًا واحدًا للحركة اليومية');
 const treasuries=listTreasury(db,uid,sid).items;
 const validation=financialReport(db,uid,sid,{periodId:input.periodId,from:input.from,to:input.to});
 const treasuryIds=new Set(db.prepare('SELECT account_id FROM treasury_accounts WHERE school_id=?').all(sid).map(r=>r.account_id));
 const groups=new Map(),accounts=[],pending=[];
 const totals={opening:0n,incoming:0n,outgoing:0n,closing:0n,externalIn:0n,externalOut:0n,transferIn:0n,transferOut:0n,openingChange:0n,mixedIn:0n,mixedOut:0n,pendingIn:0n,pendingOut:0n};
 for(const t of treasuries){
  const data=treasuryMonitor(db,uid,sid,{...input,treasuryId:t.id},true);
  const dayPending=data.pending.filter(r=>r.date===input.from);
  let pendingIn=0n,pendingOut=0n;
  for(const r of dayPending){if(r.included){if(r.delta>=0)pendingIn+=BigInt(r.delta);else pendingOut-=BigInt(r.delta);}pending.push({...r,account:t.name,accountId:t.id});}
  const row={id:t.id,name:t.name,code:t.code,kind:t.kind,active:data.treasury.active,opening:data.opening,incoming:data.postedIn,outgoing:data.postedOut,closing:data.postedBalance,pendingIn:safe(pendingIn),pendingOut:safe(pendingOut),excludedJournalCount:data.excludedJournalCount};
  accounts.push(row);for(const key of ['opening','incoming','outgoing','closing','pendingIn','pendingOut'])totals[key]+=BigInt(row[key]);
 }
 // Include non-cash journals too: this is the whole day's financial activity,
 // while the balance summary remains specific to cash/bank/exchange accounts.
 const visibleTreasuryIds=new Set(treasuries.map(t=>t.account_id)),drafts=[];
 for(const [table,lineTable,fk,kind] of [['receipts','receipt_lines','receipt_id',null],['daily_entries','daily_lines','entry_id','يومي'],['opening_entries','opening_lines','entry_id','افتتاحي']]){
  const sources=db.prepare(`SELECT e.*,u.name AS creator_name FROM ${table} e LEFT JOIN users u ON u.id=e.created_by WHERE e.school_id=? AND e.period_id=? AND e.entry_date=? AND (? IS NULL OR e.branch_id=?) AND e.state IN ('draft','posted')`).all(sid,input.periodId,input.from,actor.branch_id,actor.branch_id);
  for(const source of sources){
   let lines;
   if(table==='receipts'&&source.state==='draft'){
    const treasury=db.prepare('SELECT account_id FROM treasury_accounts WHERE id=? AND school_id=?').get(source.treasury_id,sid);
    lines=[{account_id:treasury.account_id,debit:source.voucher_kind==='payment'?0:source.amount,credit:source.voucher_kind==='payment'?source.amount:0},{account_id:source.counter_id,debit:source.voucher_kind==='payment'?source.amount:0,credit:source.voucher_kind==='payment'?0:source.amount}];
   }else lines=db.prepare(`SELECT * FROM ${lineTable} WHERE ${fk}=?`).all(source.id);
   lines=lines.map(l=>{const account=db.prepare('SELECT name,code FROM accounts WHERE id=? AND school_id=?').get(l.account_id,sid);return {...l,name:account?.name||'حساب غير متاح',code:account?.code||''};});
   const journalNumber=table==='daily_entries'?db.prepare('SELECT number FROM daily_entry_numbers WHERE entry_id=?').get(source.id)?.number:null;
   if(journalNumber){lines=lines.map(l=>({...l,lineNumber:db.prepare('SELECT number FROM daily_line_numbers WHERE line_id=?').get(l.id)?.number})).sort((a,b)=>a.lineNumber-b.lineNumber).map(l=>({...l,reference:journalNumber+'/'+l.lineNumber}));}
   const item={id:source.id,kind:kind||(source.voucher_kind==='payment'?'صرف':'قبض'),date:source.entry_date,reference:journalNumber??source.number??source.reference,memo:source.memo||source.reference||[...new Set(lines.map(l=>l.memo).filter(Boolean))].join('؛ '),payer:source.payer||'',createdBy:source.creator_name||'—',state:source.state,currency:source.currency,lines,rows:lines.filter(l=>visibleTreasuryIds.has(l.account_id)),createdAt:source.created_at};
   if(source.state==='draft')drafts.push(item);else groups.set(table+'|'+source.id,item);
  }
 }
 const movements=[];
 for(const group of groups.values()){
  const incoming=group.rows.reduce((n,r)=>n+BigInt(r.debit),0n),outgoing=group.rows.reduce((n,r)=>n+BigInt(r.credit),0n);
  let category;
  if(group.kind==='افتتاحي'){category='opening';totals.openingChange+=incoming-outgoing;}
  else{
   const lines=group.lines;
   const internal=lines.length>0&&lines.filter(l=>l.debit||l.credit).every(l=>treasuryIds.has(l.account_id));
   if(internal){category='transfer';totals.transferIn+=incoming;totals.transferOut+=outgoing;}
   else if(incoming&&outgoing){category='mixed';totals.mixedIn+=incoming;totals.mixedOut+=outgoing;}
   else{category=incoming?'incoming':outgoing?'outgoing':'noncash';totals.externalIn+=incoming;totals.externalOut+=outgoing;}
  }
  movements.push({...group,category,incoming:safe(incoming),outgoing:safe(outgoing)});
 }
 movements.sort((a,b)=>a.date.localeCompare(b.date)||String(a.reference).localeCompare(String(b.reference),'ar',{numeric:true})||a.id.localeCompare(b.id));
 drafts.sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));
 const schoolName=db.prepare('SELECT name FROM schools WHERE id=?').get(sid).name;
 const branchName=actor.branch_id?db.prepare('SELECT name FROM branches WHERE id=? AND school_id=?').get(actor.branch_id,sid)?.name:'جميع الفروع المتاحة';
 return {mode:'daily',date:input.from,schoolName,branchName,currency:validation.currency,accounts,movements,drafts,pending,totals:Object.fromEntries(Object.entries(totals).map(([k,v])=>[k,safe(v)])),generatedAt:new Date().toISOString()};
}
