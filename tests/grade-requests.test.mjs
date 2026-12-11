import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {saveGradeRequest,transitionGradeRequest,gradeRequests} from '../src/modules/grade-requests.mjs';
import {saveMonthlyMarks} from '../src/modules/monthly-marks.mjs';

test('drafts remain separate, posting and reversal preserve blank/zero and history',()=>{
 const f=fixture();try{workspaceScope.run(f.context,()=>{
  let request=saveGradeRequest(f.db,f.uid,f.sid,{kind:'monthly',month:'1',reason:'Correction',rows:[{enrollmentId:f.eid,subjectName:'الرياضيات',revision:0,values:[0,8,null,15]}]});
  assert.equal(f.db.prepare('SELECT count(*) n FROM monthly_marks').get().n,0);
  request=transitionGradeRequest(f.db,f.uid,f.sid,request.id,'post',{revision:request.revision});
  assert.equal(request.status,'posted');
  assert.deepEqual(JSON.parse(f.db.prepare('SELECT values_json FROM monthly_marks').get().values_json),[0,8,null,15]);
  assert.throws(()=>transitionGradeRequest(f.db,f.uid,f.sid,request.id,'revert',{revision:request.revision}));
  request=transitionGradeRequest(f.db,f.uid,f.sid,request.id,'revert',{revision:request.revision,reason:'Undo correction'});
  assert.equal(request.status,'reverted');
  assert.deepEqual(JSON.parse(f.db.prepare('SELECT values_json FROM monthly_marks').get().values_json),[null,null,null,null]);
  assert.equal(gradeRequests(f.db,f.uid,f.sid).rows.length,1);
  assert.throws(()=>transitionGradeRequest(f.db,f.uid,f.sid,request.id,'post',{revision:request.revision}));
 });}finally{f.db.close();}
});
test('stale posting and stale reversal never overwrite newer grades',()=>{
 const f=fixture();try{workspaceScope.run(f.context,()=>{
  const make=(revision,values)=>saveGradeRequest(f.db,f.uid,f.sid,{kind:'monthly',month:'1',reason:'Correction',rows:[{enrollmentId:f.eid,subjectName:'الرياضيات',revision,values}]});
  const direct=(revision,values)=>saveMonthlyMarks(f.db,f.uid,f.sid,{month:'1',sectionId:f.section,subjectName:'الرياضيات',rows:[{enrollmentId:f.eid,revision,values}]});
  let request=make(0,[1,2,3,4]);direct(0,[2,3,4,5]);
  assert.throws(()=>transitionGradeRequest(f.db,f.uid,f.sid,request.id,'post',{revision:request.revision}),/تعارض/);
  request=make(1,[3,4,5,6]);request=transitionGradeRequest(f.db,f.uid,f.sid,request.id,'post',{revision:request.revision});direct(2,[4,5,6,7]);
  assert.throws(()=>transitionGradeRequest(f.db,f.uid,f.sid,request.id,'revert',{revision:request.revision,reason:'Undo'}),/تعارض/);
  assert.deepEqual(JSON.parse(f.db.prepare('SELECT values_json FROM monthly_marks').get().values_json),[4,5,6,7]);
 });}finally{f.db.close();}
});
