import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {fixture} from './monthly-marks.test.mjs';
import {createUser,createSchool,updateSchoolUser} from '../src/modules/organization.mjs';
import {accessOverview,saveAccessRole,previewAccessRole,assignAccessRole,accessUserPreview} from '../src/modules/access-control.mjs';
import {actorFor} from '../src/core/access.mjs';
import {enforceProfileRoute,routePermission} from '../src/core/permission-policy.mjs';
import {issueSession,resolveSession} from '../src/modules/auth.mjs';
import {selectWorkspace} from '../src/modules/workspace.mjs';
import {createApplication} from '../src/server/application.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {saveGradeRequest,transitionGradeRequest} from '../src/modules/grade-requests.mjs';

function save(f,input={}){return saveAccessRole(f.db,f.uid,f.sid,{name:'دور استعلام',baseRole:'branch_manager',permissions:['students.read','grades.read'],reason:'اختبار السياسة',...input});}
function assign(f,id,r){const user=accessOverview(f.db,f.uid,f.sid).users.find(u=>u.id===id);return assignAccessRole(f.db,f.uid,f.sid,{userId:id,userToken:user.token,roleId:r.id,roleToken:r.token,branchId:f.bid,reason:'إسناد للاختبار'});}

test('default role links existing and new staff, denies archive on HTTP, and propagates later restrictions',async()=>{
 const f=fixture();let handler;const server=createServer((req,res)=>handler(req,res));await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;handler=createApplication({db:f.db,origin,setupToken:''});
 try{
  const staff=name=>createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name,role:'student_affairs'}),two=staff('User two'),four=staff('User four');
  const r=save(f,{name:'شؤون الطلاب',baseRole:'student_affairs',permissions:['students.read','grades.read','grades.draft']});assign(f,four,r);
  const current=accessOverview(f.db,f.uid,f.sid).roles.find(x=>x.id===r.id),old=issueSession(f.db,two),oldFour=issueSession(f.db,four);
  const input={id:r.id,token:current.token,name:r.name,baseRole:r.base_role,permissions:r.permissions,makeDefault:true,reason:'توحيد دور شؤون الطلاب'};
  const preview=previewAccessRole(f.db,f.uid,f.sid,input);assert.deepEqual(new Set(preview.users.map(u=>u.id)),new Set([two,four]));
  const shared=saveAccessRole(f.db,f.uid,f.sid,{...input,defaultToken:preview.defaultToken});assert.equal(shared.isDefault,true);
  assert.throws(()=>resolveSession(f.db,old.token));assert.throws(()=>resolveSession(f.db,oldFour.token));
  const third=staff('New staff');
  for(const uid of [two,four,third]){
   assert.equal(actorFor(f.db,uid).accessProfile.id,r.id);
   const session=issueSession(f.db,uid);selectWorkspace(f.db,session.token,uid,{branchId:f.bid,periodId:f.p.id});
   for(const tail of ['certificate-archive','certificate-archive/summary','certificate-requirements']){const res=await fetch(origin+'/api/schools/'+f.sid+'/'+tail,{headers:{Cookie:'myschools_session='+session.token}});assert.equal(res.status,403,tail);}
   const res=await fetch(origin+'/api/schools/'+f.sid+'/academic-portal',{headers:{Cookie:'myschools_session='+session.token}});assert.equal(res.status,200);
  }
  const fresh=accessOverview(f.db,f.uid,f.sid).roles.find(x=>x.id===r.id);
  saveAccessRole(f.db,f.uid,f.sid,{id:r.id,token:fresh.token,name:r.name,baseRole:r.base_role,permissions:['students.read','grades.read'],reason:'منع حفظ المسودة للجميع'});
  for(const uid of [two,four,third])assert.throws(()=>enforceProfileRoute(f.db,actorFor(f.db,uid),'POST','/api/schools/'+f.sid+'/grade-requests'),e=>e.code==='FORBIDDEN');
  assert.equal(f.db.prepare('SELECT count(*) n FROM monthly_marks').get().n,0);assert.deepEqual(f.db.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{await new Promise(r=>server.close(r));f.db.close();}
});

