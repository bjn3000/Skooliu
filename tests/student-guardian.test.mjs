import test from 'node:test';import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';import {initializeChart} from '../src/modules/accounts.mjs';import {saveStudentGuardian} from '../src/modules/student-guardian.mjs';import {saveGuardian,saveStudent,studentEditToken} from '../src/modules/students.mjs';import {workspaceScope} from '../src/core/workspace-scope.mjs';import {createUser} from '../src/modules/organization.mjs';import {routePermission} from '../src/core/permission-policy.mjs';
const read=f=>f.db.prepare('SELECT * FROM students WHERE id=?').get(f.student);
const payload=f=>({studentId:f.student,token:studentEditToken(read(f)),relationship:'الأب'});
const snapshot=f=>Object.fromEntries(['students','guardians','guardian_accounts','accounts','audit_events'].map(t=>[t,f.db.prepare('SELECT * FROM '+t+' ORDER BY rowid').all()]));
test('a second student can select the existing guardian without a previously recorded relationship or duplicate account',()=>{
 const f=fixture();try{initializeChart(f.db,f.owner,f.sid);workspaceScope.run(f.context,()=>{
  const first=saveStudentGuardian(f.db,f.uid,f.sid,{...payload(f),name:'ولي أمر الأخوين',createAccount:true});
  const sibling=saveStudent(f.db,f.uid,f.sid,{name:'الطالب الثاني',branchId:f.bid});const before=f.db.prepare('SELECT * FROM students WHERE id=?').get(sibling);assert.equal(before.relationship,'');
  const linked=saveStudentGuardian(f.db,f.uid,f.sid,{studentId:sibling,token:studentEditToken(before),guardianId:first.guardian.id,relationship:''});
  assert.equal(linked.student.guardian_id,first.guardian.id);assert.equal(linked.student.relationship,'ولي أمر');assert.equal(linked.guardian.account_id,first.guardian.account_id);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM guardians').get().n,1);assert.equal(f.db.prepare('SELECT COUNT(*) n FROM guardian_accounts').get().n,1);
  const updated=saveStudentGuardian(f.db,f.uid,f.sid,{studentId:sibling,token:linked.student.edit_token,guardianId:first.guardian.id,relationship:'الأب'});assert.equal(updated.student.relationship,'الأب');
 });}finally{f.db.close();}
});
test('quick guardian saves and links atomically, preserves other student fields and shares an existing guardian',()=>{
 const f=fixture();try{initializeChart(f.db,f.owner,f.sid);workspaceScope.run(f.context,()=>{
  saveStudent(f.db,f.uid,f.sid,{id:f.student,nameParts:['محمد','أحمد','سالم','عمر','التجريبي'],phone:'0777123456',active:true});const before=read(f);
  const r=saveStudentGuardian(f.db,f.uid,f.sid,{...payload(f),name:'أحمد سالم عمر التجريبي',createAccount:true});assert.ok(r.guardian.account_id);assert.equal(r.student.guardian_id,r.guardian.id);
  const after=read(f);for(const key of Object.keys(before).filter(k=>!['guardian_id','relationship'].includes(k)))assert.deepEqual(after[key],before[key],key);
  const second=saveStudent(f.db,f.uid,f.sid,{name:'طالب آخر',branchId:f.bid});const s=f.db.prepare('SELECT * FROM students WHERE id=?').get(second);
  saveStudentGuardian(f.db,f.uid,f.sid,{studentId:second,token:studentEditToken(s),guardianId:r.guardian.id,relationship:'الأب'});assert.equal(f.db.prepare('SELECT COUNT(*) n FROM students WHERE guardian_id=?').get(r.guardian.id).n,2);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM guardian_accounts').get().n,1);for(const table of ['receipts','daily_lines','opening_lines'])assert.equal(f.db.prepare('SELECT COUNT(*) n FROM '+table).get().n,0);
  assert.equal(routePermission('POST','/api/schools/'+f.sid+'/student-guardian'),'students.write');
 });}finally{f.db.close();}
});
test('quick guardian rejects duplicates, stale students, wrong branch, invalid relationships and failed account links without partial writes',()=>{
 const f=fixture();try{initializeChart(f.db,f.owner,f.sid);workspaceScope.run(f.context,()=>{
  const first=saveStudentGuardian(f.db,f.uid,f.sid,{...payload(f),name:'أحمد علي',createAccount:true});
  for(const input of [{...payload(f),name:'احمد   علي'},{...payload(f),name:'ولي آخر',token:'stale'},{...payload(f),name:'ولي آخر',createAccount:true,accountId:'missing'}]){const before=snapshot(f);assert.throws(()=>saveStudentGuardian(f.db,f.uid,f.sid,input));assert.deepEqual(snapshot(f),before);}
  const otherBranch=f.db.prepare('SELECT id FROM branches WHERE school_id=? AND id<>?').get(f.sid,f.bid).id;
  const outside=saveGuardian(f.db,f.owner,f.sid,{name:'ولي خارج الفرع',branchId:otherBranch});const before=snapshot(f);assert.throws(()=>saveStudentGuardian(f.db,f.uid,f.sid,{...payload(f),guardianId:outside}));assert.deepEqual(snapshot(f),before);
  assert.throws(()=>saveStudentGuardian(f.db,f.uid,f.sid,{...payload(f),guardianId:first.guardian.id,name:'اسم آخر'}));
 });
 const staff=createUser(f.db,f.owner,{schoolId:f.sid,branchId:f.bid,name:'شؤون الطلاب',role:'student_affairs'});
 workspaceScope.run({...f.context,userId:staff},()=>{const before=snapshot(f);assert.throws(()=>saveStudentGuardian(f.db,staff,f.sid,{...payload(f),name:'ولي غير محفوظ',createAccount:true}));assert.deepEqual(snapshot(f),before);const result=saveStudentGuardian(f.db,staff,f.sid,{...payload(f),name:'ولي مسموح',createAccount:false});assert.equal(result.guardian.account_id,null);});
 assert.throws(()=>saveStudentGuardian(f.db,f.uid,f.sid,{...payload(f),name:'بدون فرع'}));
 }finally{f.db.close();}
});
