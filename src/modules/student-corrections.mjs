import {checkProfilePermission} from '../core/permission-policy.mjs';
import {randomUUID,createHash} from 'node:crypto';
import {actorFor,requireRole,requireSchool,requireBranch} from '../core/access.mjs';
import {checkWorkspacePeriod,workspaceScope} from '../core/workspace-scope.mjs';
import {DomainError} from '../core/errors.mjs';
import {transaction} from '../core/database.mjs';
const fail=m=>{throw new DomainError('INVALID_INPUT',m);};
export const enrollmentCorrectionToken=e=>createHash('sha256').update(JSON.stringify(e)).digest('hex');
export function correctEnrollment(db,uid,sid,input){return transaction(db,()=>{checkProfilePermission(db,actorFor(db,uid),'enrollments.write');
 const actor=actorFor(db,uid);requireRole(actor,['platform_owner','school_admin','branch_manager','student_affairs']);requireSchool(actor,sid);
 const old=db.prepare('SELECT * FROM student_enrollments WHERE id=? AND school_id=?').get(input.id,sid);if(!old)fail('القيد غير متاح');
 checkWorkspacePeriod(db,old.period_id);
 const student=db.prepare('SELECT * FROM students WHERE id=? AND school_id=?').get(old.student_id,sid);requireBranch(db,actor,student.branch_id);
 const ctx=workspaceScope.getStore();if(ctx?.branchId&&ctx.branchId!==student.branch_id)fail('اختر فرع الطالب أولًا');
 if(!db.prepare("SELECT id FROM school_periods WHERE id=? AND school_id=? AND kind='academic' AND state='active'").get(old.period_id,sid))fail('السنة الدراسية غير مفعلة');
 if(typeof input.reason!=='string'||input.reason.trim().length<5||input.reason.length>1000)fail('اكتب سبب التصحيح');
 if(input.token!==enrollmentCorrectionToken(old))fail('تغير القيد؛ أعد فتحه قبل التعديل');
 const section=db.prepare('SELECT * FROM academic_sections WHERE id=? AND school_id=? AND period_id=? AND branch_id=? AND active=1').get(input.sectionId,sid,old.period_id,student.branch_id);if(!section)fail('اختر صفًا وشعبة من فرع الطالب والسنة نفسها');
 const previous=db.prepare('SELECT * FROM academic_sections WHERE id=?').get(old.section_id);
 const gradeChanged=previous?.grade_code!==section.grade_code;
 if(gradeChanged){
  const marked=['monthly_marks','term_exam_marks'].some(t=>db.prepare('SELECT 1 FROM '+t+' WHERE enrollment_id=? LIMIT 1').get(old.id));
  const requests=db.prepare('SELECT rows_json FROM grade_change_requests WHERE school_id=? AND period_id=?').all(sid,old.period_id).some(r=>JSON.parse(r.rows_json).some(x=>x.enrollmentId===old.id));
  if(marked||requests)fail('للطالب درجات أو طلبات تعديل مرتبطة بصفه الحالي؛ يلزم مراجعة مطابقة المواد قبل تغيير الصف. يمكن تغيير الشعبة داخل الصف نفسه.');
 }
 const file=String(input.fileNumber??'').trim(),form=String(input.formNumber??'').trim();if(!file||!form||file.length>50||form.length>50)fail('رقم الملف والاستمارة مطلوبان وبحد أقصى 50 حرفًا');
 if(db.prepare('SELECT id FROM student_enrollments WHERE school_id=? AND period_id=? AND file_number=? AND id<>?').get(sid,old.period_id,file,old.id))fail('رقم الملف مستخدم لطالب آخر');
 if(!['','new','promoted','repeating'].includes(input.classification??''))fail('تصنيف القيد غير صحيح');
 db.prepare('UPDATE student_enrollments SET section_id=?,file_number=?,form_number=?,classification=? WHERE id=?').run(section.id,file,form,input.classification||null,old.id);
 if(gradeChanged){db.prepare('DELETE FROM enrollment_subjects WHERE enrollment_id=?').run(old.id);for(const s of db.prepare('SELECT subject_name,kind FROM subject_plans WHERE school_id=? AND period_id=? AND grade_code=? AND kind IN(1,2)').all(sid,old.period_id,section.grade_code))db.prepare('INSERT INTO enrollment_subjects(enrollment_id,subject_name,kind,subject_number) VALUES(?,?,?,?)').run(old.id,s.subject_name,s.kind,db.prepare('SELECT number FROM subject_catalog WHERE school_id=? AND name=?').get(sid,s.subject_name)?.number??null);}
 const after=db.prepare('SELECT * FROM student_enrollments WHERE id=?').get(old.id);if(JSON.stringify(after)===JSON.stringify(old))fail('لا توجد تعديلات للحفظ');
 db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,student.branch_id,uid,'student.enrollment.corrected',old.id,JSON.stringify({reason:input.reason.trim(),before:old,after,previousClass:previous?previous.grade_name+' / '+previous.section_name:null,newClass:section.grade_name+' / '+section.section_name}),new Date().toISOString());
 return {id:old.id,token:enrollmentCorrectionToken(after)};
});}
