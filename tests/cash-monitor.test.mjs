import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {assistantFixture} from './assistant-finance.test.mjs';
import {cashMonitor,cashMonitorOptions} from '../src/modules/cash-monitor.mjs';
import {saveReceipt,postReceipt} from '../src/modules/receipts.mjs';
import {saveOpening,postOpening} from '../src/modules/opening.mjs';
import {saveDaily,postDaily} from '../src/modules/daily.mjs';
import {addAccount} from '../src/modules/accounts.mjs';
import {saveTreasury} from '../src/modules/treasury.mjs';
import {requestBranch,activateBranch,createUser,createSchool} from '../src/modules/organization.mjs';
import {saveAccessRole,accessOverview,assignAccessRole} from '../src/modules/access-control.mjs';
import {saveSchoolApplication} from '../src/modules/applications.mjs';
import {createPeriods,updatePeriod} from '../src/modules/periods.mjs';
import {issueSession} from '../src/modules/auth.mjs';
import {selectWorkspace} from '../src/modules/workspace.mjs';
import {createApplication} from '../src/server/application.mjs';

test('cash monitor reconciles posted cash, cumulative draft vouchers, FX and transfers without posting',()=>{
 const f=assistantFixture();try{
  const input={periodId:f.period.id,treasuryId:f.treasury,from:'2026-12-08',to:'2026-12-08'};
  const opening=saveOpening(f.db,f.uid,f.sid,{periodId:f.period.id,branchId:f.bid,date:'2026-07-01',currency:'YER',reference:'افتتاحي',lines:[{accountId:f.cash.id,debit:'1000',credit:'0',memo:''},{accountId:f.get('31').id,debit:'0',credit:'1000',memo:''}]});postOpening(f.db,f.uid,f.sid,opening);
  const receipt=(amount,date,kind='receipt',more={})=>saveReceipt(f.db,f.uid,f.sid,{...f.input,amount,date,...more},kind);
  const postedIn=receipt('200','2026-12-08'),postedOut=receipt('50','2026-12-08','payment');postReceipt(f.db,f.uid,f.sid,postedIn);postReceipt(f.db,f.uid,f.sid,postedOut,'payment');
  const journalInput={periodId:f.period.id,branchId:f.bid,date:'2026-12-08',currency:'YER',reference:'قيد نقدي',lines:[{accountId:f.cash.id,debit:'30',credit:'0',memo:''},{accountId:f.get('411').id,debit:'0',credit:'30',memo:''}]};
  const daily=saveDaily(f.db,f.uid,f.sid,journalInput);postDaily(f.db,f.uid,f.sid,daily);
  saveDaily(f.db,f.uid,f.sid,{...journalInput,reference:'قيد معلّق'});
  const draftIn=receipt('100.25','2026-12-07');receipt('25','2026-12-08','payment');
  receipt('1','2026-12-08','receipt',{currency:'USD',exchangeRate:'250'});
  receipt('999','2026-12-09'); // Future drafts excluded.
  const secondCash=addAccount(f.db,f.uid,f.sid,{parentId:f.get('1111').id,branchId:f.bid,autoCode:true,name:'صندوق التحويل',kind:'posting'});
  const secondTreasury=saveTreasury(f.db,f.uid,f.sid,{accountId:secondCash.id,branchId:f.bid,kind:'cash'});
  receipt('10','2026-12-08','payment',{treasuryId:secondTreasury,counterId:f.cash.id}); // Incoming transfer to selected cash.
  receipt('5','2026-12-08','receipt',{treasuryId:secondTreasury,counterId:f.cash.id}); // Outgoing transfer from selected cash.
  const before=JSON.stringify(f.db.prepare('SELECT * FROM receipts ORDER BY id').all());
  let data=cashMonitor(f.db,f.assistant,f.sid,input);
  assert.equal(data.opening,100000);assert.equal(data.postedIn,23000);assert.equal(data.postedOut,5000);assert.equal(data.postedBalance,118000);
  assert.equal(data.pendingIn,36025);assert.equal(data.pendingOut,3000);assert.equal(data.expectedBalance,151025);
  assert.equal(data.pending.length,5);assert.equal(data.excludedJournalCount,1);assert.equal(data.pendingFrom,'2026-07-01');
  assert.equal(JSON.stringify(f.db.prepare('SELECT * FROM receipts ORDER BY id').all()),before);
  postReceipt(f.db,f.uid,f.sid,draftIn);data=cashMonitor(f.db,f.assistant,f.sid,input);
  assert.equal(data.postedBalance,128025);assert.equal(data.pendingIn,26000);assert.equal(data.expectedBalance,151025); // No double-count after approval.
  assert.throws(()=>cashMonitor(f.db,f.assistant,f.sid,{...input,from:'2026-12-10'}),/التواريخ/);
  assert.throws(()=>cashMonitor(f.db,f.assistant,f.sid,{...input,to:'2026-02-30'}),/تاريخ/);
  const wrong=receipt('20','2026-12-08');f.db.prepare('UPDATE receipts SET currency=? WHERE id=?').run('SAR',wrong);
  data=cashMonitor(f.db,f.assistant,f.sid,input);assert.equal(data.excludedCurrencyCount,1);assert.equal(data.expectedBalance,151025);
 }finally{f.db.close();}
});

