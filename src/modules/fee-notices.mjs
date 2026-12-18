import {createHash} from 'node:crypto';
import {actorFor,requireFinance,requireSchool,requireBranch} from '../core/access.mjs';
import {checkProfilePermission} from '../core/permission-policy.mjs';
import {workspaceScope} from '../core/workspace-scope.mjs';
import {transaction} from '../core/database.mjs';
import {DomainError,deny} from '../core/errors.mjs';
import {financialReport} from './reports.mjs';

const fail=message=>{throw new DomainError('INVALID_INPUT',message);};
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Aden'}).format(new Date());
const reference=(grade,serial)=>'15.'+grade+'.'+String(serial).padStart(4,'0');
function context(db,uid,sid){
 const actor=actorFor(db,uid),c=workspaceScope.getStore();
 requireFinance(actor,'finance.reports');
 requireSchool(actor,sid);
 for(const key of ['students.read','finance.print'])checkProfilePermission(db,actor,key);
 if(!c||c.userId!==uid||c.schoolId!==sid||!c.branchId||!c.periodId)deny();
 const branch=requireBranch(db,actor,c.branchId);
 const year=db.prepare("SELECT * FROM school_periods WHERE school_id=? AND id=? AND kind='academic'").get(sid,c.periodId);
 if(!branch.active||!year)deny();
 const periods=db.prepare(`SELECT id,name,start_date,end_date,state FROM school_periods
  WHERE school_id=? AND kind='financial' AND state!='draft' AND start_date>=? AND end_date<=? ORDER BY start_date DESC`).all(sid,year.start_date,year.end_date);
 return {branch,year,periods,scope:[sid,branch.id,year.id]};
}

// Never match a student or a financial account by text. One account can cover siblings.
function linked(db,scope,id=null){
 return db.prepare(`SELECT e.id,s.name AS student,e.file_number AS file,x.grade_code AS grade,x.section_name AS section,
  g.id AS guardianId,g.name AS guardian,a.id AS accountId,a.code
  FROM student_enrollments e JOIN students s ON s.id=e.student_id AND s.school_id=e.school_id
  JOIN academic_sections x ON x.id=e.section_id AND x.school_id=s.school_id AND x.period_id=e.period_id AND x.branch_id=s.branch_id
  JOIN guardians g ON g.id=s.guardian_id AND g.school_id=s.school_id AND (g.branch_id=s.branch_id OR g.branch_id IS NULL)
  JOIN guardian_accounts ga ON ga.guardian_id=g.id
  JOIN accounts a ON a.id=ga.account_id AND a.school_id=g.school_id AND (a.branch_id=s.branch_id OR a.branch_id IS NULL)
  WHERE e.school_id=? AND s.branch_id=? AND e.period_id=? AND a.kind='posting' AND a.active=1 AND g.active=1
  AND (? IS NULL OR e.id=?) ORDER BY g.name,s.name`).all(...scope,id,id);
}

export function feeNoticeOptions(db,uid,sid){
 const {scope,periods}=context(db,uid,sid);
 return {periods,students:linked(db,scope),today:today()};
}

const accountScope='school_id=? AND branch_id=? AND period_id=? AND finance_id=? AND account_id=? AND guardian_id=?';
function safe(n){
 if(!Number.isSafeInteger(Number(n)))fail('المبلغ خارج نطاق العرض الدقيق.');
 return Number(n);
}