test('default change preserves explicit exceptions, detects preview races and fails closed for inactive default',()=>{
 const f=fixture();try{
  const create=name=>createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name,role:'student_affairs'});
  const a=create('A'),b=create('B');
  let first=save(f,{name:'Default',baseRole:'student_affairs',permissions:['students.read'],makeDefault:true});
  const special=save(f,{name:'Special',baseRole:'student_affairs',permissions:['grades.read']});assign(f,b,special);
  const next=save(f,{name:'Replacement',baseRole:'student_affairs',permissions:['documents.read']});
  const input={id:next.id,token:next.token,name:next.name,baseRole:next.base_role,permissions:next.permissions,makeDefault:true,reason:'استبدال'};
  const stale=previewAccessRole(f.db,f.uid,f.sid,input);const c=create('C');
  assert.throws(()=>saveAccessRole(f.db,f.uid,f.sid,{...input,defaultToken:stale.defaultToken}),/تغير مستخدمو الدور/);
  const fresh=previewAccessRole(f.db,f.uid,f.sid,input);saveAccessRole(f.db,f.uid,f.sid,{...input,defaultToken:fresh.defaultToken});
  assert.equal(actorFor(f.db,a).accessProfile.id,next.id);assert.equal(actorFor(f.db,c).accessProfile.id,next.id);assert.equal(actorFor(f.db,b).accessProfile.id,special.id);
  const otherSchool=createSchool(f.db,f.owner,{name:'Other default school'}),otherBranch=f.db.prepare('SELECT id FROM branches WHERE school_id=?').get(otherSchool).id,other=createUser(f.db,f.owner,{schoolId:otherSchool,branchId:otherBranch,name:'Other',role:'student_affairs'});assert.equal(actorFor(f.db,other).accessProfile,null);
  f.db.prepare('UPDATE access_roles SET active=0 WHERE id=?').run(next.id);
  const count=f.db.prepare('SELECT count(*) n FROM users').get().n;assert.throws(()=>create('Blocked'),/غير صالح/);assert.equal(f.db.prepare('SELECT count(*) n FROM users').get().n,count);
  assert.throws(()=>actorFor(f.db,a),/غير صالح/);
 }finally{f.db.close();}
});
test('student-affairs grade read permission permits results but denies every save path and cancellation of own draft',async()=>{
 const f=fixture();let handler;const server=createServer((req,res)=>handler(req,res));await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;handler=createApplication({db:f.db,origin,setupToken:''});
 try{
  const uid=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'Student affairs read only',role:'student_affairs'}),run=fn=>workspaceScope.run({...f.context,userId:uid},fn);
  const request=run(()=>saveGradeRequest(f.db,uid,f.sid,{kind:'monthly',month:'1',reason:'مسودة قبل تغيير الدور',rows:[{enrollmentId:f.eid,subjectName:'الرياضيات',revision:0,values:[0,8,null,15]}]}));
  const role=save(f,{name:'شؤون الطلاب — عرض الدرجات فقط',baseRole:'student_affairs',permissions:['grades.read']});assign(f,uid,role);
  const session=issueSession(f.db,uid);selectWorkspace(f.db,session.token,uid,{branchId:f.bid,periodId:f.p.id});
  const call=async(method,tail,body)=>{const response=await fetch(origin+'/api/schools/'+f.sid+'/'+tail,{method,headers:{Cookie:'myschools_session='+session.token,Origin:origin,'X-CSRF-Token':session.csrf,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:response.status,data:await response.json()};};
  for(const tail of ['academic-portal','monthly-marks','grade-requests','student-grade-summary?enrollmentId='+f.eid])assert.equal((await call('GET',tail)).status,200,tail);
  for(const method of ['GET','POST'])assert.equal((await call(method,'student-transfer-certificate')).status,403);
  for(const tail of ['grade-requests','grade-requests/'+request.id,'grade-requests/'+request.id+'/cancel','grade-requests/'+request.id+'/post','grade-requests/'+request.id+'/revert','monthly-marks','student-monthly-marks','class-term-exams','student-term-exams','monthly-fill/commit','monthly-copy/commit'])assert.equal((await call('POST',tail,{revision:request.revision,approveImmediately:true})).status,403,tail);
  assert.throws(()=>run(()=>saveGradeRequest(f.db,uid,f.sid,{id:request.id})),e=>e.code==='FORBIDDEN');
  assert.throws(()=>run(()=>transitionGradeRequest(f.db,uid,f.sid,request.id,'cancel',{revision:request.revision})),e=>e.code==='FORBIDDEN');
  const after=f.db.prepare('SELECT status,revision,rows_json FROM grade_change_requests WHERE id=?').get(request.id);assert.equal(after.status,'draft');assert.equal(after.revision,request.revision);assert.deepEqual(JSON.parse(after.rows_json)[0].after,[0,8,null,15]);assert.equal(f.db.prepare('SELECT count(*) n FROM monthly_marks').get().n,0);
 }finally{await new Promise(r=>server.close(r));f.db.close();}
});
test('role persistence, protected admin, tenant isolation, dependencies and optimistic concurrency',()=>{const f=fixture();try{
 const before=f.db.prepare('SELECT * FROM users').all(),r=save(f);assert.deepEqual(f.db.prepare('SELECT * FROM users').all(),before);
 assert.equal(accessOverview(f.db,f.uid,f.sid).roles.length,1);
 assert.throws(()=>save(f,{name:'مدير النظام'}),/محجوز/);
 assert.throws(()=>save(f,{name:'نسخ مطلق',baseRole:'school_admin',permissions:[]}),/أساس/);
 assert.throws(()=>save(f,{name:'رفع',baseRole:'teacher',permissions:['roles.manage']}),/غير متاحة/);
 assert.throws(()=>save(f,{name:'اعتماد',permissions:['grades.approve']}),/فعّل/);
 assert.throws(()=>assign(f,f.uid,r),/محمي/);
 const sid=createSchool(f.db,f.owner,{name:'Other'});assert.throws(()=>accessOverview(f.db,f.uid,sid));
 assert.throws(()=>saveAccessRole(f.db,f.uid,f.sid,{id:r.id,token:'old',name:r.name,baseRole:r.base_role,permissions:r.permissions,reason:'old'}),/تغير/);
 assert.equal(previewAccessRole(f.db,f.uid,f.sid,{id:r.id,token:r.token,name:r.name,baseRole:r.base_role,permissions:['students.read']}).removed[0],'grades.read');
 assert.deepEqual(f.db.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{f.db.close();}});
test('assignment revokes sessions, retains bounded teacher scope, blocks escalation and unknown endpoints',()=>{const f=fixture();try{
 const teacher=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,role:'teacher',name:'Teacher'});
 f.db.prepare('INSERT INTO teacher_assignments VALUES(?,?,?)').run(teacher,f.section,'الرياضيات');
 const session=issueSession(f.db,teacher),r=save(f,{name:'معلم',baseRole:'teacher',permissions:['grades.read','grades.draft','grades.submit']});assign(f,teacher,r);
 assert.throws(()=>resolveSession(f.db,session.token));assert.equal(f.db.prepare('SELECT COUNT(*) n FROM teacher_assignments WHERE user_id=?').get(teacher).n,1);
 const a=actorFor(f.db,teacher);assert.equal(a.accessProfile.name,'معلم');
 for(const [method,path] of [['POST','grade-requests/x/post'],['POST','monthly-copy/commit'],['GET','student-directory'],['POST','access-control/save'],['GET','new-unclassified-api']])assert.throws(()=>enforceProfileRoute(f.db,a,method,'/api/schools/'+f.sid+'/'+path));
 assert.doesNotThrow(()=>enforceProfileRoute(f.db,a,'POST','/api/schools/'+f.sid+'/teacher-workspace'));
 assert.throws(()=>accessOverview(f.db,teacher,f.sid));assert.throws(()=>saveAccessRole(f.db,teacher,f.sid,{...r,reason:'forged'}));
 assert.throws(()=>updateSchoolUser(f.db,f.uid,f.sid,{id:teacher,name:'Upgrade',role:'branch_manager'}),/الدور المخصص/);
 const view=accessUserPreview(f.db,f.uid,f.sid,teacher);assert.equal(view.assignments.length,1);assert.match(view.scope,/المواد/);
 const current=accessOverview(f.db,f.uid,f.sid).roles.find(x=>x.id===r.id),fresh=issueSession(f.db,teacher);
 saveAccessRole(f.db,f.uid,f.sid,{id:r.id,token:current.token,name:r.name,baseRole:r.base_role,permissions:['grades.read'],reason:'سحب الإدخال'});
 assert.throws(()=>resolveSession(f.db,fresh.token));assert.throws(()=>enforceProfileRoute(f.db,a,'POST','/api/schools/'+f.sid+'/grade-requests'));
 assert.equal(f.db.prepare('SELECT COUNT(*) n FROM monthly_marks').get().n,0);
 }finally{f.db.close();}});