test('cash monitor enforces financial-report permission, school/branch/year scopes and application enablement',async()=>{
 const f=assistantFixture();let server;try{
  const otherBranch=requestBranch(f.db,f.owner,f.sid,{name:'فرع آخر'});activateBranch(f.db,f.owner,otherBranch,'test');
  const cash=addAccount(f.db,f.owner,f.sid,{parentId:f.get('1111').id,branchId:otherBranch,autoCode:true,name:'خاص بفرع آخر',kind:'posting'});
  const treasury=saveTreasury(f.db,f.owner,f.sid,{accountId:cash.id,branchId:otherBranch,kind:'cash'});
  assert.deepEqual(cashMonitorOptions(f.db,f.assistant,f.sid).treasuries.map(t=>t.id),[f.treasury]);
  const input={periodId:f.period.id,treasuryId:f.treasury,from:'2026-12-08',to:'2026-12-08'};
  assert.throws(()=>cashMonitor(f.db,f.assistant,f.sid,{...input,treasuryId:treasury}),e=>e.code==='FORBIDDEN');
  const foreign=createSchool(f.db,f.owner,{name:'مدرسة أخرى'});assert.throws(()=>cashMonitorOptions(f.db,f.assistant,foreign),e=>e.code==='FORBIDDEN');
  const reader=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'إدخال دون تقارير',role:'branch_accountant'});
  const role=saveAccessRole(f.db,f.uid,f.sid,{name:'مالية دون تقارير',baseRole:'branch_accountant',permissions:['finance.read','receipts.write'],reason:'test'}),user=accessOverview(f.db,f.uid,f.sid).users.find(u=>u.id===reader);
  assignAccessRole(f.db,f.uid,f.sid,{userId:reader,userToken:user.token,roleId:role.id,roleToken:role.token,branchId:f.bid,reason:'test'});
  assert.throws(()=>cashMonitorOptions(f.db,reader,f.sid),e=>e.code==='FORBIDDEN');
  const [older]=createPeriods(f.db,f.owner,f.sid,{periods:[{kind:'financial',name:'2025',start:'2025-07-01',end:'2026-06-30'}]});updatePeriod(f.db,f.owner,f.sid,older.id,{action:'activate'});
  let handler;server=createServer((q,r)=>handler(q,r));await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;handler=createApplication({db:f.db,origin});
  const session=issueSession(f.db,f.assistant);selectWorkspace(f.db,session.token,f.assistant,{branchId:f.bid,periodId:f.p.id});
  const call=async(method,body)=>{const r=await fetch(origin+'/api/schools/'+f.sid+'/cash-monitor',{method,headers:{Cookie:'myschools_session='+session.token,Origin:origin,'X-CSRF-Token':session.csrf,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};};
  const options=await call('GET');assert.equal(options.status,200);assert.deepEqual(options.data.periods.map(p=>p.id),[f.period.id]);
  const report=await call('POST',input);assert.equal(report.status,200);assert.equal(report.data.expectedBalance,0);
  const daily=await call('POST',{...input,mode:'daily'});assert.equal(daily.status,200);assert.equal(daily.data.totals.closing,0);
  assert.equal((await call('POST',{...input,mode:'daily',periodId:older.id})).status,400);
  assert.equal((await call('POST',{...input,periodId:older.id})).status,400);
  saveSchoolApplication(f.db,f.uid,f.sid,'finance',{revision:0,enabled:false});assert.equal((await call('GET')).status,403);assert.equal((await call('POST',{...input,mode:'daily'})).status,403);
 }finally{if(server)await new Promise(r=>server.close(r));f.db.close();}
});
