import {restoreUniqueFormConstraint} from './legacy-enrollment-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {certificatePreview,certificateTeachers,saveCertificateTeachers} from '../src/modules/monthly-marks.mjs';
import {saveStudent} from '../src/modules/students.mjs';
import {updateSchool} from '../src/modules/schools.mjs';
import {openDatabase} from '../src/core/database.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('certificate identity uses saved surname and birthplace; school and section signatories persist',()=>{
 const f=fixture();try{
  saveStudent(f.db,f.owner,f.sid,{id:f.student,nameParts:['أحمد','محمد','عبدالله','سعيد','باعمر'],birth_place:'المكلا',birthDate:'2012-02-03',gender:'male',nationality:'يمني'});
  updateSchool(f.db,f.uid,f.sid,{profile:{governorate:'حضرموت',principalName:'مدير تجريبي',districtEducationDirector:'مسؤول المديرية',districtExamHead:'رئيس القسم'}});
  workspaceScope.run(f.context,()=>{
   assert.equal(certificateTeachers(f.db,f.uid,f.sid).rows[0].teacherName,'');
   saveCertificateTeachers(f.db,f.uid,f.sid,{rows:[{sectionId:f.section,teacherName:'مربي تجريبي',revision:0}]});
   const data=certificatePreview(f.db,f.uid,f.sid,{kind:'final',gradeFrom:'2',gradeTo:'2',sectionNames:['أ'],mode:'class'});
   assert.equal(data.certificates[0].student.certificateName,'أحمد محمد عبدالله سعيد');assert.equal(data.certificates[0].student.surname,'باعمر');assert.equal(data.certificates[0].student.birthPlace,'المكلا');assert.equal(data.certificates[0].student.teacherName,'مربي تجريبي');assert.equal(data.school.profile.principalName,'مدير تجريبي');
   assert.throws(()=>saveCertificateTeachers(f.db,f.uid,f.sid,{rows:[{sectionId:f.section,teacherName:'متعارض',revision:0}]}),/تغير/);
   assert.throws(()=>saveCertificateTeachers(f.db,f.uid,f.sid,{rows:[{sectionId:f.section,teacherName:'جديد',revision:1},{sectionId:'outside',teacherName:'خارجي',revision:0}]}),/غير متاح/);
   assert.equal(certificateTeachers(f.db,f.uid,f.sid).rows[0].teacherName,'مربي تجريبي');
  });
  workspaceScope.run({...f.context,branchId:'other'},()=>{assert.equal(certificateTeachers(f.db,f.uid,f.sid).rows.length,0);assert.throws(()=>saveCertificateTeachers(f.db,f.uid,f.sid,{rows:[{sectionId:f.section,teacherName:'خارج الفرع',revision:1}]}),/غير متاح/);});
  saveStudent(f.db,f.owner,f.sid,{id:f.student,name:'اسم محفوظ',gender:'male'});
  assert.equal(f.db.prepare('SELECT birth_place FROM students WHERE id=?').get(f.student).birth_place,'المكلا');
 }finally{f.db.close();}
});

test('version 64 creates an empty document register and preserves the enrollment',()=>{
 const f=fixture(),dir=mkdtempSync(join(tmpdir(),'skooliu-references-'));let upgraded;
 try{
  const before=f.db.prepare('SELECT * FROM student_enrollments').all();
  f.db.exec('DROP TABLE issued_document_references; PRAGMA user_version=64;');
  const path=join(dir,'before.sqlite');
  f.db.prepare('VACUUM INTO ?').run(path);
  upgraded=openDatabase(path);
  assert.equal(upgraded.prepare('PRAGMA user_version').get().user_version,69);
  assert.deepEqual(upgraded.prepare('SELECT * FROM issued_document_references').all(),[]);
  assert.deepEqual(upgraded.prepare('SELECT * FROM student_enrollments').all(),before);
  assert.deepEqual(upgraded.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{upgraded?.close();f.db.close();rmSync(dir,{recursive:true,force:true});}
});

test('version 47 upgrades additively and preserves existing student and enrollment rows',()=>{
 const f=fixture(),dir=mkdtempSync(join(tmpdir(),'skooliu-certificate-migration-'));let upgraded;
 try{
  restoreUniqueFormConstraint(f.db);
  f.db.exec('DROP TABLE exam_secret_numbers;DROP TABLE student_deliveries;DROP TABLE student_document_files;DROP TABLE certificate_archive_versions;DROP TABLE certificate_archive;DROP TABLE offline_operations;DROP TABLE offline_devices;DROP TABLE certificate_teachers;ALTER TABLE students DROP COLUMN birth_place;PRAGMA user_version=47;');
  const students=f.db.prepare('SELECT * FROM students').all(),enrollments=f.db.prepare('SELECT * FROM student_enrollments').all();
  const path=join(dir,'before.sqlite');f.db.exec("VACUUM INTO '"+path.replaceAll("'","''")+"'");
  upgraded=openDatabase(path);assert.equal(upgraded.prepare('PRAGMA user_version').get().user_version,69);
  const after=upgraded.prepare('SELECT * FROM students').all().map(({birth_place,...old})=>{assert.equal(birth_place,'');return {...old};});assert.deepEqual(after,students.map(s=>({...s})));assert.deepEqual(upgraded.prepare('SELECT * FROM student_enrollments').all(),enrollments);
  assert.deepEqual(upgraded.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{upgraded?.close();f.db.close();rmSync(dir,{recursive:true,force:true});}
});
