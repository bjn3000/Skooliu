import test from 'node:test';import assert from 'node:assert/strict';import {createServer} from 'node:http';
import {assistantFixture} from './assistant-finance.test.mjs';
import {actorFor} from '../src/core/access.mjs';
import {permissionCatalog,enforceProfileRoute} from '../src/core/permission-policy.mjs';
import {accessOverview,saveAccessRole,previewAccessRole,assignAccessRole,previewAccessAssignment,accessUserPreview} from '../src/modules/access-control.mjs';
import {createUser,requestBranch,activateBranch,updateSchoolUser} from '../src/modules/organization.mjs';
import {issueSession,resolveSession} from '../src/modules/auth.mjs';
import {selectWorkspace} from '../src/modules/workspace.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {createApplication} from '../src/server/application.mjs';
import {saveGradeRequest} from '../src/modules/grade-requests.mjs';
import {previewMonthlyCopy,commitMonthlyCopy} from '../src/modules/monthly-copy.mjs';
import {saveReceipt,postReceipt} from '../src/modules/receipts.mjs';
import {saveDaily,postDaily} from '../src/modules/daily.mjs';
import {addAccount,updateAccount,listAccounts,setChartPermission} from '../src/modules/accounts.mjs';
export function broadFixture(){const f=assistantFixture();const r=accessOverview(f.db,f.uid,f.sid).roles.find(r=>r.id===f.role.id);const permissions=permissionCatalog.filter(p=>p.bases.includes('branch_manager')).map(p=>p.key);f.role=saveAccessRole(f.db,f.uid,f.sid,{id:r.id,token:r.token,name:r.name,baseRole:r.base_role,permissions,reason:'تفويض موسع صريح'});return f;}
const roleInput=r=>({id:r.id,token:r.token,name:r.name,baseRole:r.base_role,permissions:r.permissions,reason:'اختبار'});
function assignmentInput(f,uid,rid){const all=accessOverview(f.db,f.uid,f.sid),u=all.users.find(u=>u.id===uid),r=all.roles.find(r=>r.id===rid);return {userId:uid,userToken:u.token,roleId:rid,roleToken:r.token,branchId:f.bid,reason:'إسناد محدود'};}
function role(f,name,permissions=['students.read'],extra={}){return saveAccessRole(f.db,f.uid,f.sid,{name,baseRole:'student_affairs',permissions,reason:'اختبار',...extra});}
const denied=e=>e.code==='FORBIDDEN';
test('delegation is bounded on server: self, director, defaults, management, shared and foreign scope protected',()=>{
 const f=broadFixture();try{
  const employee=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'موظف',role:'student_affairs'}),r=role(f,'عرض');
  const session=issueSession(f.db,employee);const input=assignmentInput(f,employee,r.id);
  assert.equal(previewAccessAssignment(f.db,f.assistant,f.sid,input).role,r.name);assignAccessRole(f.db,f.assistant,f.sid,input);assert.throws(()=>resolveSession(f.db,session.token));
  const view=accessOverview(f.db,f.assistant,f.sid);assert.equal(view.delegated,true);assert.ok(view.users.some(u=>u.id===employee));assert.ok(!view.users.some(u=>u.id===f.uid));assert.equal(view.users.find(u=>u.id===f.assistant).canAssign,false);assert.ok(!view.catalog.some(p=>p.key==='roles.delegate'));assert.ok(!view.roles.some(r=>r.id===f.role.id));
  const made=saveAccessRole(f.db,f.assistant,f.sid,{name:'دور فوّضه المساعد',baseRole:'student_affairs',permissions:['students.read','students.write'],reason:'اختبار'});assert.equal(made.isDefault,false);
  for(const id of [f.uid,f.assistant]){assert.throws(()=>accessUserPreview(f.db,f.assistant,f.sid,id),denied);assert.throws(()=>assignAccessRole(f.db,f.assistant,f.sid,assignmentInput(f,id,r.id)));}
  const own=accessOverview(f.db,f.uid,f.sid).roles.find(r=>r.id===f.role.id);assert.throws(()=>saveAccessRole(f.db,f.assistant,f.sid,{...roleInput(own),permissions:['students.read']}),denied);
  for(const patch of [{permissions:['roles.delegate'],baseRole:'branch_manager'},{permissions:['finance.read','finance.settings'],baseRole:'general_accountant'},{makeDefault:true}])assert.throws(()=>saveAccessRole(f.db,f.assistant,f.sid,{name:'تجاوز',baseRole:'student_affairs',permissions:['students.read'],reason:'اختبار',...patch}),denied);
  const def=role(f,'افتراضي',['students.read'],{makeDefault:true});assert.throws(()=>previewAccessRole(f.db,f.assistant,f.sid,{...roleInput(def),permissions:[]}),denied);
  // A legacy flag must not provide a side door around the dedicated API.
  assert.throws(()=>updateSchoolUser(f.db,f.assistant,f.sid,{id:employee,name:'x',role:'school_admin'}),denied);
  assert.throws(()=>setChartPermission(f.db,f.assistant,employee,true),denied);
  const otherBranch=requestBranch(f.db,f.owner,f.sid,{name:'آخر'});activateBranch(f.db,f.owner,otherBranch,'اختبار');
  const other=createUser(f.db,f.uid,{schoolId:f.sid,branchId:otherBranch,name:'موظف آخر',role:'student_affairs'});assignAccessRole(f.db,f.uid,f.sid,assignmentInput(f,other,r.id));
  const shared=accessOverview(f.db,f.uid,f.sid).roles.find(x=>x.id===r.id);
  assert.throws(()=>saveAccessRole(f.db,f.assistant,f.sid,{...roleInput(shared),permissions:[]}),denied);
  assert.throws(()=>assignAccessRole(f.db,f.assistant,f.sid,assignmentInput(f,other,made.id)),denied);
  assert.equal(accessOverview(f.db,f.assistant,f.sid).users.find(u=>u.id===other).canAssign,false);
  assert.deepEqual(f.db.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{f.db.close();}
});
test('revoked ceiling and concurrent role membership are rechecked at save, never just at preview',()=>{
 const f=broadFixture();try{
  const r=role(f,'تحرير',['students.read','students.write']),input=roleInput(r);previewAccessRole(f.db,f.assistant,f.sid,input);
  let own=accessOverview(f.db,f.uid,f.sid).roles.find(r=>r.id===f.role.id);saveAccessRole(f.db,f.uid,f.sid,{...roleInput(own),permissions:own.permissions.filter(k=>!['students.write','students.import'].includes(k))});
  const before=f.db.prepare('SELECT * FROM access_roles ORDER BY id').all();assert.throws(()=>saveAccessRole(f.db,f.assistant,f.sid,input),denied);assert.deepEqual(f.db.prepare('SELECT * FROM access_roles ORDER BY id').all(),before);
  own=accessOverview(f.db,f.uid,f.sid).roles.find(r=>r.id===f.role.id);saveAccessRole(f.db,f.uid,f.sid,{...roleInput(own),permissions:own.permissions.filter(k=>k!=='roles.delegate')});assert.throws(()=>accessOverview(f.db,f.assistant,f.sid),denied);
 }finally{f.db.close();}
});
test('explicit assistant can directly approve own marks and copy months, with blanks, conflicts and revocation',()=>{
 const f=broadFixture(),run=fn=>workspaceScope.run({...f.context,userId:f.assistant},fn);try{
  run(()=>{const req=saveGradeRequest(f.db,f.assistant,f.sid,{kind:'monthly',month:'1',approveImmediately:true,reason:'إدخال شخصي',rows:[{enrollmentId:f.eid,subjectName:'الرياضيات',revision:0,values:[0,8,null,15]}]});assert.equal(req.status,'posted');
   const input={sectionId:f.section,subjectName:'الرياضيات',sourceMonth:'1',targetMonth:'2'},plan=previewMonthlyCopy(f.db,f.assistant,f.sid,input);assert.equal(commitMonthlyCopy(f.db,f.assistant,f.sid,{...input,fingerprint:plan.fingerprint}).request.status,'posted');
   assert.deepEqual(JSON.parse(f.db.prepare("SELECT values_json FROM monthly_marks WHERE enrollment_id=? AND month='2'").get(f.eid).values_json),[0,8,null,15]);
  });
  const another=workspaceScope.run(f.context,()=>saveGradeRequest(f.db,f.uid,f.sid,{kind:'monthly',month:'3',reason:'إدخال المدير',rows:[{enrollmentId:f.eid,subjectName:'الرياضيات',revision:0,values:[1,2,3,4]}]}));
  run(()=>assert.throws(()=>saveGradeRequest(f.db,f.assistant,f.sid,{id:another.id,revision:another.revision,approveImmediately:true}),/إدخالاتك/));
  const own=accessOverview(f.db,f.uid,f.sid).roles.find(r=>r.id===f.role.id);saveAccessRole(f.db,f.uid,f.sid,{...roleInput(own),permissions:own.permissions.filter(k=>!['grades.direct','grades.copy'].includes(k))});
  run(()=>{assert.throws(()=>previewMonthlyCopy(f.db,f.assistant,f.sid,{}),denied);assert.throws(()=>saveGradeRequest(f.db,f.assistant,f.sid,{approveImmediately:true}),denied);});
 }finally{f.db.close();}
});
test('financial expansion explicitly permits branch posting and branch chart, never shared chart or other branches',()=>{
 const f=broadFixture();try{
  assert.equal(listAccounts(f.db,f.assistant,f.sid).canManage,true);
  const account=addAccount(f.db,f.assistant,f.sid,{parentId:f.get('1111').id,branchId:f.bid,autoCode:true,name:'صندوق جديد',kind:'posting'});updateAccount(f.db,f.assistant,f.sid,account.id,{name:'صندوق مفوض'});
  assert.throws(()=>updateAccount(f.db,f.assistant,f.sid,f.get('411').id,{name:'تغيير عام'}),denied);
  for(const kind of ['receipt','payment']){const id=saveReceipt(f.db,f.assistant,f.sid,f.input,kind);postReceipt(f.db,f.assistant,f.sid,id,kind);assert.equal(f.db.prepare('SELECT state FROM receipts WHERE id=?').get(id).state,'posted');}
  const input={periodId:f.period.id,branchId:f.bid,currency:'YER',date:'2026-12-08',reference:'قيد اختبار',lines:[{accountId:f.cash.id,debit:'10',credit:'0',memo:''},{accountId:f.get('411').id,debit:'0',credit:'10',memo:''}]};
  const id=saveDaily(f.db,f.assistant,f.sid,input);postDaily(f.db,f.assistant,f.sid,id);assert.equal(f.db.prepare('SELECT state FROM daily_entries WHERE id=?').get(id).state,'posted');
  assert.throws(()=>saveDaily(f.db,f.assistant,f.sid,{...input,branchId:null}),denied);
 }finally{f.db.close();}
});
test('live HTTP delegated access is allowed only for bounded routes and denies forged self/default grants',async()=>{
 const f=broadFixture();let handler;const server=createServer((q,r)=>handler(q,r));await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;handler=createApplication({db:f.db,origin});
 try{const session=issueSession(f.db,f.assistant);selectWorkspace(f.db,session.token,f.assistant,{branchId:f.bid,periodId:f.p.id});const call=async(method,tail,body)=>{const r=await fetch(origin+'/api/schools/'+f.sid+'/'+tail,{method,headers:{Cookie:'myschools_session='+session.token,Origin:origin,'X-CSRF-Token':session.csrf,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json()};};
  for(const tail of ['access-control','daily','opening'])assert.equal((await call('GET',tail)).status,200,tail);
  assert.equal((await call('POST','access-control/save',{name:'تجاوز',baseRole:'branch_manager',permissions:['roles.delegate'],reason:'محاولة'})).status,403);
  assert.equal((await call('POST','access-control/assign',assignmentInput(f,f.assistant,f.role.id))).status,403);
  for(const tail of ['offline-devices','periods','users','applications'])assert.equal((await call('POST',tail,{})).status,403,tail);
  assert.equal((await call('POST','monthly-copy/preview',{sectionId:f.section,subjectName:'الرياضيات',sourceMonth:'1',targetMonth:'2'})).status,200);
 }finally{await new Promise(r=>server.close(r));f.db.close();}
});
