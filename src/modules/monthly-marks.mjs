import {studyShiftSettings} from './study-shifts.mjs';
import {checkProfilePermission} from '../core/permission-policy.mjs';

// Read-only: official marks determine completeness; drafts remain separately labelled.
export function monthlyMissingReport(db,uid,sid,input){
 const {a,c,p}=scope(db,uid,sid);checkProfilePermission(db,a,'grades.read');
 if(typeof input.month!=='string'||!/^([1-6])$/.test(input.month))fail('اختر الشهر الدراسي من 1 إلى 6');
 if(input.scope&&!['all','selected'].includes(input.scope))fail('نطاق الكشف غير صحيح');
 const all=input.scope==='all';
 const sections=all?monthlyOptions(db,uid,sid).sections:monthlySelectedSections(db,uid,sid,input);
 const drafts=new Map();
 const requests=db.prepare("SELECT number,rows_json,submitted_at FROM grade_change_requests WHERE school_id=? AND branch_id=? AND period_id=? AND kind='monthly' AND period_key=? AND status='draft' ORDER BY updated_at DESC,number DESC").all(sid,c.branchId,c.periodId,input.month);
 for(const request of requests)for(const row of JSON.parse(request.rows_json)){
  if(JSON.stringify(row.before)===JSON.stringify(row.after))continue;
  const key=JSON.stringify([row.enrollmentId,row.subjectName]);if(!drafts.has(key))drafts.set(key,{...row,number:request.number,submitted:!!request.submitted_at});
 }
 const summaries=[],rows=[],skipped=[];let checked=0;
 for(const section of sections){
  const scheme=monthlyScheme(section.grade_code);
  if(scheme.maximum===40&&['3','6'].includes(input.month)&&courseworkContext(db,uid,sid,section.id).divisor!==6){skipped.push(section.grade_name+' '+section.section_name);continue;}
  selected(db,uid,sid,{month:input.month,sectionId:section.id});
  const marks=db.prepare(`SELECT e.id AS enrollmentId,s.number,s.name,es.subject_name AS subjectName,es.subject_number AS subjectNumber,m.values_json,m.maximum,COALESCE(m.revision,0) AS revision FROM student_enrollments e JOIN students s ON s.id=e.student_id JOIN enrollment_subjects es ON es.enrollment_id=e.id LEFT JOIN monthly_marks m ON m.enrollment_id=e.id AND m.subject_name=es.subject_name AND m.month=? WHERE e.school_id=? AND e.period_id=? AND e.section_id=? AND s.school_id=? AND s.branch_id=? AND s.active=1 AND es.active=1 ORDER BY es.subject_number,es.subject_name`).all(input.month,sid,c.periodId,section.id,sid,c.branchId);
  const bySubject=new Map();
  for(const mark of marks){
   checked++;const values=mark.values_json?JSON.parse(mark.values_json):[null,null,null,null];
   const missing=scheme.labels.filter((_,i)=>mark.maximum!==scheme.maximum||!Number.isInteger(values[i])||values[i]<0||values[i]>scheme.limits[i]);
   let summary=bySubject.get(mark.subjectName);
   if(!summary){summary={sectionId:section.id,grade:section.grade_name,section:section.section_name,subject:mark.subjectName,subjectNumber:mark.subjectNumber,total:0,complete:0,missing:0,drafts:0,started:0};bySubject.set(mark.subjectName,summary);}
   const draft=drafts.get(JSON.stringify([mark.enrollmentId,mark.subjectName]));
   const applicable=draft&&draft.sectionId===section.id;
   // A zero is an entry. A saved draft means entry has started, but only
   // official marks can make a student's subject complete.
   if(values.some(Number.isInteger)||(applicable&&Array.isArray(draft.after)&&draft.after.some(Number.isInteger)))summary.started++;
   summary.total++;if(!missing.length){summary.complete++;continue;}summary.missing++;
   const conflict=applicable&&(draft.baseRevision!==mark.revision||JSON.stringify(draft.before)!==JSON.stringify(values));
   if(applicable)summary.drafts++;
   rows.push({enrollmentId:mark.enrollmentId,number:mark.number,name:mark.name,grade:section.grade_name,section:section.section_name,sectionId:section.id,subject:mark.subjectName,subjectNumber:mark.subjectNumber,missing,status:applicable?(conflict?'مسودة تحتاج مراجعة التعارض':draft.submitted?'طلب بانتظار الاعتماد':'مسودة غير معتمدة'):values.some(v=>v!==null)?'رصد غير مكتمل':'لم تُرصد',requestNumber:applicable?draft.number:null});
  }
  for(const summary of bySubject.values())summary.status=summary.complete===summary.total?'complete':summary.started?'partial':'unstarted';
  summaries.push(...bySubject.values());
 }
 const sectionOrder=new Map(sections.map((s,i)=>[s.id,i]));
 rows.sort((x,y)=>sectionOrder.get(x.sectionId)-sectionOrder.get(y.sectionId)||(x.subjectNumber??999)-(y.subjectNumber??999)||x.subject.localeCompare(y.subject,'ar')||compareStudentNames(x,y));
 let canPrint=true;try{checkProfilePermission(db,a,'certificates.print');}catch{canPrint=false;}
 return {school:db.prepare('SELECT name FROM schools WHERE id=?').get(sid).name,branch:db.prepare('SELECT name FROM branches WHERE id=?').get(c.branchId).name,year:p.name,month:input.month,scope:all?'all':'selected',sectionCount:sections.length,generatedAt:new Date().toISOString(),checked,complete:checked-rows.length,missing:rows.length,studentCount:new Set(rows.map(r=>r.enrollmentId)).size,summaries,rows,skipped,canPrint};
}
export function examRoomReport(db,uid,sid,input){
 const {a,c,p}=scope(db,uid,sid);requireRole(a,['school_admin','branch_manager']);const term=Number(input.term);if(![1,2].includes(term))fail('اختر الفصل الدراسي');
 if(input.shift&&!['morning','evening'].includes(input.shift))fail('الفترة غير صحيحة');if(input.department&&!validDepartment(input.department))fail('القسم غير صحيح');
 const data=examRooms(db,uid,sid),portal=academicPortal(db,uid,sid),students=new Map(portal.students.filter(s=>s.enrollment_id).map(s=>[s.enrollment_id,s]));
 if(input.roomId&&!data.rows.some(r=>r.id===input.roomId))fail('القاعة خارج الفرع والعام المحددين');
 const assignments=db.prepare(`SELECT x.enrollment_id,x.room_id,x.seat_number,n.secret_number FROM exam_seats x LEFT JOIN exam_secret_numbers n ON n.enrollment_id=x.enrollment_id AND n.term=? WHERE x.school_id=? AND x.branch_id=? AND x.period_id=? ORDER BY x.seat_number`).all(term,sid,c.branchId,c.periodId);
 const rooms=data.rows.filter(r=>(!input.roomId||r.id===input.roomId)&&(!input.shift||r.shift===input.shift)&&(!input.department||r.department===input.department)).map(room=>{
  const subjects=new Map(),rows=assignments.filter(x=>x.room_id===room.id&&students.has(x.enrollment_id)).map(x=>{const s=students.get(x.enrollment_id);if(s.studyShift!==room.shift||(s.department&&s.department!==room.department))fail('راجع توزيع القاعة '+room.number+'؛ يوجد طالب بقسم أو فترة مختلفة');const own=portal.subjects.filter(es=>es.enrollment_id===x.enrollment_id);for(const es of own)subjects.set(es.subject_name,es.subject_number);return {enrollmentId:x.enrollment_id,name:s.name,gradeCode:s.grade_code,section:s.section_name,seatNumber:x.seat_number,secretNumber:x.secret_number??null,subjects:own.map(es=>es.subject_name)};});
  return {...room,studentCount:rows.length,subjects:[...subjects].sort((a,b)=>a[1]-b[1]||a[0].localeCompare(b[0],'ar')).map(x=>x[0]),rows};
 }).filter(r=>r.rows.length);
 const school=db.prepare('SELECT name FROM schools WHERE id=?').get(sid);return {school:school.name,year:p.name,term,rooms,total:rooms.reduce((n,r)=>n+r.rows.length,0)};
}
import {arabicOrdinal} from '../core/arabic-number.mjs';
import {academicHijriYear} from './academic-calendar.mjs';
import {buildYearEndCertificates} from './year-end-certificates.mjs';
export function certificateTeachers(db,uid,sid){
 const {c}=scope(db,uid,sid);
 const rows=db.prepare(`SELECT s.id AS sectionId,s.grade_code AS gradeCode,s.grade_name AS grade,s.section_name AS section,COALESCE(t.teacher_name,'') AS teacherName,COALESCE(t.revision,0) AS revision FROM academic_sections s LEFT JOIN certificate_teachers t ON t.section_id=s.id WHERE s.school_id=? AND s.branch_id=? AND s.period_id=? AND s.active=1 ORDER BY CAST(s.grade_code AS INTEGER),s.grade_code,s.section_name`).all(sid,c.branchId,c.periodId);
 return {rows};
}
export function saveCertificateTeachers(db,uid,sid,input){return transaction(db,()=>{
 const {a,c}=scope(db,uid,sid);const current=certificateTeachers(db,uid,sid);
 if(!Array.isArray(input.rows)||!input.rows.length||input.rows.length>500)fail('حدد الصفوف وأسماء المربين');
 const seen=new Set();
 for(const row of input.rows){
  const old=current.rows.find(r=>r.sectionId===row.sectionId);
  if(!old||seen.has(row.sectionId))fail('الصف غير متاح في الفرع والسنة أو مكرر');seen.add(row.sectionId);
  if(old.revision!==row.revision)fail('تغير اسم مربي الصف من نافذة أخرى؛ أعد تحميل الأسماء');
  if(typeof row.teacherName!=='string'||row.teacherName.length>200)fail('اسم مربي الصف غير صحيح');
  const value=row.teacherName.trim();
  db.prepare('INSERT INTO certificate_teachers(section_id,teacher_name,revision) VALUES(?,?,1) ON CONFLICT(section_id) DO UPDATE SET teacher_name=excluded.teacher_name,revision=certificate_teachers.revision+1').run(row.sectionId,value);
  db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,c.branchId,a.id,'certificate.teacher.saved',row.sectionId,JSON.stringify({before:old.teacherName,after:value,periodId:c.periodId}),new Date().toISOString());
 }
 return certificateTeachers(db,uid,sid);
});}
import {gradeDefinitions} from '../core/grade-names.mjs';
import {validDepartment} from '../core/departments.mjs';
import {compareStudentNames,compareAcademicStudents} from '../core/student-order.mjs';
import {actorFor,requireRole,requireSchool} from '../core/access.mjs';
import {workspaceScope,checkWorkspacePeriod} from '../core/workspace-scope.mjs';
import {DomainError} from '../core/errors.mjs';
import {transaction} from '../core/database.mjs';
import {randomUUID,createHash,createHmac,randomBytes} from 'node:crypto';
const fail=m=>{throw new DomainError('INVALID_INPUT',m);};
function baseStudentMonthlyRoster(db,uid,sid,input){const {c}=scope(db,uid,sid);const student=db.prepare(`SELECT e.id,e.section_id,s.number,s.name FROM student_enrollments e JOIN students s ON s.id=e.student_id WHERE e.id=? AND e.school_id=? AND e.period_id=? AND s.branch_id=? AND s.active=1`).get(input.enrollmentId||'',sid,c.periodId,c.branchId);if(!student)fail('التسجيل السنوي للطالب غير متاح');const {scheme}=selected(db,uid,sid,{...input,sectionId:student.section_id});const rows=db.prepare(`SELECT es.subject_name,es.subject_number,es.kind,m.values_json,m.revision FROM enrollment_subjects es LEFT JOIN monthly_marks m ON m.enrollment_id=es.enrollment_id AND m.subject_name=es.subject_name AND m.month=? WHERE es.enrollment_id=? AND es.active=1 ORDER BY es.subject_number,es.subject_name`).all(input.month,student.id).map(r=>({enrollmentId:student.id,subjectName:r.subject_name,number:r.subject_number,name:r.subject_name,kind:r.kind,revision:r.revision||0,values:r.values_json?JSON.parse(r.values_json):[null,null,null,null]}));return {student,scheme,rows};}
export function saveStudentMonthlyMarks(db,uid,sid,input){return transaction(db,()=>{const current=studentMonthlyRoster(db,uid,sid,input);if(!Array.isArray(input.rows)||!input.rows.length||input.rows.length>100)fail('أدخل درجات المواد');const seen=new Set();for(const row of input.rows){if(!current.rows.some(r=>r.subjectName===row.subjectName)||seen.has(row.subjectName))fail('مادة غير متاحة أو مكررة');seen.add(row.subjectName);saveMonthlyMarks(db,uid,sid,{month:input.month,sectionId:current.student.section_id,subjectName:row.subjectName,rows:[{enrollmentId:current.student.id,revision:row.revision,values:row.values}]});}return studentMonthlyRoster(db,uid,sid,input);});}
export function academicPortal(db,uid,sid,{includeInactive=false}={}){const {c}=scope(db,uid,sid);const students=db.prepare(`SELECT s.id,s.number,s.name,s.active,s.phone,s.address,g.name AS guardian_name,e.id AS enrollment_id,e.file_number,e.form_number,e.section_id,a.grade_name,a.grade_code,a.section_name,a.study_shift AS studyShift,COALESCE(sc.department,'') AS department FROM students s LEFT JOIN guardians g ON g.id=s.guardian_id LEFT JOIN student_enrollments e ON e.student_id=s.id AND e.period_id=? LEFT JOIN academic_sections a ON a.id=e.section_id AND a.branch_id=s.branch_id AND a.period_id=e.period_id LEFT JOIN section_catalog sc ON sc.school_id=a.school_id AND sc.name_ar=a.section_name WHERE s.school_id=? AND s.branch_id=? AND (?=1 OR s.active=1) ORDER BY s.number`).all(c.periodId,sid,c.branchId,includeInactive===true?1:0);const subjects=db.prepare(`SELECT es.* FROM enrollment_subjects es JOIN student_enrollments e ON e.id=es.enrollment_id JOIN students s ON s.id=e.student_id WHERE e.school_id=? AND e.period_id=? AND s.branch_id=? AND s.active=1 AND es.active=1 ORDER BY es.subject_number,es.subject_name`).all(sid,c.periodId,c.branchId);students.sort(compareAcademicStudents);return {students,subjects};}
export function monthlyScheme(code){if(!/^(?:[0-9]|10|11[SL]|12[SL])$/.test(code||''))fail('حدد رمز الصف في التسجيل السنوي أولًا');const early=['1','2','3'].includes(code);return {maximum:early?50:40,labels:early?['السلوك والمواظبة','الواجبات والنشاط','الشفهي والمشاركة','الكتابي']:['المواظبة','الواجبات','الشفهي','التحريري'],limits:early?[10,10,10,20]:[5,10,5,20]};}
function scope(db,uid,sid){const a=actorFor(db,uid);requireRole(a,['school_admin','branch_manager','student_affairs']);requireSchool(a,sid);const c=workspaceScope.getStore();if(!c||c.userId!==uid||c.schoolId!==sid||!c.branchId||!c.periodId)fail('حدد الفرع والعام الدراسي عند الدخول');checkWorkspacePeriod(db,c.periodId);const p=db.prepare("SELECT * FROM school_periods WHERE id=? AND school_id=? AND kind='academic' AND state='active'").get(c.periodId,sid);if(!p)fail('العام الدراسي غير مفعل');return {a,c,p};}
export function monthlyOptions(db,uid,sid){const {c,p}=scope(db,uid,sid);const sections=db.prepare('SELECT * FROM academic_sections WHERE school_id=? AND branch_id=? AND period_id=? AND active=1 ORDER BY grade_code,section_name').all(sid,c.branchId,c.periodId);sections.sort(compareAcademicStudents);const months=['1','2','3','4','5','6'];return {sections,months,sectionNames:[...new Set([...db.prepare('SELECT name_ar FROM section_catalog WHERE school_id=? ORDER BY number').all(sid).map(r=>r.name_ar),...sections.map(s=>s.section_name)])]};}
function selected(db,uid,sid,input){const ctx=scope(db,uid,sid);const {c,p}=ctx;if(typeof input.month!=='string'||!/^([1-6])$/.test(input.month))fail('اختر الشهر الدراسي من 1 إلى 6');const section=db.prepare('SELECT * FROM academic_sections WHERE id=? AND school_id=? AND branch_id=? AND period_id=? AND active=1').get(input.sectionId||'',sid,c.branchId,c.periodId);if(!section)fail('الصف والشعبة غير متاحين في نطاق الدخول');const scheme=monthlyScheme(section.grade_code);if(scheme.maximum===40&&['3','6'].includes(input.month)&&courseworkContext(db,uid,sid,section.id).divisor!==6)fail('هذا الشهر غير معتمد حاليًا للصفوف الكبرى. لاعتماد ثلاثة أشهر في الفصل، انتقل إلى إعدادات النظام ← المدخلات الأساسية ← المواد الدراسية، واضبط «قسمة مواد الصفوف الكبرى» على 6. عند القسمة على 4 تُحسب المحصلة من شهرين فقط، لذلك لا يمكن إدخال الشهر الثالث أو السادس قبل تعديل الإعداد.');return {...ctx,section,scheme};}
function baseMonthlyRoster(db,uid,sid,input){const {section,scheme}=selected(db,uid,sid,input);const subjects=db.prepare('SELECT DISTINCT es.subject_name,es.subject_number FROM enrollment_subjects es JOIN student_enrollments e ON e.id=es.enrollment_id JOIN students s ON s.id=e.student_id WHERE e.section_id=? AND s.active=1 AND es.active=1 ORDER BY es.subject_number,es.subject_name').all(section.id);if(!input.subjectName)return {subjects,scheme,rows:[]};if(!subjects.some(x=>x.subject_name===input.subjectName))fail('المادة غير مسجلة لطلاب هذه الشعبة');const rows=db.prepare(`SELECT e.id AS enrollmentId,s.number,s.name,es.kind,m.values_json,m.revision FROM student_enrollments e JOIN students s ON s.id=e.student_id JOIN enrollment_subjects es ON es.enrollment_id=e.id LEFT JOIN monthly_marks m ON m.enrollment_id=e.id AND m.subject_name=es.subject_name AND m.month=? WHERE e.section_id=? AND s.active=1 AND es.active=1 AND es.subject_name=? ORDER BY s.number`).all(input.month,section.id,input.subjectName).map(r=>({enrollmentId:r.enrollmentId,number:r.number,name:r.name,kind:r.kind,values:r.values_json?JSON.parse(r.values_json):[null,null,null,null],revision:r.revision||0}));rows.sort(compareStudentNames);return {subjects,scheme,rows};}
export function saveMonthlyMarks(db,uid,sid,input){return transaction(db,()=>{const {a,c,scheme}=selected(db,uid,sid,input);const roster=monthlyRoster(db,uid,sid,input);if(!input.subjectName||!Array.isArray(input.rows)||!input.rows.length||input.rows.length>2000)fail('اختر المادة وأدخل درجات الطلاب');const seen=new Set();for(const row of input.rows){const current=roster.rows.find(x=>x.enrollmentId===row.enrollmentId);if(!current||seen.has(row.enrollmentId))fail('طالب غير متاح أو مكرر');seen.add(row.enrollmentId);if(!Number.isInteger(row.revision)||row.revision!==current.revision)fail('تغيرت درجات أحد الطلاب من نافذة أخرى؛ أعد تحميل القائمة قبل الحفظ');if(!Array.isArray(row.values)||row.values.length!==4)fail('أدخل بنود الدرجة الأربعة');const values=row.values.map((v,i)=>{if(v===null||v==='')return null;if(typeof v!=='number'||!Number.isInteger(v)||v<0||v>scheme.limits[i])fail('أدخل درجة صحيحة دون كسور من صفر إلى الحد المسموح');return v;});db.prepare(`INSERT INTO monthly_marks(enrollment_id,subject_name,month,values_json,maximum,revision,updated_by,updated_at) VALUES(?,?,?,?,?,1,?,?) ON CONFLICT(enrollment_id,subject_name,month) DO UPDATE SET values_json=excluded.values_json,maximum=excluded.maximum,revision=monthly_marks.revision+1,updated_by=excluded.updated_by,updated_at=excluded.updated_at`).run(row.enrollmentId,input.subjectName,input.month,JSON.stringify(values),scheme.maximum,a.id,new Date().toISOString());
 captureMonthlyPrintValues(db,uid,sid,input,current,values);
 db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,c.branchId,a.id,'monthly_marks.saved',row.enrollmentId,JSON.stringify({subject:input.subjectName,month:input.month,before:current.values,after:values}),new Date().toISOString());}return monthlyRoster(db,uid,sid,input);});}

