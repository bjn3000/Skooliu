import test from 'node:test';
import {createUser} from '../src/modules/organization.mjs';
import {accessOverview,saveAccessRole,assignAccessRole} from '../src/modules/access-control.mjs';
import assert from 'node:assert/strict';
import {feeFixture} from './fee-notices.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {receiptFamily,allocationsFor} from '../src/modules/receipt-allocations.mjs';
import {listReceipts,postReceipt,saveReceipt} from '../src/modules/receipts.mjs';
import {openDatabase} from '../src/core/database.mjs';
import {studentStatements} from '../src/modules/student-statements.mjs';
import {financialReport} from '../src/modules/reports.mjs';
import {saveStudentGuardian} from '../src/modules/student-guardian.mjs';
import {studentEditToken,assignEnrollmentBus} from '../src/modules/students.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const split=(...items)=>({mode:'equal',rows:items.map(([enrollmentId,cents])=>({enrollmentId,cents}))});
function setup(t,run){
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-18T10:00:00Z')});
 const f=feeFixture(),{db,sid,uid,request:{accountId}}=f;
 t.after(()=>db.close());
 const input={...f.input,counterId:accountId};
 const options=()=>receiptFamily(db,uid,sid,{...input,accountId});
 const save=(distribution,other={})=>saveReceipt(db,uid,sid,{...input,distribution,...other});
 return workspaceScope.run({...f.context,startDate:'2026-07-01',endDate:'2027-06-30'},()=>run({...f,save,options,input,accountId}));
}

test('draft allocation is editable; posting credits the family once, preserving previous unallocated balance',t=>setup(t,f=>{
 const {db,sid,uid,save,options,eid,brother}=f;
 const before=options();
 assert.equal(before.students.length,2);
 assert.equal(before.unallocated,13000000);
 assert.equal(before.balance,before.unallocated);
 const id=save(split([eid,10025]));
 assert.deepEqual(options(),before);
 assert.equal(allocationsFor(db,id)[0].cents,10025);
 save(split([eid,5013],[brother,5012]),{id});
 assert.deepEqual(listReceipts(db,uid,sid).find(r=>r.id===id).allocations.map(a=>a.cents),[5013,5012]);
 const manual={...split([eid,6025],[brother,4000]),mode:'manual'};
 save(manual,{id});
 assert.throws(()=>save(undefined,{id}),/توزيع/);
 assert.deepEqual(options(),before);
 postReceipt(db,uid,sid,id);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM receipt_lines WHERE receipt_id=?').get(id).n,2);
 const after=options();
 assert.equal(after.unallocated,before.unallocated);
 assert.equal(after.balance,before.balance-10025);
 assert.equal(after.balance,f.call('balance').balance);
 assert.equal(after.students.find(r=>r.enrollmentId===eid).paid,6025);
 assert.equal(after.students.find(r=>r.enrollmentId===brother).paid,4000);
 assert.throws(()=>postReceipt(db,uid,sid,id));
 assert.throws(()=>save(manual,{id}));
 assert.throws(()=>db.prepare('DELETE FROM receipt_allocations WHERE receipt_id=?').run(id));
 assert.throws(()=>db.prepare('UPDATE receipt_allocations SET base_cents=1 WHERE receipt_id=?').run(id));
}));

test('reject invalid selections and recheck family membership at approval',t=>setup(t,f=>{
 const {db,sid,uid,save,eid,brother,accountId}=f;
 const id=save(split([eid,10025]));
 const before=allocationsFor(db,id);
 for(const value of [split(),split([eid,10026]),split([eid,5013],[eid,5012]),split([eid,10025],[brother,0]),
  split([eid,5012],[brother,5013]),split(['unknown',10025]),{...split([eid,10024]),mode:'manual'}]){
  assert.throws(()=>save(value,{id}));
 }
 assert.throws(()=>saveReceipt(db,uid,sid,{...f.input,distribution:split([eid,10025])},'payment'));
 assert.throws(()=>save(split([eid,10025]),{id,counterId:f.get('411').id}));
 assert.throws(()=>workspaceScope.run({...f.context,branchId:'wrong'},()=>f.options()));
 assert.throws(()=>receiptFamily(db,f.assistant,sid,{...f.input,accountId}));
 assert.deepEqual(allocationsFor(db,id),before);
 db.prepare('UPDATE students SET guardian_id=NULL WHERE id=?').run(f.student);
 assert.throws(()=>postReceipt(db,uid,sid,id));
 assert.equal(db.prepare('SELECT state FROM receipts WHERE id=?').get(id).state,'draft');
 assert.equal(db.prepare('SELECT COUNT(*) n FROM receipt_lines WHERE receipt_id=?').get(id).n,0);
}));

