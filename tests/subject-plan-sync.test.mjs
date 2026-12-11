import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {saveSubjectPlan,gradeCodes} from '../src/modules/students.mjs';
import {studentMonthlyRoster,saveMonthlyMarks,monthlyRoster} from '../src/modules/monthly-marks.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
test('subject plan disables existing enrollment without deleting marks and restores them',()=>{const f=fixture();try{workspaceScope.run(f.context,()=>{const input={month:'1',sectionId:f.section,subjectName:'الرياضيات'};saveMonthlyMarks(f.db,f.uid,f.sid,{...input,rows:[{enrollmentId:f.eid,revision:0,values:[10,10,10,20]}]});const plan=kind=>saveSubjectPlan(f.db,f.uid,f.sid,{periodId:f.p.id,rows:[{name:'الرياضيات',kinds:gradeCodes.map(c=>c==='2'?kind:0)}]});plan(0);assert.equal(studentMonthlyRoster(f.db,f.uid,f.sid,{month:'1',enrollmentId:f.eid}).rows.length,0);assert.throws(()=>monthlyRoster(f.db,f.uid,f.sid,input));assert.equal(f.db.prepare('SELECT COUNT(*) n FROM monthly_marks').get().n,1);plan(1);assert.deepEqual(studentMonthlyRoster(f.db,f.uid,f.sid,{month:'1',enrollmentId:f.eid}).rows[0].values,[10,10,10,20]);plan(2);assert.equal(studentMonthlyRoster(f.db,f.uid,f.sid,{month:'1',enrollmentId:f.eid}).rows[0].kind,2);});}finally{f.db.close();}});