function courseworkContext(db,uid,sid,sectionId,gradeCode=null){const {a,c}=scope(db,uid,sid);const section=gradeCode?{grade_code:gradeCode}:db.prepare('SELECT * FROM academic_sections WHERE id=? AND school_id=? AND branch_id=? AND period_id=? AND active=1').get(sectionId,sid,c.branchId,c.periodId);if(!section)fail('الصف غير متاح');const scheme=monthlyScheme(section.grade_code);const divisor=db.prepare('SELECT divisor FROM coursework_settings WHERE school_id=? AND branch_id=? AND period_id=? AND grade_code=?').get(sid,c.branchId,c.periodId,scheme.maximum===50?'1-3':'4-12')?.divisor||(scheme.maximum===50?3:4);return {a,c,section,scheme,divisor};}
function withCoursework(db,uid,sid,input,data,sectionId){const ctx=courseworkContext(db,uid,sid,sectionId);const months=Number(input.month)<=3?['1','2','3']:['4','5','6'];data.coursework={divisor:ctx.divisor,maximum:ctx.scheme.maximum===50?50:20,gradeCode:ctx.section.grade_code,sectionId,term:Number(input.month)<=3?1:2,canEdit:['school_admin','branch_manager'].includes(ctx.a.role)};for(const row of data.rows){const subject=row.subjectName||input.subjectName;const marks=db.prepare('SELECT month,values_json FROM monthly_marks WHERE enrollment_id=? AND subject_name=? AND month IN(?,?,?)').all(row.enrollmentId,subject,...months);let otherTotal=0,otherCount=0;for(const mark of marks){if(mark.month===input.month||(ctx.scheme.maximum===40&&ctx.divisor!==6&&['3','6'].includes(mark.month)))continue;const values=JSON.parse(mark.values_json);if(values.every(v=>Number.isInteger(v))){otherTotal+=values.reduce((a,b)=>a+b,0);otherCount++;}}row.coursework={otherTotal,otherCount};}return data;}
export function monthlyRoster(db,uid,sid,input){const data=withCoursework(db,uid,sid,input,baseMonthlyRoster(db,uid,sid,input),input.sectionId);const ranks=monthlyRanking(db,uid,sid,input);for(const row of data.rows)row.ranking=ranks.rows.find(r=>r.enrollmentId===row.enrollmentId);return data;}
function monthlySelectedSections(db,uid,sid,input){
 const options=monthlyOptions(db,uid,sid);
 if(input.sectionIds!==undefined){
  let ids=input.sectionIds;if(typeof ids==='string'){try{ids=JSON.parse(ids);}catch{fail('اختيار الصفوف والشعب غير صحيح');}}
  if(!Array.isArray(ids)||!ids.length||ids.length>100||ids.some(id=>typeof id!=='string')||new Set(ids).size!==ids.length)fail('اختر من شعبة واحدة إلى 100 شعبة دون تكرار');
  const chosen=options.sections.filter(section=>ids.includes(section.id));
  if(chosen.length!==ids.length)fail('أحد الصفوف أو الشعب خارج الفرع والعام المحددين');
  return chosen;
 }
 const from=options.sections.findIndex(s=>s.id===input.sectionId),to=options.sections.findIndex(s=>s.id===(input.sectionToId||input.sectionId));
 if(from<0||to<0)fail('الصف أو الشعبة خارج الفرع والعام المحددين');
 if(to<from)fail('اختر نهاية النطاق بعد بدايته أو مساوية لها');
 const sections=options.sections.slice(from,to+1);if(sections.length>100)fail('اختر نطاقًا لا يتجاوز 100 شعبة');return sections;
}
export function monthlyRangeRoster(db,uid,sid,input){
 const selectedSections=monthlySelectedSections(db,uid,sid,input);
 const subjects=new Map(),groups=[];
 for(const section of selectedSections){
  const available=monthlyRoster(db,uid,sid,{sectionId:section.id,month:input.month});
  for(const subject of available.subjects)if(!subjects.has(subject.subject_name))subjects.set(subject.subject_name,subject);
  if(input.subjectName&&!available.subjects.some(s=>s.subject_name===input.subjectName))continue;
  const data=input.subjectName?monthlyRoster(db,uid,sid,{sectionId:section.id,month:input.month,subjectName:input.subjectName}):available;
  groups.push({...data,section:{id:section.id,gradeCode:section.grade_code,name:section.section_name},rows:data.rows.map(row=>({...row,sectionId:section.id,gradeCode:section.grade_code,sectionName:section.section_name,subjectName:input.subjectName}))});
 }
 if(input.subjectName&&!subjects.has(input.subjectName))fail('المادة غير مرتبطة بطلاب النطاق المحدد');
 const rows=groups.flatMap(group=>group.rows);if(rows.length>2000)fail('النطاق يحتوي أكثر من 2000 طالب؛ اختر نطاقًا أصغر');
 return {subjects:[...subjects.values()].sort((a,b)=>(a.subject_number??999)-(b.subject_number??999)||a.subject_name.localeCompare(b.subject_name,'ar')),groups,rows,scheme:groups[0]?.scheme,coursework:groups[0]?.coursework,sectionCount:selectedSections.length};
}
export function studentMonthlyRoster(db,uid,sid,input){const data=baseStudentMonthlyRoster(db,uid,sid,input);data.ranking=monthlyRanking(db,uid,sid,{sectionId:data.student.section_id,month:input.month}).rows.find(r=>r.enrollmentId===data.student.id);return withCoursework(db,uid,sid,input,data,data.student.section_id);}
export function saveCourseworkSettings(db,uid,sid,input){return transaction(db,()=>{const group=input.group||'upper';if(!['lower','upper'].includes(group))fail('مجموعة الصفوف غير صحيحة');const groupKey=group==='lower'?'1-3':'4-12';const {a,c,section,divisor}=courseworkContext(db,uid,sid,null,group==='lower'?'1':'4');requireRole(a,['school_admin','branch_manager']);if(!Number.isInteger(input.divisor)||input.divisor<1||input.divisor>6)fail('اختر عددًا صحيحًا من 1 إلى 6 للقسمة');if(input.previousDivisor!==divisor)fail('تغير إعداد القسمة؛ أعد عرض الدرجات قبل تعديله');db.prepare('INSERT INTO coursework_settings VALUES(?,?,?,?,?) ON CONFLICT(school_id,branch_id,period_id,grade_code) DO UPDATE SET divisor=excluded.divisor').run(sid,c.branchId,c.periodId,groupKey,input.divisor);db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,c.branchId,a.id,'coursework.settings.saved',groupKey,JSON.stringify({periodId:c.periodId,before:divisor,after:input.divisor,bothTerms:true}),new Date().toISOString());return {divisor:input.divisor};});}

