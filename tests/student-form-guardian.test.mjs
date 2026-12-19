import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {initializeChart} from '../src/modules/accounts.mjs';
import {saveGuardian} from '../src/modules/students.mjs';
import {saveStudentForm} from '../src/modules/student-form.mjs';
import {createUser} from '../src/modules/organization.mjs';
import {saveAccessRole,assignAccessRole,accessOverview} from '../src/modules/access-control.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';

test('student form creates a guardian financial link atomically, shares it between siblings and posts no money',()=>{
 const f=fixture();try{initializeChart(f.db,f.owner,f.sid);workspaceScope.run(f.context,()=>{
  const save=input=>saveStudentForm(f.db,f.uid,f.sid,{branchId:f.bid,...input});
  const id=save({nameParts:['محمد','علي','سالم','عمر','التجريبي'],guardianId:'__father__',relationship:'الأب',guardianAccount:{}});
  const guardian=f.db.prepare('SELECT guardian_id FROM students WHERE id=?').get(id).guardian_id;
  const account=f.db.prepare('SELECT account_id FROM guardian_accounts WHERE guardian_id=?').get(guardian).account_id;
  const sibling=save({name:'طالب آخر',guardianId:guardian,relationship:'الأب',guardianAccount:{}});
  assert.equal(f.db.prepare('SELECT guardian_id FROM students WHERE id=?').get(sibling).guardian_id,guardian);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM guardian_accounts WHERE guardian_id=?').get(guardian).n,1);
  assert.equal(f.db.prepare('SELECT account_id FROM guardian_accounts WHERE guardian_id=?').get(guardian).account_id,account);
  for(const table of ['receipts','daily_lines','opening_lines'])assert.equal(f.db.prepare('SELECT COUNT(*) n FROM '+table).get().n,0);
  const fatherOnly=save({nameParts:['اسم','أب','بدون','ربط','مالي'],guardianId:'__father__',relationship:'الأب'});
  const profile=f.db.prepare('SELECT g.name,ga.account_id FROM students s JOIN guardians g ON g.id=s.guardian_id LEFT JOIN guardian_accounts ga ON ga.guardian_id=g.id WHERE s.id=?').get(fatherOnly);
  assert.equal(profile.name,'أب بدون ربط مالي');
  assert.equal(profile.account_id,null);
  const noLink=save({name:'طالب بلا حساب',relationship:'الأب',guardianId:saveGuardian(f.db,f.uid,f.sid,{name:'ولي أمر بلا حساب',branchId:f.bid})});
  assert.equal(f.db.prepare('SELECT ga.account_id FROM students s LEFT JOIN guardian_accounts ga ON ga.guardian_id=s.guardian_id WHERE s.id=?').get(noLink).account_id,null);
 });}finally{f.db.close();}
});

test('failed guardian account link rolls back student, new guardian and annual enrollment; respects permission and branch scope',()=>{
 const f=fixture();try{initializeChart(f.db,f.owner,f.sid);const snapshot=()=>Object.fromEntries(['students','guardians','student_enrollments','guardian_accounts','accounts','audit_events'].map(t=>[t,f.db.prepare('SELECT * FROM '+t+' ORDER BY rowid').all()]));
 workspaceScope.run(f.context,()=>{
  const before=snapshot();
  assert.throws(()=>saveStudentForm(f.db,f.uid,f.sid,{branchId:f.bid,nameParts:['محمد','ولي','أمر','غير','محفوظ'],guardianId:'__father__',relationship:'الأب',guardianAccount:{accountId:'wrong'},annualEnrollment:{periodId:f.p.id,sectionId:f.section,classification:'new',fileNumber:'999',formNumber:'999'}}));
  assert.deepEqual(snapshot(),before);
  assert.throws(()=>saveStudentForm(f.db,f.uid,f.sid,{id:f.student,name:'لا يحفظ',guardianAccount:{}}),/اختر ولي الأمر/);
  assert.deepEqual(snapshot(),before);
  const outside=saveGuardian(f.db,f.owner,f.sid,{name:'خارج الفرع'});const beforeOutside=snapshot();
  assert.throws(()=>saveStudentForm(f.db,f.uid,f.sid,{id:f.student,name:'لا يحفظ',guardianId:outside,relationship:'الأب',guardianAccount:{}}));assert.deepEqual(snapshot(),beforeOutside);
 });
 const staff=createUser(f.db,f.owner,{schoolId:f.sid,branchId:f.bid,name:'موظف',role:'student_affairs'});
 const role=saveAccessRole(f.db,f.uid,f.sid,{name:'بيانات الطلاب فقط',baseRole:'student_affairs',permissions:['students.read','students.write'],reason:'اختبار منع ربط الحساب'});
 const user=accessOverview(f.db,f.uid,f.sid).users.find(u=>u.id===staff);
 assignAccessRole(f.db,f.uid,f.sid,{userId:staff,userToken:user.token,roleId:role.id,roleToken:role.token,branchId:f.bid,reason:'اختبار الصلاحيات'});
 workspaceScope.run({...f.context,userId:staff},()=>{const before=snapshot();assert.throws(()=>saveStudentForm(f.db,staff,f.sid,{id:f.student,name:'لا يحفظ',guardianAccount:{}}),/غير مسموحة/);assert.deepEqual(snapshot(),before);saveStudentForm(f.db,staff,f.sid,{id:f.student,name:'مسموح بدون ربط مالي'});});
 }finally{f.db.close();}
});
