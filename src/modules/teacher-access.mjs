import {randomUUID,createHash,randomBytes} from 'node:crypto';
import {hashPassword,insertSchoolAccount} from './auth.mjs';
import {actorFor,requireRole,requireSchool,requireBranch} from '../core/access.mjs';
import {workspaceScope,checkWorkspacePeriod} from '../core/workspace-scope.mjs';
import {transaction} from '../core/database.mjs';
import {DomainError,deny} from '../core/errors.mjs';
import {checkProfilePermission} from '../core/permission-policy.mjs';
// A detached account keeps a null link. Never silently restore old manual permissions.
export const effectiveTeacherAssignments=`(
    SELECT t.user_id,t.section_id,t.subject_name FROM teacher_assignments t
    WHERE NOT EXISTS(SELECT 1 FROM teacher_staff_links l WHERE l.user_id=t.user_id)
    UNION ALL
    SELECT u.id,t.section_id,t.subject_name FROM teacher_staff_links l
    JOIN users u ON u.id=l.user_id AND u.active=1 AND u.role='teacher'
    JOIN staff_records r ON r.id=l.staff_id AND r.school_id=u.school_id AND r.branch_id=u.branch_id
     AND r.active=1 AND r.category IN ('معلم','معلمة','بدنية')
    JOIN staff_teaching_assignments t ON t.staff_id=r.id
    JOIN academic_sections a ON a.id=t.section_id AND a.school_id=r.school_id AND a.branch_id=r.branch_id AND a.active=1
    JOIN section_catalog c ON c.school_id=a.school_id AND c.name_ar=a.section_name
     AND c.department IN ('boys','girls') AND (r.department='both' OR r.department=c.department)
    JOIN subject_plans p ON p.school_id=a.school_id AND p.period_id=a.period_id AND p.grade_code=a.grade_code
     AND p.subject_name=t.subject_name AND p.kind IN (1,2)
)`;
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
 if(!db.prepare(`SELECT 1 FROM ${effectiveTeacherAssignments} t JOIN academic_sections a ON a.id=t.section_id WHERE t.user_id=? AND t.section_id=? AND t.subject_name=? AND a.school_id=? AND a.branch_id=? AND a.period_id=? AND a.active=1`).get(uid,sectionId,subject,sid,scope.branchId,scope.periodId))deny();
}
export function teacherAssignmentOptions(db,uid,sid){
 const {actor,scope}=teacherScope(db,uid,sid);requireRole(actor,['school_admin','branch_manager']);
 checkProfilePermission(db,actor,'teachers.assign');
 const teachers=db.prepare(`SELECT u.id,u.name,c.user_number AS loginNumber,l.staff_id AS staffId,
  l.user_id IS NOT NULL AS managed FROM users u
  LEFT JOIN school_credentials c ON c.user_id=u.id AND c.school_id=u.school_id
  LEFT JOIN teacher_staff_links l ON l.user_id=u.id
  WHERE u.school_id=? AND u.branch_id=? AND u.role='teacher' AND u.active=1 ORDER BY u.name,u.id`).all(sid,scope.branchId);
 const options=db.prepare(`SELECT DISTINCT a.id AS sectionId,a.grade_code AS gradeCode,a.section_name AS section,es.subject_name AS subjectName FROM academic_sections a JOIN student_enrollments e ON e.section_id=a.id JOIN enrollment_subjects es ON es.enrollment_id=e.id WHERE a.school_id=? AND a.branch_id=? AND a.period_id=? AND a.active=1 AND es.active=1 ORDER BY CAST(a.grade_code AS INTEGER),a.grade_code,a.section_name,es.subject_name`).all(sid,scope.branchId,scope.periodId);
 const rows=db.prepare(`SELECT t.* FROM ${effectiveTeacherAssignments} t JOIN academic_sections a ON a.id=t.section_id WHERE a.school_id=? AND a.branch_id=? AND a.period_id=? ORDER BY t.user_id,t.section_id,t.subject_name`).all(sid,scope.branchId,scope.periodId);
 const staff=db.prepare(`SELECT r.id,r.name,r.number,r.department,l.user_id AS loginId FROM staff_records r
  LEFT JOIN teacher_staff_links l ON l.staff_id=r.id
  WHERE r.school_id=? AND r.branch_id=? AND r.active=1 AND r.category IN ('معلم','معلمة','بدنية')
  ORDER BY r.name,r.number`).all(sid,scope.branchId);
 // Only an explicit account link gives these duties effect in the grade-entry workspace.
 const teachingOptions=db.prepare(`SELECT DISTINCT a.id sectionId,a.grade_code gradeCode,a.section_name section,
  COALESCE(c.department,'') department,p.subject_name subjectName
  FROM academic_sections a
  LEFT JOIN section_catalog c ON c.school_id=a.school_id AND c.name_ar=a.section_name
  JOIN subject_plans p ON p.school_id=a.school_id AND p.period_id=a.period_id AND p.grade_code=a.grade_code AND p.kind IN(1,2)
  LEFT JOIN subject_catalog sc ON sc.school_id=a.school_id AND sc.name=p.subject_name
  WHERE a.school_id=? AND a.branch_id=? AND a.period_id=? AND a.active=1
  ORDER BY CAST(a.grade_code AS INTEGER),a.grade_code,c.number,a.section_name,sc.number,p.subject_name`).all(sid,scope.branchId,scope.periodId);
 const duties=db.prepare(`SELECT t.staff_id,t.section_id,t.subject_name FROM staff_teaching_assignments t
  JOIN academic_sections a ON a.id=t.section_id JOIN staff_records r ON r.id=t.staff_id
  WHERE a.school_id=? AND a.branch_id=? AND a.period_id=? AND r.school_id=a.school_id AND r.branch_id=a.branch_id
  AND r.active=1 AND r.category IN ('معلم','معلمة','بدنية') ORDER BY t.staff_id,t.section_id,t.subject_name`).all(sid,scope.branchId,scope.periodId);
 return {teachers,options,rows,token:token([sid,scope.branchId,scope.periodId,teachers,rows]),staff,teachingOptions,duties,
  staffToken:token([sid,scope.branchId,scope.periodId,staff,teachingOptions,duties,teachers,rows])};
}
// Caller holds the same write transaction as the duty edits. Never infer identity from names.
function linkTeacher(db,uid,sid,scope,current,teacher,loginId){
 if(loginId===teacher.loginId)return;
 if(loginId!==null){
  const login=current.teachers.find(t=>t.id===loginId);
  if(!login||!login.loginNumber)deny();
  if(login.staffId)fail('الحساب مرتبط بموظف آخر. افصل ارتباطه أولًا.');
 }
 writeTeacherLink(db,uid,sid,scope,teacher,loginId);
}
function writeTeacherLink(db,uid,sid,scope,teacher,loginId){
 const now=new Date().toISOString();
 if(teacher.loginId){
  db.prepare('UPDATE teacher_staff_links SET staff_id=NULL,updated_at=? WHERE staff_id=? AND user_id=?')
   .run(now,teacher.id,teacher.loginId);
 }
 if(loginId){
  db.prepare(`INSERT INTO teacher_staff_links(user_id,staff_id,updated_at) VALUES(?,?,?)
   ON CONFLICT(user_id) DO UPDATE SET staff_id=excluded.staff_id,updated_at=excluded.updated_at`)
   .run(loginId,teacher.id,now);
 }
 db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,scope.branchId,uid,
  'teacher.login.changed',teacher.id,JSON.stringify({before:teacher.loginId,after:loginId}),now);
}
export async function createStaffTeacherAccount(db,uid,sid,input){
 const target=()=>{
  const {actor,scope}=teacherScope(db,uid,sid);
  requireRole(actor,['school_admin']);
  checkProfilePermission(db,actor,'teachers.assign');
  if(input.branchId!==scope.branchId||typeof input.staffId!=='string')deny();
  const teacher=db.prepare(`SELECT r.id,r.name,r.revision,l.user_id loginId FROM staff_records r
   JOIN branches b ON b.id=r.branch_id AND b.school_id=r.school_id AND b.active=1
   LEFT JOIN teacher_staff_links l ON l.staff_id=r.id
   WHERE r.school_id=? AND r.branch_id=? AND r.id=? AND r.active=1 AND r.category IN ('معلم','معلمة','بدنية')`)
   .get(sid,scope.branchId,input.staffId);
  if(!teacher)deny();
  if(teacher.loginId)fail('للمعلم حساب مرتبط بالفعل. حدّث سجل الموظفين.');
  if(teacher.revision!==input.revision)fail('تغيّرت بيانات المعلم. حدّث سجل الموظفين قبل إنشاء الحساب.');
  return {teacher,scope};
 };
 target();
 const temporaryPassword=randomBytes(12).toString('base64url');
 const hash=await hashPassword(temporaryPassword);
 return transaction(db,()=>{
  // Recheck the exact staff record after hashing, while holding the write lock.
  const {teacher,scope}=target();
  const {n}=db.prepare('SELECT coalesce(max(CAST(user_number AS INTEGER)),1000)+1 n FROM school_credentials').get();
  const account=insertSchoolAccount(db,uid,{schoolId:sid,branchId:scope.branchId,role:'teacher',name:teacher.name,userNumber:String(n)},hash);
  writeTeacherLink(db,uid,sid,scope,teacher,account.id);
  return {userNumber:account.userNumber,temporaryPassword,mustChangePassword:account.mustChangePassword};
 });
}
function saveStaffTeaching(db,uid,sid,scope,current,input){
 if(input.token!==current.staffToken)fail('تغيّرت التكليفات أو بيانات المعلمين. أعد فتح القائمة.');
 const {staffId,department,rows}=input;
 const teacher=current.staff.find(t=>t.id===staffId);
 if(!teacher||!['boys','girls'].includes(department)||![department,'both'].includes(teacher.department))deny();
 const key=(section,subject)=>JSON.stringify([section,subject]);
 const available=new Set(current.teachingOptions.filter(o=>o.department===department).map(o=>key(o.sectionId,o.subjectName)));
 if(!Array.isArray(rows)||rows.length>available.size)fail('تحقق من الشعب والمواد المختارة.');
 const keys=new Set();
 for(const row of rows){
  const k=key(row?.sectionId,row?.subjectName);
  if(!available.has(k)||keys.has(k))fail('شعبة أو مادة غير متاحة أو مكررة.');
  keys.add(k);
 }
 if(input.loginId!==undefined)linkTeacher(db,uid,sid,scope,current,teacher,input.loginId);
 // Only replace the selected department in the current branch and academic year.
 const before=current.duties.filter(r=>r.staff_id===staffId&&available.has(key(r.section_id,r.subject_name)));
 const remove=db.prepare('DELETE FROM staff_teaching_assignments WHERE staff_id=? AND section_id=? AND subject_name=?');
 for(const r of before)remove.run(staffId,r.section_id,r.subject_name);
 const add=db.prepare('INSERT INTO staff_teaching_assignments(staff_id,section_id,subject_name) VALUES(?,?,?)');
 for(const r of rows)add.run(staffId,r.sectionId,r.subjectName);
 const after=rows.map(({sectionId,subjectName})=>({sectionId,subjectName}));
 db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,scope.branchId,uid,'staff.teaching.changed',staffId,
  JSON.stringify({periodId:scope.periodId,department,before,after}),new Date().toISOString());
 return teacherAssignmentOptions(db,uid,sid);
}
export function saveTeacherAssignments(db,uid,sid,input){return transaction(db,()=>{
 const {actor,scope}=teacherScope(db,uid,sid),current=teacherAssignmentOptions(db,uid,sid);
 if(input.staffId!==undefined){
  if(input.userId!==undefined)deny();
  return saveStaffTeaching(db,uid,sid,scope,current,input);
 }
 if(input.token!==current.token)fail('تغير توزيع المعلمين؛ حدّث القائمة');
 if(input.loginId!==undefined||!current.teachers.some(t=>t.id===input.userId&&!t.managed))deny();
 if(!Array.isArray(input.rows)||input.rows.length>1000)fail('حدد صفوف المعلم ومواده');
 const seen=new Set();for(const row of input.rows){const key=JSON.stringify([row.sectionId,row.subjectName]);if(seen.has(key)||!current.options.some(o=>o.sectionId===row.sectionId&&o.subjectName===row.subjectName))fail('صف أو مادة غير متاحة أو مكررة');seen.add(key);}
 const before=current.rows.filter(t=>t.user_id===input.userId);
 db.prepare('DELETE FROM teacher_assignments WHERE user_id=? AND section_id IN(SELECT id FROM academic_sections WHERE school_id=? AND branch_id=? AND period_id=?)').run(input.userId,sid,scope.branchId,scope.periodId);
 for(const row of input.rows)db.prepare('INSERT INTO teacher_assignments VALUES(?,?,?)').run(input.userId,row.sectionId,row.subjectName);
 db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,scope.branchId,actor.id,'teacher.assignments.changed',input.userId,JSON.stringify({periodId:scope.periodId,before,after:input.rows}),new Date().toISOString());
 return teacherAssignmentOptions(db,uid,sid);
});}
export function teacherOptions(db,uid,sid){const {actor,scope}=teacherScope(db,uid,sid);requireRole(actor,['teacher']);return {assignments:db.prepare(`SELECT a.id AS sectionId,a.grade_code AS gradeCode,a.section_name AS section,t.subject_name AS subjectName FROM ${effectiveTeacherAssignments} t JOIN academic_sections a ON a.id=t.section_id WHERE t.user_id=? AND a.school_id=? AND a.branch_id=? AND a.period_id=? AND a.active=1 ORDER BY CAST(a.grade_code AS INTEGER),a.grade_code,a.section_name,t.subject_name`).all(uid,sid,scope.branchId,scope.periodId)};}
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