export function courseworkSettings(db,uid,sid){const {divisor}=courseworkContext(db,uid,sid,null,'4');return {divisor,lowerDivisor:courseworkContext(db,uid,sid,null,'1').divisor};}

export function monthlyReviewRoster(db,uid,sid,input){return baseMonthlyRoster(db,uid,sid,input);}


// Allocate only on a validated print request. BEGIN IMMEDIATE serializes competing issuers.
export function studentTransferCertificate(db,uid,sid,input){
 const build=()=>buildStudentTransfer(db,uid,sid,input);
 return input?.issue===true?transaction(db,build):build();
}

function transferReference(db,uid,sid,c,gradeCode,enrollmentId,issue){
 const documentCode=10;
 const grade=Number.parseInt(gradeCode,10);
 const keys=[sid,c.branchId,c.periodId,documentCode,grade];
 const where='school_id=? AND branch_id=? AND period_id=? AND document_code=? AND grade_number=?';
 const existing=db.prepare('SELECT serial,issued_at FROM issued_document_references WHERE '+where+' AND enrollment_id=?').get(...keys,enrollmentId);
 const serial=existing?.serial??db.prepare('SELECT COALESCE(MAX(serial),0)+1 AS next FROM issued_document_references WHERE '+where).get(...keys).next;
 const issuedAt=existing?.issued_at??new Date().toISOString();
 if(issue&&!existing){
  db.prepare(`INSERT INTO issued_document_references
   (school_id,branch_id,period_id,document_code,grade_number,serial,enrollment_id,issued_at,issued_by)
   VALUES(?,?,?,?,?,?,?,?,?)`).run(...keys,serial,enrollmentId,issuedAt,uid);
 }
 return {
  reference:[documentCode,grade,String(serial).padStart(4,'0')].join('.'),
  date:new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Aden'}).format(new Date(issuedAt))
 };
}

