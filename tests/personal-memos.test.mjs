import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase} from '../src/core/database.mjs';
import {fixture} from './monthly-marks.test.mjs';
import {createUser,createSchool,provisionPlatformOwner} from '../src/modules/organization.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {listMemos,createMemo,changeMemo} from '../src/modules/personal-memos.mjs';
import {issueSession} from '../src/modules/auth.mjs';
import {selectWorkspace} from '../src/modules/workspace.mjs';
import {createApplication} from '../src/server/application.mjs';
import {routePermission} from '../src/core/permission-policy.mjs';

function setup(){const f=fixture();f.staff=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'زميل',role:'teacher'});f.other=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'زميل آخر',role:'teacher'});f.run=(uid,fn)=>workspaceScope.run({...f.context,userId:uid},fn);return f;}
const note=()=>({id:randomUUID(),title:'مراجعة شهادة الطالب',body:'راجع البيانات قبل الطباعة',remindAt:'2026-12-08T07:30:00.000Z'});
const forbidden=fn=>assert.throws(fn,e=>e.code==='FORBIDDEN');

test('personal memos are private even from the administrator; recipients confined to active school/branch staff',()=>{
 const f=setup();try{
  const branch=f.db.prepare('SELECT id FROM branches WHERE school_id=? AND id<>?').get(f.sid,f.bid).id;
  const outside=createUser(f.db,f.uid,{schoolId:f.sid,branchId:branch,name:'فرع آخر',role:'teacher'});
  const school=createSchool(f.db,f.owner,{name:'مدرسة أخرى'}),outsider=createUser(f.db,f.owner,{schoolId:school,name:'مدير آخر',role:'school_admin'});
  const own=f.run(f.staff,()=>createMemo(f.db,f.staff,note()));
  assert.equal(f.run(f.uid,()=>listMemos(f.db,f.uid)).rows.length,0);
  assert.equal(f.run(f.other,()=>listMemos(f.db,f.other)).rows.length,0);
  forbidden(()=>f.run(f.uid,()=>changeMemo(f.db,f.uid,own.id,{action:'read'})));
  const contacts=f.run(f.staff,()=>listMemos(f.db,f.staff)).recipients;
  assert.ok(contacts.some(x=>x.id===f.uid));assert.ok(contacts.some(x=>x.id===f.other));
  assert.ok(!contacts.some(x=>[outside,outsider].includes(x.id)));
  for(const recipientId of [outside,outsider])forbidden(()=>f.run(f.staff,()=>createMemo(f.db,f.staff,{...note(),recipientId})));
  f.db.prepare('UPDATE users SET active=0 WHERE id=?').run(f.other);
  forbidden(()=>f.run(f.staff,()=>createMemo(f.db,f.staff,{...note(),recipientId:f.other})));
  forbidden(()=>workspaceScope.run({...f.context,userId:f.staff,branchId:branch},()=>listMemos(f.db,f.staff)));
  forbidden(()=>listMemos(f.db,f.staff));
 }finally{f.db.close();}
});

test('directed note is visible only to sender and recipient, completion records server time, no grade mutation',()=>{
 const f=setup();try{
  const before=f.db.prepare('SELECT * FROM monthly_marks').all();
  const n=f.run(f.uid,()=>createMemo(f.db,f.uid,{...note(),recipientId:f.staff}));
  assert.equal(f.run(f.staff,()=>listMemos(f.db,f.staff)).rows[0].sender_name,'Admin');
  assert.equal(f.run(f.other,()=>listMemos(f.db,f.other)).rows.length,0);
  forbidden(()=>f.run(f.uid,()=>changeMemo(f.db,f.uid,n.id,{action:'complete',revision:1})));
  forbidden(()=>f.run(f.staff,()=>changeMemo(f.db,f.staff,n.id,{...note(),action:'edit',revision:1})));
  forbidden(()=>f.run(f.other,()=>changeMemo(f.db,f.other,n.id,{action:'read'})));
  const read=f.run(f.staff,()=>changeMemo(f.db,f.staff,n.id,{action:'read'}));assert.ok(read.read_at);assert.equal(read.revision,1);
  const done=f.run(f.staff,()=>changeMemo(f.db,f.staff,n.id,{action:'complete',revision:1,completedAt:'wrong'}));
  assert.ok(Math.abs(Date.now()-Date.parse(done.completed_at))<1000);
  assert.equal(f.run(f.uid,()=>listMemos(f.db,f.uid)).rows[0].completed_at,done.completed_at);
  assert.throws(()=>f.run(f.staff,()=>changeMemo(f.db,f.staff,n.id,{action:'reopen',revision:1})),e=>e.code==='CONFLICT');
  const reopened=f.run(f.staff,()=>changeMemo(f.db,f.staff,n.id,{action:'reopen',revision:2}));assert.equal(reopened.completed_at,null);
  const snoozed=f.run(f.staff,()=>changeMemo(f.db,f.staff,n.id,{action:'snooze',revision:3}));assert.ok(Math.abs(Date.parse(snoozed.remind_at)-Date.now()-600000)<1000);
  forbidden(()=>f.run(f.uid,()=>changeMemo(f.db,f.uid,n.id,{action:'delete',revision:4})));
  assert.deepEqual(f.db.prepare('SELECT * FROM monthly_marks').all(),before);
 }finally{f.db.close();}
});

