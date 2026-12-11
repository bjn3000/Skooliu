import {randomUUID,createHash} from 'node:crypto';
import {actorFor,requireRole,requireSchool,requireBranch} from '../core/access.mjs';
import {workspaceScope,checkWorkspacePeriod} from '../core/workspace-scope.mjs';
import {transaction} from '../core/database.mjs';
import {DomainError,deny} from '../core/errors.mjs';
const fail=m=>{throw new DomainError('INVALID_INPUT',m);};
const token=rows=>createHash('sha256').update(JSON.stringify(rows)).digest('hex');
export function teacherScope(db,uid,sid){
 const actor=actorFor(db,uid);requireSchool(actor,sid);const scope=workspaceScope.getStore();
 if(!scope||scope.userId!==uid||scope.schoolId!==sid||!scope.branchId||!scope.periodId)fail('حدد الفرع والعام الدراسي');
 const assignedBranch=db.prepare('SELECT branch_id FROM users WHERE id=?').get(uid)?.branch_id;
 if(assignedBranch&&assignedBranch!==scope.branchId)deny();
 requireBranch(db,actor,scope.branchId);checkWorkspacePeriod(db,scope.periodId);
 if(!db.prepare("SELECT id FROM school_periods WHERE id=? AND school_id=? AND kind='academic' AND state='active'").get(scope.periodId,sid))deny();
 return {actor,scope};
}
export function requireTeacherSubject(db,uid,sid,sectionId,subject){
 const {actor,scope}=teacherScope(db,uid,sid);requireRole(actor,['teacher']);
 if(!db.prepare(`SELECT 1 FROM teacher_assignments t JOIN academic_sections a ON a.id=t.section_id WHERE t.user_id=? AND t.section_id=? AND t.subject_name=? AND a.school_id=? AND a.branch_id=? AND a.period_id=? AND a.active=1`).get(uid,sectionId,subject,sid,scope.branchId,scope.periodId))deny();
}
export function teacherAssignmentOptions(db,uid,sid){
 const {actor,scope}=teacherScope(db,uid,sid);requireRole(actor,['school_admin','branch_manager']);
 const teachers=db.prepare("SELECT id,name FROM users WHERE school_id=? AND branch_id=? AND role='teacher' AND active=1 ORDER BY name").all(sid,scope.branchId);
 const options=db.prepare(`SELECT DISTINCT a.id AS sectionId,a.grade_code AS gradeCode,a.section_name AS section,es.subject_name AS subjectName FROM academic_sections a JOIN student_enrollments e ON e.section_id=a.id JOIN enrollment_subjects es ON es.enrollment_id=e.id WHERE a.school_id=? AND a.branch_id=? AND a.period_id=? AND a.active=1 AND es.active=1 ORDER BY CAST(a.grade_code AS INTEGER),a.grade_code,a.section_name,es.subject_name`).all(sid,scope.branchId,scope.periodId);
 const rows=db.prepare(`SELECT t.* FROM teacher_assignments t JOIN academic_sections a ON a.id=t.section_id WHERE a.school_id=? AND a.branch_id=? AND a.period_id=? ORDER BY t.user_id,t.section_id,t.subject_name`).all(sid,scope.branchId,scope.periodId);
 return {teachers,options,rows,token:token(rows)};
}
export function saveTeacherAssignments(db,uid,sid,input){return transaction(db,()=>{
 const {actor,scope}=teacherScope(db,uid,sid),current=teacherAssignmentOptions(db,uid,sid);
 if(input.token!==current.token)fail('تغير توزيع المعلمين؛ حدّث القائمة');
 if(!current.teachers.some(t=>t.id===input.userId))deny();
 if(!Array.isArray(input.rows)||input.rows.length>1000)fail('حدد صفوف المعلم ومواده');
 const seen=new Set();for(const row of input.rows){const key=JSON.stringify([row.sectionId,row.subjectName]);if(seen.has(key)||!current.options.some(o=>o.sectionId===row.sectionId&&o.subjectName===row.subjectName))fail('صف أو مادة غير متاحة أو مكررة');seen.add(key);}
 const before=current.rows.filter(t=>t.user_id===input.userId);
 db.prepare('DELETE FROM teacher_assignments WHERE user_id=? AND section_id IN(SELECT id FROM academic_sections WHERE school_id=? AND branch_id=? AND period_id=?)').run(input.userId,sid,scope.branchId,scope.periodId);
 for(const row of input.rows)db.prepare('INSERT INTO teacher_assignments VALUES(?,?,?)').run(input.userId,row.sectionId,row.subjectName);
 db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,scope.branchId,actor.id,'teacher.assignments.changed',input.userId,JSON.stringify({periodId:scope.periodId,before,after:input.rows}),new Date().toISOString());
 return teacherAssignmentOptions(db,uid,sid);
});}
export function teacherOptions(db,uid,sid){const {actor,scope}=teacherScope(db,uid,sid);requireRole(actor,['teacher']);return {assignments:db.prepare(`SELECT a.id AS sectionId,a.grade_code AS gradeCode,a.section_name AS section,t.subject_name AS subjectName FROM teacher_assignments t JOIN academic_sections a ON a.id=t.section_id WHERE t.user_id=? AND a.school_id=? AND a.branch_id=? AND a.period_id=? AND a.active=1 ORDER BY CAST(a.grade_code AS INTEGER),a.grade_code,a.section_name,t.subject_name`).all(uid,sid,scope.branchId,scope.periodId)};}
export function teacherGrading(db,uid,sid,input){
 requireTeacherSubject(db,uid,sid,input.sectionId,input.subjectName);
 if(!['monthly','term'].includes(input.kind))fail('اختر نوع الدرجات');
 const key=String(input.key||'');if(!(input.kind==='monthly'?/^[1-6]$/:/^[12]$/).test(key))fail('اختر الفترة');
 const a=db.prepare('SELECT grade_code FROM academic_sections WHERE id=?').get(input.sectionId),early=['1','2','3'].includes(a.grade_code);
 if(!/^(?:[0-9]|10|11[SL]|12[SL])$/.test(a.grade_code||''))fail('رمز الصف غير صالح');
 if(input.kind==='term'&&early)fail('هذا الصف يعتمد المحصلات الشهرية');
 if(input.kind==='monthly'&&!early&&['3','6'].includes(key)){
  const {scope}=teacherScope(db,uid,sid),divisor=db.prepare("SELECT divisor FROM coursework_settings WHERE school_id=? AND branch_id=? AND period_id=? AND grade_code='4-12'").get(sid,scope.branchId,scope.periodId)?.divisor||4;
  if(divisor!==6)fail('هذا الشهر غير معتمد في إعدادات المحصلة الحالية');
 }
 const labels=input.kind==='term'?['الاختبار']:early?['السلوك والمواظبة','الواجبات والنشاط','الشفهي والمشاركة','الكتابي']:['المواظبة','الواجبات','الشفهي','التحريري'];
 const limits=input.kind==='term'?[30]:early?[10,10,10,20]:[5,10,5,20];
 return {labels,limits};
}
export function teacherRoster(db,uid,sid,input){
 const {labels,limits}=teacherGrading(db,uid,sid,input),key=String(input.key);
 const rows=db.prepare(`SELECT e.id AS enrollmentId,s.name,es.kind FROM student_enrollments e JOIN students s ON s.id=e.student_id JOIN enrollment_subjects es ON es.enrollment_id=e.id WHERE e.section_id=? AND es.subject_name=? AND es.active=1 AND s.active=1 ORDER BY s.name`).all(input.sectionId,input.subjectName).filter(r=>input.kind!=='term'||r.kind===1).map(r=>{
  const saved=input.kind==='monthly'?db.prepare('SELECT values_json,revision FROM monthly_marks WHERE enrollment_id=? AND subject_name=? AND month=?').get(r.enrollmentId,input.subjectName,key):db.prepare('SELECT mark,revision FROM term_exam_marks WHERE enrollment_id=? AND subject_name=? AND term=?').get(r.enrollmentId,input.subjectName,Number(key));
  return {enrollmentId:r.enrollmentId,name:r.name,subjectName:input.subjectName,revision:saved?.revision||0,values:input.kind==='monthly'?(saved?JSON.parse(saved.values_json):[null,null,null,null]):[saved?.mark??null]};
 });return {labels,limits,rows};
}