function buildStudentTransfer(db,uid,sid,input){
 const {enrollmentId,periods,details}=input||{};
 if(typeof enrollmentId!=='string'||!enrollmentId)fail('اختر الطالب أولًا.');
 const {a,c,p}=scope(db,uid,sid);
 checkProfilePermission(db,a,'certificates.print');
 const {student,scheme,rows}=baseStudentMonthlyRoster(db,uid,sid,{enrollmentId,month:'1'});
 const {section,divisor}=courseworkContext(db,uid,sid,student.section_id);
 if(section.grade_code==='0')fail('شهادة النقل متاحة من الأول إلى الثالث الثانوي.');
 const early=scheme.maximum===50;
 const monthsPerTerm=early||divisor===6?3:2;
 const school=db.prepare('SELECT name,profile_json FROM schools WHERE id=?').get(sid);
 const profile=JSON.parse(school.profile_json||'{}');
 const teacher=db.prepare('SELECT teacher_name FROM certificate_teachers WHERE section_id=?').get(section.id);
 const available=early?['1','2','3','4','5']:
  monthsPerTerm===3?['1','2','3','mid','4','5','6']:['1','2','mid','4','5'];
 const defaults={teacher:teacher?.teacher_name||'',principal:profile.principalName||'',
  office:profile.educationOffice||'',governorate:profile.governorate||''};
 if(!early&&periods===undefined)return {available,defaults,early};
 const marks=db.prepare('SELECT subject_name,month,values_json,maximum FROM monthly_marks WHERE enrollment_id=?').all(enrollmentId);
 const bySubject=new Map();
 for(const mark of marks){
  const m=Number(mark.month)-1;
  if(m<0||m>5||m%3>=monthsPerTerm||mark.maximum!==scheme.maximum)continue;
  const values=JSON.parse(mark.values_json);
  if(!Array.isArray(values)||values.length!==4||!values.every((v,i)=>Number.isInteger(v)&&v>=0&&v<=scheme.limits[i]))continue;
  if(!bySubject.has(mark.subject_name))bySubject.set(mark.subject_name,Array(6).fill(null));
  // Keep half marks when converting a 40-point month to the 20-point printed scale.
  bySubject.get(mark.subject_name)[m]=values.reduce((s,v)=>s+v,0)/(early?1:2);
 }
 // A complete sixth assessment (including a real zero) belongs to the final report.
 // Check both form load and issuance, regardless of the requested periods.
 if(early&&rows.some(r=>r.kind===1&&bySubject.get(r.name)?.[5]!=null)){
  fail('رُصد الاختبار السادس لهذا الطالب. استكمل الدرجات ثم اختر «رصد نهاية العام» من طباعة الشهادات لإصدار الشهادة النهائية.');
 }
 if(periods===undefined)return {available,defaults,early};
 if(!Array.isArray(periods)||!periods.length||new Set(periods).size!==periods.length||periods.some(key=>!available.includes(key)))fail('حدد الأشهر أو الاختبار الفصلي المتاح للطالب.');
 const selected=available.filter(key=>periods.includes(key));
 const names=['','الأول','الثاني','الثالث','الرابع','الخامس','السادس'];
 const labels=selected.map(key=>key==='mid'?'اختبار الفصل الأول':'الشهر '+names[Number(key)]);
 const exams=new Map(db.prepare('SELECT subject_name,mark FROM term_exam_marks WHERE enrollment_id=? AND term=1').all(enrollmentId).map(r=>[r.subject_name,r.mark]));
 const missing=[];
 const subjects=rows.filter(r=>r.kind===1).map(({name})=>{
  const values=selected.map((key,i)=>{
   const score=key==='mid'?exams.get(name):bySubject.get(name)?.[Number(key)-1];
   if(!Number.isFinite(score)||score<0||score>(key==='mid'?30:early?50:20))missing.push(name+' — '+labels[i]);
   return score;
  });
  return {name,values};
 });
 if(!subjects.length)fail('لا توجد مواد أساسية مسجلة لهذا الطالب.');
 if(subjects.some(r=>!r.name?.trim()))fail('أكمل أسماء المواد الدراسية.');
 if(missing.length)fail('استكمل الدرجات قبل طباعة شهادة النقل. '+missing.join('، '));
 if(![student.name,school.name,section.grade_name,section.section_name,p.name].every(v=>v?.trim())||
    !['morning','evening'].includes(section.study_shift))fail('أكمل بيانات الطالب والصف والشعبة والفترة والمدرسة أولًا.');
 const fields={teacher:'اسم المرشد',principal:'اسم المدير',office:'مكتب التربية والتعليم',governorate:'المحافظة',remarks:'ملاحظات المرشد'};
 const info={};
 for(const [key,label] of Object.entries(fields)){
  const value=defaults[key]?.trim()||details?.[key];
  if(typeof value!=='string'||!value.trim()||value.length>200)fail('أكمل '+label+' قبل الطباعة.');
  info[key]=value.trim();
 }
 const {days,present,excused}=details||{};
 if(![days,present,excused].every(v=>Number.isInteger(v)&&v>=0&&v<=366)||days<1||present>days||excused>days-present)
  fail('تحقق من أيام الدراسة والحضور والغياب بعذر قبل الطباعة.');
 // Keep the full paper form even when a period is disabled or not requested.
 // Only selected, validated scores can populate its slots.
 const columns=[];
 function addTerm(term){
  const indexes=[];
  const max=early?50:20;
  const lastMonth=early&&term===2?5:term*3;
  for(let month=term===1?1:4;month<=lastMonth;month++){
   const index=selected.indexOf(String(month));
   if(index>=0)indexes.push(index);
   columns.push({label:'الشهر '+names[month],type:'month',max,index,included:index>=0});
  }
  const included=early?term===1&&indexes.length===3:indexes.length>0;
  columns.push({label:term===1?'المحصلة الأولى':'المحصلة الثانية',type:'avg',max,indexes,included});
 }
 addTerm(1);
 if(!early)columns.push({label:'امتحان الفصل الأول',type:'exam',max:30,index:selected.indexOf('mid'),included:selected.includes('mid')});
 addTerm(2);
 const maximum=early?100:columns.reduce((sum,col)=>sum+(col.included&&col.type!=='month'?col.max:0),0);
 const output=subjects.map(({name,values})=>{
  let total=0;
  const scores=columns.map(col=>{
   if(!col.included)return null;
   const score=col.type==='avg'?Math.round(col.indexes.reduce((s,i)=>s+values[i],0)/col.indexes.length):values[col.index];
   if(!early&&col.type!=='month')total+=score;
   return score;
  });
  return {name,scores:[...scores,early?null:total]};
 });
 return {...info,days,present,absent:days-present,excused,columns,maximum,early,rows:output,period:p.name,
  school:school.name,student:student.name,gradeCode:section.grade_code,shift:section.study_shift,
  country:profile.country||'الجمهورية اليمنية',district:profile.district||'',
  ...transferReference(db,uid,sid,c,section.grade_code,enrollmentId,input.issue===true)};
}

// Summaries need the posted marks, without calculating a class ranking for every pupil.
function summaryMonth(db,uid,sid,input){
 const data=baseStudentMonthlyRoster(db,uid,sid,input);
 return withCoursework(db,uid,sid,input,data,data.student.section_id);
}
export function studentGradeSummary(db,uid,sid,enrollmentId){const first=summaryMonth(db,uid,sid,{enrollmentId,month:'1'}),second=summaryMonth(db,uid,sid,{enrollmentId,month:'4'});const {c,p}=scope(db,uid,sid);const early=first.scheme.maximum===50;const calculate=(row,info)=>{const valid=row.values.every(v=>Number.isInteger(v));const count=row.coursework.otherCount+(valid?1:0);const raw=(row.coursework.otherTotal+(valid?row.values.reduce((a,b)=>a+b,0):0))/info.divisor;return {value:count?Math.round(raw):null,provisional:count*first.scheme.maximum/info.divisor<info.maximum,over:raw>info.maximum,count};};return {school:db.prepare('SELECT name FROM schools WHERE id=?').get(sid).name,period:p.name,branch:db.prepare('SELECT name FROM branches WHERE id=?').get(c.branchId).name,early,maximum:first.coursework.maximum,rows:first.rows.map((r,i)=>{const a=calculate(r,first.coursework),b=calculate(second.rows[i],second.coursework);const exams=db.prepare('SELECT term,mark FROM term_exam_marks WHERE enrollment_id=? AND subject_name=?').all(enrollmentId,r.name);const midExam=early?null:exams.find(x=>x.term===1)?.mark??null,finalExam=early?null:exams.find(x=>x.term===2)?.mark??null;const term1=r.kind===1?(early?a.value:a.value!==null&&midExam!==null?a.value+midExam:null):null,term2=r.kind===1?(early?b.value:b.value!==null&&finalExam!==null?b.value+finalExam:null):null;return {number:r.number,name:r.name,kind:r.kind,first:a,second:b,midExam,finalExam,term1,term2,total:term1!==null&&term2!==null?term1+term2:null};})};}

/** Use the final certificate rules, with independent sections for each outcome. */
export function primaryRosterReport(db,uid,sid,input){
 const {a}=scope(db,uid,sid);
 checkProfilePermission(db,a,'grades.read');
 checkProfilePermission(db,a,'certificates.print');
 const mid=input.kind==='mid', filter=input.outcome??'all';
 if(!['mid','final'].includes(input.kind)||!['all','passed','failed'].includes(filter)||(mid&&filter!=='all'))
  fail('اختر كشفًا نصفيًا أو نهائيًا ونتيجة مناسبة');
 if(input.gradeKeys!==undefined){
  const keys=input.gradeKeys;
  if(!Array.isArray(keys)||!keys.length||keys.length>10||new Set(keys).size!==keys.length||
   !keys.every(key=>typeof key==='string'&&/^(?:[1-8]|10|11S)$/.test(key))||
   input.sectionIds!==undefined||input.sectionNames!==undefined)fail('اختيار الصفوف غير صحيح');
  const sections=monthlyOptions(db,uid,sid).sections.filter(s=>keys.includes(s.grade_code));
  if(new Set(sections.map(s=>s.grade_code)).size!==keys.length)fail('أحد الصفوف غير متاح في الفرع والعام الحاليين');
  const codes=keys.map(key=>parseInt(key,10));
  input={...input,gradeFrom:Math.min(...codes),gradeTo:Math.max(...codes),
   sectionIds:sections.map(s=>s.id),sectionNames:[...new Set(sections.map(s=>s.section_name))]};
 }
 const supportedRange=n=>[1,2,3,4,5,6,7,8,10,11].includes(Number(n));
 if(!supportedRange(input.gradeFrom)||!supportedRange(input.gradeTo))
  fail('الكشف المعتمد للأول حتى الثامن والأول الثانوي والثاني الثانوي العلمي');
 const report=academicRosterReport(db,uid,sid,input);
 const departments=new Map(db.prepare('SELECT name_ar,department FROM section_catalog WHERE school_id=?').all(sid).map(r=>[r.name_ar,r.department]));
 const info=db.prepare('SELECT s.gender,s.external_school_number AS schoolNumber FROM students s JOIN student_enrollments e ON e.student_id=s.id WHERE e.id=? AND e.school_id=?');
 const buckets=new Map();
 let incomplete=0;
 for(const group of report.groups){
  const {gradeKey,gradeCode,grade,section,students}=group;
  const secondary=gradeKey==='10'||gradeKey==='11S';
  if(!secondary&&!/^[1-8]$/.test(gradeKey))fail('الصف غير مدعوم في الكشوفات النصفية والنهائية');
  // A selected section may exceed the certificate generator's single batch limit.
  for(let start=0;start<students.length;start+=300){
   const {certificates}=buildYearEndCertificates({
    report:{groups:[{...group,students:students.slice(start,start+300)}]},input:{mode:'class'},
    summaryFor:id=>studentGradeSummary(db,uid,sid,id),studentDetails:id=>info.get(id,sid),
   });
   for(const cert of certificates){
    const active=cert.rows.filter(r=>r.active);
    const ready=mid?active.length>0&&active.every(r=>r.first!==null):cert.complete;
    if(!ready){incomplete++;if(!mid)continue;}
    const outcome=mid?'':cert.result==='ناجح'?'ناجح':'راسب';
    if(filter!=='all'&&outcome!==(filter==='passed'?'ناجح':'راسب'))continue;
    const total=mid?(ready?active.reduce((n,r)=>n+r.first,0):null):cert.total;
    const maximum=mid?cert.maximum/2:cert.maximum;
    const marks=cert.rows.map(r=>{
     const values=mid?[r.first,null,null]:[r.first,r.second,r.total];
     // A rounded annual contribution is displayed separately and never added to the total.
     if(secondary)values.push(mid||r.total===null?null:Math.round(r.total/5));
     return values;
    });
    const department=({male:'boys',female:'girls'})[cert.student.gender]||departments.get(section)||'unknown';
    const key=JSON.stringify([gradeKey,department,outcome]);
    if(!buckets.has(key))buckets.set(key,{gradeKey,gradeCode,grade,department,outcome,students:[]});
    buckets.get(key).students.push({
     name:cert.student.name,schoolNumber:cert.student.schoolNumber,
     marks,total,maximum,
     ...(secondary?{rate:total===null||!maximum?null:(total*100/maximum).toFixed(1)}:{}),
    });
   }
  }
 }
 const order={boys:0,girls:1};
 const groups=[...buckets.values()].sort((a,b)=>(order[a.department]??2)-(order[b.department]??2)
  ||a.gradeCode-b.gradeCode||Number(a.outcome==='راسب')-Number(b.outcome==='راسب'));
 for(const group of groups)group.students.sort(compareStudentNames);
 return {kind:report.kind,year:report.year,school:{name:report.school.name,profile:report.school.profile},groups,incomplete};
}

