import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {fixture} from './monthly-marks.test.mjs';
import {createUser,requestBranch,activateBranch,createSchool} from '../src/modules/organization.mjs';
import {accessOverview,saveAccessRole,assignAccessRole} from '../src/modules/access-control.mjs';
import {validatePermissions} from '../src/core/permission-policy.mjs';
import {initializeChart,listAccounts,addAccount,updateAccount} from '../src/modules/accounts.mjs';
import {listTreasury,saveTreasury} from '../src/modules/treasury.mjs';
import {setCurrency,saveRate} from '../src/modules/currency.mjs';
import {createPeriods,updatePeriod} from '../src/modules/periods.mjs';
import {saveReceipt,postReceipt,listReceipts} from '../src/modules/receipts.mjs';
import {financialReport} from '../src/modules/reports.mjs';
import {saveOpening} from '../src/modules/opening.mjs';
import {saveDaily} from '../src/modules/daily.mjs';
import {issueSession,resolveSession} from '../src/modules/auth.mjs';
import {selectWorkspace} from '../src/modules/workspace.mjs';
import {createApplication} from '../src/server/application.mjs';

export const assistantPermissions=['dashboard.read','students.read','grades.read','finance.read','receipts.write','payments.write','finance.reports','finance.print'];
export function assistantFixture(){
 const f=fixture();
 initializeChart(f.db,f.owner,f.sid);setCurrency(f.db,f.owner,f.sid,'YER');
 const get=code=>listAccounts(f.db,f.owner,f.sid).accounts.find(a=>a.code===code);
 const cash=addAccount(f.db,f.owner,f.sid,{parentId:get('1111').id,branchId:f.bid,autoCode:true,name:'صندوق الفرع',kind:'posting'});
 const treasury=saveTreasury(f.db,f.owner,f.sid,{accountId:cash.id,branchId:f.bid,kind:'cash',isDefault:true});
 const [period]=createPeriods(f.db,f.owner,f.sid,{periods:[{kind:'financial',name:'2026',start:'2026-07-01',end:'2027-06-30'}]});updatePeriod(f.db,f.owner,f.sid,period.id,{action:'activate'});
 const assistant=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,role:'branch_manager',name:'مساعد مدير النظام'});
 const role=saveAccessRole(f.db,f.uid,f.sid,{name:'مساعد مدير النظام',baseRole:'branch_manager',permissions:assistantPermissions,reason:'تفويض الإدخال والمتابعة المالية دون الاعتماد'});
 const user=accessOverview(f.db,f.uid,f.sid).users.find(u=>u.id===assistant);
 assignAccessRole(f.db,f.uid,f.sid,{userId:assistant,userToken:user.token,roleId:role.id,roleToken:role.token,branchId:f.bid,reason:'اختبار المساعد'});
 const input={periodId:period.id,treasuryId:treasury,counterId:get('411').id,date:'2026-12-08',amount:'100.25',currency:'YER',payer:'جهة تجريبية',memo:'سند تجريبي'};
 return {...f,get,cash,treasury,period,assistant,role,input};
}
test('assistant delegation is opt-in, branch-scoped and limited to receipts/payments drafts',async()=>{
 const f=assistantFixture();let server;
 try{
  const denied=e=>e.code==='FORBIDDEN';
  const ordinary=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,role:'branch_manager',name:'مشرف بلا تفويض'});
  assert.throws(()=>listAccounts(f.db,ordinary,f.sid),denied);
  assert.throws(()=>listReceipts(f.db,ordinary,f.sid),denied);
  for(const key of ['finance.settings','roles.manage','offline.use'])assert.throws(()=>validatePermissions('branch_manager',['finance.read',key]));
  assert.equal(listAccounts(f.db,f.assistant,f.sid).canManage,false);
  assert.equal(listTreasury(f.db,f.assistant,f.sid).canManage,false);
  const receipt=saveReceipt(f.db,f.assistant,f.sid,f.input);
  const salary=saveReceipt(f.db,f.assistant,f.sid,{...f.input,counterId:f.get('511').id,memo:'تسليم رواتب'},'payment');
  const expense=saveReceipt(f.db,f.assistant,f.sid,{...f.input,counterId:f.get('512').id,memo:'مصاريف إيجار'},'payment');
  assert.equal(listReceipts(f.db,f.assistant,f.sid,'payment').length,2);
  for(const [id,kind] of [[receipt,'receipt'],[salary,'payment'],[expense,'payment']]){
   assert.throws(()=>postReceipt(f.db,f.assistant,f.sid,id,kind),denied);
   assert.equal(f.db.prepare('SELECT state FROM receipts WHERE id=?').get(id).state,'draft');
  }
  assert.equal(f.db.prepare('SELECT count(*) n FROM receipt_lines').get().n,0);
  assert.throws(()=>updateAccount(f.db,f.assistant,f.sid,f.cash.id,{name:'ممنوع'}),denied);
  assert.throws(()=>saveTreasury(f.db,f.assistant,f.sid,{},f.treasury),denied);
  assert.throws(()=>setCurrency(f.db,f.assistant,f.sid,'USD'),denied);
  assert.throws(()=>saveRate(f.db,f.assistant,f.sid,{}),denied);
  assert.throws(()=>saveOpening(f.db,f.assistant,f.sid,{}),denied);
  assert.throws(()=>saveDaily(f.db,f.assistant,f.sid,{}),denied);
  const branch=requestBranch(f.db,f.owner,f.sid,{name:'فرع آخر'});activateBranch(f.db,f.owner,branch,'اختبار');
  const otherCash=addAccount(f.db,f.owner,f.sid,{parentId:f.get('1111').id,branchId:branch,autoCode:true,name:'صندوق آخر',kind:'posting'});
  const otherTreasury=saveTreasury(f.db,f.owner,f.sid,{accountId:otherCash.id,branchId:branch,kind:'cash'});
  const other=saveReceipt(f.db,f.owner,f.sid,{...f.input,treasuryId:otherTreasury});
  assert.throws(()=>saveReceipt(f.db,f.assistant,f.sid,{...f.input,id:other}),denied);
  assert.throws(()=>saveReceipt(f.db,f.assistant,f.sid,{...f.input,treasuryId:otherTreasury}),denied);
  assert.throws(()=>saveReceipt(f.db,f.assistant,f.sid,{...f.input,counterId:otherCash.id}),denied);
  assert.ok(!listReceipts(f.db,f.assistant,f.sid).some(r=>r.id===other));
  assert.throws(()=>financialReport(f.db,f.assistant,f.sid,{periodId:f.period.id,branchId:branch}),denied);
  const foreign=createSchool(f.db,f.owner,{name:'مدرسة أخرى'});assert.throws(()=>listAccounts(f.db,f.assistant,foreign),denied);
  postReceipt(f.db,f.uid,f.sid,receipt); // The director retains final approval.
  assert.equal(financialReport(f.db,f.assistant,f.sid,{periodId:f.period.id,accountId:f.cash.id}).statement.closing,10025);
  let handler;server=createServer((q,r)=>handler(q,r));await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;handler=createApplication({db:f.db,origin});
  const session=issueSession(f.db,f.assistant);selectWorkspace(f.db,session.token,f.assistant,{branchId:f.bid,periodId:f.p.id});
  const call=async(method,tail,body)=>{const r=await fetch(origin+'/api/schools/'+f.sid+'/'+tail,{method,headers:{Cookie:'myschools_session='+session.token,Origin:origin,'X-CSRF-Token':session.csrf,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};};
  for(const tail of ['accounts','treasury','currency','exchange-rates','periods','receipts','payments','financial-report'])assert.equal((await call('GET',tail)).status,200,tail);
  assert.equal((await call('POST','payments',{...f.input,counterId:f.get('511').id})).status,200);
  for(const [method,tail] of [['GET','opening'],['GET','daily'],['POST','payments/'+salary+'/post'],['POST','receipts/'+receipt+'/post'],['POST','accounts'],['POST','treasury'],['POST','currency'],['POST','daily'],['POST','opening'],['POST','access-control/save'],['POST','offline-devices']])assert.equal((await call(method,tail,method==='POST'?{}:undefined)).status,403,tail);
  const fresh=accessOverview(f.db,f.uid,f.sid).roles.find(r=>r.id===f.role.id);
  saveAccessRole(f.db,f.uid,f.sid,{id:fresh.id,token:fresh.token,name:fresh.name,baseRole:fresh.base_role,permissions:['students.read','grades.read'],reason:'سحب التفويض المالي'});
  assert.throws(()=>resolveSession(f.db,session.token));assert.throws(()=>listAccounts(f.db,f.assistant,f.sid),denied);
  assert.equal(f.db.prepare('SELECT count(*) n FROM monthly_marks').get().n,0);
  assert.deepEqual(f.db.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{if(server)await new Promise(r=>server.close(r));f.db.close();}
});
