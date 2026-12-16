import {actorFor,requireRole,requireSchool,requireBranch} from '../core/access.mjs';
import {checkProfilePermission} from '../core/permission-policy.mjs';
import {workspaceScope,checkWorkspacePeriod} from '../core/workspace-scope.mjs';
import {compareAcademicStudents} from '../core/student-order.mjs';
import {DomainError} from '../core/errors.mjs';
const fail=m=>{throw new DomainError('INVALID_INPUT',m);};
function scope(db,uid,sid){
 const a=actorFor(db,uid);requireRole(a,['school_admin','branch_manager','student_affairs','deputy','administrative','general_accountant','branch_accountant']);requireSchool(a,sid);checkProfilePermission(db,a,'students.print');
 const c=workspaceScope.getStore();if(!c||c.userId!==uid||c.schoolId!==sid||!c.branchId||!c.periodId)fail('حدد الفرع والعام الدراسي عند الدخول');
 const branch=requireBranch(db,a,c.branchId);if(branch.school_id!==sid||!branch.active)fail('الفرع غير متاح');checkWorkspacePeriod(db,c.periodId);
 const year=db.prepare("SELECT name FROM school_periods WHERE id=? AND school_id=? AND kind='academic' AND state='active'").get(c.periodId,sid);if(!year)fail('العام الدراسي غير متاح');
 return {c,branch,year,school:db.prepare('SELECT name FROM schools WHERE id=?').get(sid)};
}
export function studentContactOptions(db,uid,sid){const {c,branch,year,school}=scope(db,uid,sid);const sections=db.prepare('SELECT id,grade_code,grade_name,section_name FROM academic_sections WHERE school_id=? AND branch_id=? AND period_id=? AND active=1').all(sid,c.branchId,c.periodId).sort(compareAcademicStudents);return {school:school.name,branch:branch.name,year:year.name,sections};}
export function studentContactReport(db,uid,sid,input={}){
 const {c}=scope(db,uid,sid),options=studentContactOptions(db,uid,sid),grade=String(input.grade||''),section=String(input.section||''),status=input.status||'active';
 if(!['active','inactive','all'].includes(status))fail('حالة الطلاب غير صحيحة');
 if(grade&&!options.sections.some(s=>s.grade_code===grade))fail('الصف غير متاح في الفرع والعام المحددين');
 if(section&&!options.sections.some(s=>(!grade||s.grade_code===grade)&&s.section_name===section))fail('الشعبة غير متاحة في الصف المحدد');
 let selected=null;
 if(input.sectionIds!==undefined){
  const ids=input.sectionIds;
  if(!Array.isArray(ids)||!ids.length||ids.length>options.sections.length||new Set(ids).size!==ids.length)fail('اختر صفًا وشعبة واحدة على الأقل دون تكرار');
  const allowed=new Set(options.sections.map(s=>s.id));
  if(ids.some(id=>!allowed.has(id)))fail('الشعبة غير متاحة في الفرع والعام المحددين');
  selected=ids;
 }
 const rows=db.prepare(`SELECT s.id,s.number,s.name,s.address,s.phone,s.phone2,COALESCE(g.phone,'') AS guardianPhone,a.grade_code,a.grade_name,a.section_name,e.file_number AS fileNumber
 FROM student_enrollments e JOIN students s ON s.id=e.student_id AND s.school_id=e.school_id
 JOIN academic_sections a ON a.id=e.section_id AND a.school_id=e.school_id AND a.period_id=e.period_id AND a.branch_id=s.branch_id
 LEFT JOIN guardians g ON g.id=s.guardian_id AND g.school_id=s.school_id
 WHERE e.school_id=? AND e.period_id=? AND s.branch_id=? AND a.active=1 AND (?='all' OR s.active=?) AND (?='' OR a.grade_code=?) AND (?='' OR a.section_name=?)
 AND (? IS NULL OR a.id IN (SELECT value FROM json_each(?)))`).all(sid,c.periodId,c.branchId,status,status==='active'?1:0,grade,grade,section,section,selected?.length??null,JSON.stringify(selected)).sort(compareAcademicStudents);
 return {school:options.school,branch:options.branch,year:options.year,grade,section,status,sectionCount:selected?.length,allSections:selected?.length===options.sections.length,rows:rows.map((r,i)=>({...r,sequence:i+1})),total:rows.length};
}