export function studentTermExams(db,uid,sid,input){const term=Number(input.term);if(![1,2].includes(term))fail('اختر الفصل الدراسي');const roster=studentMonthlyRoster(db,uid,sid,{enrollmentId:input.enrollmentId,month:term===1?'1':'4'});if(roster.scheme.maximum===50)fail('الصفوف 1 و2 و3 تعتمد المحصلات الشهرية؛ أدخل درجاتها من الدرجات الشهرية دون اختبار فصلي منفصل');const summary=studentGradeSummary(db,uid,sid,input.enrollmentId);return {term,student:roster.student,rows:summary.rows.filter(r=>r.kind===1).map(r=>{const saved=db.prepare('SELECT mark,revision FROM term_exam_marks WHERE enrollment_id=? AND subject_name=? AND term=?').get(input.enrollmentId,r.name,term);return {...r,coursework:term===1?r.first:r.second,mark:saved?.mark??null,revision:saved?.revision||0};})};}
export function saveStudentTermExams(db,uid,sid,input){return transaction(db,()=>{const {a,c}=scope(db,uid,sid);const current=studentTermExams(db,uid,sid,input);if(!Array.isArray(input.rows)||!input.rows.length||input.rows.length>100)fail('أدخل درجات المواد');const seen=new Set();for(const row of input.rows){const old=current.rows.find(r=>r.name===row.subjectName);if(!old||seen.has(row.subjectName))fail('مادة غير متاحة أو مكررة');seen.add(row.subjectName);if(row.revision!==old.revision)fail('تغيرت الدرجات من نافذة أخرى؛ أعد تحميلها قبل الحفظ');if(row.mark!==null&&(!Number.isInteger(row.mark)||row.mark<0||row.mark>30))fail('درجة الاختبار عدد صحيح من صفر إلى 30');db.prepare('INSERT INTO term_exam_marks VALUES(?,?,?,?,1,?,?) ON CONFLICT(enrollment_id,subject_name,term) DO UPDATE SET mark=excluded.mark,revision=term_exam_marks.revision+1,updated_by=excluded.updated_by,updated_at=excluded.updated_at').run(input.enrollmentId,row.subjectName,current.term,row.mark,a.id,new Date().toISOString());
 if(current.term===1)fillPrintBlanks(db,input.enrollmentId,'mid','',name=>name===row.subjectName?[null,old.mark??row.mark]:null);
 db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,c.branchId,a.id,'term_exam.saved',input.enrollmentId,JSON.stringify({term:current.term,subject:row.subjectName,before:old.mark,after:row.mark}),new Date().toISOString());}return studentTermExams(db,uid,sid,input);});}

export function classTermExams(db,uid,sid,input){const term=Number(input.term);if(![1,2].includes(term))fail('اختر الفصل الدراسي');const base=monthlyRoster(db,uid,sid,{sectionId:input.sectionId,subjectName:input.subjectName,month:term===1?'1':'4'});if(base.scheme.maximum===50)fail('الصفوف 1 و2 و3 تعتمد المحصلات الشهرية؛ أدخل درجاتها من الدرجات الشهرية دون اختبار فصلي منفصل');return {term,subjects:base.subjects,rows:base.rows.filter(r=>r.kind===1).map(r=>{const saved=studentTermExams(db,uid,sid,{enrollmentId:r.enrollmentId,term}).rows.find(x=>x.name===input.subjectName);return {...saved,enrollmentId:r.enrollmentId,subjectName:input.subjectName,name:r.name,number:r.number};})};}
export function saveClassTermExams(db,uid,sid,input){return transaction(db,()=>{const current=classTermExams(db,uid,sid,input);if(!Array.isArray(input.rows)||!input.rows.length||input.rows.length>2000)fail('أدخل درجات الطلاب');const seen=new Set();for(const row of input.rows){if(seen.has(row.enrollmentId)||!current.rows.some(r=>r.enrollmentId===row.enrollmentId))fail('طالب غير متاح أو مكرر');seen.add(row.enrollmentId);saveStudentTermExams(db,uid,sid,{enrollmentId:row.enrollmentId,term:input.term,rows:[{subjectName:input.subjectName,revision:row.revision,mark:row.mark}]});}return classTermExams(db,uid,sid,input);});}

