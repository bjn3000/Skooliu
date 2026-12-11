import test from 'node:test';
import assert from 'node:assert/strict';
import {assistantFixture} from './assistant-finance.test.mjs';
import {cashMonitor} from '../src/modules/cash-monitor.mjs';
import {addAccount} from '../src/modules/accounts.mjs';
import {saveTreasury} from '../src/modules/treasury.mjs';
import {saveReceipt,postReceipt} from '../src/modules/receipts.mjs';
import {saveDaily,postDaily} from '../src/modules/daily.mjs';
import {saveOpening,postOpening} from '../src/modules/opening.mjs';
import {requestBranch,activateBranch} from '../src/modules/organization.mjs';

const input=f=>({mode:'daily',periodId:f.period.id,from:'2026-12-08',to:'2026-12-08'});
function bank(f,name){const account=addAccount(f.db,f.owner,f.sid,{parentId:f.get('1112').id,branchId:f.bid,autoCode:true,name,kind:'posting'});const treasury=saveTreasury(f.db,f.owner,f.sid,{accountId:account.id,branchId:f.bid,kind:'bank'});return {account,treasury};}
function voucher(f,amount,treasuryId=f.treasury,kind='receipt',extra={},posted=true){const id=saveReceipt(f.db,f.uid,f.sid,{...f.input,treasuryId,amount,...extra},kind);if(posted)postReceipt(f.db,f.uid,f.sid,id,kind);return id;}

test('daily financial report separates direct bank/exchange receipts, cash and bank spending, drafts and counterpart accounts',()=>{
 const f=assistantFixture();try{
  const exchange=bank(f,'مشقاص للصرافة'),kuraimi=bank(f,'الكريمي');
  voucher(f,'500000',exchange.treasury);voucher(f,'200000',kuraimi.treasury);voucher(f,'800000');
  voucher(f,'200000',f.treasury,'payment',{counterId:f.get('512').id,memo:'مصروف نقدي'});
  let report=cashMonitor(f.db,f.assistant,f.sid,input(f));
  assert.equal(report.accounts.find(a=>a.id===f.treasury).closing,60000000);
  assert.equal(report.accounts.find(a=>a.id===exchange.treasury).closing,50000000);
  assert.equal(report.accounts.find(a=>a.id===kuraimi.treasury).closing,20000000);
  assert.equal(report.totals.externalIn,150000000);assert.equal(report.totals.externalOut,20000000);assert.equal(report.totals.closing,130000000);
  const bankExpense=voucher(f,'50000',kuraimi.treasury,'payment',{counterId:f.get('512').id,memo:'إيجار عبر البنك'});
  const draft=voucher(f,'75000',exchange.treasury,'receipt',{},false);
  voucher(f,'100',f.treasury,'receipt',{date:'2026-12-07'},false);voucher(f,'100',f.treasury,'receipt',{date:'2026-12-09'},false);
  const before=JSON.stringify(f.db.prepare('SELECT * FROM receipts ORDER BY id').all());
  report=cashMonitor(f.db,f.assistant,f.sid,input(f));
  assert.equal(report.accounts.find(a=>a.id===kuraimi.treasury).closing,15000000);
  assert.equal(report.accounts.find(a=>a.id===f.treasury).closing,60000000);
  assert.equal(report.totals.externalOut,25000000);assert.equal(report.drafts.length,1);assert.equal(report.drafts[0].id,draft);
  const movement=report.movements.find(r=>r.id===bankExpense);
  assert.equal(movement.lines.find(l=>l.credit).name,'الكريمي');assert.equal(movement.lines.find(l=>l.debit).code,'512');assert.ok(movement.createdBy);
  assert.equal(JSON.stringify(f.db.prepare('SELECT * FROM receipts ORDER BY id').all()),before);
 }finally{f.db.close();}
});