test('account with no student detail permission cannot read, alter or post allocated rows',t=>setup(t,f=>{
 const {db,sid,uid,bid,accountId,input,save,eid}=f;
 const reader=createUser(db,uid,{schoolId:sid,branchId:bid,role:'branch_accountant',name:'موظف للاختبار'});
 const role=saveAccessRole(db,uid,sid,{name:'سندات دون طلاب',baseRole:'branch_accountant',
  permissions:['finance.read','receipts.write','receipts.post'],reason:'test'});
 const user=accessOverview(db,uid,sid).users.find(u=>u.id===reader);
 assignAccessRole(db,uid,sid,{userId:reader,userToken:user.token,roleId:role.id,roleToken:role.token,branchId:bid,reason:'test'});
 const id=save(split([eid,10025]));
 workspaceScope.run({...workspaceScope.getStore(),userId:reader},()=>{
  assert.throws(()=>receiptFamily(db,reader,sid,{accountId,...input}),{code:'FORBIDDEN'});
  assert.equal(listReceipts(db,reader,sid).find(r=>r.id===id).allocations,undefined);
  assert.throws(()=>saveReceipt(db,reader,sid,{...input,id,distribution:null}),{code:'FORBIDDEN'});
  assert.throws(()=>postReceipt(db,reader,sid,id),{code:'FORBIDDEN'});
 });
 assert.equal(allocationsFor(db,id).length,1);
 assert.throws(()=>save(null,{id}));
}));

test('foreign currency allocation reconciles both amounts exactly',t=>setup(t,f=>{
 const id=f.save(split([f.eid,5013],[f.brother,5012]),{currency:'USD',exchangeRate:'2.345'});
 postReceipt(f.db,f.uid,f.sid,id);
 const row=listReceipts(f.db,f.uid,f.sid).find(r=>r.id===id);
 assert.equal(row.allocations.reduce((n,r)=>n+r.base,0),row.amount);
 assert.equal(row.allocations.reduce((n,r)=>n+r.cents,0),10025);
 assert.equal(f.options().balance,13000000-row.amount);
}));

test('student statements show posted shares in order and keep family-only balances separate',t=>setup(t,f=>{
 const {db,uid,sid,accountId,eid,brother}=f;
 const statement=()=>studentStatements(db,uid,sid,accountId);
 const before=statement();
 assert.deepEqual(before.family,{opening:1000000,balance:13000000,allocated:0,unassignedReceipts:12000000});
 assert.equal(before.students.length,2);
 assert.ok(before.students.every(s=>!s.rows.length&&s.total===null&&s.difference===null));
 const draft=f.save(split([eid,10025]));
 assert.deepEqual(statement(),before);
 const first=f.save(split([eid,5013],[brother,5012]),{date:'2026-10-01'});
 postReceipt(db,uid,sid,draft);
 postReceipt(db,uid,sid,first);
 db.prepare('INSERT INTO fee_schedules VALUES(?,?,?,?,?,?,?,?,?)').run(sid,f.p.id,'2',200000,0,0,0,0,'YER');
 db.prepare("INSERT INTO bus_fees(id,school_id,period_id,number,route_name,annual_fee,currency) VALUES('bus',?,?,1,'تجريبي',50000,'YER')").run(sid,f.p.id);
 assignEnrollmentBus(db,uid,sid,{enrollmentId:eid,busId:'bus'});
 const changes=()=>db.prepare('SELECT total_changes() n').get().n,count=changes();
 const result=statement(),student=result.students.find(s=>s.id===f.student);
 assert.equal(changes(),count);
 assert.deepEqual(student.rows.map(r=>r.cumulative),[5013,15038]);
 assert.equal(student.total,250000);
 assert.equal(student.difference,250000-15038);
 assert.equal(result.students.find(s=>s.id!==f.student).paid,5012);
 assert.equal(result.family.allocated,20050);
 assert.equal(result.family.balance,13000000-20050);
 const ledger=financialReport(db,uid,sid,{accountId,periodId:f.period.id}).statement;
 assert.equal(ledger.closing,result.family.balance);
 assert.equal(ledger.guardianAccountId,accountId);
 db.prepare('UPDATE fee_schedules SET books=NULL').run();
 assert.equal(statement().students[0].total,null);
 db.prepare("UPDATE fee_schedules SET books=0,currency='USD'").run();
 assert.equal(statement().students[0].difference,null);
}));

