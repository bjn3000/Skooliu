import {actorFor,requireRole,requireSchool,requireBranch} from '../core/access.mjs';
import {checkProfilePermission} from '../core/permission-policy.mjs';
import {workspaceScope} from '../core/workspace-scope.mjs';
import {DomainError} from '../core/errors.mjs';
import {transaction} from '../core/database.mjs';
import {saveStudent,studentEditToken,saveAcademicSection} from './students.mjs';
import {correctEnrollment} from './student-corrections.mjs';
const fail=message=>{throw new DomainError('INVALID_INPUT',message);};
const studentFields=new Set(['nameParts','gender','birth_date','birth_place','nationality','religion','external_school_number','guardian_id','relationship','active','phone','phone2','address']);
const enrollmentFields=new Set(['section_id','section_name','file_number','form_number','classification']);
function sectionKey(value){const text=String(value??'').trim().normalize('NFKC').replace(/[\u064b-\u065f\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا');return ({الف:'ا',باء:'ب',جيم:'ج',دال:'د',هاء:'ه',واو:'و'})[text]||text;}
function resolveCatalogSection(db,uid,sid,student,enrollment,name){
 if(typeof name!=='string'||!name.trim()||name.length>40)fail('اسم الشعبة غير صحيح');
 const current=db.prepare('SELECT * FROM academic_sections WHERE id=? AND school_id=? AND period_id=? AND branch_id IS ?').get(enrollment.section_id,sid,enrollment.period_id,student.branch_id);if(!current?.grade_code)fail('حدد صف الطالب أولًا');
 const matching=db.prepare('SELECT * FROM academic_sections WHERE school_id=? AND period_id=? AND branch_id IS ? AND grade_code=?').all(sid,enrollment.period_id,student.branch_id,current.grade_code).filter(s=>sectionKey(s.section_name)===sectionKey(name));
 if(matching.length>1)fail('توجد شعب متشابهة لهذا الصف؛ راجع المدخلات الأساسية');if(matching.length){if(!matching[0].active)fail('الشعبة غير مفعلة؛ فعّلها من المدخلات الأساسية أولًا');return matching[0].id;}
 const catalog=db.prepare('SELECT name_ar FROM section_catalog WHERE school_id=?').all(sid).filter(s=>sectionKey(s.name_ar)===sectionKey(name));if(catalog.length!==1)fail('اختر شعبة من دليل المدرسة، أو أضف الشعبة الجديدة من المدخلات الأساسية ← الشعب والأقسام');
 return saveAcademicSection(db,uid,sid,{branchId:student.branch_id,periodId:enrollment.period_id,gradeName:current.grade_name,gradeCode:current.grade_code,sectionName:catalog[0].name_ar});
}
export function saveStudentCell(db,uid,sid,input){return transaction(db,()=>{
 const actor=actorFor(db,uid);requireRole(actor,['platform_owner','school_admin','branch_manager','student_affairs']);requireSchool(actor,sid);
 const old=db.prepare('SELECT * FROM students WHERE id=? AND school_id=?').get(input.id,sid);if(!old)fail('الطالب غير متاح');if(old.branch_id)requireBranch(db,actor,old.branch_id);
 const context=workspaceScope.getStore();if(context?.branchId&&context.branchId!==old.branch_id)fail('اختر فرع الطالب قبل تعديله');
 if(input.token!==studentEditToken(old))fail('تغيرت بيانات الطالب في جلسة أخرى؛ حدّث القائمة ثم أعد التعديل');
 const field=input.field;if(!studentFields.has(field)&&!enrollmentFields.has(field))fail('هذا العمود للعرض فقط');
 checkProfilePermission(db,actor,enrollmentFields.has(field)?'enrollments.write':'students.write');
 if(enrollmentFields.has(field)){
  const e=db.prepare('SELECT * FROM student_enrollments WHERE id=? AND student_id=? AND school_id=?').get(input.enrollmentId,old.id,sid);if(!e)fail('لا يوجد قيد سنوي لهذا الطالب');
  const payload={id:e.id,token:input.enrollmentToken,sectionId:e.section_id,fileNumber:e.file_number,formNumber:e.form_number,classification:e.classification||'',reason:'تعديل مباشر من جدول الطلاب: '+field};
  if(field==='section_name')payload.sectionId=resolveCatalogSection(db,uid,sid,old,e,input.value);
  else payload[{section_id:'sectionId',file_number:'fileNumber',form_number:'formNumber',classification:'classification'}[field]]=input.value;
  correctEnrollment(db,uid,sid,payload);
 }else{
  const payload={...old,id:old.id,name:old.name,fatherName:old.father_name,gender:old.gender,birthDate:old.birth_date,guardianId:old.guardian_id,relationship:old.relationship,active:!!old.active,reason:'تعديل مباشر من جدول الطلاب: '+field};
  if(field==='nameParts')payload.nameParts=input.value;
  else payload[{birth_date:'birthDate',guardian_id:'guardianId'}[field]||field]=input.value;
  saveStudent(db,uid,sid,payload);
 }
 const student=db.prepare('SELECT * FROM students WHERE id=?').get(old.id);return {id:old.id,token:studentEditToken(student)};
});}
