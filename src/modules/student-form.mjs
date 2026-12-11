import {saveStudent,saveEnrollment} from './students.mjs';
import {correctEnrollment} from './student-corrections.mjs';
import {transaction} from '../core/database.mjs';
import {actorFor} from '../core/access.mjs';
import {checkProfilePermission} from '../core/permission-policy.mjs';
import {workspaceScope,checkWorkspacePeriod} from '../core/workspace-scope.mjs';
import {DomainError} from '../core/errors.mjs';
const fail=m=>{throw new DomainError('INVALID_INPUT',m);};
export function saveStudentForm(db,uid,sid,input){return transaction(db,()=>{
 checkProfilePermission(db,actorFor(db,uid),'students.write');
 const annual=input.annualEnrollment;
 if(annual!==undefined){
  checkProfilePermission(db,actorFor(db,uid),'enrollments.write');
  if(!annual||typeof annual!=='object'||Array.isArray(annual))fail('بيانات التسجيل السنوي غير صحيحة');
  const scope=workspaceScope.getStore();if(!scope||scope.userId!==uid||scope.schoolId!==sid||!scope.branchId||scope.periodId!==annual.periodId)fail('حدد الفرع والعام الدراسي الصحيحين');
  checkWorkspacePeriod(db,annual.periodId);
  if(!annual.sectionId||!['new','promoted','repeating'].includes(annual.classification))fail('اختر الصف والشعبة وحالة التسجيل');
  if(annual.id){const current=db.prepare('SELECT student_id,period_id FROM student_enrollments WHERE id=? AND school_id=?').get(annual.id,sid);if(!current||current.student_id!==input.id||current.period_id!==annual.periodId)fail('القيد لا يخص الطالب أو العام المحدد');}
  const student=input.id?db.prepare('SELECT branch_id FROM students WHERE id=? AND school_id=?').get(input.id,sid):null;
  if((student?student.branch_id:input.branchId)!==scope.branchId)fail('اختر فرع الطالب أولًا');
 }
 const id=saveStudent(db,uid,sid,input);
 if(annual){if(annual.id)correctEnrollment(db,uid,sid,{...annual,reason:input.reason});else saveEnrollment(db,uid,sid,{...annual,studentId:id});}
 return id;
});}
