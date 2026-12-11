import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {saveGradeRequest,transitionGradeRequest} from '../src/modules/grade-requests.mjs';
import {gradeRequestUpdates,markGradeRequestUpdatesRead} from '../src/modules/grade-request-notifications.mjs';
import {createUser} from '../src/modules/organization.mjs';
test('own approvals and cancellations clear alerts; another reviewer still receives those status updates',()=>{
 const f=fixture();try{
  const staff=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'شؤون طلاب',role:'student_affairs'}),reviewer=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'مراجع آخر',role:'branch_manager'});
  const run=(uid,fn)=>workspaceScope.run({...f.context,userId:uid},fn);
  const requests=['1','2','3'].map(month=>run(staff,()=>saveGradeRequest(f.db,staff,f.sid,{kind:'monthly',month,reason:'طلب موظف',rows:[{enrollmentId:f.eid,subjectName:'الرياضيات',revision:0,values:[1,2,3,4]}]})));
  const feed=uid=>run(uid,()=>gradeRequestUpdates(f.db,uid,f.sid));assert.equal(feed(f.uid).count,3);
  const posted=run(f.uid,()=>transitionGradeRequest(f.db,f.uid,f.sid,requests[0].id,'post',{revision:requests[0].revision}));assert.equal(feed(f.uid).count,2);
  run(f.uid,()=>transitionGradeRequest(f.db,f.uid,f.sid,requests[1].id,'cancel',{revision:requests[1].revision}));assert.equal(feed(f.uid).count,1);
  assert.equal(feed(reviewer).count,3);assert.ok(feed(reviewer).rows.some(r=>r.status==='posted'));assert.ok(feed(reviewer).rows.some(r=>r.status==='cancelled'));
  run(reviewer,()=>transitionGradeRequest(f.db,reviewer,f.sid,posted.id,'revert',{revision:posted.revision,reason:'تراجع مراجع آخر'}));assert.equal(feed(f.uid).count,2);assert.ok(feed(f.uid).rows.some(r=>r.id===posted.id&&r.status==='reverted'));
  const third=run(f.uid,()=>transitionGradeRequest(f.db,f.uid,f.sid,requests[2].id,'post',{revision:requests[2].revision}));
  run(f.uid,()=>transitionGradeRequest(f.db,f.uid,f.sid,third.id,'revert',{revision:third.revision,reason:'تراجعي أنا'}));assert.equal(feed(f.uid).count,1);
 }finally{f.db.close();}
});
test('all grade request updates are unread per user; read receipts preserve concurrent/new revisions and request data',()=>{
 const f=fixture();try{
  const operator=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'مراجع منفذ',role:'branch_manager'});const operate=fn=>workspaceScope.run({...f.context,userId:operator},fn);
  const run=fn=>workspaceScope.run(f.context,fn),input={kind:'monthly',month:'1',reason:'مستجد تجريبي',rows:[{enrollmentId:f.eid,subjectName:'الرياضيات',revision:0,values:[1,2,3,4]}]};
  let draft=run(()=>saveGradeRequest(f.db,f.uid,f.sid,input));
  let posted=run(()=>saveGradeRequest(f.db,f.uid,f.sid,input));posted=operate(()=>transitionGradeRequest(f.db,operator,f.sid,posted.id,'post',{revision:posted.revision}));
  const updatedInput={...input,rows:[{...input.rows[0],revision:1,values:[2,3,4,5]}]};
  let cancelled=run(()=>saveGradeRequest(f.db,f.uid,f.sid,updatedInput));cancelled=operate(()=>transitionGradeRequest(f.db,operator,f.sid,cancelled.id,'cancel',{revision:cancelled.revision}));
  const submitted=run(()=>saveGradeRequest(f.db,f.uid,f.sid,updatedInput));f.db.prepare('UPDATE grade_change_requests SET submitted_at=? WHERE id=?').run(new Date().toISOString(),submitted.id);
  const feed=()=>run(()=>gradeRequestUpdates(f.db,f.uid,f.sid));const mark=rows=>run(()=>markGradeRequestUpdatesRead(f.db,f.uid,f.sid,{rows}));
  assert.equal(feed().count,4);assert.deepEqual(new Set(feed().rows.map(r=>r.status)),new Set(['draft','posted','cancelled']));
  const data=f.db.prepare('SELECT * FROM grade_change_requests ORDER BY number').all(),marks=f.db.prepare('SELECT * FROM monthly_marks').all();
  mark(feed().rows.map(({id,revision})=>({id,revision})));assert.equal(feed().count,0);
  assert.deepEqual(f.db.prepare('SELECT * FROM grade_change_requests ORDER BY number').all(),data);assert.deepEqual(f.db.prepare('SELECT * FROM monthly_marks').all(),marks);
  const manager=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'مراجع آخر',role:'branch_manager'});assert.equal(workspaceScope.run({...f.context,userId:manager},()=>gradeRequestUpdates(f.db,manager,f.sid)).count,4);
  posted=operate(()=>transitionGradeRequest(f.db,operator,f.sid,posted.id,'revert',{revision:posted.revision,reason:'اختبار المستجد'}));assert.equal(feed().count,1);assert.equal(feed().rows[0].status,'reverted');
  draft=run(()=>saveGradeRequest(f.db,f.uid,f.sid,{...input,id:draft.id,revision:draft.revision,reason:'تعديل جديد'}));const old={id:draft.id,revision:draft.revision};
  draft=run(()=>saveGradeRequest(f.db,f.uid,f.sid,{...input,id:draft.id,revision:draft.revision,reason:'تعديل وصل أثناء الاطلاع'}));mark([old]);assert.equal(feed().count,2);assert.ok(feed().rows.some(r=>r.id===draft.id&&r.revision===draft.revision));
  const audit=f.db.prepare("SELECT COUNT(*) n FROM audit_events WHERE action='grades.notification.read'").get().n;mark([old]);assert.equal(f.db.prepare("SELECT COUNT(*) n FROM audit_events WHERE action='grades.notification.read'").get().n,audit);
  assert.throws(()=>mark([{id:draft.id,revision:draft.revision+1}]));assert.equal(feed().count,2);
  assert.throws(()=>mark([{id:draft.id,revision:draft.revision},{id:'outside-scope',revision:1}]));assert.equal(feed().count,2);
  assert.equal(workspaceScope.run({...f.context,branchId:'other'},()=>gradeRequestUpdates(f.db,f.uid,f.sid)).count,0);assert.throws(()=>workspaceScope.run({...f.context,branchId:'other'},()=>markGradeRequestUpdatesRead(f.db,f.uid,f.sid,{rows:[old]})));
  const teacher=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'معلم',role:'teacher'});assert.throws(()=>workspaceScope.run({...f.context,userId:teacher},()=>gradeRequestUpdates(f.db,teacher,f.sid)),e=>e.code==='FORBIDDEN');
  mark(feed().rows.map(({id,revision})=>({id,revision})));assert.equal(feed().count,0);
 }finally{f.db.close();}
});