test('live HTTP permission gate: read-only manager, financial posting, teacher scope, legacy admin unchanged',async()=>{
 const f=fixture();let handler;const server=createServer((req,res)=>handler(req,res));await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;handler=createApplication({db:f.db,origin,setupToken:''});
 const login=uid=>{const s=issueSession(f.db,uid);selectWorkspace(f.db,s.token,uid,{branchId:f.bid,periodId:f.p.id});return s;};
 const call=async(s,method,path,body)=>{const res=await fetch(origin+path,{method,headers:{Cookie:'myschools_session='+s.token,Origin:origin,'Content-Type':'application/json','X-CSRF-Token':s.csrf},...(body?{body:JSON.stringify(body)}:{})});return {status:res.status,body:await res.json()};};
 const path=tail=>'/api/schools/'+f.sid+'/'+tail;
 try{
 const manager=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,role:'branch_manager',name:'Read only'}),r=save(f);assign(f,manager,r);const s=login(manager);
 assert.equal((await call(s,'GET',path('student-directory'))).status,200);
 for(const tail of ['students','grade-requests','grade-requests/'+f.uid+'/post','monthly-copy/commit','access-control/save'])assert.equal((await call(s,'POST',path(tail),{})).status,403,tail);
 assert.equal((await call(s,'POST','/api/branch-user-permission',{userId:manager,enabled:true})).status,403);
 const accountant=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,role:'branch_accountant',name:'Cashier'}),fr=save(f,{name:'إدخال مالي',baseRole:'branch_accountant',permissions:['finance.read','receipts.write']});assign(f,accountant,fr);const fs=login(accountant);
 assert.equal((await call(fs,'GET',path('receipts'))).status,200);assert.equal((await call(fs,'POST',path('receipts/'+f.uid+'/post'),{})).status,403);
 assert.equal((await call(fs,'POST',path('receipts'),{periodId:f.p.id,treasuryId:'invalid'})).status,400); // Allowed through policy; invalid voucher rejected by domain validation.
 const teacher=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,role:'teacher',name:'Assigned teacher'}),tr=save(f,{name:'معلم محدد',baseRole:'teacher',permissions:['grades.read','grades.draft','grades.submit']});f.db.prepare('INSERT INTO teacher_assignments VALUES(?,?,?)').run(teacher,f.section,'الرياضيات');assign(f,teacher,tr);const ts=login(teacher);
 assert.equal((await call(ts,'POST',path('teacher-workspace'),{sectionId:f.section,subjectName:'الرياضيات',kind:'monthly',key:'1'})).status,200);
 assert.notEqual((await call(ts,'POST',path('teacher-workspace'),{sectionId:f.section,subjectName:'العلوم',kind:'monthly',key:'1'})).status,200);
 assert.equal((await call(ts,'POST',path('certificate-preview'),{})).status,403);
 assert.equal((await call(ts,'POST',path('certificate-preview/confirm-print'),{})).status,403);
 const admin=login(f.uid);assert.equal((await call(admin,'GET',path('access-control'))).status,200);assert.equal((await call(admin,'GET',path('student-directory'))).status,200);
 assert.equal(f.db.prepare('SELECT COUNT(*) n FROM monthly_marks').get().n,0);
 assert.equal(routePermission('POST',path('financial-report')),'finance.reports');
 }finally{await new Promise(r=>server.close(r));f.db.close();}
});
