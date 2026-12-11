import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {getCertificateRequirements,saveCertificateRequirements,missingCertificateFields} from '../src/modules/certificate-requirements.mjs';
import {importArchiveEntries,archiveSearch,archiveDetail,correctArchivedCertificate} from '../src/modules/certificate-archive.mjs';
import {createSchool,createUser} from '../src/modules/organization.mjs';
import {setHistoricalSchoolNumberExemption,archiveCertificatePolicy} from '../src/modules/certificate-requirements.mjs';
const entry=()=>({key:'2025-2026|1|11',yearKey:'2025-2026',branch:'1',number:'11',digest:'fixture',snapshot:{year:'2025/2026',hijriYear:'1446/1447',school:{name:'School',profile:{governorate:'حضرموت',district:'المكلا',principalName:'المدير'}},certificates:[{template:'1-6',student:{name:'اسم طالب',certificateName:'اسم',surname:'طالب',gradeKey:'2',grade:'الثاني',section:'أ',schoolNumber:'S11',birthDate:'2015'},rows:[],total:0,result:'غير ناجح',complete:true}]}});

test('preparatory certificates never require school number, including current years',()=>{
 const snapshot=entry().snapshot;snapshot.year='2026/2027';snapshot.certificates[0].student.schoolNumber='';snapshot.certificates[0].student.gradeKey='0';
 assert.deepEqual(missingCertificateFields(snapshot,{required:['schoolNumber','year','gender']}),[{key:'gender',label:'الجنس'}]);
 snapshot.certificates[0].student.gradeKey='1';assert.equal(missingCertificateFields(snapshot,{required:['schoolNumber']}).length,1);
});

