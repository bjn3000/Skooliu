import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {createUser,requestBranch,activateBranch,createSchool} from '../src/modules/organization.mjs';
import {initializeStaff,staffDirectory,saveStaffRecord} from '../src/modules/staff.mjs';
import {openDatabase} from '../src/core/database.mjs';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {runInNewContext} from 'node:vm';
import '../public/class-labels.js';

test('staff: shared column settings preserve student preferences and support hiding, ordering and resizing',()=>{
 const shared=readFileSync(new URL('../public/student-cell.js',import.meta.url),'utf8');
 const staff=readFileSync(new URL('../public/staff.js',import.meta.url),'utf8');
 const prefs=new Map();
 const ctx={actor:{schoolId:'s',id:'a'},studentSheetMode:'query',localStorage:{getItem:k=>prefs.get(k)??null}};
 runInNewContext(shared.slice(shared.indexOf('let studentColumnCatalog='),shared.indexOf('function closeStudentColumns(')),ctx);
 const key=runInNewContext(staff.match(/mode:'staff',button,catalog,key:(.*),/)[1],ctx);
 const catalog=[['name','الاسم',180],['phone','الجوال',120],['category','الفئة',80]];
 const visible=()=>Array.from(ctx.visibleStudentColumns(catalog,{catalog,key}),c=>Array.from(c));
 const students=[['file','ملف',75]];
 ctx.visibleStudentColumns(students);
 prefs.set(key(),JSON.stringify({order:['phone','name'],hidden:['category'],widths:{name:210,phone:900}}));
 assert.deepEqual(visible(),[catalog[1],['name','الاسم',210]]);
 assert.deepEqual(Array.from(ctx.studentColumnLayout().order),['file']);
 ctx.actor.id='b';assert.deepEqual(visible(),catalog);
 ctx.actor.id='a';ctx.actor.schoolId='other';assert.deepEqual(visible(),catalog);
 ctx.actor.schoolId='s';assert.equal(visible()[1][2],210);
 assert.match(staff,/visibleStudentColumns\(catalog,context\)/);
 assert.match(staff,/attachStudentColumnResize\(th,index,columns,table,group,context\)/);
});

test('staff: directory starts on active staff and resets to the initial status',()=>{
 const script=readFileSync(new URL('../public/staff.js',import.meta.url),'utf8');
 const options=script.match(/<select name="state">(.+?)<\/select>/)[1];
 assert.deepEqual([...options.matchAll(/<option value="(.*?)"( selected)?>(.*?)<\/option>/g)]
  .map(([,value,selected,label])=>[value,!!selected,label]),
  [['',false,'الكل'],['1',true,'نشط'],['0',false,'غير نشط']]);
 assert.match(script,/const defaultState=state\.value;/);
 assert.match(script,/filters\.onreset=[^}]*state\.value=defaultState;/);
});

