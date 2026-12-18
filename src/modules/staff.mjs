import {randomUUID} from 'node:crypto';
import {actorFor,requireRole,requireSchool,requireBranch} from '../core/access.mjs';
import {workspaceScope} from '../core/workspace-scope.mjs';
import {transaction} from '../core/database.mjs';
import {DomainError,deny} from '../core/errors.mjs';

function invalid(message){throw new DomainError('INVALID_INPUT',message);}
function scope(db,uid,sid){
 const actor=actorFor(db,uid);
 requireRole(actor,['school_admin']);
 requireSchool(actor,sid);
 const c=workspaceScope.getStore();
 if(!c||c.schoolId!==sid||c.userId!==uid||!c.branchId)deny();
 const branch=requireBranch(db,actor,c.branchId);
 if(!branch.active||branch.school_id!==sid)deny();
 return branch;
}

function validate(input){
 const clean=(key,max,required=false)=>{
  const v=input[key]??'';
  if(typeof v!=='string'||v.length>max||/[\u0000-\u001f]/.test(v)||(required&&!v.trim()))invalid('تحقق من اسم الموظف والفئة والحقول النصية.');
  return v.trim();
 };
 if(!['boys','girls','both'].includes(input.department)||typeof input.active!=='boolean')invalid('اختر القسم والحالة.');
 return [clean('name',180,true),clean('category',65,true),input.department,Number(input.active),clean('employeeCode',45),clean('jobTitle',150),clean('phone',40)];
}
const fields='name,category,department,active,employee_code,job_title,phone';
const insert=`INSERT INTO staff_records(id,school_id,branch_id,number,${fields},created_at,updated_at)
 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`;

export function staffDirectory(db,uid,sid){
 const branch=scope(db,uid,sid);
 const rows=db.prepare(`SELECT r.id,r.number,r.name,r.category,r.department,r.active,r.employee_code AS employeeCode,
  r.job_title AS jobTitle,r.phone,r.revision,c.user_number AS loginNumber,u.active AS loginActive,
  l.user_id IS NOT NULL AS linked, r.active=1 AND r.category IN ('معلم','معلمة','بدنية') AND l.user_id IS NULL AS canCreateLogin
  FROM staff_records r LEFT JOIN teacher_staff_links l ON l.staff_id=r.id
  LEFT JOIN users u ON u.id=l.user_id AND u.school_id=r.school_id AND u.branch_id=r.branch_id AND u.role='teacher'
  LEFT JOIN school_credentials c ON c.user_id=u.id AND c.school_id=r.school_id
  WHERE r.school_id=? AND r.branch_id=? ORDER BY r.number`).all(sid,branch.id);
 return {branch:branch.name,branchId:branch.id,rows:rows.map(r=>({...r,active:!!r.active}))};
}

export function saveStaffRecord(db,uid,sid,input){
 return transaction(db,()=>{
  const branch=scope(db,uid,sid);
  if(input.branchId!==branch.id)deny();
  const values=validate(input),key=[sid,branch.id],now=new Date().toISOString();
  const existing=input.id!=null;
  if(existing&&(typeof input.id!=='string'||!input.id||!Number.isInteger(input.revision)))invalid('حدّث سجل الموظفين.');
  const id=existing?input.id:randomUUID();
  if(values[4]&&db.prepare('SELECT 1 FROM staff_records WHERE school_id=? AND branch_id=? AND employee_code=? AND id<>?').get(...key,values[4],id))invalid('الرقم الوظيفي مستخدم في هذا الفرع.');
  if(existing){
   const result=db.prepare(`UPDATE staff_records SET name=?,category=?,department=?,active=?,employee_code=?,job_title=?,phone=?,
    updated_at=?,revision=revision+1 WHERE id=? AND school_id=? AND branch_id=? AND revision=?`).run(...values,now,id,...key,input.revision);
   if(!result.changes)invalid('تغير السجل أو لم يعد متاحًا. حدّث القائمة قبل الحفظ.');
  }else{
   const {n}=db.prepare('SELECT coalesce(max(number),0)+1 n FROM staff_records WHERE school_id=? AND branch_id=?').get(...key);
   db.prepare(insert).run(id,...key,n,...values,now,now);
  }
  db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,branch.id,uid,existing?'staff.updated':'staff.created',id,'{}',now);
  return {id};
 });
}

// Operator-only bootstrap, deliberately not exposed as an HTTP endpoint.
// Caller supplies the verified destination. Never link or modify user accounts.
export function initializeStaff(db,sid,bid,rows){
 return transaction(db,()=>{
  if(!db.prepare('SELECT 1 FROM branches b JOIN schools s ON s.id=b.school_id WHERE b.id=? AND s.id=? AND b.active=1 AND s.active=1').get(bid,sid))deny();
  if(!Array.isArray(rows)||!rows.length)invalid('لا توجد سجلات.');
  const expected=rows.map(validate);
  const actual=()=>db.prepare('SELECT '+fields+' FROM staff_records WHERE school_id=? AND branch_id=? ORDER BY number').all(sid,bid).map(r=>Object.values(r));
  const existing=actual(),same=data=>JSON.stringify(data)===JSON.stringify(expected);
  if(existing.length){
   if(same(existing))return {inserted:0,verified:existing.length};
   invalid('الفرع يحتوي على سجلات مختلفة. لم تتغير البيانات.');
  }
  const stmt=db.prepare(insert),now=new Date().toISOString();
  expected.forEach((row,i)=>stmt.run(randomUUID(),sid,bid,i+1,...row,now,now));
  if(!same(actual()))throw Error('Staff verification failed');
  return {inserted:expected.length,verified:expected.length};
 });
}
