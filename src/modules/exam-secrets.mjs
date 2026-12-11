import {createHash,randomUUID} from 'node:crypto';
import {actorFor,requireRole,requireSchool} from '../core/access.mjs';
import {workspaceScope} from '../core/workspace-scope.mjs';
import {transaction} from '../core/database.mjs';
import {DomainError} from '../core/errors.mjs';
import {examSeatPreview} from './monthly-marks.mjs';
const fail=m=>{throw new DomainError('INVALID_INPUT',m);};
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function scope(db,uid,sid,input){const a=actorFor(db,uid);requireRole(a,['school_admin','branch_manager']);requireSchool(a,sid);const term=Number(input.term);if(![1,2].includes(term))fail('اختر الفصل الدراسي');const preview=examSeatPreview(db,uid,sid,{...input,startNumber:undefined}),c=workspaceScope.getStore();return {a,c,term,preview};}
export function examSecretPreview(db,uid,sid,input){
 const {c,term,preview}=scope(db,uid,sid,input),saved=db.prepare('SELECT enrollment_id,secret_number,revision FROM exam_secret_numbers WHERE school_id=? AND branch_id=? AND period_id=? AND term=?').all(sid,c.branchId,c.periodId,term),byId=new Map(saved.map(r=>[r.enrollment_id,r]));
 const numbered=input.startNumber!==undefined&&input.startNumber!=='';const start=Number(input.startNumber);if(numbered&&(!Number.isSafeInteger(start)||start<1||start+preview.rows.length>1e9))fail('بداية الأرقام السرية عدد صحيح من 1 إلى 999999999');
 const order=[...preview.rows].sort((a,b)=>digest([sid,c.periodId,term,a.enrollmentId]).localeCompare(digest([sid,c.periodId,term,b.enrollmentId]))),proposed=new Map(order.map((r,i)=>[r.enrollmentId,start+i]));
 const rows=preview.rows.map(r=>({...r,secretNumber:numbered?proposed.get(r.enrollmentId):byId.get(r.enrollmentId)?.secret_number??null,previousNumber:byId.get(r.enrollmentId)?.secret_number??null,secretRevision:byId.get(r.enrollmentId)?.revision||0}));
 const token=digest([sid,c.branchId,c.periodId,term,input.gradeFrom,input.gradeTo,input.department||'',preview.rows,saved]);
 return {rows,token,proposed:numbered,term,total:rows.length,year:db.prepare('SELECT name FROM school_periods WHERE id=?').get(c.periodId).name,school:db.prepare('SELECT name FROM schools WHERE id=?').get(sid).name};
}
export function saveExamSecrets(db,uid,sid,input){return transaction(db,()=>{
 const {a,c,term}=scope(db,uid,sid,input),current=examSecretPreview(db,uid,sid,{...input,startNumber:undefined});if(input.token!==current.token)fail('تغيرت القائمة أو الترقيم؛ أعد المعاينة');if(!current.rows.length)fail('لا يوجد طلاب ضمن النطاق');if(input.startNumber===undefined||input.startNumber==='')fail('أدخل بداية الأرقام السرية');if(typeof input.reason!=='string'||input.reason.trim().length<5||input.reason.length>1000)fail('اكتب سبب اعتماد أو تغيير الترقيم');
 const next=examSecretPreview(db,uid,sid,input),selected=new Set(next.rows.map(r=>r.enrollmentId)),reserved=new Set(db.prepare('SELECT enrollment_id,secret_number FROM exam_secret_numbers WHERE school_id=? AND branch_id=? AND period_id=? AND term=?').all(sid,c.branchId,c.periodId,term).filter(r=>!selected.has(r.enrollment_id)).map(r=>r.secret_number));if(next.rows.some(r=>reserved.has(r.secretNumber)))fail('الأرقام تتداخل مع طلاب خارج الاختيار؛ غيّر رقم البداية');
 for(const r of next.rows)db.prepare('DELETE FROM exam_secret_numbers WHERE enrollment_id=? AND term=?').run(r.enrollmentId,term);
 for(const r of next.rows)db.prepare('INSERT INTO exam_secret_numbers VALUES(?,?,?,?,?,?,?)').run(r.enrollmentId,sid,c.branchId,c.periodId,term,r.secretNumber,r.secretRevision+1);
 db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,c.branchId,a.id,'exam.secrets.saved',c.periodId,JSON.stringify({term,reason:input.reason.trim(),before:current.rows.map(r=>({id:r.enrollmentId,number:r.secretNumber})),after:next.rows.map(r=>({id:r.enrollmentId,number:r.secretNumber}))}),new Date().toISOString());return examSecretPreview(db,uid,sid,{...input,startNumber:undefined});
});}
export function examSecretReport(db,uid,sid,input){if(!['mapping','anonymous'].includes(input.mode))fail('نوع الكشف غير صحيح');const data=examSecretPreview(db,uid,sid,{...input,startNumber:undefined});if(!data.rows.length||data.rows.some(r=>!r.secretNumber))fail('أكمل واعتمد الأرقام السرية لكل الطلاب ضمن الاختيار');return {school:data.school,year:data.year,term:data.term,mode:input.mode,rows:[...data.rows].sort((a,b)=>a.secretNumber-b.secretNumber).map(r=>input.mode==='mapping'?{name:r.name,seatNumber:r.seatNumber,secretNumber:r.secretNumber,grade:r.grade,section:r.section}:{secretNumber:r.secretNumber,grade:r.grade})};}
