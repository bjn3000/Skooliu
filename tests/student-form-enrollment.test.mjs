import test from 'node:test';import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {saveStudentForm} from '../src/modules/student-form.mjs';import {saveAcademicSection,studentDirectory,nextStudentFileNumber,studentNumberSuggestions} from '../src/modules/students.mjs';import {enrollmentCorrectionToken} from '../src/modules/student-corrections.mjs';import {saveMonthlyMarks} from '../src/modules/monthly-marks.mjs';
test('student form enrollment is atomic, scoped, conflict checked and preserves marks on section changes',()=>{const f=fixture();try{workspaceScope.run(f.context,()=>{
 const b=saveAcademicSection(f.db,f.uid,f.sid,{branchId:f.bid,periodId:f.p.id,gradeCode:'2',gradeName:'الثاني',sectionName:'ب'}),third=saveAcademicSection(f.db,f.uid,f.sid,{branchId:f.bid,periodId:f.p.id,gradeCode:'3',gradeName:'الثالث',sectionName:'أ'});
 const current=()=>f.db.prepare('SELECT * FROM student_enrollments WHERE id=?').get(f.eid),annual=()=>{const e=current();return {id:e.id,token:enrollmentCorrectionToken(e),periodId:f.p.id,sectionId:e.section_id,classification:e.classification||'new',fileNumber:e.file_number,formNumber:e.form_number};};
 const before=f.db.prepare('SELECT * FROM students WHERE id=?').get(f.student);assert.throws(()=>saveStudentForm(f.db,f.uid,f.sid,{id:f.student,name:'اسم لا يحفظ',annualEnrollment:{...annual(),sectionId:'outside'},reason:'اختبار تصحيح'}));assert.deepEqual(f.db.prepare('SELECT * FROM students WHERE id=?').get(f.student),before);
 saveMonthlyMarks(f.db,f.uid,f.sid,{sectionId:f.section,subjectName:'الرياضيات',month:'1',rows:[{enrollmentId:f.eid,revision:0,values:[1,2,3,4]}]});const marks=f.db.prepare('SELECT * FROM monthly_marks').all();const stale=annual();saveStudentForm(f.db,f.uid,f.sid,{id:f.student,name:before.name,reason:'نقل إلى شعبة ب',annualEnrollment:{...annual(),sectionId:b,classification:'repeating'}});assert.equal(current().section_id,b);assert.equal(current().classification,'repeating');assert.deepEqual(f.db.prepare('SELECT * FROM monthly_marks').all(),marks);
 assert.throws(()=>saveStudentForm(f.db,f.uid,f.sid,{id:f.student,name:'لا يحفظ',reason:'اختبار تعارض',annualEnrollment:{...stale,sectionId:f.section}}),/تغير القيد/);assert.equal(f.db.prepare('SELECT name FROM students WHERE id=?').get(f.student).name,before.name);
 assert.throws(()=>saveStudentForm(f.db,f.uid,f.sid,{id:f.student,name:'لا يحفظ',reason:'نقل صف مختلف',annualEnrollment:{...annual(),sectionId:third}}),/درجات أو طلبات/);
 assert.throws(()=>saveStudentForm(f.db,f.uid,f.sid,{name:'طالب خاطئ',branchId:f.bid,annualEnrollment:{...annual()}}),/القيد لا يخص/);
 const id=saveStudentForm(f.db,f.uid,f.sid,{name:'طالب جديد',branchId:f.bid,annualEnrollment:{periodId:f.p.id,sectionId:b,classification:'new',fileNumber:'0042',formNumber:'0043'}});const e=f.db.prepare('SELECT * FROM student_enrollments WHERE student_id=?').get(id);assert.equal(e.section_id,b);assert.equal(e.file_number,'0042');
 assert.throws(()=>saveStudentForm(f.db,f.uid,f.sid,{id:f.student,name:before.name,reason:'تجربة تكرار الملف',annualEnrollment:{...annual(),fileNumber:'٤٢'}}),/رقم الملف مستخدم/);
 const n=f.db.prepare('SELECT COUNT(*) n FROM students').get().n;assert.throws(()=>saveStudentForm(f.db,f.uid,f.sid,{name:'مكرر',branchId:f.bid,annualEnrollment:{periodId:f.p.id,sectionId:b,classification:'new',fileNumber:'0042',formNumber:'9'}}));assert.equal(f.db.prepare('SELECT COUNT(*) n FROM students').get().n,n);
 });}finally{f.db.close();}});