test('a guardian change retains only the student share from the previous account without reposting',t=>setup(t,f=>{
 const {db,uid,sid,accountId,eid,brother,student}=f;
 const receipt=f.save({mode:'manual',rows:[{enrollmentId:eid,cents:7000},{enrollmentId:brother,cents:3025}]});
 postReceipt(db,uid,sid,receipt);
 const prior=studentStatements(db,uid,sid,accountId);
 const token=studentEditToken(db.prepare('SELECT * FROM students WHERE id=?').get(student));
 const {guardian}=saveStudentGuardian(db,uid,sid,{studentId:student,token,name:'ولي مستقل للتجربة',relationship:'الأب',createAccount:true});
 const current=studentStatements(db,uid,sid,guardian.account_id);
 assert.equal(current.students.length,1);
 assert.equal(current.students[0].paid,7000);
 assert.equal(current.students[0].rows[0].previous,true);
 assert.equal(current.students[0].rows[0].account,prior.guardian);
 assert.equal(current.family.balance,0);
 assert.equal(current.family.allocated,0);
 const original=studentStatements(db,uid,sid,accountId);
 assert.deepEqual(original.family,prior.family);
 assert.equal(original.students.length,1);
 assert.equal(original.students[0].paid,3025);
 const next=f.save(split([eid,10025]),{counterId:guardian.account_id,currency:'USD',exchangeRate:'2.345'});
 postReceipt(db,uid,sid,next);
 const after=studentStatements(db,uid,sid,guardian.account_id),share=allocationsFor(db,next)[0];
 assert.equal(after.students[0].paid,7000+share.base);
 assert.equal(after.students[0].rows[1].original,10025);
 assert.equal(after.students[0].rows[1].unit,'USD');
 assert.equal(after.family.balance,-share.base);
 assert.equal(after.family.allocated,share.base);
}));

test('student statements require both permissions, current branch, school and academic scope',t=>setup(t,f=>{
 const {db,uid,sid,bid,accountId}=f,context=workspaceScope.getStore();
 const view=(user=uid,account=accountId)=>studentStatements(db,user,sid,account);
 const denied={code:'FORBIDDEN'};
 for(const c of [null,{...context,branchId:'other'},{...context,schoolId:'other'},{...context,periodId:f.period.id}]){
  assert.throws(()=>workspaceScope.run(c,()=>view()),denied);
 }
 assert.throws(()=>view(uid,f.cash.id),denied);
 for(const key of ['students.read','finance.reports']){
  const reader=createUser(db,uid,{schoolId:sid,branchId:bid,role:'branch_accountant',name:'صلاحية واحدة '+key});
  const role=saveAccessRole(db,uid,sid,{name:'صلاحية واحدة '+key,baseRole:'branch_accountant',permissions:['finance.read',key],reason:'test'});
  const user=accessOverview(db,uid,sid).users.find(u=>u.id===reader);
  assignAccessRole(db,uid,sid,{userId:reader,userToken:user.token,roleId:role.id,roleToken:role.token,branchId:bid,reason:'test'});
  assert.throws(()=>workspaceScope.run({...context,userId:reader},()=>view(reader)),denied);
 }
}));

test('schema 70 upgrade creates an empty subledger without assigning old receipts',t=>{
 const root=mkdtempSync(join(tmpdir(),'receipt-upgrade-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const file=join(root,'test.sqlite');
 let db=openDatabase(file);
 db.exec('DROP TABLE receipt_allocations; PRAGMA user_version=70');db.close();
 db=openDatabase(file);
 assert.equal(db.prepare('pragma user_version').get().user_version,71);
 assert.equal(db.prepare('SELECT count(*) n FROM receipt_allocations').get().n,0);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 db.close();
});
