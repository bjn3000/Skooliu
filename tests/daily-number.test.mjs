import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {openDatabase,transaction} from '../src/core/database.mjs';
import {provisionPlatformOwner,createSchool} from '../src/modules/organization.mjs';
import {initializeChart,listAccounts} from '../src/modules/accounts.mjs';import {setCurrency} from '../src/modules/currency.mjs';
import {createPeriods,updatePeriod} from '../src/modules/periods.mjs';import {saveDaily,postDaily,listDailys} from '../src/modules/daily.mjs';
import {financialReport} from '../src/modules/reports.mjs';
function school(db,owner){const sid=createSchool(db,owner,{name:'ترقيم القيود'});initializeChart(db,owner,sid);setCurrency(db,owner,sid,'YER');const [p]=createPeriods(db,owner,sid,{periods:[{kind:'financial',name:'2026/2027',start:'2026-08-01',end:'2027-07-31'}]});updatePeriod(db,owner,sid,p.id,{action:'activate'});const get=code=>listAccounts(db,owner,sid).accounts.find(a=>a.code===code).id;return {sid,input:{periodId:p.id,date:'2026-12-11',currency:'YER',reference:'قيد تجريبي',lines:[{accountId:get('1121'),debit:'20',credit:'0',memo:''},{accountId:get('411'),debit:'0',credit:'20',memo:''}]}};}
test('journal numbers are school-scoped, unique, immutable across save/post and rolled back with failed transactions',t=>{
 const db=openDatabase();t.after(()=>db.close());const owner=provisionPlatformOwner(db,'Owner'),f=school(db,owner),g=school(db,owner);
 const one=saveDaily(db,owner,f.sid,{...f.input,number:900});assert.equal(listDailys(db,owner,f.sid).entries[0].number,1);
 saveDaily(db,owner,f.sid,{...f.input,id:one,number:500,reference:'بيان معدل'});postDaily(db,owner,f.sid,one);
 assert.equal(listDailys(db,owner,f.sid).entries[0].number,1);
 assert.throws(()=>transaction(db,()=>{saveDaily(db,owner,f.sid,f.input);throw Error('rollback');}));
 const two=saveDaily(db,owner,f.sid,f.input);assert.equal(db.prepare('SELECT number FROM daily_entry_numbers WHERE entry_id=?').get(two).number,2);
 const other=saveDaily(db,owner,g.sid,g.input);assert.equal(db.prepare('SELECT number FROM daily_entry_numbers WHERE entry_id=?').get(other).number,1);
 assert.throws(()=>db.prepare('UPDATE daily_entry_numbers SET number=9 WHERE entry_id=?').run(one));assert.throws(()=>db.prepare('DELETE FROM daily_entry_numbers WHERE entry_id=?').run(one));
 assert.equal(listDailys(db,owner,f.sid).entries.length,2);
});
test('version 58 upgrade numbers old drafts and posted journals deterministically without modifying old data',()=>{
 const dir=mkdtempSync(join(tmpdir(),'daily-number-')),file=join(dir,'db.sqlite');let db;
 try{
  db=openDatabase(file);const owner=provisionPlatformOwner(db,'Owner'),f=school(db,owner);const one=saveDaily(db,owner,f.sid,f.input);postDaily(db,owner,f.sid,one);saveDaily(db,owner,f.sid,f.input);
  db.exec('DROP TRIGGER daily_number_on_insert; DROP TRIGGER daily_line_number_on_insert; DROP TABLE daily_entry_numbers; DROP TABLE daily_line_numbers; PRAGMA user_version=58');
  const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map(r=>r.name);
  const snapshot=()=>Object.fromEntries(tables.map(n=>[n,db.prepare('SELECT * FROM "'+n+'" ORDER BY rowid').all()]));const before=snapshot();db.close();db=openDatabase(file);
  assert.deepEqual(snapshot(),before);assert.equal(db.prepare('PRAGMA user_version').get().user_version,63);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  const expected=db.prepare('SELECT id FROM daily_entries ORDER BY created_at,id').all().map((r,i)=>({entry_id:r.id,number:i+1}));
  assert.deepEqual(db.prepare('SELECT entry_id,number FROM daily_entry_numbers ORDER BY number').all().map(r=>({...r})),expected);
  for(const entry of listDailys(db,owner,f.sid).entries)assert.deepEqual(entry.lines.map(l=>l.line_number),[1,2]);
  const next=saveDaily(db,owner,f.sid,f.input);assert.equal(db.prepare('SELECT number FROM daily_entry_numbers WHERE entry_id=?').get(next).number,3);
  db.close();db=openDatabase(file);assert.equal(listDailys(db,owner,f.sid).entries.find(r=>r.id===next).number,3);
 }finally{db?.close();rmSync(dir,{recursive:true,force:true});}
});
test('large payroll journals preserve line order and expose journal/line reference in account statements',t=>{
 const db=openDatabase();t.after(()=>db.close());const owner=provisionPlatformOwner(db,'Owner'),f=school(db,owner);
 const input={...f.input,reference:'رواتب ديسمبر',lines:[...Array.from({length:120},(_,i)=>({...f.input.lines[0],debit:'10',memo:'موظف '+(i+1)})),{...f.input.lines[1],credit:'1200',memo:'إجمالي الرواتب'}]};
 const id=saveDaily(db,owner,f.sid,input);let entry=listDailys(db,owner,f.sid).entries.find(r=>r.id===id);assert.equal(entry.lines.length,121);assert.equal(entry.lines[54].line_number,55);assert.equal(entry.lines[54].memo,'موظف 55');
 saveDaily(db,owner,f.sid,{...input,id,reference:'رواتب ديسمبر المعدلة'});postDaily(db,owner,f.sid,id);
 const report=financialReport(db,owner,f.sid,{periodId:input.periodId,accountId:input.lines[0].accountId});
 assert.equal(report.statement.rows.length,120);const row=report.statement.rows.find(r=>r.reference==='1/55');assert.equal(row.memo,'موظف 55');assert.equal(row.description,'رواتب ديسمبر المعدلة');assert.equal(row.source_id,id);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM daily_line_numbers WHERE entry_id=?').get(id).n,121);
 assert.throws(()=>saveDaily(db,owner,f.sid,{...input,lines:Array.from({length:2001},()=>input.lines[0])}));
 assert.equal(listDailys(db,owner,f.sid).entries.length,1);
});