export function monthlyRanking(db,uid,sid,input){const {section,scheme,c}=selected(db,uid,sid,input);const records=db.prepare(`SELECT e.id enrollment_id,s.number,s.name,es.subject_name,m.values_json,m.maximum FROM student_enrollments e JOIN students s ON s.id=e.student_id LEFT JOIN enrollment_subjects es ON es.enrollment_id=e.id AND es.active=1 AND es.kind=1 LEFT JOIN monthly_marks m ON m.enrollment_id=e.id AND m.subject_name=es.subject_name AND m.month=? WHERE e.section_id=? AND e.school_id=? AND e.period_id=? AND s.branch_id=? AND s.active=1 ORDER BY s.number`).all(input.month,section.id,sid,c.periodId,c.branchId);const grouped=new Map();for(const r of records){if(!grouped.has(r.enrollment_id))grouped.set(r.enrollment_id,{enrollmentId:r.enrollment_id,number:r.number,name:r.name,total:0,subjects:0,missing:0,rank:null,label:'معلّق',repeated:false});const student=grouped.get(r.enrollment_id);if(!r.subject_name)continue;student.subjects++;const values=r.values_json?JSON.parse(r.values_json):null;const valid=r.maximum===scheme.maximum&&Array.isArray(values)&&values.length===4&&values.every((v,i)=>Number.isInteger(v)&&v>=0&&v<=scheme.limits[i]);if(valid)student.total+=values.reduce((a,b)=>a+b,0);else student.missing++;}const rows=[...grouped.values()];const normalize=s=>s.normalize('NFKC').replace(/[\u064b-\u065f\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي');const collator=new Intl.Collator('ar',{sensitivity:'base',numeric:true});const complete=rows.filter(r=>r.subjects>0&&r.missing===0).sort((a,b)=>b.total-a.total||collator.compare(normalize(a.name),normalize(b.name))||a.number-b.number||a.enrollmentId.localeCompare(b.enrollmentId));const ordinals=['الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع','العاشر'];for(let i=0;i<complete.length;i++){const r=complete[i],previous=complete[i-1];r.repeated=!!previous&&previous.total===r.total;r.rank=r.repeated?previous.rank:(previous?.rank||0)+1;r.label=ordinals[r.rank-1]||'المرتبة '+r.rank;}for(const r of rows)if(r.rank===null){r.total=null;r.label=r.subjects?'معلّق: درجات ناقصة':'معلّق: لا توجد مواد أساسية';}return {month:input.month,sectionId:section.id,rows};}

export function academicRosterReport(db,uid,sid,input){const {c,p}=scope(db,uid,sid);const from=Number(input.gradeFrom),to=Number(input.gradeTo),kind=input.kind;if(!['monthly','mid','final'].includes(kind)||!Number.isInteger(from)||!Number.isInteger(to)||from<0||to>12||from>to)fail('اختر نوع التقرير ونطاق الصفوف');if(!Array.isArray(input.sectionNames)||!input.sectionNames.length||input.sectionNames.length>100)fail('حدد الشعب');const options=monthlyOptions(db,uid,sid);
 const ids=input.sectionIds;
 if(ids!==undefined&&(!Array.isArray(ids)||!ids.length||ids.length>options.sections.length||new Set(ids).size!==ids.length))fail('اختيار الصفوف والشعب غير صحيح');
 const sections=options.sections.filter(s=>(!ids||ids.includes(s.id))&&(/تمهيد|روضة/.test(s.grade_name)?0:parseInt(s.grade_code,10))>=from&&(/تمهيد|روضة/.test(s.grade_name)?0:parseInt(s.grade_code,10))<=to&&input.sectionNames.includes(s.section_name));
 if(ids&&sections.length!==ids.length)fail('أحد الصفوف أو الشعب خارج النطاق المحدد');
 if(!sections.length)fail('لا توجد شعب في الاختيار');const school=db.prepare('SELECT name,logo,republic_logo,education_logo,profile_json FROM schools WHERE id=?').get(sid);const groups=[];for(const section of sections){const preschool=/تمهيد|روضة/.test(section.grade_name)||section.grade_code==='0';const scheme=monthlyScheme(preschool?'0':section.grade_code);if(kind==='monthly'&&!/^[1-6]$/.test(String(input.month)))fail('اختر الشهر من 1 إلى 6');if(kind==='monthly'&&!preschool)selected(db,uid,sid,{sectionId:section.id,month:input.month});const students=db.prepare('SELECT s.name,s.number,e.id AS enrollmentId,e.file_number AS fileNumber FROM student_enrollments e JOIN students s ON s.id=e.student_id WHERE e.section_id=? AND e.school_id=? AND e.period_id=? AND s.branch_id=? AND s.active=1').all(section.id,sid,c.periodId,c.branchId).sort(compareStudentNames);if(!students.length)continue;if(kind==='monthly'&&input.includeMonthlyStanding===true){const standings=new Map(monthlyRanking(db,uid,sid,{sectionId:section.id,month:input.month}).rows.map(row=>[row.enrollmentId,row]));for(const student of students){const standing=standings.get(student.enrollmentId);student.monthlyTotal=standing?.total??null;student.monthlyRank=standing?.rank??null;student.monthlyRankLabel=standing?.rank?standing.label:null;}students.sort((a,b)=>(a.monthlyRank??Infinity)-(b.monthlyRank??Infinity)||compareStudentNames(a,b));}const subjects=db.prepare('SELECT p.subject_name FROM subject_plans p JOIN subject_catalog cat ON cat.school_id=p.school_id AND cat.name=p.subject_name WHERE p.school_id=? AND p.period_id=? AND p.grade_code=? AND p.kind=1 ORDER BY cat.number').all(sid,c.periodId,section.grade_code).map(r=>r.subject_name);groups.push({gradeKey:section.grade_code,gradeCode:preschool?0:parseInt(section.grade_code,10),grade:section.grade_name,section:section.section_name,students,subjects,labels:scheme.labels,limits:scheme.limits,early:scheme.maximum===50});}if(!groups.length)fail('لا يوجد طلاب مسجلون ضمن الاختيار');if(groups.reduce((n,g)=>n+g.students.length,0)>5000)fail('قسم التقرير إلى نطاقات أصغر');return {kind,month:input.month,year:p.name,hijriYear:academicHijriYear(p.start_date,p.end_date),school:{name:school.name,logo:school.logo,republicLogo:school.republic_logo,educationLogo:school.education_logo,profile:JSON.parse(school.profile_json)},groups};}

// The browser confirms only after printing. Sign the actual preview values, not a
// fresh read of the grades, which may have changed while the print dialog was open.
const printKey=randomBytes(32);
function printSignature(uid,sid,c,kind,month,id,issued,rows){
 return createHmac('sha256',printKey)
  .update(JSON.stringify([uid,sid,c.branchId,c.periodId,kind,month,id,issued,rows]))
  .digest('hex');
}
// A printed blank is not a grade. Freeze its first official value only, in the
// same transaction as the grade write. A correction or deletion never resets it.
function fillPrintBlanks(db,id,kind,month,readValues){
 const print=db.prepare('SELECT marks FROM certificate_first_prints WHERE enrollment_id=? AND kind=? AND month=?').get(id,kind,month);
 if(!print)return;
 const rows=JSON.parse(print.marks);
 let changed=false;
 for(const [name,baseline] of rows){
  if(!baseline.includes(null))continue;
  const values=readValues(name,baseline);
  if(!values)continue;
  for(let i=0;i<baseline.length;i++){
   if(baseline[i]===null&&Number.isInteger(values[i])){
    baseline[i]=values[i];
    changed=true;
   }
  }
 }
 if(changed)db.prepare('UPDATE certificate_first_prints SET marks=? WHERE enrollment_id=? AND kind=? AND month=?')
  .run(JSON.stringify(rows),id,kind,month);
}

function captureMonthlyPrintValues(db,uid,sid,input,current,values){
 const id=current.enrollmentId;
 fillPrintBlanks(db,id,'monthly',input.month,name=>name===input.subjectName?
  values.map((value,i)=>current.values[i]??value):null);
 if(Number(input.month)<=3){
  fillPrintBlanks(db,id,'mid','',(name,baseline)=>{
   if(name!==input.subjectName||baseline[0]!==null)return;
   const row=studentGradeSummary(db,uid,sid,id).rows.find(r=>r.name===name);
   return [row?.first.value];
  });
 }
}

// A grade may have been entered while the first print dialog was open.
function capturePendingPrintValues(db,uid,sid,id,kind,month,rows){
 if(!rows.some(([,values])=>values.includes(null)))return;
 const values=new Map();
 if(kind==='monthly'){
  for(const row of db.prepare('SELECT subject_name,values_json FROM monthly_marks WHERE enrollment_id=? AND month=?').all(id,month))
   values.set(row.subject_name,JSON.parse(row.values_json));
 }else{
  for(const row of studentGradeSummary(db,uid,sid,id).rows)values.set(row.name,[row.first.value,row.midExam]);
 }
 fillPrintBlanks(db,id,kind,month,name=>values.get(name));
}

// The signed preview determines eligibility, even if grades change while printing.
function hasPrintedGrade(rows){
 return rows.some(([,values])=>values.some(Number.isInteger));
}

function annotateCertificates(db,uid,sid,input,certificates){
 const {c}=scope(db,uid,sid);
 const month=input.kind==='monthly'?String(input.month):'';
 const find=db.prepare('SELECT marks FROM certificate_first_prints WHERE enrollment_id=? AND kind=? AND month=?');
 const issued=Date.now();
 for(const card of certificates){
  const id=card.student.enrollmentId;
  const prior=find.get(id,input.kind,month);
  if(!prior){
   const rows=card.rows.map(r=>[r.name,r.values]);
   if(!hasPrintedGrade(rows))continue;
   card.firstPrint={issued,signature:printSignature(uid,sid,c,input.kind,month,id,issued,rows)};
   continue;
  }
  const original=new Map(JSON.parse(prior.marks));
  for(const row of card.rows){
   const before=original.get(row.name);
   row.changed=row.values.map((value,i)=>Number.isInteger(before?.[i])&&value!==before[i]);
  }
 }
}

export function confirmCertificatePrint(db,uid,sid,{kind,month,items}){
 return transaction(db,()=>{
  const {a,c}=scope(db,uid,sid);
  checkProfilePermission(db,a,'certificates.print');
  if(!(kind==='monthly'&&typeof month==='string'&&/^[1-6]$/.test(month)||kind==='mid'&&month==='')||
     !Array.isArray(items)||!items.length||items.length>300)fail('بيانات طباعة الشهادات غير صحيحة');
  const eligible=db.prepare(`SELECT 1 FROM student_enrollments e JOIN students s ON s.id=e.student_id
   WHERE e.id=? AND e.school_id=? AND e.period_id=? AND s.branch_id=? AND s.active=1`);
  const insert=db.prepare(`INSERT INTO certificate_first_prints(enrollment_id,kind,month,marks,printed_by,confirmed_at)
   VALUES(?,?,?,?,?,?) ON CONFLICT(enrollment_id,kind,month) DO NOTHING`);
  const now=Date.now();
  let saved=0;
  for(const item of items){
   const {id,issued,signature,rows}=item||{};
   if(!Number.isSafeInteger(issued)||issued>now||now-issued>7200000||!Array.isArray(rows)||
      signature!==printSignature(uid,sid,c,kind,month,id,issued,rows)||!eligible.get(id,sid,c.periodId,c.branchId))
    fail('تعذّر التحقق من الطباعة الأولى. أعد عرض الشهادات وطباعتها.');
   if(!hasPrintedGrade(rows))continue;
   if(insert.run(id,kind,month,JSON.stringify(rows),uid,new Date(now).toISOString()).changes){
    capturePendingPrintValues(db,uid,sid,id,kind,month,rows);
    saved++;
   }
  }
  return {saved};
 });
}

export function certificatePreview(db,uid,sid,input){
 const hideRanking=input.kind==='monthly'&&input.hideRanking===true;
 if(input.hideRanking===true){if(input.kind!=='monthly')fail('إخفاء الترتيب خاص بالشهادات الشهرية');requireRole(actorFor(db,uid),['school_admin']);}if(!['monthly','mid','final'].includes(input.kind))fail('اختر نوع الشهادة');if(input.gradeFrom===''||input.gradeTo==='')fail('حدد نطاق الصفوف');const report=academicRosterReport(db,uid,sid,input);if(input.kind==='final')return buildYearEndCertificates({report,input,summaryFor:id=>studentGradeSummary(db,uid,sid,id),studentDetails:id=>db.prepare('SELECT s.gender,s.birth_date AS birthDate,s.birth_place AS birthPlace,s.name_parts AS nameParts,s.nationality,s.external_school_number AS schoolNumber,e.file_number AS fileNumber,ct.teacher_name AS teacherName FROM student_enrollments e JOIN students s ON s.id=e.student_id LEFT JOIN certificate_teachers ct ON ct.section_id=e.section_id WHERE e.id=? AND e.school_id=?').get(id,sid)});if(input.mode!=='class'&&input.mode!=='students')fail('اختر الطباعة حسب الصف أو الطلاب');let chosen=report.groups.flatMap(g=>g.students.map(student=>({...student,grade:g.grade,section:g.section})));if(input.mode==='students'){if(!Array.isArray(input.enrollmentIds)||!input.enrollmentIds.length)fail('حدد طالبًا واحدًا على الأقل');const allowed=new Set(chosen.map(s=>s.enrollmentId));if(input.enrollmentIds.some(id=>!allowed.has(id)))fail('أحد الطلاب خارج نطاق الصفوف والشعب المختار');chosen=chosen.filter(s=>input.enrollmentIds.includes(s.enrollmentId));}if(chosen.length>300)fail('اختر 300 طالب أو أقل في دفعة الطباعة');const certificates=chosen.map(student=>{if(input.kind==='monthly'){const marks=studentMonthlyRoster(db,uid,sid,{enrollmentId:student.enrollmentId,month:input.month});const rows=marks.rows.filter(r=>r.kind===1);const complete=rows.length>0&&rows.every(r=>r.values.every(v=>Number.isInteger(v)));return {student,scheme:marks.scheme,rows:rows.map(r=>({name:r.name,values:r.values,total:r.values.every(v=>Number.isInteger(v))?r.values.reduce((a,b)=>a+b,0):null})),total:complete?rows.reduce((a,r)=>a+r.values.reduce((x,y)=>x+y,0),0):null,maximum:rows.length*marks.scheme.maximum,ranking:complete&&!hideRanking?(marks.ranking?.rank>10?'':marks.ranking?.label?.replace(/ مكرر$/,'')):null,complete};}const summary=studentGradeSummary(db,uid,sid,student.enrollmentId);const term=input.kind==='mid'?1:2;const rows=summary.rows.filter(r=>r.kind===1).map(r=>({name:r.name,values:[term===1?r.first.value:r.second.value,term===1?r.midExam:r.finalExam],total:term===1?r.term1:r.term2,provisional:term===1?r.first.provisional:r.second.provisional}));const complete=rows.length>0&&rows.every(r=>r.total!==null&&!r.provisional);return {student,scheme:{labels:summary.early?['المحصلة الأولى']:['المحصلة الأولى','الاختبار الفصلي'],limits:summary.early?[50]:[20,30],maximum:50},rows:rows.map(r=>({...r,values:summary.early?[r.values[0]]:r.values})),total:complete?rows.reduce((a,r)=>a+r.total,0):null,maximum:rows.length*50,ranking:null,complete};});const settings=academicRatingSettings(db,uid,sid);for(const certificate of certificates){if(input.kind==='monthly')certificate.result=certificate.complete?(certificate.rows.every(row=>row.total>=certificate.scheme.maximum/2)?'ناجح':'راسب'):'غير مكتملة';certificate.rating=academicBand(certificate.total,certificate.maximum,settings.ratings);certificate.level=academicBand(certificate.total,certificate.maximum,settings.levels);for(const row of certificate.rows)row.rating=row.provisional?null:academicBand(row.total,certificate.scheme.maximum,settings.ratings);}
 annotateCertificates(db,uid,sid,input,certificates);
 return {...report,certificates,draft:true,hideRanking};
}

const defaultRatings=[{max:49,label:'ضعيف'},{max:64,label:'متوسط'},{max:74,label:'جيد'},{max:89,label:'جيد جدًا'},{max:100,label:'ممتاز'}];
const defaultLevels=[{max:70,label:''},{max:80,label:'برونزي'},{max:90,label:'فضي'},{max:98,label:'ذهبي'},{max:100,label:'ماسي'}];
export function academicRatingSettings(db,uid,sid){const {a,c}=scope(db,uid,sid);const saved=db.prepare('SELECT * FROM academic_rating_settings WHERE school_id=? AND branch_id=? AND period_id=?').get(sid,c.branchId,c.periodId);return {ratings:saved?JSON.parse(saved.ratings_json):structuredClone(defaultRatings),levels:saved?JSON.parse(saved.levels_json):structuredClone(defaultLevels),revision:saved?.revision||0,canEdit:['school_admin','branch_manager'].includes(a.role)};}
export function saveAcademicRatingSettings(db,uid,sid,input){return transaction(db,()=>{const {a,c}=scope(db,uid,sid);requireRole(a,['school_admin','branch_manager']);const previous=academicRatingSettings(db,uid,sid);if(input.revision!==previous.revision)fail('تغيرت الإعدادات من نافذة أخرى؛ أعد تحميل الجدولين');const validate=(rows,blank)=>{if(!Array.isArray(rows)||rows.length!==5)fail('يلزم خمسة نطاقات لكل جدول');let last=-1;return rows.map((r,i)=>{if(typeof r.max!=='number'||!Number.isFinite(r.max)||r.max<0||r.max>100||r.max<=last||i===4&&r.max!==100)fail('الحدود تصاعدية من صفر إلى 100 وينتهي الجدول عند 100');if(typeof r.label!=='string'||r.label.trim().length>40||!blank&&!r.label.trim())fail('أدخل اسم التقدير');last=r.max;return {max:r.max,label:r.label.trim()};});};const ratings=validate(input.ratings,false),levels=validate(input.levels,true);db.prepare('INSERT INTO academic_rating_settings VALUES(?,?,?,?,?,?) ON CONFLICT(school_id,branch_id,period_id) DO UPDATE SET ratings_json=excluded.ratings_json,levels_json=excluded.levels_json,revision=excluded.revision').run(sid,c.branchId,c.periodId,JSON.stringify(ratings),JSON.stringify(levels),previous.revision+1);db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,c.branchId,a.id,'academic.ratings.saved',c.periodId,JSON.stringify({before:previous,after:{ratings,levels}}),new Date().toISOString());return academicRatingSettings(db,uid,sid);});}
export function academicBand(total,maximum,bands){if(total===null||!Number.isFinite(total)||!Number.isFinite(maximum)||maximum<=0||total<0||total>maximum)return null;return bands.find(b=>total*100<=b.max*maximum)?.label||null;}

export function examSeatPreview(db,uid,sid,input){const codes=[...Array.from({length:11},(_,i)=>String(i)),'11S','11L','12S','12L'];const from=codes.indexOf(String(input.gradeFrom)),to=codes.indexOf(String(input.gradeTo));if(from<0||to<0||from>to)fail('حدد نطاق الصفوف من التمهيدي إلى الثالث الثانوي العلمي أو الأدبي');const numbered=input.startNumber!==undefined&&input.startNumber!=='';const start=Number(input.startNumber);if(numbered&&(!Number.isSafeInteger(start)||start<1||start>999999999))fail('رقم البداية عدد صحيح موجب');const department=input.department||'';if(department&&!validDepartment(department))fail('القسم غير صحيح');const shift=input.shift||'';if(shift&&!['morning','evening'].includes(shift))fail('الفترة غير صحيحة');const data=academicPortal(db,uid,sid);const rows=data.students.filter(s=>s.enrollment_id&&s.section_id&&(!department||s.department===department)&&(!shift||s.studyShift===shift)).map(s=>({...s,gradeCode:/تمهيد|روض/.test(s.grade_name||'')?'0':s.grade_code})).filter(s=>codes.indexOf(s.gradeCode)>=from&&codes.indexOf(s.gradeCode)<=to).sort((a,b)=>codes.indexOf(a.gradeCode)-codes.indexOf(b.gradeCode)||compareAcademicStudents({...a,grade_code:'0'},{...b,grade_code:'0'}));if(numbered&&!Number.isSafeInteger(start+rows.length-1))fail('نطاق الأرقام كبير');const {c}=scope(db,uid,sid);const saved=new Map(db.prepare('SELECT * FROM exam_seats WHERE school_id=? AND branch_id=? AND period_id=?').all(sid,c.branchId,c.periodId).map(r=>[r.enrollment_id,r]));const result=rows.map((s,i)=>({enrollmentId:s.enrollment_id,gradeCode:s.gradeCode,grade:s.grade_name,section:s.section_name,name:s.name,sequence:i+1,department:s.department,shift:s.studyShift,fileNumber:s.file_number,seatNumber:numbered?start+i:saved.get(s.enrollment_id)?.seat_number??null,roomId:saved.get(s.enrollment_id)?.room_id??null,revision:saved.get(s.enrollment_id)?.revision||0}));return {preview:numbered,total:result.length,numbered,token:createHash('sha256').update(JSON.stringify(result.map(r=>[r.enrollmentId,r.revision,r.shift,r.department]))).digest('hex'),rooms:examRooms(db,uid,sid).rows,studySettings:studyShiftSettings(db,sid),rows:result};}
export function examSeatCards(db,uid,sid,input){const {c,p}=scope(db,uid,sid);const term=Number(input.term);if(![1,2].includes(term))fail('اختر الفصل الدراسي');const preview=examSeatPreview(db,uid,sid,{...input,startNumber:undefined});if(!Array.isArray(input.enrollmentIds)||!input.enrollmentIds.length)fail('حدد الطلاب المطلوب طباعة بطاقاتهم');const ids=new Set(input.enrollmentIds);if(ids.size!==input.enrollmentIds.length||input.enrollmentIds.some(id=>!preview.rows.some(row=>row.enrollmentId===id)))fail('أحد الطلاب خارج نطاق الصفوف أو القسم المحدد');if(ids.size>300)fail('اختر 300 طالب أو أقل في دفعة الطباعة');
 const sections=examRooms(db,uid,sid).sections;
 const genders=new Map();
 if(input.format==='label-large'){
  const placeholders=input.enrollmentIds.map(()=>'?').join(',');
  const records=db.prepare('SELECT e.id,s.gender FROM student_enrollments e JOIN students s ON s.id=e.student_id AND s.school_id=e.school_id WHERE e.school_id=? AND e.period_id=? AND s.branch_id=? AND s.active=1 AND e.id IN ('+placeholders+')').all(sid,c.periodId,c.branchId,...input.enrollmentIds);
  for(const r of records)genders.set(r.id,r.gender);
 }
 const cards=preview.rows.filter(row=>ids.has(row.enrollmentId)).map(row=>{const room=preview.rooms.find(r=>r.id===row.roomId),location=sections.find(s=>s.id===room?.sectionId);if(!row.seatNumber||!room||(room.sectionId&&!location)||!room.name||!validDepartment(room.department))fail('أكمل رقم الجلوس والقاعة وموقعها وقسمها لكل الطلاب المحددين قبل الطباعة');return {enrollmentId:row.enrollmentId,name:row.name,fileNumber:row.fileNumber,gradeName:row.grade,section:row.section,seatNumber:row.seatNumber,roomGradeCode:location?String(parseInt(location.grade_code,10)):'',roomLocation:location?'':room.name,roomNumber:room.number,department:room.department,...(input.format==='label-large'?{gender:genders.get(row.enrollmentId)}:{})};});const school=db.prepare('SELECT name,logo FROM schools WHERE id=?').get(sid);return {school,year:p.name,term,cards};}
export function saveExamSeats(db,uid,sid,input){
 return transaction(db,()=>{
  const {a,c}=scope(db,uid,sid);
  checkProfilePermission(db,a,'exams.write');
  const {enrollmentIds}=input;
  if(!Array.isArray(enrollmentIds)||!enrollmentIds.length)fail('حدد الطلاب لتوزيع أرقام الجلوس أولًا');
  const query={gradeFrom:input.gradeFrom,gradeTo:input.gradeTo,department:input.department,shift:input.shift};
  const current=examSeatPreview(db,uid,sid,query);
  if(current.token!==input.token)fail('تغيرت القائمة أو الأرقام من نافذة أخرى؛ أعد عرض الطلاب');
  const selected=new Set(enrollmentIds);
  // Number in roster order, regardless of the order in which boxes were checked.
  const rows=current.rows.filter(r=>selected.has(r.enrollmentId));
  if(rows.length!==enrollmentIds.length)fail('طالب مكرر أو خارج نطاق الكشف');
  const start=Number(input.startNumber);
  if(!Number.isSafeInteger(start)||start<1||start+rows.length-1>999999999)fail('تحقق من رقم البداية ونهاية نطاق الأرقام');
  const existing=db.prepare('SELECT enrollment_id,seat_number FROM exam_seats WHERE school_id=? AND branch_id=? AND period_id=?').all(sid,c.branchId,c.periodId);
  if(existing.some(r=>!selected.has(r.enrollment_id)&&r.seat_number>=start&&r.seat_number<start+rows.length)){
   fail('نطاق الأرقام يتداخل مع طلاب خارج الاختيار؛ اختر رقم بداية آخر');
  }
  const remove=db.prepare('DELETE FROM exam_seats WHERE enrollment_id=? AND school_id=? AND branch_id=? AND period_id=?');
  for(const row of rows)remove.run(row.enrollmentId,sid,c.branchId,c.periodId);
  const insert=db.prepare('INSERT INTO exam_seats VALUES(?,?,?,?,?,?,?)');
  const before=[],after=[];
  for(const [i,row] of rows.entries()){
   insert.run(row.enrollmentId,sid,c.branchId,c.periodId,start+i,row.roomId,row.revision+1);
   before.push([row.enrollmentId,row.seatNumber]);after.push([row.enrollmentId,start+i]);
  }
  db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,c.branchId,a.id,'exam.seats.saved',c.periodId,JSON.stringify({before,after}),new Date().toISOString());
  return examSeatPreview(db,uid,sid,query);
 });
}
function roomSectionName(section){
 const grade=gradeDefinitions.find(g=>g.code===section.grade_code)?.name||section.grade_name;
 const letter=section.section_name==='ه'?'هـ':section.section_name;
 return grade+' '+letter;
}
export function examRooms(db,uid,sid){const {c}=scope(db,uid,sid);const codes=[...Array.from({length:11},(_,i)=>String(i)),'11S','11L','12S','12L'];const sections=db.prepare(`SELECT a.id,a.grade_code,a.grade_name,a.section_name,a.study_shift AS shift,COALESCE(c.department,'') AS department FROM academic_sections a LEFT JOIN section_catalog c ON c.school_id=a.school_id AND c.name_ar=a.section_name WHERE a.school_id=? AND a.branch_id=? AND a.period_id=? AND a.active=1`).all(sid,c.branchId,c.periodId).sort((a,b)=>codes.indexOf(a.grade_code)-codes.indexOf(b.grade_code)||a.section_name.localeCompare(b.section_name,'ar'));const rows=db.prepare(`SELECT r.id,r.number,r.name,r.floor,r.revision,r.department,r.manual_department AS manualDepartment,r.section_id AS sectionId,COALESCE(a.study_shift,r.location_shift) AS shift FROM exam_rooms r LEFT JOIN academic_sections a ON a.id=r.section_id WHERE r.school_id=? AND r.branch_id=? AND r.period_id=? ORDER BY r.department,r.number`).all(sid,c.branchId,c.periodId);const counts=new Map(db.prepare(`SELECT x.room_id,COUNT(*) AS count FROM exam_seats x JOIN student_enrollments e ON e.id=x.enrollment_id JOIN students s ON s.id=e.student_id WHERE x.school_id=? AND x.branch_id=? AND x.period_id=? AND s.school_id=x.school_id AND s.branch_id=x.branch_id AND e.period_id=x.period_id AND s.active=1 GROUP BY x.room_id`).all(sid,c.branchId,c.periodId).map(r=>[r.room_id,r.count]));
 const locations=new Map(sections.map(section=>[section.id,roomSectionName(section)]));
 return {
  rows:rows.map(row=>({...row,name:locations.get(row.sectionId)||row.name,
   manualDepartment:!!row.manualDepartment,numberWords:arabicOrdinal(row.number),studentCount:counts.get(row.id)||0})),
  sections:sections.map(section=>({...section,locationName:locations.get(section.id)})),
  eveningEnabled:studyShiftSettings(db,sid).eveningEnabled
 };
}
export function deleteExamRoom(db,uid,sid,input){
 return transaction(db,()=>{
  const {a,c}=scope(db,uid,sid);
  checkProfilePermission(db,a,'exams.write');
  const room=examRooms(db,uid,sid).rows.find(r=>r.id===input?.id);
  if(!room)fail('القاعة غير متاحة في الفرع والعام الحاليين.');
  if(room.revision!==input.revision)fail('تغيّرت بيانات القاعة. أعد فتح تبويب القاعات قبل الحذف.');
  // The visible count only includes active students. Protect every assignment.
  if(db.prepare('SELECT 1 FROM exam_seats WHERE room_id=? LIMIT 1').get(room.id)){
   fail('لا يمكن حذف القاعة لارتباطها بطلاب. انقلهم أو امسح رقم القاعة من تبويب أرقام الجلوس أولًا.');
  }
  const removed=db.prepare('DELETE FROM exam_rooms WHERE id=? AND school_id=? AND branch_id=? AND period_id=? AND revision=?').run(room.id,sid,c.branchId,c.periodId,room.revision);
  if(removed.changes!==1)fail('تعذّر حذف القاعة. أعد فتح تبويب القاعات.');
  db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,c.branchId,a.id,'exam.room.deleted',room.id,JSON.stringify({before:room}),new Date().toISOString());
  return examRooms(db,uid,sid);
 });
}

