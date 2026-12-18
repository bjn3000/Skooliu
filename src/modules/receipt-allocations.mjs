import {actorFor,requireFinance,requireSchool,requireBranch} from '../core/access.mjs';
import {checkProfilePermission} from '../core/permission-policy.mjs';
import {workspaceScope,checkWorkspacePeriod} from '../core/workspace-scope.mjs';
import {DomainError,deny} from '../core/errors.mjs';
import {decimal} from './fx.mjs';

const fail=message=>{throw new DomainError('INVALID_INPUT',message);};
const familySQL=`SELECT g.id,g.name FROM guardian_accounts ga
 JOIN guardians g ON g.id=ga.guardian_id JOIN accounts a ON a.id=ga.account_id
 WHERE a.id=? AND a.school_id=? AND g.school_id=a.school_id AND g.branch_id=?
 AND (a.branch_id IS NULL OR a.branch_id=g.branch_id) AND a.active=1 AND a.kind='posting'`;

function family(db,uid,sid,accountId,periodId,branch){
 const a=actorFor(db,uid),c=workspaceScope.getStore();
 requireFinance(a);requireSchool(a,sid);checkProfilePermission(db,a,'students.read');
 if(!branch||!c?.periodId||c.schoolId!==sid||c.userId!==uid||c.branchId!==branch||!requireBranch(db,a,branch).active)deny();
 checkWorkspacePeriod(db,periodId);
 const period=db.prepare("SELECT start_date,end_date FROM school_periods WHERE school_id=? AND kind='financial' AND id=?").get(sid,periodId);
 if(!period)deny();
 const guardian=db.prepare(familySQL).get(accountId,sid,branch);
 if(!guardian)return null;
 const students=db.prepare(`SELECT e.id enrollmentId,s.id studentId,s.name,s.active,e.file_number file,x.grade_code grade,x.section_name section
  FROM students s JOIN student_enrollments e ON e.student_id=s.id AND e.school_id=s.school_id
  LEFT JOIN academic_sections x ON x.id=e.section_id AND x.school_id=s.school_id AND x.branch_id=s.branch_id AND x.period_id=e.period_id
  WHERE s.school_id=? AND s.branch_id=? AND e.period_id=? AND s.guardian_id=?
  ORDER BY CAST(e.file_number AS INTEGER),s.name,e.id`).all(sid,branch,c.periodId,guardian.id);
 return {guardian,students,year:c.periodId,period,a};
}

// Only posted lines affect the family. A fee schedule is not an individual receivable.
export function receiptFamily(db,uid,sid,{accountId,periodId,date}){
 const branch=workspaceScope.getStore()?.branchId;
 const f=family(db,uid,sid,accountId,periodId,branch);
 if(!f)return {linked:false};
 const {guardian,students,period,a}=f;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<period.start_date||date>period.end_date)fail('راجع تاريخ السند.');
 const result={linked:true,name:guardian.name,students:students.map(({studentId,...s})=>s)};
 if(a.accessProfile&&!a.accessProfile.permissions.includes('finance.reports'))return result;
 const params=[sid,branch,periodId,date,accountId];
 const sums=new Map();
 const payments=db.prepare(`SELECT d.student_id,d.base_cents FROM receipt_allocations d JOIN receipts r ON r.id=d.receipt_id
  WHERE r.school_id=? AND r.branch_id=? AND r.period_id=? AND r.entry_date<=? AND r.counter_id=?
  AND r.state='posted' AND d.guardian_id=?`).all(...params,guardian.id);
 let allocated=0n,balance=0n;
 for(const r of payments){
  allocated+=BigInt(r.base_cents);
  sums.set(r.student_id,(sums.get(r.student_id)||0n)+BigInt(r.base_cents));
 }
 for(const [entries,lines,key] of [['opening_entries','opening_lines','entry_id'],['daily_entries','daily_lines','entry_id'],['receipts','receipt_lines','receipt_id']]){
  const rows=db.prepare(`SELECT l.debit,l.credit FROM ${lines} l JOIN ${entries} r ON r.id=l.${key}
    WHERE r.school_id=? AND r.branch_id=? AND r.period_id=? AND r.entry_date<=? AND l.account_id=? AND r.state='posted'`).all(...params);
  for(const line of rows)balance+=BigInt(line.debit)-BigInt(line.credit);
 }
 const safe=n=>{if(!Number.isSafeInteger(Number(n)))fail('الرصيد يتجاوز نطاق العرض الدقيق.');return Number(n);};
 result.students.forEach((s,i)=>s.paid=safe(sums.get(students[i].studentId)||0n));
 return {...result,balance:safe(balance),unallocated:safe(balance+allocated)};
}