test('new students keep both manual enrollment identifiers and get sequential school numbers',()=>{
 const f=fixture();
 try{workspaceScope.run(f.context,()=>{
  const next=f.db.prepare('SELECT MAX(number)+1 AS n FROM students WHERE school_id=?').get(f.sid).n;
  const create=(name,fileNumber,formNumber)=>saveStudentForm(f.db,f.uid,f.sid,{
   name,branchId:f.bid,number:999999,annualEnrollment:{periodId:f.p.id,sectionId:f.section,classification:'new',fileNumber,formNumber}
  });
  const read=id=>f.db.prepare('SELECT s.number,e.file_number,e.form_number FROM students s JOIN student_enrollments e ON e.student_id=s.id WHERE s.id=?').get(id);
  const first=read(create('تجربة أولى','00701','00123'));
  assert.equal(first.number,next);
  assert.equal(first.file_number,'00701');
  assert.equal(first.form_number,'00123');
  assert.throws(()=>create('ملف مكرر','00701','00456'),/رقم الملف مستخدم/);
  assert.throws(()=>create('استمارة ناقصة','00702',''),/رقم الاستمارة/);
  const second=read(create('تجربة ثانية','00702','00456'));
  assert.equal(second.number,next+1);
  assert.equal(second.file_number,'00702');
  assert.equal(second.form_number,'00456');
 });}finally{f.db.close();}
});

test('new student file suggestion is scoped, optional and allocated only on successful registration',()=>{
 const f=fixture();
 try{workspaceScope.run(f.context,()=>{
  const args=[f.db,f.uid,f.sid];
  const hint=()=>studentDirectory(...args).nextFileNumber;
  const create=(name,formNumber,fileNumber='')=>saveStudentForm(...args,{name,branchId:f.bid,
   annualEnrollment:{periodId:f.p.id,sectionId:f.section,classification:'new',formNumber,fileNumber,autoFileNumber:true}
  });
  const file=id=>f.db.prepare('SELECT file_number FROM student_enrollments WHERE student_id=?').get(id)?.file_number;
  assert.equal(hint(),'2');
  assert.equal(nextStudentFileNumber(f.db,f.sid,'another-year'),'1');
  assert.equal(nextStudentFileNumber(f.db,'another-school',f.p.id),'1');
  assert.equal(file(saveStudentForm(...args,{name:'طالب دون تسجيل',branchId:f.bid})),undefined);
  assert.equal(hint(),'2');
  assert.equal(file(create('طالب يدوي','31','01266')),'01266');
  create('ملف نصي','32','ملف-9000');
  const first=hint(),second=hint();
  assert.equal(first,'01267');assert.equal(first,second);
  assert.throws(()=>create('ناقص',''),/رقم الاستمارة/);
  assert.equal(hint(),first);
  assert.equal(file(create('تلقائي أول','33')),first);
  assert.equal(file(create('تلقائي ثان','34')),'01268');
  assert.throws(()=>create('مكرر','35',first),/رقم الملف مستخدم/);
  create('ملف عربي','36','١٢٩٩');
  assert.equal(hint(),'1300');
  create('ملف كبير','37','10000000000000000001');
  assert.equal(hint(),'10000000000000000002');
  assert.equal(studentDirectory(...args,{viewBranch:'all'}).nextFileNumber,null);
 });}finally{f.db.close();}
});

