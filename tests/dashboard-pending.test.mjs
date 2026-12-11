import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {saveStudent,saveEnrollment} from '../src/modules/students.mjs';
import {createUser} from '../src/modules/organization.mjs';
import {saveGradeRequest,transitionGradeRequest,gradeRequests} from '../src/modules/grade-requests.mjs';
import {schoolDashboard} from '../src/modules/applications.mjs';
import {gradeRequestUpdates,markGradeRequestUpdatesRead} from '../src/modules/grade-request-notifications.mjs';
export function approvalFixture(){
 const f=fixture();f.staff=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'شؤون الطلاب للاختبار',role:'student_affairs'});f.requests=[];
 for(let i=0;i<20;i++){
  const student=saveStudent(f.db,f.owner,f.sid,{branchId:f.bid,name:'طالب تجريبي '+(i+1)}),eid=saveEnrollment(f.db,f.owner,f.sid,{studentId:student,sectionId:f.section,periodId:f.p.id,fileNumber:String(i+10),formNumber:String(i+10)});
  f.requests.push(workspaceScope.run({...f.context,userId:f.staff},()=>saveGradeRequest(f.db,f.staff,f.sid,{kind:'monthly',month:'1',reason:'طلب للاعتماد',rows:[{enrollmentId:eid,subjectName:'الرياضيات',revision:0,values:[1,2,3,4]}]})));
 }
 workspaceScope.run(f.context,()=>saveGradeRequest(f.db,f.uid,f.sid,{kind:'monthly',month:'1',reason:'مسودة المدير غير مكتملة',rows:[{enrollmentId:f.eid,subjectName:'الرياضيات',revision:0,values:[1,2,3,4]}]}));
 return f;
}
test('dashboard approval count stays after reading and falls from 20 to 5 after 15 approvals',()=>{
 const f=approvalFixture();try{
  const run=fn=>workspaceScope.run(f.context,fn),count=()=>run(()=>schoolDashboard(f.db,f.uid,f.sid)).metrics.pendingGradeRequests;
  assert.equal(count(),20);
  run(()=>{const feed=gradeRequestUpdates(f.db,f.uid,f.sid);markGradeRequestUpdatesRead(f.db,f.uid,f.sid,{rows:feed.rows.map(({id,revision})=>({id,revision}))});});assert.equal(count(),20);
  for(const r of f.requests.slice(0,15))run(()=>transitionGradeRequest(f.db,f.uid,f.sid,r.id,'post',{revision:r.revision}));
  assert.equal(count(),5);assert.equal(run(()=>gradeRequests(f.db,f.uid,f.sid,null,true)).rows.length,5);
  run(()=>transitionGradeRequest(f.db,f.uid,f.sid,f.requests[15].id,'cancel',{revision:f.requests[15].revision}));assert.equal(count(),4);
  const staff=workspaceScope.run({...f.context,userId:f.staff},()=>schoolDashboard(f.db,f.staff,f.sid));assert.equal(staff.canApprove,false);assert.equal(staff.metrics.pendingGradeRequests,undefined);
  assert.equal(workspaceScope.run({...f.context,branchId:'other'},()=>schoolDashboard(f.db,f.uid,f.sid)).metrics.pendingGradeRequests,0);
 }finally{f.db.close();}
});