test('personal edit, completion, deletion, retry deduplication and invalid input',()=>{
 const f=setup();try{
  const input=note(),run=fn=>f.run(f.staff,fn),n=run(()=>createMemo(f.db,f.staff,input));
  assert.equal(run(()=>createMemo(f.db,f.staff,input)).id,n.id);assert.equal(run(()=>listMemos(f.db,f.staff)).rows.length,1);
  assert.throws(()=>run(()=>createMemo(f.db,f.staff,{...input,title:'different'})),e=>e.code==='CONFLICT');
  forbidden(()=>f.run(f.other,()=>createMemo(f.db,f.other,input)));
  const edited=run(()=>changeMemo(f.db,f.staff,n.id,{action:'edit',revision:1,title:'جديد',body:'',remindAt:null}));assert.equal(edited.remind_at,null);
  const done=run(()=>changeMemo(f.db,f.staff,n.id,{action:'complete',revision:2}));assert.ok(done.completed_at);
  run(()=>changeMemo(f.db,f.staff,n.id,{action:'delete',revision:3}));assert.equal(run(()=>listMemos(f.db,f.staff)).rows.length,0);
  for(const change of [{title:''},{title:'x'.repeat(161)},{body:'x'.repeat(4001)},{remindAt:'bad'},{remindAt:'2026-12-08T10:00'},{id:'bad'}])assert.throws(()=>run(()=>createMemo(f.db,f.staff,{...note(),...change})),e=>e.code==='INVALID_INPUT');
 }finally{f.db.close();}
});

test('HTTP memos use session user, enforce CSRF and ignore forged sender; available to custom roles without grade access',async()=>{
 const f=setup();let server;
 try{
  const roleId=randomUUID();f.db.prepare("INSERT INTO access_roles(id,school_id,name,base_role,permissions_json,updated_by,updated_at) VALUES(?,?,?,?,?,?,?)").run(roleId,f.sid,'دور محدود','teacher','[]',f.uid,new Date().toISOString());f.db.prepare('INSERT INTO access_user_roles VALUES(?,?,?)').run(f.staff,f.sid,roleId);
  const sessions=new Map();for(const id of [f.staff,f.other]){const s=issueSession(f.db,id);selectWorkspace(f.db,s.token,id,{branchId:f.bid,periodId:f.p.id});sessions.set(id,s);}
  let handler;server=createServer((req,res)=>handler(req,res));await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;handler=createApplication({db:f.db,origin});
  const req=async(uid,path,body,csrf=true)=>{const s=sessions.get(uid);const r=await fetch(origin+path,{method:body?'POST':'GET',headers:{Cookie:'myschools_session='+s.token,Origin:origin,...(body?{'Content-Type':'application/json'}:{}),...(csrf?{'X-CSRF-Token':s.csrf}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json()};};
  assert.equal((await req(f.staff,'/api/personal-memos')).status,200);
  assert.equal((await req(f.staff,'/api/personal-memos',note(),false)).status,403);
  const n=await req(f.staff,'/api/personal-memos',{...note(),senderId:f.other,userId:f.other,recipientId:f.other});assert.equal(n.status,201);assert.equal(n.data.sender_id,f.staff);
  assert.equal((await req(f.other,'/api/personal-memos')).data.rows[0].id,n.data.id);
  assert.equal((await req(f.staff,'/api/personal-memos/'+n.data.id,{action:'complete',revision:1})).status,403);
  assert.equal((await req(f.other,'/api/personal-memos/'+n.data.id,{action:'complete',revision:1})).status,200);
  assert.equal(routePermission('GET','/api/personal-memos'),null);assert.equal(routePermission('POST','/api/personal-memos/anything'),'!');
 }finally{if(server)await new Promise(r=>server.close(r));f.db.close();}
});

test('memo migrations add empty memo storage without changing existing rows and can be reopened',()=>{
 const dir=mkdtempSync(join(tmpdir(),'skooliu-memos-')),path=join(dir,'db.sqlite');let db;
 try{db=openDatabase(path);const uid=provisionPlatformOwner(db,'Existing owner');createSchool(db,uid,{name:'Existing school'});db.exec('DROP TABLE personal_memos;DROP TABLE memo_announcements;PRAGMA user_version=56');
  const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map(r=>r.name);
  const snapshot=()=>Object.fromEntries(tables.map(t=>[t,db.prepare('SELECT * FROM "'+t+'"').all()]));const before=snapshot();db.close();db=openDatabase(path);
  assert.deepEqual(snapshot(),before);assert.equal(db.prepare('PRAGMA user_version').get().user_version,60);assert.equal(db.prepare('SELECT COUNT(*) n FROM personal_memos').get().n,0);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);db.close();db=openDatabase(path);assert.deepEqual(snapshot(),before);
 }finally{db?.close();rmSync(dir,{recursive:true,force:true});}
});