const example={name:'فَاطِمَة أحمد',employeeCode:'0012',department:'girls',active:true,category:'معلمة',phone:'00967'};
function setup(t){
 const f=fixture();t.after(()=>f.db.close());
 return {...f,run:fn=>workspaceScope.run(f.context,fn)};
}
test('staff: atomic branch bootstrap, repeat safety, no user creation, Ahmed matching and revision control',t=>{
 const {db,sid,bid,uid,run}=setup(t);
 const source=[example,{...example,employeeCode:'',category:'إداري',active:false}];
 const users=()=>db.prepare('SELECT * FROM users ORDER BY id').all();
 const before=users();
 const init=rows=>initializeStaff(db,sid,bid,rows);
 assert.throws(()=>init([example,example]));
 assert.equal(db.prepare('SELECT count(*) n FROM staff_records').get().n,0);
 assert.deepEqual(init(source),{inserted:2,verified:2});
 assert.deepEqual(init(source),{inserted:0,verified:2});
 assert.throws(()=>init([example]));
 run(()=>{
  const get=()=>staffDirectory(db,uid,sid).rows;
  const [a,b]=get();
  assert.equal(a.name,example.name);
  assert.equal(a.phone,'00967');
  assert.equal(b.active,false);
  assert.ok(ahmedMatcher('فاطمه احمد')(a.name));
  assert.ok(ahmedMatcher('۰۰١٢')(a.employeeCode));
  const save=r=>saveStaffRecord(db,uid,sid,{branchId:bid,...r});
  assert.throws(()=>save({...a,active:'0'}));
  assert.throws(()=>save({...b,department:'0'}));
  assert.throws(()=>save({...b,employeeCode:a.employeeCode}));
  save({...a,active:false});
  assert.throws(()=>save(a));
  assert.equal(get()[0].active,false);
  save({...example,name:'موظف آخر',employeeCode:''});
  assert.equal(get().length,3);
 });
 assert.deepEqual(users(),before);
});
test('staff: requires school administrator and exact school and branch context',t=>{
 const {db,sid,uid,owner,bid,context,run}=setup(t);
 const other=createSchool(db,owner,{name:'Other'});
 const bid2=requestBranch(db,owner,sid,{name:'Another'});activateBranch(db,owner,bid2,'test');
 const teacher=createUser(db,uid,{schoolId:sid,branchId:bid,name:'Teacher',role:'teacher'});
 initializeStaff(db,sid,bid,[example]);
 assert.throws(()=>initializeStaff(db,other,bid,[example]));
 assert.throws(()=>staffDirectory(db,uid,sid));
 assert.throws(()=>run(()=>staffDirectory(db,uid,other)));
 assert.throws(()=>workspaceScope.run({...context,userId:teacher},()=>staffDirectory(db,teacher,sid)));
 const a=run(()=>staffDirectory(db,uid,sid).rows[0]);
 workspaceScope.run({...context,branchId:bid2},()=>{
  assert.deepEqual(staffDirectory(db,uid,sid).rows,[]);
  assert.throws(()=>saveStaffRecord(db,uid,sid,{...a,branchId:bid2}));
  assert.throws(()=>saveStaffRecord(db,uid,sid,{...example,branchId:bid}));
 });
});
test('staff: version 67 keeps records and permits one shared record without changing logins',t=>{
 const {db,sid,bid,uid,run}=setup(t),dir=mkdtempSync(join(tmpdir(),'staff-shared-'));
 const file=join(dir,'test.db');
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 initializeStaff(db,sid,bid,[example]);
 const original=db.prepare('SELECT * FROM staff_records').get();
 const users=db.prepare('SELECT * FROM users ORDER BY id').all();
 db.exec('PRAGMA user_version=67');
 db.prepare('VACUUM INTO ?').run(file);
 const upgraded=openDatabase(file);
 try{
  assert.deepEqual(upgraded.prepare('SELECT * FROM staff_records').get(),original);
  run(()=>{
   const list=()=>staffDirectory(upgraded,uid,sid).rows;
   const save=r=>saveStaffRecord(upgraded,uid,sid,{branchId:bid,...r});
   const [row]=list();
   save({...row,department:'both'});
   assert.deepEqual(list(),[{...row,department:'both',revision:row.revision+1}]);
   assert.throws(()=>save({...example,department:'boys'}));
   assert.throws(()=>save({...list()[0],department:'all'}));
   save({...list()[0],department:'boys'});
   assert.equal(list()[0].department,'boys');
  });
  assert.deepEqual(upgraded.prepare('SELECT * FROM users ORDER BY id').all(),users);
  assert.deepEqual(upgraded.prepare('PRAGMA foreign_key_check').all(),[]);
  assert.equal(upgraded.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name='staff_code_per_branch'").get().n,1);
 }finally{upgraded.close();}
});
test('staff: version 66 migration preserves prior accounts and references',t=>{
 const {db}=setup(t),dir=mkdtempSync(join(tmpdir(),'skooliu-staff-'));
 const file=join(dir,'test.db');
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const before=db.prepare('SELECT * FROM users ORDER BY id').all();
 db.exec('DROP TABLE staff_records; PRAGMA user_version=66;');
 db.prepare('VACUUM INTO ?').run(file);
 const upgraded=openDatabase(file);
 try{
  assert.equal(upgraded.prepare('PRAGMA user_version').get().user_version,69);
  assert.deepEqual(upgraded.prepare('SELECT * FROM users ORDER BY id').all(),before);
  assert.equal(upgraded.prepare('SELECT count(*) n FROM staff_records').get().n,0);
  assert.deepEqual(upgraded.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{upgraded.close();}
});