export function allocationsFor(db,id){
 return db.prepare(`SELECT enrollment_id enrollmentId,student_id studentId,guardian_id guardianId,academic_period_id year,
   student_name name,file_number file,grade_code grade,section_name section,mode,original_cents cents,base_cents base
   FROM receipt_allocations WHERE receipt_id=? ORDER BY rowid`).all(id);
}

function validateRows(f,rows,original,base,mode){
 if(!f||!['equal','manual'].includes(mode)||!Array.isArray(rows)||!rows.length||rows.length>f.students.length)
  fail('حدّد الأبناء المرتبطين بالحساب وطريقة التوزيع.');
 const available=new Map(f.students.map(s=>[s.enrollmentId,s]));
 const total=decimal(original,2).n,n=BigInt(rows.length);
 let sum=0n,converted=0n;
 const result=rows.map((row,i)=>{
  const child=available.get(row?.enrollmentId);
  if(!child)fail('تغيّر الربط أو تكرر الطالب. راجع الأبناء في هذا الحساب.');
  available.delete(row.enrollmentId);
  if(!Number.isSafeInteger(row.cents)||row.cents<=0)fail('أدخل مبلغًا موجبًا لكل طالب محدد.');
  const share=BigInt(row.cents);
  if(mode==='equal'&&share!==total/n+(BigInt(i)<total%n?1n:0n))fail('راجع التوزيع المتساوي.');
  sum+=share;
  if(sum>total)fail('تجاوز مجموع التوزيع مبلغ السند.');
  // Round cumulative shares so the base amounts add up to the single posted credit.
  const next=(sum*BigInt(base)+total/2n)/total;
  const part={...child,cents:row.cents,base:Number(next-converted)};
  converted=next;
  return part;
 });
 if(sum!==total)fail('يجب أن يساوي مجموع التوزيع مبلغ سند القبض.');
 return result;
}

export function saveAllocations(db,uid,sid,id,input,v,kind){
 const spec=input.distribution;
 const prior=input.id?allocationsFor(db,id):[];
 if(spec===undefined&&!prior.length)return;
 if(kind!=='receipt')fail('التوزيع متاح لسند القبض فقط.');
 if(prior.length){
  checkProfilePermission(db,v.a,'students.read');
  if(spec===undefined)fail('أعد فتح السند لمراجعة توزيع الأبناء.');
 }
 if(spec===null){
  if(!prior.length)fail('توزيع السند غير صحيح.');
  const target=family(db,uid,sid,input.counterId,input.periodId,v.treasury.branch_id);
  if(target?.students.length)fail('حدّد الأبناء قبل حفظ السند.');
  db.prepare('DELETE FROM receipt_allocations WHERE receipt_id=?').run(id);
  return;
 }
 const f=family(db,uid,sid,input.counterId,input.periodId,v.treasury.branch_id);
 const rows=validateRows(f,spec.rows,v.original,v.amount,spec.mode);
 db.prepare('DELETE FROM receipt_allocations WHERE receipt_id=?').run(id);
 const add=db.prepare(`INSERT INTO receipt_allocations(receipt_id,enrollment_id,student_id,guardian_id,academic_period_id,
   student_name,file_number,grade_code,section_name,mode,original_cents,base_cents) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`);
 for(const s of rows)add.run(id,s.enrollmentId,s.studentId,f.guardian.id,f.year,s.name,s.file,s.grade,s.section,spec.mode,s.cents,s.base);
}

export function checkAllocations(db,uid,sid,row){
 const saved=allocationsFor(db,row.id);
 if(!saved.length)return;
 const f=family(db,uid,sid,row.counter_id,row.period_id,row.branch_id);
 const rows=validateRows(f,saved,row.original_amount,row.amount,saved[0].mode);
 if(rows.some((s,i)=>saved[i].studentId!==s.studentId||saved[i].guardianId!==f.guardian.id||saved[i].mode!==saved[0].mode||
  saved[i].year!==f.year||saved[i].base!==s.base))fail('تغيّرت بيانات التوزيع. راجع المسودة قبل الاعتماد.');
}
