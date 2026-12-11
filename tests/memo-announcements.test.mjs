import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {createUser,createSchool} from '../src/modules/organization.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {enableMemoWelcome,memoWelcome,deliverMemoAnnouncements} from '../src/modules/memo-announcements.mjs';
import {listMemos,changeMemo} from '../src/modules/personal-memos.mjs';

test('welcome sends once to existing school staff, appears in sent and inbox across branches, and excludes parents and other schools',()=>{
 const f=fixture();try{
  const b=f.db.prepare('SELECT id FROM branches WHERE school_id=? AND id<>?').get(f.sid,f.bid).id;
  const one=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'موظف أول',role:'teacher'});
  const two=createUser(f.db,f.uid,{schoolId:f.sid,branchId:b,name:'موظف ثان',role:'teacher'});
  const parent=createUser(f.db,f.uid,{schoolId:f.sid,branchId:b,name:'ولي الأمر',role:'parent'});
  const otherSchool=createSchool(f.db,f.owner,{name:'مدرسة أخرى'}),other=createUser(f.db,f.owner,{schoolId:otherSchool,name:'مدير آخر',role:'school_admin'});
  assert.throws(()=>enableMemoWelcome(f.db,one),e=>e.code==='FORBIDDEN');assert.throws(()=>enableMemoWelcome(f.db,f.owner),e=>e.code==='FORBIDDEN');
  const result=enableMemoWelcome(f.db,f.uid);assert.equal(result.delivered,2);assert.equal(result.total,2);
  assert.equal(enableMemoWelcome(f.db,f.uid).delivered,0);assert.equal(deliverMemoAnnouncements(f.db,one),0);
  const run=(id,branch,fn)=>workspaceScope.run({...f.context,userId:id,branchId:branch},fn);
  const sent=run(f.uid,f.bid,()=>listMemos(f.db,f.uid)).rows;assert.equal(sent.length,2);assert.ok(sent.every(r=>r.title===memoWelcome.title&&r.sender_id===f.uid));
  const inbox=run(two,b,()=>listMemos(f.db,two)).rows;assert.equal(inbox.length,1);assert.equal(inbox[0].body,memoWelcome.body);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM personal_memos WHERE recipient_id IN(?,?)').get(parent,other).n,0);
  const done=run(two,b,()=>changeMemo(f.db,two,inbox[0].id,{action:'complete',revision:1}));assert.ok(done.completed_at);
  assert.ok(run(f.uid,f.bid,()=>listMemos(f.db,f.uid)).rows.find(r=>r.recipient_id===two).completed_at);
  assert.equal(enableMemoWelcome(f.db,f.uid).delivered,0);assert.ok(run(two,b,()=>listMemos(f.db,two)).rows[0].completed_at);
 }finally{f.db.close();}
});

test('new employee gets welcome on creation only after school admin enables it; inactive accounts receive upon activation',()=>{
 const f=fixture();try{
  const account=(name,role='teacher')=>createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name,role});
  const original=account('قبل التفعيل');assert.equal(f.db.prepare('SELECT COUNT(*) n FROM personal_memos').get().n,0);
  f.db.prepare('UPDATE users SET active=0 WHERE id=?').run(original);assert.equal(enableMemoWelcome(f.db,f.uid).delivered,0);
  const fresh=account('جديد');assert.equal(f.db.prepare('SELECT COUNT(*) n FROM personal_memos WHERE recipient_id=?').get(fresh).n,1);
  const parent=account('ولي أمر','parent');assert.equal(f.db.prepare('SELECT COUNT(*) n FROM personal_memos WHERE recipient_id=?').get(parent).n,0);
  f.db.prepare('UPDATE users SET active=1 WHERE id=?').run(original);
  workspaceScope.run({...f.context,userId:original},()=>listMemos(f.db,original));assert.equal(f.db.prepare('SELECT COUNT(*) n FROM personal_memos WHERE recipient_id=?').get(original).n,1);
  assert.equal(deliverMemoAnnouncements(f.db,original),0);
  const otherSchool=createSchool(f.db,f.owner,{name:'دون إعلان'});createUser(f.db,f.owner,{schoolId:otherSchool,name:'مدير جديد',role:'school_admin'});assert.equal(f.db.prepare('SELECT COUNT(*) n FROM personal_memos WHERE school_id=?').get(otherSchool).n,0);
 }finally{f.db.close();}
});
