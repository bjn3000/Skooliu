import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {rangeFixture} from './monthly-range.test.mjs';import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {registerOfflineDevice,offlineSnapshot,syncOfflineOperation} from '../src/modules/offline-sync.mjs';
import {saveMonthlyMarks} from '../src/modules/monthly-marks.mjs';
import {saveGradeRequest} from '../src/modules/grade-requests.mjs';
import {createSchool,createUser,requestBranch,activateBranch} from '../src/modules/organization.mjs';
import {saveStudent} from '../src/modules/students.mjs';
import {createServer} from 'node:http';
import {createApplication} from '../src/server/application.mjs';
import {issueSession} from '../src/modules/auth.mjs';
import {selectWorkspace} from '../src/modules/workspace.mjs';
const setup=()=>{const f=rangeFixture();f.run=fn=>workspaceScope.run(f.context,fn);f.device=f.run(()=>registerOfflineDevice(f.db,f.uid,f.sid,{}));f.scope={schoolId:f.sid,branchId:f.bid,periodId:f.p.id,userId:f.uid};f.send=operation=>f.run(()=>syncOfflineOperation(f.db,f.uid,f.sid,{deviceId:f.device.id,operation}));return f;};
const mark=(f,extra={})=>({id:randomUUID(),type:'marks',scope:f.scope,kind:'monthly',key:'1',rows:[{enrollmentId:f.range[0].enrollmentId,sectionId:f.range[0].id,subjectName:'الرياضيات',base:[null,null,null,null],values:[0,10,5,20]}],...extra});
test('snapshot is scoped, includes zero values and registration requires system administrator',()=>{const f=setup();try{
 const s=f.run(()=>offlineSnapshot(f.db,f.uid,f.sid,{deviceId:f.device.id}));assert.equal(s.data.scope.userId,f.uid);assert.ok(s.data.students.length>0);assert.equal(s.data.sections.find(r=>r.id===f.range[0].id).scheme.maximum,40);
 assert.equal(f.run(()=>offlineSnapshot(f.db,f.uid,f.sid,{deviceId:f.device.id,version:s.version})).unchanged,true);
 f.db.prepare("UPDATE users SET role='general_accountant' WHERE id=?").run(f.uid);assert.throws(()=>f.run(()=>offlineSnapshot(f.db,f.uid,f.sid,{deviceId:f.device.id})));assert.throws(()=>f.run(()=>registerOfflineDevice(f.db,f.uid,f.sid,{})));
}finally{f.db.close();}});
test('student changes merge separate fields, detect conflicts, and retry exactly once',()=>{const f=setup();try{
 const student=f.db.prepare('SELECT * FROM students WHERE id=?').get(f.student);
 const op={id:randomUUID(),type:'student',scope:f.scope,studentId:f.student,enrollmentId:f.eid,field:'phone',base:student.phone||'',value:'12345'};
 f.db.prepare('UPDATE students SET phone2=? WHERE id=?').run('67890',f.student);
 assert.equal(f.send(op).state,'applied');const count=f.db.prepare('SELECT count(*) n FROM audit_events').get().n;assert.equal(f.send(op).state,'applied');assert.equal(f.db.prepare('SELECT count(*) n FROM audit_events').get().n,count);
 assert.equal(f.db.prepare('SELECT phone2 FROM students WHERE id=?').get(f.student).phone2,'67890');
 assert.throws(()=>f.send({...op,value:'different'}));
 const result=f.send({...op,id:randomUUID(),base:'old',value:'local'});assert.equal(result.state,'conflict');assert.equal(result.conflicts[0].current,'12345');assert.equal(f.db.prepare('SELECT phone FROM students WHERE id=?').get(f.student).phone,'12345');
}finally{f.db.close();}});
test('monthly retry after a lost response produces one official approval and preserves null versus zero',()=>{const f=setup();try{
 const op=mark(f);const first=f.send(op);assert.equal(first.state,'applied');assert.equal(first.request.status,'posted');assert.deepEqual(f.send(op),first);
 assert.equal(f.db.prepare('SELECT count(*) n FROM grade_change_requests').get().n,1);assert.equal(f.db.prepare('SELECT revision FROM monthly_marks').get().revision,1);assert.deepEqual(JSON.parse(f.db.prepare('SELECT values_json FROM monthly_marks').get().values_json),[0,10,5,20]);
}finally{f.db.close();}});
test('grade conflicts are atomic; unrelated components can merge',()=>{const f=setup();try{
 f.run(()=>saveMonthlyMarks(f.db,f.uid,f.sid,{month:'1',sectionId:f.range[0].id,subjectName:'الرياضيات',rows:[{enrollmentId:f.range[0].enrollmentId,revision:0,values:[null,9,null,null]}]}));
 const bad=mark(f);assert.equal(f.send(bad).state,'conflict');assert.equal(f.db.prepare('SELECT count(*) n FROM grade_change_requests').get().n,0);
 const good=mark(f);good.rows[0].values=[4,null,null,null];assert.equal(f.send(good).state,'applied');assert.deepEqual(JSON.parse(f.db.prepare('SELECT values_json FROM monthly_marks').get().values_json),[4,9,null,null]);
}finally{f.db.close();}});
test('invalid values roll back sync receipt and official marks; foreign scopes and revoked devices fail',()=>{const f=setup();try{
 const op=mark(f);op.rows[0].values=[99,10,5,20];assert.throws(()=>f.send(op));assert.equal(f.db.prepare('SELECT count(*) n FROM offline_operations').get().n,0);assert.equal(f.db.prepare('SELECT count(*) n FROM monthly_marks').get().n,0);
 assert.throws(()=>f.send({...mark(f),scope:{...f.scope,schoolId:randomUUID()}}));
 f.db.prepare('UPDATE offline_devices SET revoked_at=? WHERE id=?').run('revoked',f.device.id);assert.throws(()=>f.send(mark(f)));
}finally{f.db.close();}});
test('existing own draft can be approved once, but an unselected draft cannot be duplicated',()=>{const f=setup();try{
 const op=mark(f);const req=f.run(()=>saveGradeRequest(f.db,f.uid,f.sid,{kind:'monthly',month:'1',reason:'إدخال سابق',rows:[{...op.rows[0],revision:0,values:[1,2,3,4]}]}));
 assert.throws(()=>f.send(op),/مسودة/);op.requestId=req.id;op.requestRevision=req.revision;assert.equal(f.send(op).request.id,req.id);assert.equal(f.db.prepare('SELECT count(*) n FROM grade_change_requests').get().n,1);
}finally{f.db.close();}});
test('section change uses existing enrollment rules and keeps grades intact',()=>{const f=setup();try{
 const row=f.db.prepare('SELECT * FROM student_enrollments WHERE id=?').get(f.range[0].enrollmentId);
 const op={id:randomUUID(),type:'student',scope:f.scope,studentId:row.student_id,enrollmentId:row.id,field:'section_id',base:row.section_id,value:f.range[1].id};
 assert.equal(f.send(op).state,'applied');assert.equal(f.db.prepare('SELECT section_id FROM student_enrollments WHERE id=?').get(row.id).section_id,f.range[1].id);
}finally{f.db.close();}});