test('new student form numbers use an independent sequence and accept repeated manual numbers without reusing file numbers',()=>{
 const f=fixture();
 try{workspaceScope.run(f.context,()=>{
  const args=[f.db,f.uid,f.sid];
  const hint=()=>studentDirectory(...args).nextFormNumber;
  const create=(name,formNumber='',fileNumber='')=>saveStudentForm(...args,{name,branchId:f.bid,
   annualEnrollment:{periodId:f.p.id,sectionId:f.section,classification:'new',formNumber,fileNumber,autoFileNumber:true,autoFormNumber:true}
  });
  const read=id=>f.db.prepare('SELECT form_number,file_number FROM student_enrollments WHERE student_id=?').get(id);
  assert.equal(hint(),'2');
  assert.equal(studentDirectory(...args,{viewBranch:'all'}).nextFormNumber,null);
  assert.equal(read(create('يدوي','۰۰۴۹','300')).form_number,'۰۰۴۹');
  const first=hint(),second=hint();
  assert.equal(first,'0050');assert.equal(second,first);
  const a=read(create('أول')),b=read(create('ثان'));
  assert.equal(a.form_number,first);assert.equal(b.form_number,'0051');
  assert.equal(a.file_number,'301');assert.equal(b.file_number,'302');
  const count=()=>f.db.prepare('SELECT COUNT(*) n FROM students').get().n;
  const previous=count();
  for(const duplicate of ['0050','50','٠٥٠',' ۰۰۵۰ ','49'])assert.equal(read(create('مكرر',duplicate)).form_number,duplicate.trim());
  for(const file of ['302','00302','٣٠٢','۰۰۳۰۲'])assert.throws(()=>create('ملف مكرر','0050',file),/رقم الملف مستخدم/);
  assert.equal(count(),previous+5);assert.equal(hint(),'0052');
  assert.equal(read(create('مرجع نصي','A-999')).form_number,'A-999');
  assert.equal(hint(),'0052');
  assert.equal(read(create('مرجع مكرر','A-999')).form_number,'A-999');
  assert.equal(read(create('ملف يدوي','','601')).form_number,'0052');
  create('تسلسل كبير','10000000000000000001');
  assert.equal(hint(),'10000000000000000002');
  assert.equal(studentNumberSuggestions(f.db,f.sid,'other-year').nextFormNumber,'1');
  assert.equal(studentNumberSuggestions(f.db,'other-school',f.p.id).nextFormNumber,'1');
 });}finally{f.db.close();}
});

test('imported previous files are scoped to the selected year and independent of annual enrollment',()=>{
 const f=fixture();
 try{
  const {db,uid,sid,student,context}=f;
  const read=()=>studentDirectory(db,uid,sid).students;
  const enrollments=()=>db.prepare('SELECT * FROM student_enrollments').all();
  const original=enrollments();
  const other=workspaceScope.run(context,()=>saveStudentForm(db,uid,sid,{name:'طالب غير مقيد',branchId:f.bid}));
  const add=db.prepare('INSERT INTO student_previous_files(student_id,period_id,previous_file_number) VALUES(?,?,?)');
  add.run(student,f.p.id,'0050');add.run(other,f.p.id,'100');
  assert.throws(()=>add.run(student,f.p.id,'999'),/UNIQUE/);
  workspaceScope.run(context,()=>{
   const list=read();
   assert.equal(list.find(s=>s.id===student).previous_file_number,'0050');
   assert.equal(list.find(s=>s.id===other).previous_file_number,'100');
   assert.equal(studentDirectory(db,uid,sid).nextFileNumber,'2');
  });
  workspaceScope.run({...context,periodId:'unrelated'},()=>assert.ok(read().every(s=>!s.previous_file_number)));
  assert.deepEqual(enrollments(),original);
 }finally{f.db.close();}
});

test('existing students get file and form suggestions on first annual registration only',()=>{
 const f=fixture();
 try{workspaceScope.run(f.context,()=>{
  const args=[f.db,f.uid,f.sid],annual={periodId:f.p.id,sectionId:f.section,classification:'promoted',
   fileNumber:'',formNumber:'',autoFileNumber:true,autoFormNumber:true};
  const make=name=>saveStudentForm(...args,{branchId:f.bid,name});
  const id=make('طالب سابق'),second=make('طالب ثان');
  const number=()=>f.db.prepare('SELECT number FROM students WHERE id=?').get(id).number;
  const original=number();
  const read=student=>f.db.prepare('SELECT file_number,form_number FROM student_enrollments WHERE student_id=? AND period_id=?').get(student,f.p.id);
  f.db.prepare('INSERT INTO student_previous_files VALUES(?,?,?)').run(id,f.p.id,'0090');
  const save=(student,annualEnrollment)=>saveStudentForm(...args,{id:student,name:'طالب سابق',active:true,annualEnrollment});
  save(id,undefined);assert.equal(read(id),undefined);
  assert.throws(()=>save(id,{...annual,fileNumber:'001'}),/رقم الملف مستخدم/);
  assert.equal(read(id),undefined);
  save(second,{...annual,formNumber:'1'});
  assert.deepEqual({...read(second)},{file_number:'2',form_number:'1'});
  save(id,annual);
  assert.deepEqual({...read(id)},{file_number:'3',form_number:'2'});
  assert.equal(number(),original);
  assert.equal(studentDirectory(...args).students.find(s=>s.id===id).previous_file_number,'0090');
  assert.throws(()=>save(id,annual),/مسجل في هذه السنة/);
  assert.deepEqual({...read(id)},{file_number:'3',form_number:'2'});
 });}finally{f.db.close();}
});
