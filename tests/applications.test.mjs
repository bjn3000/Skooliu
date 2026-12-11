import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {fixture} from './monthly-marks.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {schoolApplications,saveSchoolApplication,schoolDashboard} from '../src/modules/applications.mjs';
import {createSchool,createUser,requestBranch,activateBranch} from '../src/modules/organization.mjs';
import {saveStudent,saveEnrollment,saveSectionCatalog} from '../src/modules/students.mjs';
import {createApplication} from '../src/server/application.mjs';
import {issueSession} from '../src/modules/auth.mjs';
import {selectWorkspace} from '../src/modules/workspace.mjs';

test('application preferences preserve defaults, enforce entitlement and dependencies, audit and reject stale updates',()=>{
 const f=fixture();try{
  const get=k=>schoolApplications(f.db,f.uid,f.sid).apps.find(a=>a.key===k);
  assert.equal(get('finance').effective,true);assert.equal(get('fingerprint').effective,false);
  assert.throws(()=>saveSchoolApplication(f.db,f.uid,f.sid,'students',{revision:0,enabled:false}));
  assert.throws(()=>saveSchoolApplication(f.db,f.owner,f.sid,'fingerprint',{revision:0,enabled:true}));
  const studentCount=f.db.prepare('SELECT count(*) n FROM students').get().n;
  saveSchoolApplication(f.db,f.uid,f.sid,'academics',{revision:0,enabled:false});assert.equal(get('exams').enabled,false);
  assert.throws(()=>saveSchoolApplication(f.db,f.uid,f.sid,'academics',{revision:0,enabled:true}));
  assert.throws(()=>saveSchoolApplication(f.db,f.uid,f.sid,'exams',{revision:1,enabled:true}));
  saveSchoolApplication(f.db,f.uid,f.sid,'academics',{revision:1,enabled:true});assert.equal(get('exams').effective,false);
  saveSchoolApplication(f.db,f.uid,f.sid,'exams',{revision:1,enabled:true});assert.equal(get('exams').effective,true);
  saveSchoolApplication(f.db,f.owner,f.sid,'finance',{revision:0,allowed:false,enabled:true});assert.equal(get('finance').enabled,false);
  assert.throws(()=>saveSchoolApplication(f.db,f.uid,f.sid,'finance',{revision:1,enabled:true}));
  assert.throws(()=>saveSchoolApplication(f.db,f.uid,f.sid,'finance',{revision:1,allowed:true}));
  assert.equal(f.db.prepare('SELECT count(*) n FROM students').get().n,studentCount);
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM audit_events WHERE action='applications.changed'").get().n,4);
  const other=createSchool(f.db,f.owner,{name:'Other'});assert.throws(()=>schoolApplications(f.db,f.uid,other));
  assert.equal(schoolApplications(f.db,f.owner,other).apps.find(a=>a.key==='finance').effective,true);
  const staff=createUser(f.db,f.owner,{schoolId:f.sid,branchId:f.bid,name:'Staff',role:'student_affairs'});
  assert.equal(schoolApplications(f.db,staff,f.sid).canManage,false);
  assert.throws(()=>saveSchoolApplication(f.db,staff,f.sid,'transport',{revision:0,enabled:false}));
 }finally{f.db.close();}
});

test('dashboard uses real scoped counts and omits financial metrics for academic staff',()=>{
 const f=fixture();try{
  saveSectionCatalog(f.db,f.owner,f.sid,{rows:[{number:1,name_ar:'أ',name_en:'A',department:'boys'}]});
  const b2=requestBranch(f.db,f.owner,f.sid,{name:'Second'});activateBranch(f.db,f.owner,b2,'ok');const student=saveStudent(f.db,f.owner,f.sid,{name:'Other branch',branchId:b2});saveEnrollment(f.db,f.owner,f.sid,{studentId:student,periodId:f.p.id,fileNumber:'2',formNumber:'2'});
  workspaceScope.run(f.context,()=>{
   let d=schoolDashboard(f.db,f.uid,f.sid);assert.equal(d.metrics.students,1);assert.equal(d.metrics.withoutRooms,1);assert.deepEqual(d.collections,[]);
   assert.equal(schoolDashboard(f.db,f.uid,f.sid,{department:'girls'}).metrics.students,0);
   saveSchoolApplication(f.db,f.uid,f.sid,'academics',{revision:0,enabled:false});d=schoolDashboard(f.db,f.uid,f.sid);assert.equal(d.metrics.withoutRooms,undefined);assert.equal(d.metrics.draftRequests,undefined);
  });
  const uid=createUser(f.db,f.owner,{schoolId:f.sid,branchId:f.bid,name:'Staff',role:'student_affairs'});
  workspaceScope.run({...f.context,userId:uid},()=>{const d=schoolDashboard(f.db,uid,f.sid);assert.equal(d.canFinance,false);assert.equal(d.metrics.draftVouchers,undefined);});
 }finally{f.db.close();}
});

test('HTTP blocks disabled app reads and writes including direct URLs and preserves other modules',async()=>{
 const f=fixture();let handler;const server=createServer((req,res)=>handler(req,res));await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;handler=createApplication({db:f.db,origin,setupToken:''});
 const session=issueSession(f.db,f.uid);selectWorkspace(f.db,session.token,f.uid,{branchId:f.bid,periodId:f.p.id});
 const call=(path,body)=>fetch(origin+path,{method:body?'POST':'GET',headers:{cookie:'myschools_session='+session.token,origin,'x-csrf-token':session.csrf,...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});const base='/api/schools/'+f.sid;
 try{
  assert.equal((await call('/school-shell.js')).status,200);
  assert.equal((await call(base+'/applications/academics',{revision:0,enabled:false})).status,200);
  assert.equal((await call(base+'/monthly-marks')).status,403);assert.equal((await call(base+'/grade-requests',{})).status,403);assert.equal((await call(base+'/exam-seat-preview',{})).status,403);
  assert.equal((await call(base+'/student-directory')).status,200);
  assert.equal((await call(base+'/applications/transport',{revision:0,enabled:false})).status,200);assert.equal((await call(base+'/bus-fees')).status,403);assert.equal((await call(base+'/enrollment-transport',{})).status,403);
  assert.equal((await call(base+'/applications/finance',{revision:0,enabled:false})).status,200);assert.equal((await call(base+'/accounts')).status,403);assert.equal((await call('/api/opening-template')).status,403);
  assert.equal((await call(base+'/applications/academics',{revision:1,enabled:true})).status,200);assert.equal((await call(base+'/monthly-marks')).status,200);
 }finally{await new Promise(r=>server.close(r));f.db.close();}
});
