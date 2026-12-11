import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {studentRecords,studentRecordDetail,saveStudentRecord,saveStudentDelivery,documentRequirements,saveDocumentRequirements} from '../src/modules/student-records.mjs';
import {createSchool,createUser,requestBranch,activateBranch} from '../src/modules/organization.mjs';
import {saveStudent} from '../src/modules/students.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {schoolResetPreview,resetSchoolData} from '../src/modules/school-reset.mjs';
const input=()=>({revision:0,reason:'استلام وثائق من ولي الأمر',documents:{birth:{state:'received',date:'2026-11-25',note:'الأصل'},photos:{state:'missing'}},previousStudy:{9:{school:'المدرسة السابقة',governorate:'حضرموت',district:'المكلا',year:'2024/2025',seatNumber:'123'}},notes:'مراجعة الملف'});

test('documents preserve unknown status, prior study, audit and optimistic revisions without altering student or archive',()=>{
 const f=fixture();try{
  const before=f.db.prepare('SELECT * FROM students WHERE id=?').get(f.student);
  assert.equal(studentRecords(f.db,f.uid,f.sid).rows[0].missing[0].state,'unknown');
  const result=saveStudentRecord(f.db,f.uid,f.sid,f.student,input());
  assert.equal(result.file.previousStudy['9'].school,'المدرسة السابقة');assert.deepEqual(result.missing.map(d=>d.key),['photos']);
  assert.equal(result.history.length,1);assert.equal(result.history[0].detail.before.revision,0);assert.equal(result.history[0].detail.after.revision,1);
  assert.throws(()=>saveStudentRecord(f.db,f.uid,f.sid,f.student,input()),/تغير/);
  const next=input();next.revision=1;next.documents.photos={state:'not_required',note:'إعفاء موثق'};
  assert.equal(saveStudentRecord(f.db,f.uid,f.sid,f.student,next).complete,true);
  assert.deepEqual(f.db.prepare('SELECT * FROM students WHERE id=?').get(f.student),before);
  assert.equal(f.db.prepare('SELECT count(*) n FROM certificate_archive').get().n,0);
  assert.throws(()=>f.db.prepare("UPDATE audit_events SET details='{}' WHERE action='student.documents.updated'").run(),/immutable/);
 }finally{f.db.close();}
});
test('documents reject invalid values and enforce schools, branches and roles',()=>{
 const f=fixture();try{
  for(const change of [{reason:''},{documents:{invalid:{state:'received'}}},{documents:{birth:{state:'unknown',date:'2026-11-25'}}},{documents:{birth:{state:'received',date:'2026-02-30'}}},{previousStudy:{12:{school:'x'}}}])assert.throws(()=>saveStudentRecord(f.db,f.uid,f.sid,f.student,{...input(),...change}));
  assert.equal(studentRecordDetail(f.db,f.uid,f.sid,f.student).file.revision,0);
  const other=createSchool(f.db,f.owner,{name:'Other'});assert.throws(()=>studentRecordDetail(f.db,f.uid,other,f.student));
  const accountant=createUser(f.db,f.owner,{schoolId:f.sid,name:'Accountant',role:'general_accountant'});assert.throws(()=>studentRecords(f.db,accountant,f.sid));assert.throws(()=>saveStudentRecord(f.db,accountant,f.sid,f.student,input()));
  const second=requestBranch(f.db,f.owner,f.sid,{name:'Second'});activateBranch(f.db,f.owner,second,'ok');
  const otherStudent=saveStudent(f.db,f.owner,f.sid,{name:'Other student',branchId:second});
  const staff=createUser(f.db,f.owner,{schoolId:f.sid,branchId:f.bid,name:'Staff',role:'student_affairs'});
  assert.equal(studentRecords(f.db,staff,f.sid).rows.length,1);assert.throws(()=>studentRecordDetail(f.db,staff,f.sid,otherStudent));
  workspaceScope.run(f.context,()=>assert.throws(()=>saveStudentRecord(f.db,f.uid,f.sid,otherStudent,input())));
 }finally{f.db.close();}
});
test('document requirement settings are school scoped, audited and restricted to administrators',()=>{
 const f=fixture();try{
  const staff=createUser(f.db,f.owner,{schoolId:f.sid,branchId:f.bid,name:'Staff',role:'student_affairs'});
  assert.equal(documentRequirements(f.db,staff,f.sid).canEdit,false);
  assert.throws(()=>saveDocumentRequirements(f.db,staff,f.sid,{revision:0,required:['grade9'],reason:'تعديل الوثائق المطلوبة'}));
  assert.throws(()=>saveDocumentRequirements(f.db,f.uid,f.sid,{revision:0,required:['grade9','grade9'],reason:'اختبار تكرار'}));
  saveDocumentRequirements(f.db,f.uid,f.sid,{revision:0,required:['grade9'],reason:'تحديد وثائق المدرسة'});
  assert.deepEqual(studentRecordDetail(f.db,f.uid,f.sid,f.student).missing.map(r=>r.key),['grade9']);
  assert.throws(()=>saveDocumentRequirements(f.db,f.uid,f.sid,{revision:0,required:[],reason:'طلب قديم'}));
  assert.equal(f.db.prepare("SELECT count(*) n FROM audit_events WHERE action='student.documents.policy'").get().n,1);
 }finally{f.db.close();}
});
test('delivery is tied to enrollment, checks dates and conflicts and creates no financial transactions',()=>{
 const f=fixture();try{
  const data={enrollmentId:f.eid,revision:0,books:'delivered',uniform:'pending',date:'2026-11-25',reason:'تسليم كتب الطالب',notes:''};
  assert.throws(()=>saveStudentDelivery(f.db,f.uid,f.sid,{...data,date:''}));
  workspaceScope.run(f.context,()=>saveStudentDelivery(f.db,f.uid,f.sid,data));
  assert.equal(studentRecords(f.db,f.uid,f.sid,{periodId:f.p.id}).rows[0].delivery.books,'delivered');
  assert.throws(()=>saveStudentDelivery(f.db,f.uid,f.sid,data),/تغير/);
  workspaceScope.run({...f.context,periodId:'wrong'},()=>assert.throws(()=>saveStudentDelivery(f.db,f.uid,f.sid,{...data,revision:1})));
  assert.equal(f.db.prepare('SELECT count(*) n FROM receipts').get().n,0);assert.equal(f.db.prepare('SELECT count(*) n FROM daily_entries').get().n,0);
  f.db.prepare("UPDATE school_periods SET state='closed' WHERE id=?").run(f.p.id);assert.throws(()=>saveStudentDelivery(f.db,f.uid,f.sid,{...data,revision:1}),/مغلقة/);
 }finally{f.db.close();}
});
test('authorized school reset includes new student dependents and preserves configuration and users',()=>{
 const f=fixture();try{
  saveStudentRecord(f.db,f.uid,f.sid,f.student,input());saveStudentDelivery(f.db,f.uid,f.sid,{enrollmentId:f.eid,revision:0,books:'pending',uniform:'pending',reason:'تسجيل المتابعة',date:''});
  const preview=schoolResetPreview(f.db,f.owner,f.sid);assert.ok(preview.groups.find(g=>g.key==='students').rows.some(r=>r.table==='student_document_files'&&r.count===1));
  resetSchoolData(f.db,f.owner,f.sid,{groups:['students','enrollments','grades','exams'],token:preview.token,confirmName:preview.school.name,reason:'اختبار تصفير بيانات الطلاب'},{backup:()=> 'test-only-backup'});
  assert.equal(f.db.prepare('SELECT count(*) n FROM student_document_files').get().n,0);assert.equal(f.db.prepare('SELECT count(*) n FROM student_deliveries').get().n,0);
  assert.ok(f.db.prepare('SELECT count(*) n FROM users').get().n>0);assert.equal(f.db.prepare('PRAGMA foreign_key_check').all().length,0);
 }finally{f.db.close();}
});
