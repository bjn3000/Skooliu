import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {fixture} from './monthly-marks.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {createUser} from '../src/modules/organization.mjs';
import {gradeRequests,postReviewedGradeRequests,saveGradeRequest,transitionGradeRequest} from '../src/modules/grade-requests.mjs';
import {gradeRequestUpdates} from '../src/modules/grade-request-notifications.mjs';
import {issueSession} from '../src/modules/auth.mjs';
import {selectWorkspace} from '../src/modules/workspace.mjs';
import {createApplication} from '../src/server/application.mjs';
import {routePermission} from '../src/core/permission-policy.mjs';

function prepare(){
 const f=fixture(),{uid,db,sid,bid}=f;
 const staff=createUser(db,uid,{schoolId:sid,branchId:bid,name:'شؤون الطلاب',role:'student_affairs'});
 const manager=createUser(db,uid,{schoolId:sid,branchId:bid,name:'مدير الفرع',role:'branch_manager'});
 const run=(userId,fn)=>workspaceScope.run({...f.context,userId},fn);
 const save=(month,user=staff)=>run(user,()=>saveGradeRequest(db,user,sid,{kind:'monthly',month,reason:'رصد تجريبي',
  rows:[{enrollmentId:f.eid,subjectName:'الرياضيات',revision:0,values:[1,2,3,4]}]}));
 const post=(requests,user=uid)=>run(user,()=>postReviewedGradeRequests(db,user,sid,{requests}));
 const read=request=>run(uid,()=>gradeRequests(db,uid,sid,request.id));
 return {...f,staff,manager,run,save,post,read};
}
test('batch requires school administrator, matching revisions, current branch and pending review',()=>{
 const f=prepare();
 try{
  const one=f.save('1'),two=f.save('2'),draft=f.save('3',f.uid);
  for(const user of [f.staff,f.manager])assert.throws(()=>f.post([one],user),{code:'FORBIDDEN'});
  assert.throws(()=>f.post([]),/حدد طلب/);
  assert.throws(()=>f.post([one,one]),/تكرر/);
  assert.throws(()=>f.post([one,{...two,revision:two.revision+1}]),/تغير الطلب/);
  assert.throws(()=>f.post([one,draft]),/ليس بانتظار الاعتماد/);
  assert.throws(()=>workspaceScope.run({...f.context,branchId:'elsewhere'},()=>postReviewedGradeRequests(f.db,f.uid,f.sid,{requests:[one]})));
  f.run(f.uid,()=>transitionGradeRequest(f.db,f.uid,f.sid,two.id,'cancel',{revision:two.revision}));
  assert.throws(()=>f.post([one,f.read(two)]),/ليس بانتظار الاعتماد/);
  assert.equal(f.read(one).status,'draft');
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM monthly_marks').get().n,0);
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM audit_events WHERE action='grades.request.posted'").get().n,0);
 }finally{f.db.close();}
});
test('overlapping requests roll back grades and revisions together',()=>{
 const f=prepare();
 try{
  const first=f.save('1'),second=f.save('1');
  assert.throws(()=>f.post([first,second]),/تعارض/);
  assert.equal(f.read(first).revision,first.revision);
  assert.equal(f.read(second).status,'draft');
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM monthly_marks').get().n,0);
 }finally{f.db.close();}
});
test('batch endpoint posts just the selection, updates alerts and refuses a branch manager',async()=>{
 const f=prepare();let handler;
 const server=createServer((req,res)=>handler(req,res));
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  const origin='http://127.0.0.1:'+server.address().port;
  handler=createApplication({db:f.db,origin,setupToken:''});
  const [one,two,other]=['1','2','3'].map(m=>f.save(m));
  const path='/api/schools/'+f.sid+'/grade-requests/batch/post';
  assert.equal(routePermission('POST',path),'grades.approve');
  const send=uid=>{
   const session=issueSession(f.db,uid);selectWorkspace(f.db,session.token,uid,{branchId:f.bid,periodId:f.p.id});
   return fetch(origin+path,{method:'POST',headers:{Origin:origin,'X-CSRF-Token':session.csrf,'Content-Type':'application/json',Cookie:'myschools_session='+session.token},
    body:JSON.stringify({requests:[one,two].map(({id,revision})=>({id,revision}))})});
  };
  assert.equal((await send(f.manager)).status,403);
  const res=await send(f.uid);assert.equal(res.status,200);assert.equal((await res.json()).posted,2);
  assert.equal(f.read(one).status,'posted');assert.equal(f.read(two).status,'posted');assert.equal(f.read(other).status,'draft');
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM monthly_marks').get().n,2);
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM audit_events WHERE action='grades.request.posted'").get().n,2);
  assert.deepEqual(f.run(f.uid,()=>gradeRequestUpdates(f.db,f.uid,f.sid).rows.map(r=>r.id)),[other.id]);
 }finally{await new Promise(r=>server.close(r));f.db.close();}
});
