import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {saveStudent,saveEnrollment} from '../src/modules/students.mjs';
import {academicRosterReport,saveMonthlyMarks} from '../src/modules/monthly-marks.mjs';

test('certificate candidate standings follow selected month, dense ties, zero and incomplete marks without changing ordinary rosters',()=>{
 const f=fixture();try{workspaceScope.run(f.context,()=>{
  const ids=[f.eid];
  for(const name of ['أعلى مجموع','متعادل','صفر','غير مكتمل']){
   const studentId=saveStudent(f.db,f.uid,f.sid,{name,branchId:f.bid});
   ids.push(saveEnrollment(f.db,f.uid,f.sid,{studentId,periodId:f.p.id,sectionId:f.section,fileNumber:String(ids.length+1),formNumber:String(ids.length+1)}));
  }
  const save=(month,marks)=>saveMonthlyMarks(f.db,f.uid,f.sid,{month,sectionId:f.section,subjectName:'الرياضيات',rows:marks.map((values,i)=>({enrollmentId:ids[i],revision:0,values}))});
  save('1',[[10,10,10,19],[10,10,10,20],[10,10,10,20],[0,0,0,0],[10,10,10,null]]);
  save('2',[[10,10,10,20],[10,10,10,18],[10,10,10,19],[0,0,0,0],[10,10,10,null]]);
  const input={kind:'monthly',gradeFrom:'2',gradeTo:'2',month:'1',sectionNames:['أ']};
  const read=extra=>academicRosterReport(f.db,f.uid,f.sid,{...input,...extra}).groups[0].students;
  const saved=f.db.prepare('SELECT * FROM monthly_marks ORDER BY enrollment_id,month').all();
  const ordinary=read();assert.ok(ordinary.every(s=>!('monthlyRank' in s)));
  const first=read({includeMonthlyStanding:true});
  assert.deepEqual(first.map(s=>s.monthlyTotal),[50,50,49,0,null]);
  assert.deepEqual(first.map(s=>s.monthlyRank),[1,1,2,3,null]);
  assert.deepEqual(first.map(s=>s.monthlyRankLabel),['الأول','الأول','الثاني','الثالث',null]);
  assert.equal(first.at(-1).enrollmentId,ids[4]);
  const second=read({includeMonthlyStanding:true,month:'2'});
  assert.equal(second[0].enrollmentId,f.eid);assert.deepEqual(second.map(s=>s.monthlyTotal),[50,49,48,0,null]);
  assert.ok(read({kind:'mid',includeMonthlyStanding:true}).every(s=>!('monthlyRank' in s)));
  assert.deepEqual(read(),ordinary);assert.deepEqual(f.db.prepare('SELECT * FROM monthly_marks ORDER BY enrollment_id,month').all(),saved);
 });
 workspaceScope.run({...f.context,branchId:'wrong'},()=>assert.throws(()=>academicRosterReport(f.db,f.uid,f.sid,{kind:'monthly',gradeFrom:'2',gradeTo:'2',month:'1',sectionNames:['أ'],includeMonthlyStanding:true})));
 }finally{f.db.close();}
});
