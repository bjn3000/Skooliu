import {actorFor,requireFinance,requireSchool,requireBranch} from '../core/access.mjs';
import {workspaceScope} from '../core/workspace-scope.mjs';
import {checkProfilePermission} from '../core/permission-policy.mjs';
import {DomainError,deny} from '../core/errors.mjs';
import {schoolApplications} from './applications.mjs';

function safe(value){
 const n=Number(value);
 if(!Number.isSafeInteger(n))throw new DomainError('INVALID_INPUT','المبلغ خارج نطاق العرض الدقيق.');
 return n;
}

function context(db,uid,sid,accountId){
 const actor=actorFor(db,uid),c=workspaceScope.getStore();
 requireFinance(actor,'finance.reports');
 requireSchool(actor,sid);
 checkProfilePermission(db,actor,'students.read');
 if(!c?.branchId||!c.periodId||c.userId!==uid||c.schoolId!==sid||!requireBranch(db,actor,c.branchId).active)deny();
 const year=db.prepare("SELECT id,name,start_date,end_date FROM school_periods WHERE school_id=? AND id=? AND kind='academic'").get(sid,c.periodId);
 if(!year||typeof accountId!=='string'||!accountId)deny();
 const guardian=db.prepare(`SELECT g.id,g.name,a.code FROM guardian_accounts ga
  JOIN guardians g ON g.id=ga.guardian_id JOIN accounts a ON a.id=ga.account_id
  WHERE a.id=? AND a.school_id=? AND g.school_id=a.school_id AND g.branch_id=?
  AND (a.branch_id IS NULL OR a.branch_id=g.branch_id) AND a.kind='posting' AND a.active=1`).get(accountId,sid,c.branchId);
 if(!guardian)deny();
 const apps=schoolApplications(db,uid,sid).apps;
 if(!apps.some(a=>a.key==='finance'&&a.effective))deny();
 const transport=apps.some(a=>a.key==='transport'&&a.effective);
 const currency=db.prepare('SELECT base_currency FROM accounting_settings WHERE school_id=?').get(sid)?.base_currency||'YER';
 return {year,guardian,branch:c.branchId,currency,transport};
}

// A grade tariff and the transport subscription are references, not posted student debts.
function estimate(row,transport,currency,paid){
 const items=['tuition','registration','uniform','books','activities'];
 const fees=Object.fromEntries(items.map(key=>[key,row[key]]));
 const bus=transport&&row.bus_id?{amount:row.bus_fee,currency:row.bus_currency}:null;
 const known=items.every(key=>row[key]!==null)&&row.currency===currency&&
  (!row.bus_id||(bus?.amount!=null&&bus.currency===currency));
 const total=known?safe(items.reduce((sum,key)=>sum+BigInt(row[key]),BigInt(bus?.amount??0))):null;
 return {fees,feeCurrency:row.currency,bus,hasBus:!!row.bus_id,total,difference:total===null?null:safe(BigInt(total)-BigInt(paid))};
}

