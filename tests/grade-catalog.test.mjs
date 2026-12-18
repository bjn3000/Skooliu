import test from 'node:test';import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {gradeCatalog,saveGradeCatalog} from '../src/modules/grade-catalog.mjs';
import {gradeDefinitions} from '../src/core/grade-names.mjs';
import {gradeCodes,saveAcademicSection} from '../src/modules/students.mjs';
import {createUser,createSchool} from '../src/modules/organization.mjs';
import {saveMonthlyMarks} from '../src/modules/monthly-marks.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
const input=data=>({revision:data.revision,rows:data.rows.map(({code,name})=>({code,name}))});
test('grade names have fixed complete ordered codes and preserve academic records on rename',()=>{
 const f=fixture();try{
  const initial=gradeCatalog(f.db,f.uid,f.sid);assert.deepEqual(initial.rows.map(r=>r.code),gradeCodes);assert.equal(initial.rows[0].name,'التمهيدي');assert.equal(initial.rows.at(-1).code,'12L');assert.equal(initial.rows.length,15);
  workspaceScope.run(f.context,()=>saveMonthlyMarks(f.db,f.uid,f.sid,{month:'1',sectionId:f.section,subjectName:'الرياضيات',rows:[{enrollmentId:f.eid,revision:0,values:[0,10,10,20]}]}));
  const tables=['student_enrollments','enrollment_subjects','subject_plans','monthly_marks','students'],before=Object.fromEntries(tables.map(t=>[t,f.db.prepare('SELECT * FROM '+t).all()]));
  const section=f.db.prepare('SELECT * FROM academic_sections WHERE id=?').get(f.section),payload=input(initial);payload.rows.find(r=>r.code==='2').name='الثاني الأساسي';
  const saved=saveGradeCatalog(f.db,f.uid,f.sid,payload);assert.equal(saved.revision,1);assert.equal(saved.rows.find(r=>r.code==='2').name,'الثاني الأساسي');
  const after=f.db.prepare('SELECT * FROM academic_sections WHERE id=?').get(f.section);assert.deepEqual({...after,grade_name:section.grade_name},{...section});assert.equal(after.grade_name,'الثاني الأساسي');
  for(const t of tables)assert.deepEqual(f.db.prepare('SELECT * FROM '+t).all(),before[t]);
  assert.throws(()=>saveGradeCatalog(f.db,f.uid,f.sid,payload),/نافذة أخرى/);
  const newSection=saveAcademicSection(f.db,f.owner,f.sid,{branchId:f.bid,periodId:f.p.id,gradeName:'اسم قديم',gradeCode:'2',sectionName:'ب'});assert.equal(f.db.prepare('SELECT grade_name FROM academic_sections WHERE id=?').get(newSection).grade_name,'الثاني الأساسي');
  assert.equal(saveGradeCatalog(f.db,f.uid,f.sid,input(saved)).revision,1);
  const reset=input(saved);reset.rows.find(r=>r.code==='2').name='الثاني';const restored=saveGradeCatalog(f.db,f.uid,f.sid,reset);assert.equal(restored.names['2'],undefined);assert.equal(f.db.prepare('SELECT grade_name FROM academic_sections WHERE id=?').get(newSection).grade_name,'الثاني');
  assert.equal(f.db.prepare('PRAGMA user_version').get().user_version,70);
 }finally{f.db.close();}
});
test('catalog rejects missing rows, changed codes, duplicates, extra fields and unauthorized users',()=>{
 const f=fixture();try{
  const original=input(gradeCatalog(f.db,f.uid,f.sid));
  for(const mutate of [p=>p.rows.pop(),p=>p.rows[0].code='99',p=>p.rows[0].code='1',p=>p.rows[0].name='',p=>p.rows[0].name='<img>',p=>p.rows[0].name=p.rows[1].name,p=>p.rows[0].stage='ثانوي']){const value=structuredClone(original);mutate(value);assert.throws(()=>saveGradeCatalog(f.db,f.uid,f.sid,value));}
  assert.equal(gradeCatalog(f.db,f.uid,f.sid).revision,0);
  const staff=createUser(f.db,f.owner,{schoolId:f.sid,branchId:f.bid,name:'Staff',role:'student_affairs'});assert.throws(()=>gradeCatalog(f.db,staff,f.sid),e=>e.code==='FORBIDDEN');assert.throws(()=>saveGradeCatalog(f.db,staff,f.sid,original),e=>e.code==='FORBIDDEN');
  const other=createSchool(f.db,f.owner,{name:'Other'});assert.throws(()=>gradeCatalog(f.db,f.uid,other),e=>e.code==='FORBIDDEN');
  assert.deepEqual(gradeDefinitions.map(r=>r.code),gradeCodes);
 }finally{f.db.close();}
});
