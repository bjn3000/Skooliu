import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {assistantFixture} from './assistant-finance.test.mjs';
import {saveStudent,saveGuardian,saveEnrollment} from '../src/modules/students.mjs';
import {linkGuardianAccount} from '../src/modules/guardian-accounts.mjs';
import {saveOpening,postOpening} from '../src/modules/opening.mjs';
import {saveDaily,postDaily} from '../src/modules/daily.mjs';
import {saveReceipt,postReceipt} from '../src/modules/receipts.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {feeNotice,feeNoticeOptions} from '../src/modules/fee-notices.mjs';
import {issueSession} from '../src/modules/auth.mjs';
import {selectWorkspace} from '../src/modules/workspace.mjs';
import {createApplication} from '../src/server/application.mjs';
import {createUser} from '../src/modules/organization.mjs';
import {accessOverview,saveAccessRole,assignAccessRole} from '../src/modules/access-control.mjs';
import '../public/class-labels.js';
import '../public/fee-notices.js';

export function feeFixture(){
 const f=assistantFixture(),{db,sid,owner,bid,uid,period}=f;
 const guardianId=saveGuardian(db,owner,sid,{branchId:bid,name:'أحمد حسن'});
 const accountId=linkGuardianAccount(db,owner,sid,{guardianId});
 db.prepare('UPDATE students SET guardian_id=? WHERE id=?').run(guardianId,f.student);
 const studentId=saveStudent(db,owner,sid,{name:'فاطمة أحمد حسن',branchId:bid,guardianId,relationship:'أب'});
 const brother=saveEnrollment(db,owner,sid,{studentId,periodId:f.p.id,fileNumber:'0072',formNumber:'2',sectionId:f.section});
 const lines=(amount,code)=>[{accountId,debit:amount,credit:'0',memo:''},{accountId:f.get(code).id,debit:'0',credit:amount,memo:''}];
 const head={periodId:period.id,branchId:bid,date:'2026-07-01',currency:'YER',reference:'اختبار'};
 postOpening(db,uid,sid,saveOpening(db,uid,sid,{...head,lines:lines('10000','31')}));
 postDaily(db,uid,sid,saveDaily(db,uid,sid,{...head,lines:lines('240000','411')}));
 const pay=(amount,post=true,date='2026-09-01')=>{
  const receipt=saveReceipt(db,uid,sid,{...f.input,counterId:accountId,date,amount});
  if(post)postReceipt(db,uid,sid,receipt);
 };
 pay('120000');pay('10',false);
 const request={enrollmentId:brother,accountId,periodId:period.id,installment:2,deadline:'2027-01-31',amount:5000000};
 const call=(mode,fields={})=>workspaceScope.run({...f.context,startDate:'2026-07-01',endDate:'2027-06-30'},()=>feeNotice(db,uid,sid,{...request,mode,...fields}));
 return {...f,call,pay,request,brother};
}

function setup(t){
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-18T10:00:00Z')});
 const f=feeFixture();t.after(()=>f.db.close());return f;
}
test('fee notices reconcile posted movements only, keep a single family installment and snapshot on reprint',t=>{
 const f=setup(t),{db,call}=f;
 const count=()=>db.prepare('SELECT count(*) AS n FROM fee_notices').get().n;
 f.pay('12',true,'2027-01-02');
 assert.equal(call('balance').balance,13000000);
 const {notice}=call('preview');
 assert.deepEqual(notice.totals,[25000000,12000000,13000000]);
 assert.equal(notice.reference,'15.2.0001');
 assert.equal(count(),0);
 const print=()=>call('issue',{token:notice.token});
 assert.equal(print().issued,true);
 assert.equal(print().notice.reference,notice.reference);
 assert.equal(count(),1);
 assert.throws(()=>call('preview',{enrollmentId:f.eid}),/صدر إشعار/);
 f.pay('40000.50');
 assert.deepEqual(call('reprint').notice,notice);
 const next=call('preview',{installment:3});
 assert.equal(next.notice.reference,'15.2.0002');
 assert.equal(next.notice.totals[2],8999950);
 const html=buildFeeNotice({...notice,student:{...notice.student,student:'<script>bad</script>'}},true);
 assert.doesNotMatch(html,/<script>|معاينة قبل الإصدار/);
 assert.match(html,/15\.2\.0001/);
 assert.match(html,/80,000/);
 assert.match(html,/fee-notice\.css/);
 assert.match(buildFeeNotice(notice,false),/معاينة قبل الإصدار/);
 assert.equal(db.prepare('SELECT count(*) n FROM issued_document_references').get().n,0);
});
test('fee notices refuse stale balances, overpayment, invalid dates, mismatched accounts and zero debt',t=>{
 const {call,pay}=setup(t);
 const {token}=call('preview').notice;
 for(const fields of [{deadline:'2027-02-30'},{amount:0},{amount:13000001},{amount:1.5},{accountId:'other'},{periodId:'other'},{installment:0},{enrollmentId:'other'}])assert.throws(()=>call('preview',fields));
 pay('1');
 assert.throws(()=>call('issue',{token}),/تغيّر/);
 pay('129999');
 assert.equal(call('balance').balance,0);
 assert.throws(()=>call('preview'),/مدين/);
 assert.equal(call('balance').history.length,0);
});
test('fee notices check workspace and delegated print permissions, and scope API results',async t=>{
 const f=setup(t),{db,sid,uid,bid}=f;
 assert.throws(()=>feeNoticeOptions(db,uid,sid));
 assert.throws(()=>workspaceScope.run({...f.context,branchId:'other'},()=>feeNoticeOptions(db,uid,sid)));
 const reader=createUser(db,uid,{schoolId:sid,branchId:bid,name:'عرض فقط',role:'branch_accountant'});
 const role=saveAccessRole(db,uid,sid,{name:'تقارير دون طباعة',baseRole:'branch_accountant',permissions:['students.read','finance.read','finance.reports'],reason:'test'});
 const user=accessOverview(db,uid,sid).users.find(u=>u.id===reader);
 assignAccessRole(db,uid,sid,{userId:reader,userToken:user.token,roleId:role.id,roleToken:role.token,branchId:bid,reason:'test'});
 let handler;const server=createServer((q,r)=>handler(q,r));await new Promise(r=>server.listen(0,'127.0.0.1',r));
 t.after(()=>server.close());const origin='http://127.0.0.1:'+server.address().port;handler=createApplication({db,origin});
 for(const id of [reader,f.assistant]){
  const session=issueSession(db,id);selectWorkspace(db,session.token,id,{branchId:bid,periodId:f.p.id});
  const req=body=>fetch(origin+'/api/schools/'+sid+'/fee-notices',{method:body?'POST':'GET',headers:{Cookie:'myschools_session='+session.token,Origin:origin,'X-CSRF-Token':session.csrf,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  const options=await req();
  if(id===reader){assert.equal(options.status,403);assert.equal((await req({...f.request,mode:'issue'})).status,403);continue;}
  assert.equal(options.status,200);
  assert.equal((await options.json()).students.length,2);
  assert.equal((await req({...f.request,mode:'preview'})).status,200);
 }
});
