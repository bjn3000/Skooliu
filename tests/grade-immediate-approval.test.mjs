import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {createUser} from '../src/modules/organization.mjs';
import {saveGradeRequest} from '../src/modules/grade-requests.mjs';
import {saveMonthlyMarks} from '../src/modules/monthly-marks.mjs';
test('school admin saves and posts own marks atomically; other roles cannot bypass approval',()=>{
 const f=fixture();try{
  const input={kind:'monthly',month:'1',reason:'إدخال أولي',approveImmediately:true,rows:[{enrollmentId:f.eid,subjectName:'الرياضيات',revision:0,values:[0,10,10,20]}]};
  for(const role of ['teacher','student_affairs','branch_manager']){
   const uid=createUser(f.db,f.owner,{schoolId:f.sid,branchId:f.bid,name:role,role});
   workspaceScope.run({...f.context,userId:uid},()=>assert.throws(()=>saveGradeRequest(f.db,uid,f.sid,input)));
  }
  assert.equal(f.db.prepare('select count(*) n from grade_change_requests').get().n,0);
  workspaceScope.run(f.context,()=>{
   assert.throws(()=>saveGradeRequest(f.db,f.uid,f.sid,{...input,rows:[input.rows[0],{...input.rows[0],enrollmentId:'invalid'}]}));
   assert.equal(f.db.prepare('select count(*) n from monthly_marks').get().n,0);
   const saved=saveGradeRequest(f.db,f.uid,f.sid,input);assert.equal(saved.status,'posted');assert.deepEqual(JSON.parse(f.db.prepare('select values_json from monthly_marks').get().values_json),[0,10,10,20]);
   assert.throws(()=>saveGradeRequest(f.db,f.uid,f.sid,input));assert.equal(f.db.prepare('select count(*) n from grade_change_requests').get().n,1);
  });
 }finally{f.db.close();}
});
test('approval failure rolls back draft update and never posts another author request',()=>{
 const f=fixture();try{workspaceScope.run(f.context,()=>{
  const input={kind:'monthly',month:'1',reason:'مسودة',rows:[{enrollmentId:f.eid,subjectName:'الرياضيات',revision:0,values:[5,10,10,20]}]};const draft=saveGradeRequest(f.db,f.uid,f.sid,input);
  const other=createUser(f.db,f.owner,{schoolId:f.sid,name:'Other admin',role:'general_accountant'});f.db.prepare("UPDATE users SET role='school_admin' WHERE id=?").run(other);
  workspaceScope.run({...f.context,userId:other},()=>assert.throws(()=>saveGradeRequest(f.db,other,f.sid,{...input,id:draft.id,revision:draft.revision,approveImmediately:true})));
  saveMonthlyMarks(f.db,f.uid,f.sid,{month:'1',sectionId:f.section,subjectName:'الرياضيات',rows:[{enrollmentId:f.eid,revision:0,values:[1,2,3,4]}]});
  assert.throws(()=>saveGradeRequest(f.db,f.uid,f.sid,{...input,id:draft.id,revision:draft.revision,approveImmediately:true,reason:'changed'}));
  const after=f.db.prepare('select status,revision,reason from grade_change_requests where id=?').get(draft.id);assert.equal(after.status,'draft');assert.equal(after.revision,draft.revision);assert.equal(after.reason,'مسودة');
  assert.deepEqual(JSON.parse(f.db.prepare('select values_json from monthly_marks').get().values_json),[1,2,3,4]);
 });}finally{f.db.close();}
});