test('daily financial report excludes transfers and openings from new receipts and includes noncash and mixed journals',()=>{
 const f=assistantFixture();try{
  const b=bank(f,'بنك التحويل');
  const opening=saveOpening(f.db,f.uid,f.sid,{periodId:f.period.id,branchId:f.bid,date:'2026-12-08',currency:'YER',reference:'رصيد سابق',lines:[{accountId:f.cash.id,debit:'100',credit:'0',memo:'افتتاحي'},{accountId:f.get('31').id,debit:'0',credit:'100',memo:''}]});postOpening(f.db,f.uid,f.sid,opening);
  voucher(f,'1500000');voucher(f,'500000',f.treasury,'payment',{counterId:b.account.id});
  const makeJournal=(ref,lines)=>{const id=saveDaily(f.db,f.uid,f.sid,{periodId:f.period.id,branchId:f.bid,date:'2026-12-08',currency:'YER',reference:ref,lines:lines.map(l=>({...l,memo:ref}))});postDaily(f.db,f.uid,f.sid,id);return id;};
  makeJournal('تحويل بقيد',[{accountId:f.cash.id,debit:'0',credit:'10'},{accountId:b.account.id,debit:'10',credit:'0'}]);
  const noncash=makeJournal('استحقاق راتب',[{accountId:f.get('511').id,debit:'20',credit:'0'},{accountId:f.get('211').id,debit:'0',credit:'20'}]);
  makeJournal('تحويل مع مصروف',[{accountId:f.cash.id,debit:'0',credit:'15'},{accountId:b.account.id,debit:'10',credit:'0'},{accountId:f.get('512').id,debit:'5',credit:'0'}]);
  const r=cashMonitor(f.db,f.assistant,f.sid,input(f));
  assert.equal(r.totals.externalIn,150000000);assert.equal(r.totals.externalOut,0);assert.equal(r.totals.openingChange,10000);
  assert.equal(r.totals.transferIn,50001000);assert.equal(r.totals.transferOut,50001000);
  assert.equal(r.totals.mixedIn,1000);assert.equal(r.totals.mixedOut,1500);assert.equal(r.totals.closing,150009500);
  assert.equal(r.movements.find(m=>m.id===noncash).category,'noncash');
  for(const a of r.accounts)assert.equal(a.opening+a.incoming-a.outgoing,a.closing);
  const next=cashMonitor(f.db,f.assistant,f.sid,{...input(f),from:'2026-12-09',to:'2026-12-09'});assert.equal(next.totals.opening,r.totals.closing);assert.equal(next.movements.length,0);
 }finally{f.db.close();}
});

test('daily financial report keeps branch boundaries and validates a single date',()=>{
 const f=assistantFixture();try{
  const branch=requestBranch(f.db,f.owner,f.sid,{name:'فرع سري'});activateBranch(f.db,f.owner,branch,'test');
  const cash=addAccount(f.db,f.owner,f.sid,{parentId:f.get('1111').id,branchId:branch,autoCode:true,name:'صندوق سري',kind:'posting'});
  const treasury=saveTreasury(f.db,f.owner,f.sid,{accountId:cash.id,branchId:branch,kind:'cash'});
  const id=saveReceipt(f.db,f.owner,f.sid,{...f.input,treasuryId:treasury,amount:'999',payer:'عميل فرع آخر'});postReceipt(f.db,f.owner,f.sid,id);
  const r=cashMonitor(f.db,f.assistant,f.sid,input(f));assert.equal(r.accounts.length,1);assert.equal(r.movements.length,0);assert.equal(r.totals.closing,0);assert.ok(!JSON.stringify(r).includes('سري'));
  assert.throws(()=>cashMonitor(f.db,f.assistant,f.sid,{...input(f),to:'2026-12-09'}),/يومًا واحدًا/);
  assert.throws(()=>cashMonitor(f.db,f.assistant,f.sid,{...input(f),from:'2026-02-30',to:'2026-02-30'}),/تاريخ/);
 }finally{f.db.close();}
});