export function saveExamRoom(db,uid,sid,input){
 return transaction(db,()=>{
  const {a,c}=scope(db,uid,sid),data=examRooms(db,uid,sid);
  const number=Number(input.number);
  if(!Number.isSafeInteger(number)||number<1||number>99999)fail('أدخل رقم قاعة من 1 إلى 99999');
  const old=input.id?data.rows.find(r=>r.id===input.id):null;
  if(input.id&&!old)fail('القاعة غير متاحة');
  if(old&&old.revision!==input.revision)fail('تغيرت القاعة؛ أعد تحميلها');
  const section=data.sections.find(r=>r.id===input.sectionId);
  if(input.sectionId&&!section)fail('اختر شعبة متاحة في الفرع والعام الحاليين');
  const name=section?.locationName||(typeof input.name==='string'?input.name.trim():'');
  if(!name||(!section&&(name.length>40||/[\x00-\x1f]/.test(name))))fail('اختر الصف والشعبة أو أدخل موقعًا من 1 إلى 40 حرفًا');
  const shift=section?.shift??input.shift??'morning';
  if(!['morning','evening'].includes(shift)||(shift==='evening'&&!data.eveningEnabled))fail('اختر فترة دوام مفعّلة');
  const manual=!section||input.manualDepartment===true;
  const department=manual?input.department:section.department;
  if(!validDepartment(department))fail('اختر قسم القاعة: البنين أو البنات');
  if(old){
   const assigned=new Set(db.prepare('SELECT enrollment_id FROM exam_seats WHERE room_id=?').all(old.id).map(x=>x.enrollment_id));
   if(academicPortal(db,uid,sid).students.some(s=>assigned.has(s.enrollment_id)&&(s.studyShift!==shift||(s.department&&s.department!==department))))fail('موقع القاعة الجديد يختلف عن فترة أو قسم بعض طلابها؛ ألغِ توزيعهم أولًا');
  }
  if(data.rows.some(r=>r.number===number&&r.department===department&&r.id!==old?.id))fail('رقم القاعة مستخدم بالفعل داخل هذا القسم');
  const id=old?.id||randomUUID(),sectionId=section?.id??null;
  const floor=input.floor===undefined?(old?.floor??null):input.floor;
  if(floor!==null&&(!Number.isInteger(floor)||floor<0||floor>4))fail('اختر دورًا من القائمة');
  const fields=[number,name,department,sectionId,Number(manual),section?'morning':shift,floor];
  if(old)db.prepare('UPDATE exam_rooms SET number=?,name=?,department=?,section_id=?,manual_department=?,location_shift=?,floor=?,revision=revision+1 WHERE id=?').run(...fields,id);
  else db.prepare('INSERT INTO exam_rooms(id,school_id,branch_id,period_id,number,name,department,section_id,manual_department,location_shift,floor) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(id,sid,c.branchId,c.periodId,...fields);
  db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,c.branchId,a.id,'exam.room.saved',id,JSON.stringify({number,department,manual,sectionId,name,shift,floor}),new Date().toISOString());
  return examRooms(db,uid,sid);
 });
}
export function clearExamAssignments(db,uid,sid,input){
 return transaction(db,()=>{
  const {a,c}=scope(db,uid,sid);
  checkProfilePermission(db,a,'exams.write');
  const {target,rows}=input;
  if(!['seat','room'].includes(target)||!Array.isArray(rows)||!rows.length)fail('حدد نوع المسح والطلاب أولًا');
  const preview=examSeatPreview(db,uid,sid,{gradeFrom:input.gradeFrom,gradeTo:input.gradeTo,department:input.department,shift:input.shift});
  const visible=new Map(preview.rows.map(row=>[row.enrollmentId,row]));
  const seen=new Set(),before=[];
  for(const item of rows){
   const row=visible.get(item?.enrollmentId);
   if(!row||seen.has(row.enrollmentId))fail('طالب مكرر أو خارج نطاق الكشف');
   seen.add(row.enrollmentId);
   if(item.revision!==row.revision)fail('تغيّر توزيع أحد الطلاب. أعد عرض الكشف وحدد الطلاب مجددًا.');
   const value=target==='seat'?row.seatNumber:row.roomId;
   if(value==null)fail('لا توجد قيمة للمسح لدى أحد الطلاب المحددين. أعد عرض الكشف.');
   before.push([row.enrollmentId,value]);
  }
  const column=target==='seat'?'seat_number':'room_id';
  const update=db.prepare('UPDATE exam_seats SET '+column+'=NULL, revision=revision+1 WHERE enrollment_id=? AND school_id=? AND branch_id=? AND period_id=? AND revision=?');
  for(const row of rows){
   if(update.run(row.enrollmentId,sid,c.branchId,c.periodId,row.revision).changes!==1)fail('تغير توزيع الطالب. أعد عرض الكشف.');
  }
  db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,c.branchId,a.id,'exam.'+target+'.cleared',c.periodId,JSON.stringify({before,after:null}),new Date().toISOString());
  return examSeatPreview(db,uid,sid,{gradeFrom:input.gradeFrom,gradeTo:input.gradeTo,department:input.department,shift:input.shift});
 });
}

