import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from './monthly-marks.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {pendingGradeRequests,gradeRequests,saveGradeRequest} from '../src/modules/grade-requests.mjs';
import {createUser} from '../src/modules/organization.mjs';
import {accessOverview,saveAccessRole,assignAccessRole} from '../src/modules/access-control.mjs';

test('review alert counts only submitted pending requests, across the list limit, scoped and permission checked',()=>{
 const f=fixture();try{
  const run=fn=>workspaceScope.run(f.context,fn);
  const request=run(()=>saveGradeRequest(f.db,f.uid,f.sid,{kind:'monthly',month:'1',reason:'اختبار التنبيه',rows:[{enrollmentId:f.eid,subjectName:'الرياضيات',revision:0,values:[1,2,3,4]}]}));
  assert.equal(run(()=>pendingGradeRequests(f.db,f.uid,f.sid)).count,0);
  f.db.prepare('UPDATE grade_change_requests SET submitted_at=? WHERE id=?').run('2026-12-02T08:00:00Z',request.id);
  const original=f.db.prepare('SELECT * FROM grade_change_requests WHERE id=?').get(request.id),columns=Object.keys(original),insert=f.db.prepare('INSERT INTO grade_change_requests('+columns.join(',')+') VALUES('+columns.map(()=>'?').join(',')+')');
  for(let i=0;i<305;i++){const r={...original,id:randomUUID(),number:i+2,status:'posted'};insert.run(...columns.map(k=>r[k]));}
  assert.equal(run(()=>gradeRequests(f.db,f.uid,f.sid)).rows.length,300);
  assert.equal(run(()=>pendingGradeRequests(f.db,f.uid,f.sid,true)).count,306);
  assert.equal(run(()=>gradeRequests(f.db,f.uid,f.sid,null,false,true)).rows.length,306);
  assert.equal(workspaceScope.run({...f.context,branchId:randomUUID()},()=>pendingGradeRequests(f.db,f.uid,f.sid,true)).count,0);
  assert.equal(run(()=>pendingGradeRequests(f.db,f.uid,f.sid)).count,1);assert.deepEqual(run(()=>gradeRequests(f.db,f.uid,f.sid,null,true)).rows.map(r=>r.id),[request.id]);
  assert.equal(workspaceScope.run({...f.context,branchId:randomUUID()},()=>pendingGradeRequests(f.db,f.uid,f.sid)).count,0);
  assert.throws(()=>workspaceScope.run({...f.context,schoolId:randomUUID()},()=>pendingGradeRequests(f.db,f.uid,f.sid)));
  // The bell must still find unposted requests older than the most recent 300.
  const draft={...original,id:randomUUID(),number:307,submitted_at:null};
  insert.run(...columns.map(k=>draft[k]));
  const unposted=()=>gradeRequests(f.db,f.uid,f.sid,null,false,false,{draftOnly:true}).rows;
  assert.deepEqual(run(unposted).map(row=>row.id),[draft.id,request.id]);
  assert.equal(workspaceScope.run({...f.context,branchId:randomUUID()},unposted).length,0);
  const uid=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'قارئ درجات تجريبي',role:'branch_manager'}),role=saveAccessRole(f.db,f.uid,f.sid,{name:'قراءة فقط',baseRole:'branch_manager',permissions:['grades.read'],reason:'اختبار التنبيه'}),user=accessOverview(f.db,f.uid,f.sid).users.find(u=>u.id===uid);
  assignAccessRole(f.db,f.uid,f.sid,{userId:uid,userToken:user.token,roleId:role.id,roleToken:role.token,branchId:f.bid,reason:'اختبار المنع'});
  assert.throws(()=>workspaceScope.run({...f.context,userId:uid},()=>pendingGradeRequests(f.db,uid,f.sid)),e=>e.code==='FORBIDDEN');
  assert.throws(()=>workspaceScope.run({...f.context,userId:uid},()=>pendingGradeRequests(f.db,uid,f.sid,true)),e=>e.code==='FORBIDDEN');
  const teacher=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'معلم تجريبي',role:'teacher'});assert.throws(()=>workspaceScope.run({...f.context,userId:teacher},()=>pendingGradeRequests(f.db,teacher,f.sid)),e=>e.code==='FORBIDDEN');
  for(const status of ['posted','cancelled','reverted']){f.db.prepare('UPDATE grade_change_requests SET status=? WHERE id=?').run(status,request.id);assert.equal(run(()=>pendingGradeRequests(f.db,f.uid,f.sid)).count,0);assert.equal(run(()=>pendingGradeRequests(f.db,f.uid,f.sid,true)).count,307);assert.deepEqual(run(unposted).map(row=>row.id),[draft.id]);}
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM monthly_marks').get().n,0);
 }finally{f.db.close();}
});


test('staff saved drafts notify reviewers without submit; administrator and unsent teacher drafts do not',()=>{
 const f=fixture();try{
  const staff=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'شؤون طلاب للاختبار',role:'student_affairs'});
  const input={kind:'monthly',month:'1',reason:'حفظ درجات شؤون الطلاب',rows:[{enrollmentId:f.eid,subjectName:'الرياضيات',revision:0,values:[1,2,3,4]}]};
  const save=(uid,data=input)=>workspaceScope.run({...f.context,userId:uid},()=>saveGradeRequest(f.db,uid,f.sid,data));
  const requests=Array.from({length:10},()=>save(staff));
  assert.ok(requests.every(r=>r.submitted_at==null&&r.awaitingReview));
  save(f.uid);const unchanged=save(staff,{...input,rows:[{...input.rows[0],values:[null,null,null,null]}]});assert.equal(unchanged.awaitingReview,false);
  const unsent=save(staff);f.db.prepare("UPDATE grade_change_requests SET request_origin='teacher' WHERE id=?").run(unsent.id);
  const run=fn=>workspaceScope.run(f.context,fn);const snapshot=f.db.prepare('SELECT * FROM grade_change_requests ORDER BY number').all();
  assert.equal(run(()=>pendingGradeRequests(f.db,f.uid,f.sid)).count,10);
  assert.deepEqual(new Set(run(()=>gradeRequests(f.db,f.uid,f.sid,null,true)).rows.map(r=>r.id)),new Set(requests.map(r=>r.id)));
  assert.deepEqual(f.db.prepare('SELECT * FROM grade_change_requests ORDER BY number').all(),snapshot);
  f.db.prepare("UPDATE grade_change_requests SET status='posted' WHERE id=?").run(requests[0].id);assert.equal(run(()=>pendingGradeRequests(f.db,f.uid,f.sid)).count,9);
  f.db.prepare("UPDATE grade_change_requests SET status='cancelled' WHERE id=?").run(requests[1].id);assert.equal(run(()=>pendingGradeRequests(f.db,f.uid,f.sid)).count,8);
  f.db.prepare('UPDATE grade_change_requests SET submitted_at=? WHERE id=?').run(new Date().toISOString(),unsent.id);assert.equal(run(()=>pendingGradeRequests(f.db,f.uid,f.sid)).count,9);
 }finally{f.db.close();}
});
