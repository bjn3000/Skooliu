import test from 'node:test';import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {schoolResetPreview,resetSchoolData} from '../src/modules/school-reset.mjs';
import {createSchool} from '../src/modules/organization.mjs';
import {saveStudent} from '../src/modules/students.mjs';
import {openDatabase} from '../src/core/database.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';import {saveMonthlyMarks} from '../src/modules/monthly-marks.mjs';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
const input=p=>({groups:p.groups.filter(g=>g.key!=='archive').map(g=>g.key),token:p.token,confirmName:p.school.name,reason:'تنظيف بيانات التجربة قبل التشغيل'});
test('reset is owner-only, rejects stale preview, preserves users and other schools, restarts student numbering',()=>{
 const f=fixture();try{const other=createSchool(f.db,f.owner,{name:'Other'}),otherStudent=saveStudent(f.db,f.owner,other,{name:'Other student'});const users=f.db.prepare('SELECT * FROM users').all(),schools=f.db.prepare('SELECT * FROM schools').all(),periods=f.db.prepare('SELECT * FROM school_periods').all();
 assert.throws(()=>schoolResetPreview(f.db,f.uid,f.sid));let p=schoolResetPreview(f.db,f.owner,f.sid);assert.throws(()=>resetSchoolData(f.db,f.owner,f.sid,{...input(p),confirmName:'wrong'},{backup:()=> 'test'}));
 f.db.prepare('UPDATE students SET name=? WHERE id=?').run('changed',f.student);assert.throws(()=>resetSchoolData(f.db,f.owner,f.sid,input(p),{backup:()=> 'test'}),/تغيرت/);
 p=schoolResetPreview(f.db,f.owner,f.sid);assert.throws(()=>resetSchoolData(f.db,f.owner,f.sid,input(p),{backup:()=>{throw Error('backup failed');}}),/backup failed/);assert.equal(f.db.prepare('SELECT COUNT(*) n FROM students WHERE school_id=?').get(f.sid).n,1);
 const result=resetSchoolData(f.db,f.owner,f.sid,input(p),{backup:()=> 'verified-test-backup'});assert.ok(result.ok);assert.equal(f.db.prepare('SELECT COUNT(*) n FROM students WHERE school_id=?').get(f.sid).n,0);assert.ok(f.db.prepare('SELECT id FROM students WHERE id=?').get(otherStudent));assert.deepEqual(f.db.prepare('SELECT * FROM users').all(),users);assert.deepEqual(f.db.prepare('SELECT * FROM schools').all(),schools);assert.equal(f.db.prepare('SELECT COUNT(*) n FROM school_periods WHERE school_id=?').get(f.sid).n,0);
 const next=saveStudent(f.db,f.owner,f.sid,{name:'New',branchId:f.bid});assert.equal(f.db.prepare('SELECT number FROM students WHERE id=?').get(next).number,1);assert.equal(f.db.prepare("SELECT count(*) n FROM audit_events WHERE action='school.operational_reset'").get().n,1);assert.deepEqual(f.db.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{f.db.close();}
});
test('each selectable group deletes only its displayed tables; dependency validation happens before backup',()=>{
 const initial=fixture(),keys=schoolResetPreview(initial.db,initial.owner,initial.sid).groups.map(g=>g.key);initial.db.close();
 for(const key of keys){const f=fixture();try{
  workspaceScope.run(f.context,()=>saveMonthlyMarks(f.db,f.uid,f.sid,{month:'1',sectionId:f.section,subjectName:'الرياضيات',rows:[{enrollmentId:f.eid,revision:0,values:[10,10,10,20]}]}));
  const preview=schoolResetPreview(f.db,f.owner,f.sid);let backed=false;for(const bad of [[],['unknown'],['students'],['grades','grades']])assert.throws(()=>resetSchoolData(f.db,f.owner,f.sid,{...input(preview),groups:bad},{backup:()=>{backed=true;return 'bad';}}));assert.equal(backed,false);
  const selected=new Set([key]);const visit=k=>{for(const d of preview.groups.find(g=>g.key===k).requires)if(!selected.has(d)){selected.add(d);visit(d);}};visit(key);
  const tables=new Set(preview.groups.filter(g=>selected.has(g.key)).flatMap(g=>g.rows.map(r=>r.table)));const baseline=new Map(preview.rows.filter(r=>!tables.has(r.table)).map(r=>[r.table,f.db.prepare('SELECT * FROM '+r.table).all()]));
  const result=resetSchoolData(f.db,f.owner,f.sid,{...input(preview),groups:[...selected]},{backup:()=> 'test-only'});
  assert.deepEqual(new Set(result.deleted.map(r=>r.table)),tables);for(const [table,rows] of baseline)assert.deepEqual(f.db.prepare('SELECT * FROM '+table).all(),rows,'Non-selected table changed for '+key+': '+table);for(const table of tables)assert.equal(f.db.prepare('SELECT COUNT(*) n FROM '+table).get().n,0,'Selected table retained: '+table);assert.deepEqual(f.db.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{f.db.close();}}
});
test('posted financial reset restores immutable triggers and retains a verified pre-reset database',()=>{
 const f=fixture(),dir=mkdtempSync(join(tmpdir(),'school-reset-'));let db,copy;
 try{f.db.prepare('INSERT INTO opening_entries(id,school_id,branch_id,period_id,entry_date,currency,reference,state,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run('posted',f.sid,f.bid,f.p.id,'2026-08-01','YER','test','posted',f.uid,new Date().toISOString());assert.throws(()=>f.db.prepare("DELETE FROM opening_entries WHERE id='posted'").run());
 const path=join(dir,'db.sqlite');f.db.prepare('VACUUM INTO ?').run(path);db=openDatabase(path);const triggers=db.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' ORDER BY name").all();const result=resetSchoolData(db,f.owner,f.sid,input(schoolResetPreview(db,f.owner,f.sid)));copy=openDatabase(join(dir,'backups',result.backup));assert.equal(copy.prepare('SELECT COUNT(*) n FROM students').get().n,1);assert.equal(copy.prepare('SELECT COUNT(*) n FROM opening_entries').get().n,1);assert.equal(db.prepare('SELECT COUNT(*) n FROM opening_entries').get().n,0);assert.deepEqual(db.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' ORDER BY name").all(),triggers);assert.throws(()=>db.prepare('DELETE FROM audit_events').run());
 }finally{copy?.close();db?.close();f.db.close();rmSync(dir,{recursive:true,force:true});}
});