export function assignExamRoom(db,uid,sid,input){return transaction(db,()=>{const {a,c}=scope(db,uid,sid);const row=db.prepare('SELECT * FROM exam_seats WHERE enrollment_id=? AND school_id=? AND branch_id=? AND period_id=?').get(input.enrollmentId,sid,c.branchId,c.periodId);if(!row||row.seat_number==null)fail('وزع واحفظ رقم الجلوس أولًا');if(row.revision!==input.revision)fail('تغير تسجيل الطالب؛ أعد عرض القائمة');if(input.roomId!==null){const room=examRooms(db,uid,sid).rows.find(r=>r.id===input.roomId);if(!room)fail('القاعة غير متاحة ضمن الفرع والسنة');const student=academicPortal(db,uid,sid).students.find(s=>s.enrollment_id===row.enrollment_id);if(!student)fail('الطالب غير نشط أو خارج الفرع والسنة');if(student.studyShift!==room.shift)fail('فترة دوام الطالب تختلف عن فترة القاعة');if(student.department&&student.department!==room.department)fail('قسم الطالب يختلف عن قسم القاعة');}db.prepare('UPDATE exam_seats SET room_id=?,revision=revision+1 WHERE enrollment_id=?').run(input.roomId,row.enrollment_id);db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,c.branchId,a.id,'exam.seat.room.assigned',row.enrollment_id,JSON.stringify({before:row.room_id,after:input.roomId}),new Date().toISOString());return {revision:row.revision+1};});}

