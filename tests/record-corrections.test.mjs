import test from 'node:test';import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {correctEnrollment,enrollmentCorrectionToken} from '../src/modules/student-corrections.mjs';
import {saveAcademicSection,studentDirectory} from '../src/modules/students.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {saveMonthlyMarks} from '../src/modules/monthly-marks.mjs';
import {createUser} from '../src/modules/organization.mjs';
import {importArchiveEntries,correctArchivedCertificate,archiveDetail,archiveSearch} from '../src/modules/certificate-archive.mjs';
import {saveCertificateRequirements} from '../src/modules/certificate-requirements.mjs';
test('annual corrections preserve identity/fees, audit changes and block stale, wrong scope and unsafe grade changes',()=>{
 const f=fixture();try{const second=saveAcademicSection(f.db,f.owner,f.sid,{branchId:f.bid,periodId:f.p.id,gradeCode:'2',gradeName:'الثاني',sectionName:'ب'}),otherGrade=saveAcademicSection(f.db,f.owner,f.sid,{branchId:f.bid,periodId:f.p.id,gradeCode:'4',gradeName:'الرابع',sectionName:'أ'});
 const get=()=>f.db.prepare('SELECT * FROM student_enrollments WHERE id=?').get(f.eid);const before=get();
 const input={id:f.eid,token:enrollmentCorrectionToken(before),sectionId:second,fileNumber:'1',formNumber:'1',classification:'promoted',reason:'تصحيح شعبة الطالب وفق السجل'};
 assert.equal(studentDirectory(f.db,f.uid,f.sid).enrollments[0].correction_token,input.token);
 workspaceScope.run(f.context,()=>{assert.throws(()=>correctEnrollment(f.db,f.uid,f.sid,{...input,reason:''}));correctEnrollment(f.db,f.uid,f.sid,input);assert.equal(get().section_id,second);assert.equal(get().student_id,before.student_id);assert.equal(get().bus_id,before.bus_id);assert.throws(()=>correctEnrollment(f.db,f.uid,f.sid,input));
 saveMonthlyMarks(f.db,f.uid,f.sid,{sectionId:second,month:'1',subjectName:'الرياضيات',rows:[{enrollmentId:f.eid,revision:0,values:[10,10,10,20]}]});assert.throws(()=>correctEnrollment(f.db,f.uid,f.sid,{...input,token:enrollmentCorrectionToken(get()),sectionId:otherGrade}));
 correctEnrollment(f.db,f.uid,f.sid,{...input,token:enrollmentCorrectionToken(get()),sectionId:f.section});assert.equal(f.db.prepare('SELECT count(*) n FROM monthly_marks').get().n,1);
 });
 const accountant=createUser(f.db,f.owner,{schoolId:f.sid,name:'Read only',role:'general_accountant'});assert.throws(()=>correctEnrollment(f.db,accountant,f.sid,{...input,token:enrollmentCorrectionToken(get())}));
 workspaceScope.run({...f.context,branchId:'other'},()=>assert.throws(()=>correctEnrollment(f.db,f.uid,f.sid,{...input,token:enrollmentCorrectionToken(get())})));
 const log=f.db.prepare("SELECT details FROM audit_events WHERE action='student.enrollment.corrected' LIMIT 1");
 // Audit schema stores before/after in its JSON payload.
 const audit=f.db.prepare("SELECT * FROM audit_events WHERE action='student.enrollment.corrected'").all();assert.equal(audit.length,2);assert.ok(JSON.stringify(audit).includes('تصحيح شعبة'));
 }finally{f.db.close();}
});
test('unmarked grade correction replaces subject assignment without creating marks',()=>{const f=fixture();try{const target=saveAcademicSection(f.db,f.owner,f.sid,{branchId:f.bid,periodId:f.p.id,gradeCode:'4',gradeName:'الرابع',sectionName:'أ'});workspaceScope.run(f.context,()=>correctEnrollment(f.db,f.uid,f.sid,{id:f.eid,token:enrollmentCorrectionToken(f.db.prepare('SELECT * FROM student_enrollments WHERE id=?').get(f.eid)),sectionId:target,fileNumber:'1',formNumber:'1',classification:'new',reason:'تصحيح الصف قبل إدخال الدرجات'}));assert.equal(f.db.prepare('SELECT section_id FROM student_enrollments WHERE id=?').get(f.eid).section_id,target);assert.equal(f.db.prepare('SELECT count(*) n FROM monthly_marks').get().n,0);}finally{f.db.close();}});
test('archive worksheet correction preserves prior grades, checks limits/approval and records every numeric change',()=>{const f=fixture();try{
 saveCertificateRequirements(f.db,f.uid,f.sid,{revision:0,required:['year']});const snapshot={year:'2020/2019',school:{name:'School',profile:{}},certificates:[{template:'1-6',student:{name:'أحمد علي',certificateName:'أحمد',surname:'علي',gradeKey:'2',grade:'الثاني',section:'أ'},rows:[{name:'الرياضيات',active:true,first:30,second:40,total:70,twenty:14,totalWords:'سبعون'}],total:70,totalWords:'سبعون',percentage:70,result:'ناجح',ranking:'الثاني',complete:true}]};
 importArchiveEntries(f.db,f.uid,f.sid,[{key:'2019-2020|1|1',yearKey:'2019-2020',branch:'1',number:'1',digest:'one',snapshot}]);const row=archiveSearch(f.db,f.uid,f.sid).rows[0];assert.equal(row.fields.certificateName,'أحمد');
 const assessment={confirmReviewed:true,rows:[{name:'الرياضيات',active:true,first:40,second:40,total:80,twenty:16}],summary:{total:80,percentage:80,result:'ناجح',ranking:'الأول'}};
 const input={revision:1,reason:'تصحيح المحصلة من أصل الشهادة',fields:{birthDate:'2010'},assessment};
 assert.throws(()=>correctArchivedCertificate(f.db,f.uid,f.sid,row.id,{...input,assessment:{...assessment,confirmReviewed:false}}));
 assert.throws(()=>correctArchivedCertificate(f.db,f.uid,f.sid,row.id,{...input,assessment:{...assessment,rows:[{...assessment.rows[0],total:101}]}}));
 const result=correctArchivedCertificate(f.db,f.uid,f.sid,row.id,input);assert.equal(result.revision,2);assert.equal(result.snapshot.certificates[0].total,80);assert.equal(result.snapshot.certificates[0].totalWords,undefined);assert.equal(archiveDetail(f.db,f.uid,f.sid,row.id,1).snapshot.certificates[0].total,70);assert.ok(result.history[0].changes.some(x=>x.field==='المجموع العام'));assert.equal(f.db.prepare('SELECT count(*) n FROM monthly_marks').get().n,0);
 }finally{f.db.close();}});
