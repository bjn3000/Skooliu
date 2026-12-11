import {randomUUID,createHash} from 'node:crypto';
import {actorFor,requireRole,requireSchool} from '../core/access.mjs';
import {DomainError} from '../core/errors.mjs';
import {workspaceScope,checkWorkspacePeriod} from '../core/workspace-scope.mjs';
import {transaction} from '../core/database.mjs';
import {studentDirectory,studentEditToken} from './students.mjs';
import {saveStudentCell} from './student-cell.mjs';
import {enrollmentCorrectionToken} from './student-corrections.mjs';
import {monthlyScheme} from './monthly-marks.mjs';
import {gradeRequests,saveGradeRequest} from './grade-requests.mjs';
import {requireApplication} from './applications.mjs';

const fail=(message,code='INVALID_INPUT')=>{throw new DomainError(code,message);};
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const stable=value=>Array.isArray(value)?value.map(stable):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])])):value;
const equal=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
const hash=value=>createHash('sha256').update(JSON.stringify(stable(value))).digest('hex');
export const offlineStudentFields=['nameParts','gender','birth_date','birth_place','phone','phone2','address','active','section_id','file_number','form_number'];
const enrollmentFields=new Set(['section_id','file_number','form_number']);
function context(db,uid,sid){
 const actor=actorFor(db,uid);requireRole(actor,['school_admin']);requireSchool(actor,sid);
 const scope=workspaceScope.getStore();if(!scope||scope.userId!==uid||scope.schoolId!==sid||!scope.branchId||!scope.periodId)fail('حدد الفرع والعام الدراسي قبل تجهيز المزامنة');
 checkWorkspacePeriod(db,scope.periodId);return {actor,scope};
}
function device(db,uid,sid,id){
 const {actor,scope}=context(db,uid,sid),row=db.prepare('SELECT * FROM offline_devices WHERE id=? AND school_id=? AND user_id=? AND branch_id=? AND period_id=? AND revoked_at IS NULL').get(id,sid,uid,scope.branchId,scope.periodId);
 if(!row)fail('هذا الجهاز غير مفعّل لهذا الحساب والفرع والعام','FORBIDDEN');return {actor,scope,row};
}
export function registerOfflineDevice(db,uid,sid,input={}){return transaction(db,()=>{
 const {scope}=context(db,uid,sid),label=String(input.label||'تطبيق المدرسة').trim();if(!label||label.length>100)fail('اسم الجهاز أطول من المسموح');
 const id=randomUUID(),now=new Date().toISOString();db.prepare('INSERT INTO offline_devices(id,school_id,user_id,branch_id,period_id,label,created_at,last_seen_at) VALUES(?,?,?,?,?,?,?,?)').run(id,sid,uid,scope.branchId,scope.periodId,label,now,now);return {id,label};
});}
function studentValue(student,enrollment,field){
 if(field==='nameParts'){try{return JSON.parse(student.name_parts||'[]');}catch{return [];}}
 if(field==='active')return !!student.active;
 return enrollmentFields.has(field)?(enrollment?.[field]??''):(student[field]??'');
}
export function offlineSnapshot(db,uid,sid,input){return transaction(db,()=>{
 const {actor,scope}=device(db,uid,sid,input.deviceId);requireApplication(db,uid,sid,'academics');
 const directory=studentDirectory(db,uid,sid,{viewBranch:'current'}),enrollments=directory.enrollments.filter(e=>e.period_id===scope.periodId),byStudent=new Map(enrollments.map(e=>[e.student_id,e]));
 const sections=directory.sections.filter(s=>s.period_id===scope.periodId&&s.branch_id===scope.branchId&&s.active).map(s=>{let scheme=null;try{scheme=monthlyScheme(s.grade_code);}catch{}const divisor=db.prepare('SELECT divisor FROM coursework_settings WHERE school_id=? AND branch_id=? AND period_id=? AND grade_code=?').get(sid,scope.branchId,scope.periodId,scheme?.maximum===50?'1-3':'4-12')?.divisor||(scheme?.maximum===50?3:4);return {id:s.id,grade:s.grade_code,name:s.section_name,scheme,months:scheme?.maximum===40&&divisor!==6?['1','2','4','5']:['1','2','3','4','5','6']};});
 const students=directory.students.map(s=>{const e=byStudent.get(s.id);return {id:s.id,number:s.number,name:s.name,enrollmentId:e?.id||null,values:Object.fromEntries(offlineStudentFields.map(field=>[field,studentValue(s,e,field)]))};});
 const ids=new Set(enrollments.map(e=>e.id));
 const subjects=directory.enrollmentSubjects.filter(s=>ids.has(s.enrollment_id)&&s.active).map(s=>({enrollmentId:s.enrollment_id,name:s.subject_name,number:s.subject_number,kind:s.kind}));
 const monthly=db.prepare('SELECT m.* FROM monthly_marks m JOIN student_enrollments e ON e.id=m.enrollment_id JOIN students s ON s.id=e.student_id WHERE e.school_id=? AND e.period_id=? AND s.branch_id=?').all(sid,scope.periodId,scope.branchId).map(m=>({enrollmentId:m.enrollment_id,subject:m.subject_name,key:m.month,values:JSON.parse(m.values_json),revision:m.revision}));
 const term=db.prepare('SELECT m.* FROM term_exam_marks m JOIN student_enrollments e ON e.id=m.enrollment_id JOIN students s ON s.id=e.student_id WHERE e.school_id=? AND e.period_id=? AND s.branch_id=?').all(sid,scope.periodId,scope.branchId).map(m=>({enrollmentId:m.enrollment_id,subject:m.subject_name,key:String(m.term),values:[m.mark],revision:m.revision}));
 const drafts=db.prepare("SELECT * FROM grade_change_requests WHERE school_id=? AND branch_id=? AND period_id=? AND status='draft'").all(sid,scope.branchId,scope.periodId).map(r=>({id:r.id,number:r.number,revision:r.revision,kind:r.kind,key:r.period_key,owner:r.created_by,submitted:!!r.submitted_at,rows:JSON.parse(r.rows_json)}));
 const scopeInfo={schoolId:sid,branchId:scope.branchId,periodId:scope.periodId,userId:uid,school:db.prepare('SELECT name FROM schools WHERE id=?').get(sid).name,branch:db.prepare('SELECT number,name FROM branches WHERE id=?').get(scope.branchId),period:db.prepare('SELECT name FROM school_periods WHERE id=?').get(scope.periodId).name,actor:actor.name};
 const data={protocol:1,scope:scopeInfo,students,sections,subjects,monthly,term,drafts};const version=hash(data),now=new Date().toISOString();
 db.prepare('UPDATE offline_devices SET last_seen_at=? WHERE id=?').run(now,input.deviceId);
 return {version,checkedAt:now,validUntil:new Date(Date.now()+72*3600000).toISOString(),...(input.version===version?{unchanged:true}:{data})};
});}
function conflictsResult(items){return {state:'conflict',conflicts:items,message:'تغيّرت البيانات على الموقع؛ اختر القيمة التي تريد الاحتفاظ بها'};}
function applyStudent(db,uid,sid,scope,op){
 if(!offlineStudentFields.includes(op.field))fail('الحقل غير متاح للمزامنة');
 const student=db.prepare('SELECT * FROM students WHERE id=? AND school_id=? AND branch_id=?').get(op.studentId,sid,scope.branchId);if(!student)fail('الطالب خارج نطاق الجهاز','FORBIDDEN');
 const enrollment=op.enrollmentId?db.prepare('SELECT * FROM student_enrollments WHERE id=? AND student_id=? AND school_id=? AND period_id=?').get(op.enrollmentId,student.id,sid,scope.periodId):null;
 if(enrollmentFields.has(op.field)&&!enrollment)fail('قيد الطالب غير متاح');
 const current=studentValue(student,enrollment,op.field);
 if(equal(current,op.value))return {state:'applied',unchanged:true};
 if(!equal(current,op.base))return conflictsResult([{field:op.field,name:student.name,base:op.base,current,local:op.value}]);
 saveStudentCell(db,uid,sid,{id:student.id,enrollmentId:enrollment?.id,token:studentEditToken(student),enrollmentToken:enrollment?enrollmentCorrectionToken(Object.fromEntries(Object.entries(enrollment))):undefined,field:op.field,value:op.value});
 return {state:'applied'};
}
function applyMarks(db,uid,sid,scope,op){
 requireApplication(db,uid,sid,'academics');if(!['monthly','term'].includes(op.kind)||!Array.isArray(op.rows)||!op.rows.length||op.rows.length>2000)fail('بيانات الدرجات غير صحيحة');
 const key=String(op.key);if(!(op.kind==='monthly'?['1','2','3','4','5','6']:['1','2']).includes(key))fail('الفترة غير صحيحة');
 let old=null;if(op.requestId){old=gradeRequests(db,uid,sid,op.requestId);if(old.created_by!==uid||old.status!=='draft'||old.submitted_at)fail('الطلب غير متاح للاعتماد من هذا الجهاز');if(old.revision!==op.requestRevision)return conflictsResult([{field:'request',current:old.revision,base:op.requestRevision,local:'الاعتماد',name:'طلب الدرجات'}]);}
 const seen=new Set(),rows=[],conflicts=[];
 for(const item of op.rows){
  const identity=item.enrollmentId+'|'+item.subjectName;if(seen.has(identity))fail('مادة الطالب مكررة');seen.add(identity);
  const enrollment=db.prepare('SELECT e.*,s.name,s.active FROM student_enrollments e JOIN students s ON s.id=e.student_id WHERE e.id=? AND e.school_id=? AND e.period_id=? AND s.branch_id=?').get(item.enrollmentId,sid,scope.periodId,scope.branchId);if(!enrollment||!enrollment.active)fail('طالب خارج نطاق الجهاز أو غير نشط','FORBIDDEN');
  if(enrollment.section_id!==item.sectionId)return conflictsResult([{field:'section',name:enrollment.name,base:item.sectionId,current:enrollment.section_id,local:item.sectionId}]);
  const saved=op.kind==='monthly'?db.prepare('SELECT values_json,revision FROM monthly_marks WHERE enrollment_id=? AND subject_name=? AND month=?').get(item.enrollmentId,item.subjectName,key):db.prepare('SELECT mark,revision FROM term_exam_marks WHERE enrollment_id=? AND subject_name=? AND term=?').get(item.enrollmentId,item.subjectName,Number(key));
  const current=op.kind==='monthly'?(saved?JSON.parse(saved.values_json):[null,null,null,null]):[saved?.mark??null],revision=saved?.revision||0;
  if(!Array.isArray(item.base)||!Array.isArray(item.values)||item.base.length!==current.length||item.values.length!==current.length)fail('عدد خانات الدرجات غير صحيح');
  const values=current.map((value,index)=>{const base=item.base[index],next=item.values[index];if(equal(next,base))return value;if(!equal(value,base)&&!equal(value,next))conflicts.push({field:'mark',name:enrollment.name,subject:item.subjectName,index,base,current:value,local:next});return next;});
  if(!equal(values,current)||old)rows.push({enrollmentId:item.enrollmentId,subjectName:item.subjectName,revision,values});
 }
 if(conflicts.length)return conflictsResult(conflicts);
 if(old&&old.rows.some(r=>!seen.has(r.enrollmentId+'|'+r.subjectName)))fail('هذا الطلب يشمل مواد أو صفوفًا أخرى؛ اعتمده من شاشة طلبات الدرجات');
 if(!rows.length)return {state:'applied',unchanged:true};
 // Do not create a second request for data already in an unselected draft.
 const overlapping=db.prepare("SELECT id,rows_json FROM grade_change_requests WHERE school_id=? AND branch_id=? AND period_id=? AND kind=? AND period_key=? AND status='draft'").all(sid,scope.branchId,scope.periodId,op.kind,key).find(r=>r.id!==old?.id&&JSON.parse(r.rows_json).some(item=>seen.has(item.enrollmentId+'|'+item.subjectName)));
 if(overlapping)fail('يوجد طلب مسودة لهذه الدرجات؛ حدّث البيانات وافتح المسودة قبل الاعتماد');
 const result=saveGradeRequest(db,uid,sid,{id:old?.id,revision:old?.revision,kind:op.kind,month:key,term:key,reason:op.reason||'حفظ درجات من تطبيق المدرسة والمزامنة',approveImmediately:true,rows});
 return {state:'applied',request:{id:result.id,number:result.number,status:result.status}};
}
export function syncOfflineOperation(db,uid,sid,input){return transaction(db,()=>{
 const {scope}=device(db,uid,sid,input.deviceId),op=input.operation;
 if(!op||!uuid(op.id)||!['student','marks'].includes(op.type))fail('عملية مزامنة غير صحيحة');
 if(op.scope?.branchId!==scope.branchId||op.scope?.periodId!==scope.periodId||op.scope?.schoolId!==sid||op.scope?.userId!==uid)fail('نطاق العملية يختلف عن الحساب أو الفرع أو العام','FORBIDDEN');
 const payloadHash=hash(op),previous=db.prepare('SELECT * FROM offline_operations WHERE device_id=? AND operation_id=?').get(input.deviceId,op.id);
 if(previous){if(previous.payload_hash!==payloadHash)fail('استُخدم معرّف العملية بمحتوى مختلف');return JSON.parse(previous.result_json);}
 const result=op.type==='student'?applyStudent(db,uid,sid,scope,op):applyMarks(db,uid,sid,scope,op);
 db.prepare('INSERT INTO offline_operations(device_id,operation_id,payload_hash,result_json,created_at) VALUES(?,?,?,?,?)').run(input.deviceId,op.id,payloadHash,JSON.stringify(result),new Date().toISOString());
 db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,scope.branchId,uid,'offline.operation.'+result.state,op.id,JSON.stringify({deviceId:input.deviceId,type:op.type,reason:op.reason||null}),new Date().toISOString());
 return result;
});}
