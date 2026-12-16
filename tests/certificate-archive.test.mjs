import {saveCertificateRequirements} from '../src/modules/certificate-requirements.mjs';
import test from 'node:test';import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {importArchiveEntries,archiveSearch,archiveDetail,correctArchivedCertificate,archiveLivePreview,archiveLiveCommit} from '../src/modules/certificate-archive.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';import {saveMonthlyMarks} from '../src/modules/monthly-marks.mjs';
import {schoolResetPreview,resetSchoolData} from '../src/modules/school-reset.mjs';
import {createSchool,createUser} from '../src/modules/organization.mjs';
const entry=()=>({key:'2018-2019|1|10',yearKey:'2018-2019',branch:'1',number:'10',digest:'source1',snapshot:{archived:true,year:'2019/2018',school:{name:'Old school',profile:{}},certificates:[{template:'1-6',student:{name:'أحمد علي',certificateName:'أحمد',surname:'علي',gradeKey:'2',grade:'الثاني',section:'أ'},rows:[],total:456,result:'ناجح',percentage:91.2,complete:true}]}});

test('archive grade choices deduplicate historical names without dropping records; sections stay school scoped',()=>{
 const f=fixture();try{
  saveCertificateRequirements(f.db,f.uid,f.sid,{revision:0,required:['year']});
  const entries=['الثاني','الصف الثاني','2'].map((grade,i)=>{const e=entry();e.key+='|'+i;e.number=String(10+i);e.snapshot.certificates[0].student.grade=grade;e.snapshot.certificates[0].student.section=['أ','ب','د'][i];return e;});
  importArchiveEntries(f.db,f.uid,f.sid,entries);const data=archiveSearch(f.db,f.uid,f.sid,{grade:'2',all:true});assert.equal(data.total,3);assert.deepEqual(data.grades.map(g=>g.code),['2']);assert.deepEqual(data.sections,['أ','ب','د']);assert.equal(archiveSearch(f.db,f.uid,f.sid,{grade:'2',section:'ب'}).total,1);
  const other=createSchool(f.db,f.owner,{name:'Other'});assert.deepEqual(archiveSearch(f.db,f.owner,other).sections,[]);
 }finally{f.db.close();}
});
test('archive import is isolated, idempotent and atomic; corrections retain immutable originals',()=>{
 const f=fixture();try{saveCertificateRequirements(f.db,f.uid,f.sid,{revision:0,required:['year']});
  const e={...entry(),branch:String(f.db.prepare('SELECT number FROM branches WHERE id=?').get(f.bid).number)};assert.equal(importArchiveEntries(f.db,f.uid,f.sid,[e]).added,1);assert.equal(importArchiveEntries(f.db,f.uid,f.sid,[e]).skipped,1);
  const list=archiveSearch(f.db,f.uid,f.sid,{q:'احمد',year:'2018-2019'});assert.equal(list.total,1);const id=list.rows[0].id;
  assert.equal(archiveSearch(f.db,f.uid,f.sid,{q:'%'}).total,0);
  const another={...e,key:'2018-2019|1|11',number:'11'};assert.throws(()=>importArchiveEntries(f.db,f.uid,f.sid,[another,{...e,digest:'changed'}]));assert.equal(archiveSearch(f.db,f.uid,f.sid).total,1);
  assert.throws(()=>correctArchivedCertificate(f.db,f.uid,f.sid,id,{revision:1,reason:'',fields:{certificateName:'محمد'}}));
  let d=correctArchivedCertificate(f.db,f.uid,f.sid,id,{revision:1,reason:'تصحيح حسب الوثيقة',fields:{certificateName:'محمد',gradeKey:'3'}});assert.equal(d.revision,2);assert.equal(d.snapshot.certificates[0].total,456);assert.equal(d.history[0].actor,'Admin');assert.equal(d.history[0].changes.length,2);assert.equal(archiveDetail(f.db,f.uid,f.sid,id,1).snapshot.certificates[0].student.certificateName,'أحمد');
  assert.throws(()=>correctArchivedCertificate(f.db,f.uid,f.sid,id,{revision:1,reason:'تصحيح آخر',fields:{certificateName:'خالد'}}));
  assert.throws(()=>correctArchivedCertificate(f.db,f.uid,f.sid,id,{revision:2,reason:'تصحيح آخر',fields:{gradeKey:'10'}}));
  assert.throws(()=>f.db.prepare('DELETE FROM certificate_archive_versions').run());assert.throws(()=>f.db.prepare("UPDATE certificate_archive_versions SET reason='x'").run());
  const other=createSchool(f.db,f.owner,{name:'Other'});assert.equal(archiveSearch(f.db,f.owner,other).total,0);assert.throws(()=>archiveDetail(f.db,f.owner,other,id));
  const staff=createUser(f.db,f.owner,{schoolId:f.sid,branchId:f.bid,name:'Staff',role:'student_affairs'});assert.equal(archiveSearch(f.db,staff,f.sid).total,1);assert.throws(()=>correctArchivedCertificate(f.db,staff,f.sid,id,{revision:2,reason:'تصحيح بدون صلاحية',fields:{certificateName:'خالد'}}));
 }finally{f.db.close();}
});
test('reset has an explicit archive choice, retains templates/users, and restores archive protection',()=>{
 for(const includeArchive of [false,true]){const f=fixture();try{saveCertificateRequirements(f.db,f.uid,f.sid,{revision:0,required:['year']});importArchiveEntries(f.db,f.uid,f.sid,[entry()]);const p=schoolResetPreview(f.db,f.owner,f.sid),users=f.db.prepare('SELECT * FROM users').all();const input={confirmName:p.school.name,token:p.token,reason:'اختبار نطاق التصفير',groups:p.groups.filter(g=>includeArchive||g.key!=='archive').map(g=>g.key)};assert.throws(()=>resetSchoolData(f.db,f.owner,f.sid,{...input,groups:undefined},{backup:()=> 'test'}));resetSchoolData(f.db,f.owner,f.sid,input,{backup:()=> 'test'});assert.equal(archiveSearch(f.db,f.uid,f.sid).total,includeArchive?0:1);assert.equal(f.db.prepare('SELECT COUNT(*) n FROM school_periods').get().n,0);assert.deepEqual(f.db.prepare('SELECT * FROM users').all(),users);assert.ok(f.db.prepare("SELECT name FROM sqlite_master WHERE name='certificate_archive_versions_no_delete'").get());assert.deepEqual(f.db.prepare('PRAGMA foreign_key_check').all(),[]);}finally{f.db.close();}}
});
test('year-end archive requires complete official grades, detects changes and remains a snapshot',()=>{
 const f=fixture();try{saveCertificateRequirements(f.db,f.uid,f.sid,{revision:0,required:['year']});workspaceScope.run(f.context,()=>{
  const input={kind:'final',gradeFrom:'2',gradeTo:'2',sectionNames:['أ'],mode:'class'};
  assert.throws(()=>archiveLivePreview(f.db,f.uid,f.sid,input));
  for(const month of ['1','2','3','4','5','6'])saveMonthlyMarks(f.db,f.uid,f.sid,{month,sectionId:f.section,subjectName:'الرياضيات',rows:[{enrollmentId:f.eid,revision:0,values:[10,10,10,20]}]});
  const preview=archiveLivePreview(f.db,f.uid,f.sid,input);assert.throws(()=>archiveLiveCommit(f.db,f.uid,f.sid,{...input,token:'stale'}));assert.equal(archiveLiveCommit(f.db,f.uid,f.sid,{...input,token:preview.token}).added,1);assert.throws(()=>archiveLiveCommit(f.db,f.uid,f.sid,{...input,token:preview.token}));
  const row=archiveSearch(f.db,f.uid,f.sid).rows[0];assert.equal(row.number,'1');const before=archiveDetail(f.db,f.uid,f.sid,row.id).snapshot;assert.equal(before.certificates[0].total,100);
  f.db.prepare("UPDATE students SET name='Changed live name' WHERE id=?").run(f.student);assert.deepEqual(archiveDetail(f.db,f.uid,f.sid,row.id).snapshot,before);
 });}finally{f.db.close();}
});

test('Ahmed filter searches existing archive names before paging and keeps literal number matching',()=>{
 const f=fixture();try{
  saveCertificateRequirements(f.db,f.uid,f.sid,{revision:0,required:['year']});
  const entries=['فاطمة أحمد','فاطمه احمد','هند سالم'].map((name,i)=>{
   const e=entry();e.key+='|'+i;e.number=String(10+i);e.snapshot.certificates[0].student.name=name;return e;
  });
  importArchiveEntries(f.db,f.uid,f.sid,entries);
  const find=q=>archiveSearch(f.db,f.uid,f.sid,{q});
  for(const q of ['فاطمة احمد','فاطمه أَحْمَد'])assert.equal(find(q).total,2);
  assert.equal(find('١٠').total,1);
  assert.equal(find('1').total,0);
  assert.equal(find('%').total,0);
  assert.equal(find('_').total,0);
  assert.equal(find('١٠').rows[0].name,'فاطمة أحمد');
 }finally{f.db.close();}
});