export function studentStatements(db,uid,sid,accountId){
 const {year,guardian,branch,currency,transport}=context(db,uid,sid,accountId);
 const students=db.prepare(`SELECT s.id,s.name,e.file_number AS file,x.grade_code AS grade,x.grade_name AS gradeName,
  x.section_name AS section,e.bus_id,e.bus_fee,e.bus_currency,
  f.tuition,f.registration,f.uniform,f.books,f.activities,f.currency
  FROM students s JOIN student_enrollments e ON e.student_id=s.id AND e.school_id=s.school_id
  LEFT JOIN academic_sections x ON x.id=e.section_id AND x.school_id=s.school_id AND x.branch_id=s.branch_id AND x.period_id=e.period_id
  LEFT JOIN fee_schedules f ON f.school_id=s.school_id AND f.period_id=e.period_id AND f.grade_code=x.grade_code
  WHERE s.school_id=? AND s.branch_id=? AND e.period_id=? AND s.guardian_id=?
  ORDER BY CAST(e.file_number AS INTEGER),s.name,s.id`).all(sid,branch,year.id,guardian.id);
 const periods=db.prepare(`SELECT id FROM school_periods WHERE school_id=? AND kind='financial'
  AND state IN ('active','closed') AND start_date>=? AND end_date<=? ORDER BY start_date`).all(sid,year.start_date,year.end_date);
 const history=new Map(students.map(s=>[s.id,[]]));
 let balance=0n,opening=0n,allocated=0n,unassignedReceipts=0n;
 for(const period of periods){
  const scope=[sid,branch,period.id];
  for(const [entries,lines,key] of [['opening_entries','opening_lines','entry_id'],['daily_entries','daily_lines','entry_id'],['receipts','receipt_lines','receipt_id']]){
   const rows=db.prepare(`SELECT l.debit,l.credit,r.currency FROM ${lines} l JOIN ${entries} r ON r.id=l.${key}
    WHERE r.school_id=? AND r.branch_id=? AND r.period_id=? AND r.state='posted' AND l.account_id=?`).all(...scope,accountId);
   for(const line of rows){
    if(line.currency!==currency)throw new DomainError('INVALID_INPUT','راجع عملة حساب ولي الأمر.');
    const net=BigInt(line.debit)-BigInt(line.credit);
    balance+=net;
    if(entries==='opening_entries')opening+=net;
   }
  }
  // Older receipts have no student distribution. Do not infer one from the family balance.
  const unassigned=db.prepare(`SELECT r.amount FROM receipts r WHERE r.school_id=? AND r.branch_id=?
   AND r.period_id=? AND r.counter_id=? AND r.state='posted' AND r.voucher_kind='receipt'
   AND NOT EXISTS (SELECT 1 FROM receipt_allocations d WHERE d.receipt_id=r.id)`).all(...scope,accountId);
  for(const row of unassigned)unassignedReceipts+=BigInt(row.amount);
  // Historical shares follow the student, while postings stay with their original account.
  const rows=db.prepare(`SELECT d.student_id,d.base_cents,d.original_cents,r.currency,
   r.number,r.entry_date,r.counter_id,r.transaction_currency,a.name AS account
   FROM receipt_allocations d JOIN receipts r ON r.id=d.receipt_id
   JOIN accounts a ON a.id=r.counter_id AND a.school_id=r.school_id
   JOIN students s ON s.id=d.student_id AND s.school_id=r.school_id AND s.branch_id=r.branch_id
   WHERE r.school_id=? AND r.branch_id=? AND r.period_id=? AND r.state='posted' AND r.voucher_kind='receipt'
   AND d.academic_period_id=? AND (r.counter_id=? OR s.guardian_id=?)
   AND (a.branch_id IS NULL OR a.branch_id=r.branch_id)
   ORDER BY r.entry_date,r.number`).all(...scope,year.id,accountId,guardian.id);
  for(const r of rows){
   if(r.currency!==currency)throw new DomainError('INVALID_INPUT','راجع عملة سند القبض.');
   const previous=r.counter_id!==accountId;
   if(!previous)allocated+=BigInt(r.base_cents);
   const list=history.get(r.student_id);
   if(!list)continue;
   const cumulative=safe(BigInt(list.at(-1)?.cumulative??0)+BigInt(r.base_cents));
   list.push({date:r.entry_date,number:r.number,account:r.account,previous,amount:r.base_cents,
    original:r.original_cents,unit:r.transaction_currency||currency,cumulative});
  }
 }
 return {guardian:guardian.name,code:guardian.code,year:year.name,currency,hasPeriod:!!periods.length,
  family:{opening:safe(opening),balance:safe(balance),allocated:safe(allocated),unassignedReceipts:safe(unassignedReceipts)},
  students:students.map(s=>{
   const rows=history.get(s.id),paid=rows.at(-1)?.cumulative??0;
   return {id:s.id,name:s.name,file:s.file,grade:s.grade,gradeName:s.gradeName,section:s.section,
    paid,rows,...estimate(s,transport,currency,paid)};
  })};
}
