import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {academicPortal,studentGradeSummary,monthlyRoster,saveMonthlyMarks} from '../src/modules/monthly-marks.mjs';
import {saveStudent} from '../src/modules/students.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
test('academic portal shows current enrollment and isolates branch/year',()=>{const f=fixture();try{assert.throws(()=>academicPortal(f.db,f.uid,f.sid,{includeInactive:true}));const read=c=>workspaceScope.run(c,()=>academicPortal(f.db,f.uid,f.sid,{includeInactive:true}));const result=read(f.context);assert.equal(result.students[0].id,f.student);assert.equal(result.subjects[0].enrollment_id,f.eid);assert.equal(result.students[0].file_number,'1');assert.equal(read({...f.context,branchId:'other'}).students.length,0);assert.equal(read({...f.context,branchId:'other'}).subjects.length,0);assert.throws(()=>read({...f.context,periodId:'other'}));}finally{f.db.close();}});

test('inactive and unenrolled students remain searchable; grade rosters exclude inactive students and saved marks remain intact',()=>{
 const f=fixture();try{
  const run=fn=>workspaceScope.run(f.context,fn),input={sectionId:f.section,month:'1',subjectName:'الرياضيات'};
  run(()=>saveMonthlyMarks(f.db,f.uid,f.sid,{...input,rows:[{enrollmentId:f.eid,revision:0,values:[8,8,8,18]}]}));
  const marks=f.db.prepare('SELECT * FROM monthly_marks').all();f.db.prepare('UPDATE students SET active=0 WHERE id=?').run(f.student);
  const unenrolled=saveStudent(f.db,f.owner,f.sid,{name:'ملف بلا تسجيل سنوي',branchId:f.bid,active:false});
  const otherBranch=f.db.prepare('SELECT id FROM branches WHERE school_id=? AND id<>?').get(f.sid,f.bid).id;
  const outside=saveStudent(f.db,f.owner,f.sid,{name:'غير نشط بفرع آخر',branchId:otherBranch,active:false});
  const result=run(()=>academicPortal(f.db,f.uid,f.sid,{includeInactive:true}));assert.equal(result.students.find(s=>s.id===f.student).active,0);assert.equal(result.students.find(s=>s.id===f.student).file_number,'1');assert.equal(result.students.find(s=>s.id===unenrolled).enrollment_id,null);assert.ok(!result.students.some(s=>s.id===outside));assert.equal(result.subjects.length,0);
  assert.throws(()=>run(()=>monthlyRoster(f.db,f.uid,f.sid,input)));assert.throws(()=>run(()=>studentGradeSummary(f.db,f.uid,f.sid,f.eid)));
  assert.deepEqual(f.db.prepare('SELECT * FROM monthly_marks').all(),marks);
  f.db.prepare('UPDATE students SET active=1 WHERE id=?').run(f.student);assert.equal(run(()=>academicPortal(f.db,f.uid,f.sid,{includeInactive:true})).students.find(s=>s.id===f.student).active,1);assert.ok(run(()=>studentGradeSummary(f.db,f.uid,f.sid,f.eid)).rows.length);
 }finally{f.db.close();}
});