test('real foreign school and branch records are not exposed or writable; teachers cannot use administrator devices',()=>{const f=setup();try{
 const other=createSchool(f.db,f.owner,{name:'Other school'}),otherBranch=requestBranch(f.db,f.owner,other,{name:'Other branch'});activateBranch(f.db,f.owner,otherBranch,'ok');
 const foreign=saveStudent(f.db,f.owner,other,{branchId:otherBranch,name:'Private other student'});
 const branch=requestBranch(f.db,f.owner,f.sid,{name:'Second branch'});activateBranch(f.db,f.owner,branch,'ok');const branchStudent=saveStudent(f.db,f.owner,f.sid,{branchId:branch,name:'Private branch student'});
 const snapshot=f.run(()=>offlineSnapshot(f.db,f.uid,f.sid,{deviceId:f.device.id}));assert.ok(!snapshot.data.students.some(s=>[foreign,branchStudent].includes(s.id)));
 for(const studentId of [foreign,branchStudent])assert.throws(()=>f.send({id:randomUUID(),type:'student',scope:f.scope,studentId,field:'phone',base:'',value:'12345'}));
 const teacher=createUser(f.db,f.owner,{schoolId:f.sid,branchId:f.bid,name:'Teacher',role:'teacher'});
 assert.throws(()=>workspaceScope.run({...f.context,userId:teacher},()=>offlineSnapshot(f.db,teacher,f.sid,{deviceId:f.device.id})));
 assert.equal(f.db.prepare('SELECT count(*) n FROM offline_operations').get().n,0);
}finally{f.db.close();}});

test('term exam approvals are bounded and idempotent; inactive months cannot be posted',()=>{const f=setup();try{
 const op=mark(f,{kind:'term'});op.rows[0].base=[null];op.rows[0].values=[30];assert.equal(f.send(op).state,'applied');f.send(op);assert.equal(f.db.prepare('SELECT count(*) n FROM term_exam_marks').get().n,1);
 const bad=structuredClone(op);bad.id=randomUUID();bad.rows[0].base=[30];bad.rows[0].values=[31];assert.throws(()=>f.send(bad));assert.equal(f.db.prepare('SELECT mark FROM term_exam_marks').get().mark,30);
 assert.throws(()=>f.send(mark(f,{key:'3'})));assert.equal(f.db.prepare('SELECT count(*) n FROM monthly_marks').get().n,0);
}finally{f.db.close();}});

test('HTTP synchronization requires a session, CSRF token and selected workspace',async()=>{const f=setup();let handler;const server=createServer((req,res)=>handler(req,res));await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;handler=createApplication({db:f.db,origin,setupToken:''});try{
 const path=origin+'/api/schools/'+f.sid+'/offline-devices',body=JSON.stringify({label:'Test browser'});
 assert.equal((await fetch(path,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body})).status,401);
 const session=issueSession(f.db,f.uid);selectWorkspace(f.db,session.token,f.uid,{branchId:f.bid,periodId:f.p.id});const headers={'Content-Type':'application/json',Origin:origin,Cookie:'myschools_session='+session.token};
 assert.equal((await fetch(path,{method:'POST',headers,body})).status,403);
 const me=await(await fetch(origin+'/api/me',{headers})).json();headers['X-CSRF-Token']=me.csrf;
 assert.equal((await fetch(path,{method:'POST',headers,body})).status,201);
 assert.equal((await fetch(path,{method:'POST',headers:{...headers,Origin:'https://foreign.example'},body})).status,403);
}finally{await new Promise(r=>server.close(r));f.db.close();}});