function build(db,uid,sid,input){
 const {scope,year,branch,periods}=context(db,uid,sid);
 const period=periods.find(p=>p.id===input.periodId);
 if(!period||typeof input.enrollmentId!=='string')deny();
 const [student]=linked(db,scope,input.enrollmentId);
 if(!student||student.accountId!==input.accountId)deny();
 const keys=[...scope,period.id,student.accountId,student.guardianId];
 const {mode,installment}=input;
 if(mode==='reprint'){
  if(!Number.isInteger(installment))deny();
  const old=db.prepare('SELECT snapshot FROM fee_notices WHERE '+accountScope+' AND installment=?').get(...keys,installment);
  if(!old)deny();
  return {notice:JSON.parse(old.snapshot),issued:true};
 }
 if(!['balance','preview','issue'].includes(mode))fail('اختر إجراء الإشعار.');
 const date=today();
 const history=db.prepare('SELECT grade_number,serial,installment FROM fee_notices WHERE '+accountScope+' ORDER BY installment').all(...keys)
  .map(r=>({installment:r.installment,reference:reference(r.grade_number,r.serial)}));
 const active=year.state==='active'&&period.state==='active'&&date>=period.start_date&&date<=period.end_date;
 if(!active){
  if(mode==='balance')return {history,blocked:'يمكن إصدار إشعار جديد خلال الفترة المالية والعام الدراسي النشطين فقط.'};
  fail('الفترة غير متاحة للإصدار.');
 }
 const {statement,currency}=financialReport(db,uid,sid,{periodId:period.id,branchId:branch.id,accountId:student.accountId,to:date});
 const sums=[[0n,0n],[0n,0n],[0n,0n]];
 for(const r of statement.rows){
  if(r.account_id!==student.accountId||r.base_currency!==currency)fail('راجع الحساب وعملة القيود قبل الإصدار.');
  const row=sums[r.kind==='افتتاحي'?0:r.kind==='يومي'?1:2];
  row[0]+=BigInt(r.debit);row[1]+=BigInt(r.credit);
 }
 const rows=sums.map(([d,c])=>[safe(d),safe(c),safe(d-c)]);
 const balance=statement.closing;
 const totals=[safe(sums.reduce((n,r)=>n+r[0],0n)),safe(sums.reduce((n,r)=>n+r[1],0n)),balance];
 if(mode==='balance')return {balance,currency,history,date,rows,totals};
 if(balance<=0)fail('لا يوجد رصيد مدين مرحّل على حساب ولي الأمر.');
 if(!Number.isInteger(installment)||installment<1||installment>12)fail('اختر القسط.');
 if(!Number.isSafeInteger(input.amount)||input.amount<=0||input.amount>balance)fail('أدخل مبلغًا موجبًا لا يتجاوز رصيد ولي الأمر.');
 const deadline=input.deadline;
 if(typeof deadline!=='string'||!/^\d{4}-\d\d-\d\d$/.test(deadline)||!Number.isFinite(Date.parse(deadline))||
    new Date(deadline).toISOString().slice(0,10)!==deadline||deadline<date)fail('اختر موعد سداد صحيحًا من اليوم فصاعدًا.');
 const grade=Number.parseInt(student.grade,10);
 if(!Number.isInteger(grade)||grade<0||grade>12)fail('راجع رمز الصف.');
 const serial=db.prepare(`SELECT coalesce(max(serial),0)+1 AS n FROM fee_notices
  WHERE school_id=? AND branch_id=? AND period_id=? AND grade_number=?`).get(...scope,grade).n;
 const school=db.prepare('SELECT name FROM schools WHERE id=?').get(sid);
 const notice={school:school.name,branch:branch.name,year:year.name,period:period.name,student:{...student},
  date,deadline,installment,amount:input.amount,currency,rows,totals,reference:reference(grade,serial)};
 const token=createHash('sha256').update(JSON.stringify(notice)).digest('hex');
 const previous=history.find(h=>h.installment===installment);
 if(previous){
  const stored=JSON.parse(db.prepare('SELECT snapshot FROM fee_notices WHERE '+accountScope+' AND installment=?').get(...keys,installment).snapshot);
  if(mode==='issue'&&stored.token===input.token&&stored.student.id===student.id)return {notice:stored,issued:true};
  fail('صدر إشعار لهذا القسط على حساب ولي الأمر. اختر إعادة الطباعة من السجل.');
 }
 if(mode==='issue'){
  if(input.token!==token)fail('تغيّر الرصيد أو بيانات الإشعار أو رقم الصادر. اعرض الإشعار مجددًا قبل الإصدار.');
  db.prepare(`INSERT INTO fee_notices(school_id,branch_id,period_id,finance_id,account_id,guardian_id,
   enrollment_id,installment,grade_number,serial,issued_at,issued_by,snapshot)
   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(...keys,student.id,installment,grade,serial,new Date().toISOString(),uid,JSON.stringify({...notice,token}));
 }
 return {notice:{...notice,token},issued:mode==='issue'};
}

export function feeNotice(db,uid,sid,input){
 const run=()=>{
  const result=build(db,uid,sid,input);
  if(result.notice)result.notice.logo=db.prepare('SELECT logo FROM schools WHERE id=?').get(sid).logo;
  return result;
 };
 return input.mode==='issue'?transaction(db,run):run();
}