test('historical school-number exemption is scoped, audited and preserves birthdate and current requirements',()=>{
 const f=fixture();try{
  const old=entry();old.snapshot.certificates[0].student.schoolNumber='';
  assert.throws(()=>importArchiveEntries(f.db,f.uid,f.sid,[old]),/الرقم المدرسي/);
  const staff=createUser(f.db,f.owner,{schoolId:f.sid,branchId:f.bid,name:'Staff',role:'student_affairs'}),other=createSchool(f.db,f.owner,{name:'Other'});
  assert.throws(()=>setHistoricalSchoolNumberExemption(f.db,staff,f.sid,'2025-2026'));
  assert.throws(()=>setHistoricalSchoolNumberExemption(f.db,f.uid,other,'2025-2026'));
  assert.throws(()=>setHistoricalSchoolNumberExemption(f.db,f.uid,f.sid,'2025-2027'));
  setHistoricalSchoolNumberExemption(f.db,f.uid,f.sid,'2025-2026');
  importArchiveEntries(f.db,f.uid,f.sid,[old]);
  const row=archiveSearch(f.db,f.uid,f.sid,{all:true}).rows[0];assert.equal(row.printable,true);
  const detail=archiveDetail(f.db,f.uid,f.sid,row.id);assert.deepEqual(detail.missingRequired,[]);assert.deepEqual(detail.snapshot,old.snapshot);
  const policy=getCertificateRequirements(f.db,f.uid,f.sid);assert.ok(policy.required.includes('schoolNumber'));assert.ok(missingCertificateFields(old.snapshot,policy).some(x=>x.key==='schoolNumber'));
  const next=entry();next.key='2026-2027|1|11';next.yearKey='2026-2027';next.snapshot.year='2026/2027';next.snapshot.certificates[0].student.schoolNumber='';assert.throws(()=>importArchiveEntries(f.db,f.uid,f.sid,[next]),/الرقم المدرسي/);
  const noBirth=structuredClone(old);noBirth.key+='birth';noBirth.snapshot.certificates[0].student.birthDate='';assert.throws(()=>importArchiveEntries(f.db,f.uid,f.sid,[noBirth]),/تاريخ الميلاد/);
  saveCertificateRequirements(f.db,f.uid,f.sid,{revision:policy.revision,required:policy.required});
  assert.equal(getCertificateRequirements(f.db,f.uid,f.sid).historicalSchoolNumberThrough,'2025-2026');
  assert.ok(archiveCertificatePolicy(getCertificateRequirements(f.db,f.owner,other),'2025-2026').required.includes('schoolNumber'));
  assert.equal(f.db.prepare("SELECT count(*) n FROM audit_events WHERE action='certificate.historical-number-exemption.updated'").get().n,1);
 }finally{f.db.close();}
});
test('required fields block incomplete import atomically, preserve prior records and zero attendance',()=>{
 const f=fixture();try{
  const good=entry(),bad=entry();bad.key+='bad';bad.snapshot.school.profile.governorate='';
  assert.throws(()=>importArchiveEntries(f.db,f.uid,f.sid,[good,bad]),/المحافظة/);assert.equal(archiveSearch(f.db,f.uid,f.sid).total,0);
  importArchiveEntries(f.db,f.uid,f.sid,[good]);const id=archiveSearch(f.db,f.uid,f.sid).rows[0].id;assert.deepEqual(archiveDetail(f.db,f.uid,f.sid,id).missingRequired,[]);
  const policy=getCertificateRequirements(f.db,f.uid,f.sid);assert.ok(policy.required.includes('year'));assert.ok(!Object.keys(policy.fields).includes('seatNumber'));
  saveCertificateRequirements(f.db,f.uid,f.sid,{revision:policy.revision,required:[...policy.required,'attendanceDays']});
  assert.deepEqual(archiveDetail(f.db,f.uid,f.sid,id).missingRequired.map(x=>x.key),['attendanceDays']);assert.equal(archiveSearch(f.db,f.uid,f.sid).total,1);
  const corrected=correctArchivedCertificate(f.db,f.uid,f.sid,id,{revision:1,reason:'استكمال عدد الحضور',fields:{attendanceDays:'0'}});assert.deepEqual(corrected.missingRequired,[]);assert.equal(archiveDetail(f.db,f.uid,f.sid,id,1).missingRequired.length,1);
  assert.throws(()=>correctArchivedCertificate(f.db,f.uid,f.sid,id,{revision:2,reason:'اختبار تحقق الحضور',fields:{attendanceDays:'367'}}));
 }finally{f.db.close();}
});
test('requirement settings enforce authorization, school isolation, immutable year and optimistic revisions',()=>{
 const f=fixture();try{
  const other=createSchool(f.db,f.owner,{name:'Other'}),staff=createUser(f.db,f.owner,{schoolId:f.sid,branchId:f.bid,name:'Staff',role:'student_affairs'});
  assert.equal(getCertificateRequirements(f.db,staff,f.sid).canEdit,false);assert.throws(()=>saveCertificateRequirements(f.db,staff,f.sid,{revision:0,required:['year']}));assert.throws(()=>saveCertificateRequirements(f.db,f.uid,other,{revision:0,required:['year']}));
  assert.throws(()=>saveCertificateRequirements(f.db,f.uid,f.sid,{revision:0,required:['surname']}));assert.throws(()=>saveCertificateRequirements(f.db,f.uid,f.sid,{revision:0,required:['year','__proto__']}));
  saveCertificateRequirements(f.db,f.uid,f.sid,{revision:0,required:['year']});assert.throws(()=>saveCertificateRequirements(f.db,f.uid,f.sid,{revision:0,required:['year','surname']}));assert.equal(getCertificateRequirements(f.db,f.owner,other).revision,0);
  assert.equal(f.db.prepare("SELECT count(*) n FROM audit_events WHERE action='certificate.requirements.updated'").get().n,1);
  assert.equal(missingCertificateFields({year:''},{required:['year']})[0].key,'year');
 }finally{f.db.close();}
});

test('locked core fields cannot be removed while optional fields remain editable',()=>{
 const f=fixture();try{
  f.db.prepare('INSERT INTO platform_settings(key,value) VALUES(?,?)').run('school:'+f.sid+':certificate-requirements:locked-fields',JSON.stringify(['year','certificateName','gender']));
  let p=getCertificateRequirements(f.db,f.uid,f.sid);assert.deepEqual(p.locked,['year','certificateName','gender']);
  assert.throws(()=>saveCertificateRequirements(f.db,f.uid,f.sid,{revision:p.revision,required:['year']}),/الحقول الأساسية/);
  saveCertificateRequirements(f.db,f.uid,f.sid,{revision:p.revision,required:['year','certificateName','gender','teacherName']});
  p=getCertificateRequirements(f.db,f.uid,f.sid);saveCertificateRequirements(f.db,f.uid,f.sid,{revision:p.revision,required:['year','certificateName','gender']});
 }finally{f.db.close();}
});