test('full archive table returns every matching record with fields and subjects and retains school scope',()=>{const f=fixture();try{
 saveCertificateRequirements(f.db,f.uid,f.sid,{revision:0,required:['year']});const entries=Array.from({length:65},(_,i)=>({key:'2019-2020|1|'+i,yearKey:'2019-2020',branch:'1',number:String(i),digest:'row'+i,snapshot:{year:'2020/2019',hijriYear:'1441/1440',school:{name:'School',profile:{governorate:'حضرموت'}},certificates:[{template:'1-6',student:{name:'Student '+i,certificateName:'Student '+i,gradeKey:'2',grade:'الثاني',section:i%2?'ب':'أ'},rows:[{name:'الرياضيات',active:true,first:40,second:40,total:80,twenty:16}],total:80,percentage:80,result:'ناجح',complete:true}]}}));
 importArchiveEntries(f.db,f.uid,f.sid,entries);assert.equal(archiveSearch(f.db,f.uid,f.sid).rows.length,50);
 const all=archiveSearch(f.db,f.uid,f.sid,{all:'1'});assert.equal(all.rows.length,65);assert.equal(all.total,65);assert.equal(all.all,true);assert.equal(all.rows[0].subjects[0].total,80);assert.equal(all.rows[0].fields.hijriYear,'1441/1440');
 assert.equal(archiveSearch(f.db,f.uid,f.sid,{all:true,section:'أ'}).rows.length,33);assert.equal(archiveSearch(f.db,f.uid,f.sid,{all:true,year:'2018-2019'}).total,0);assert.throws(()=>archiveSearch(f.db,f.uid,'wrong-school',{all:true}));
 }finally{f.db.close();}});
