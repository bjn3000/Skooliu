import test from 'node:test';
import assert from 'node:assert/strict';
import {feeFixture} from './fee-notices.test.mjs';
import {updateAccount} from '../src/modules/accounts.mjs';
import {saveGuardian,studentDirectory} from '../src/modules/students.mjs';
import {createUser} from '../src/modules/organization.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';

function family(t){
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-18T10:00:00Z')});
 const f=feeFixture(),{db,uid,sid,bid,request:{accountId}}=f;
 t.after(()=>db.close());
 const read=()=>db.prepare(`SELECT g.id,g.name,a.name ledger,a.code FROM guardians g
  JOIN guardian_accounts ga ON ga.guardian_id=g.id JOIN accounts a ON a.id=ga.account_id
  WHERE a.id=?`).get(accountId);
 const {id}=read();
 const edit=(name,extra={},user=uid)=>saveGuardian(db,user,sid,{id,branchId:bid,name,...extra});
 const rename=(name,extra={},user=uid)=>updateAccount(db,user,sid,accountId,{name,...extra});
 return {...f,read,edit,rename,accountId};
}

test('one linked guardian, both directions, no change to siblings, postings or prior notice',t=>{
 const {db,context,uid,sid,read,edit,rename,call,accountId,bid}=family(t);
 const before=read();
 const other=saveGuardian(db,uid,sid,{branchId:bid,name:before.name});
 const {notice}=call('preview');
 call('issue',{token:notice.token});
 const snapshot=()=>['students','guardian_accounts','receipt_lines','opening_lines','daily_lines','fee_notices']
  .map(table=>db.prepare('SELECT * FROM '+table).all());
 const records=snapshot();
 workspaceScope.run(context,()=>{
  rename('الاسم الأول',{originalName:before.name});
  assert.deepEqual({...read()},{...before,name:'الاسم الأول',ledger:'الاسم الأول'});
  assert.throws(()=>edit(before.name,{originalName:before.name}),/تغيّر الاسم/);
  edit('الاسم الثاني',{originalName:'الاسم الأول'});
  assert.throws(()=>rename('الاسم الأول',{originalName:'الاسم الأول'}),/تغيّر الاسم/);
  const g=studentDirectory(db,uid,sid).guardians.find(r=>r.id===before.id);
  assert.equal(g.name,'الاسم الثاني');
  assert.equal(g.account_name,g.name);
  assert.equal(g.account_id,accountId);
 });
 assert.equal(db.prepare('SELECT name FROM guardians WHERE id=?').get(other).name,before.name);
 assert.deepEqual(snapshot(),records);
 assert.deepEqual(call('reprint').notice,notice);
 assert.equal(call('balance').balance,notice.totals[2]);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM audit_events WHERE action IN ('account.name_synced_from_guardian','guardian.name_synced_from_account')").get().n,2);
});

test('linked renames require both permissions and roll back both sides on failure',t=>{
 const {db,owner,sid,bid,read,edit,rename}=family(t);
 const initial=read();
 const staff=role=>createUser(db,owner,{schoolId:sid,branchId:role==='general_accountant'?null:bid,name:role,role});
 const registrar=staff('student_affairs'),accountant=staff('general_accountant');
 assert.throws(()=>edit('تعديل',{},registrar),{code:'FORBIDDEN'});
 assert.throws(()=>rename('تعديل',{},accountant),{code:'FORBIDDEN'});
 assert.deepEqual(read(),initial);
 edit(initial.name,{phone:'123'},registrar);
 rename(initial.name,{nameEn:'Test'},accountant);
 assert.deepEqual(read(),initial);
 db.exec("CREATE TRIGGER block_name BEFORE UPDATE OF name ON accounts BEGIN SELECT RAISE(ABORT,'blocked'); END");
 assert.throws(()=>edit('تغيير'),/blocked/);
 assert.deepEqual(read(),initial);
});

test('unrelated edits preserve existing differences and mismatched branches cannot sync',t=>{
 const {db,read,edit,rename,accountId}=family(t);
 db.prepare("UPDATE accounts SET name='اختلاف سابق' WHERE id=?").run(accountId);
 const before=read();
 edit(before.name,{phone:'456'});
 rename(before.ledger,{nameEn:'unchanged'});
 assert.deepEqual(read(),before);
 db.prepare('UPDATE accounts SET branch_id=NULL WHERE id=?').run(accountId);
 assert.throws(()=>edit('جديد'),{code:'FORBIDDEN'});
 assert.throws(()=>rename('جديد'),{code:'FORBIDDEN'});
 assert.deepEqual(read(),before);
});
