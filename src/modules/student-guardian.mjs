import {actorFor,requireRole,requireSchool,requireBranch} from '../core/access.mjs';
import {checkProfilePermission} from '../core/permission-policy.mjs';
import {workspaceScope} from '../core/workspace-scope.mjs';
import {transaction} from '../core/database.mjs';
import {DomainError,requiredText} from '../core/errors.mjs';
import {saveGuardian,saveStudent,studentEditToken} from './students.mjs';
import {linkGuardianAccount} from './guardian-accounts.mjs';
const fail=message=>{throw new DomainError('INVALID_INPUT',message);};
const nameKey=value=>String(value).normalize('NFKC').replace(/[\u064b-\u065f\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/\s+/g,' ').trim().toLowerCase();

// A single transaction creates/selects the guardian, links the student and optionally
// links the financial account. Unrelated student fields and balances are preserved.
export function saveStudentGuardian(db,uid,sid,input){return transaction(db,()=>{
 const actor=actorFor(db,uid);requireRole(actor,['platform_owner','school_admin','branch_manager','student_affairs']);requireSchool(actor,sid);checkProfilePermission(db,actor,'students.write');
 const context=workspaceScope.getStore();if(!context||context.userId!==uid||context.schoolId!==sid||!context.branchId)fail('حدد فرع المدرسة أولًا');
 requireBranch(db,actor,context.branchId);
 const student=input.studentId?db.prepare('SELECT * FROM students WHERE id=? AND school_id=? AND branch_id=?').get(input.studentId,sid,context.branchId):null;
 if(input.studentId&&!student)fail('الطالب غير متاح في الفرع الحالي');
 if(student&&input.token!==studentEditToken(student))fail('تغيرت بيانات الطالب؛ حدّث القائمة قبل ربط ولي الأمر');
 if(input.createAccount!==undefined&&typeof input.createAccount!=='boolean')fail('خيار الحساب المالي غير صحيح');
 if(input.createAccount)checkProfilePermission(db,actor,'finance.chart');
 if(input.guardianId&&input.name)fail('اختر ولي أمر موجودًا أو اكتب اسمًا جديدًا');
 let guardian;
 if(input.guardianId){guardian=db.prepare('SELECT * FROM guardians WHERE id=? AND school_id=? AND branch_id=? AND active=1').get(input.guardianId,sid,context.branchId);if(!guardian)fail('اختر ولي أمر نشطًا من الفرع الحالي');}
 else{
  const name=requiredText(input.name,'اكتب اسم ولي الأمر');
  if(db.prepare('SELECT name FROM guardians WHERE school_id=? AND branch_id=?').all(sid,context.branchId).some(g=>nameKey(g.name)===nameKey(name)))fail('يوجد ولي أمر بهذا الاسم؛ اختره من القائمة بدل تكراره، أو راجع حالته إن كان غير نشط');
  const id=saveGuardian(db,uid,sid,{name,branchId:context.branchId,active:true});guardian=db.prepare('SELECT * FROM guardians WHERE id=?').get(id);
 }
 if(input.relationship!==undefined&&typeof input.relationship!=='string')fail('صلة ولي الأمر غير صحيحة');
 if(student){const relationship=requiredText(input.relationship?.trim()||student.relationship?.trim()||'ولي أمر','حدد صلة ولي الأمر بالطالب');saveStudent(db,uid,sid,{...student,id:student.id,fatherName:student.father_name,birthDate:student.birth_date,active:!!student.active,guardianId:guardian.id,relationship,reason:'اختيار أو إضافة ولي الأمر من بيانات الطالب'});}
 if(input.createAccount)linkGuardianAccount(db,uid,sid,{guardianId:guardian.id,accountId:input.accountId||undefined});
 guardian=db.prepare('SELECT g.*,a.code AS account_code,a.name AS account_name,ga.account_id FROM guardians g LEFT JOIN guardian_accounts ga ON ga.guardian_id=g.id LEFT JOIN accounts a ON a.id=ga.account_id WHERE g.id=?').get(guardian.id);
 const saved=student?db.prepare('SELECT * FROM students WHERE id=?').get(student.id):null;
 return {guardian,student:saved?{...saved,edit_token:studentEditToken(saved)}:null};
});}
