import test from 'node:test';import assert from 'node:assert/strict';import {createServer} from 'node:http';
import {academicRosterReport} from '../src/modules/monthly-marks.mjs';
import {fixture} from './monthly-marks.test.mjs';import {studentContactOptions,studentContactReport} from '../src/modules/student-contact-report.mjs';import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {saveStudent,saveGuardian,saveAcademicSection,saveEnrollment} from '../src/modules/students.mjs';import {createUser,requestBranch,activateBranch} from '../src/modules/organization.mjs';import {saveAccessRole} from '../src/modules/access-control.mjs';import {createApplication} from '../src/server/application.mjs';import {issueSession} from '../src/modules/auth.mjs';import {selectWorkspace} from '../src/modules/workspace.mjs';
test('contact roster keeps all selected students, preserves phone text, filters class and scope without writing',()=>{
 const f=fixture();try{
 const guardian=saveGuardian(f.db,f.owner,f.sid,{branchId:f.bid,name:'ولي الأمر',phone:'00967 700 000 001'});
 const st=saveStudent(f.db,f.owner,f.sid,{branchId:f.bid,name:'أحمد علي',address:'حي السلام <غرب>',phone:'0770000000',phone2:'+967 711 111 111',guardianId:guardian,relationship:'الأب'});
 saveEnrollment(f.db,f.owner,f.sid,{studentId:st,periodId:f.p.id,fileNumber:'2',formNumber:'2',sectionId:f.section});
 const higher=saveAcademicSection(f.db,f.owner,f.sid,{branchId:f.bid,periodId:f.p.id,gradeName:'العاشر',gradeCode:'10',sectionName:'ب'}),highStudent=saveStudent(f.db,f.owner,f.sid,{branchId:f.bid,name:'طالب عاشر'});saveEnrollment(f.db,f.owner,f.sid,{studentId:highStudent,periodId:f.p.id,fileNumber:'3',formNumber:'3',sectionId:higher});
 const otherBranch=requestBranch(f.db,f.owner,f.sid,{name:'Other branch'});activateBranch(f.db,f.owner,otherBranch,'test');const other=saveAcademicSection(f.db,f.owner,f.sid,{branchId:otherBranch,periodId:f.p.id,gradeName:'الثاني',gradeCode:'2',sectionName:'د'}),foreign=saveStudent(f.db,f.owner,f.sid,{branchId:otherBranch,name:'خارج الفرع'});saveEnrollment(f.db,f.owner,f.sid,{studentId:foreign,periodId:f.p.id,fileNumber:'4',formNumber:'4',sectionId:other});
 const before=f.db.prepare('SELECT * FROM students ORDER BY id').all();assert.throws(()=>studentContactReport(f.db,f.uid,f.sid));
 workspaceScope.run(f.context,()=>{
  assert.equal(studentContactOptions(f.db,f.uid,f.sid).sections.length,2);
  assert.throws(()=>studentContactReport(f.db,f.uid,f.sid,{sectionIds:[other]}));
  const all=studentContactReport(f.db,f.uid,f.sid);assert.equal(all.total,3);assert.equal(all.rows.at(-1).grade_code,'10');assert.ok(!all.rows.some(r=>r.name==='خارج الفرع'));
  const selected=studentContactReport(f.db,f.uid,f.sid,{grade:'2',section:'أ'});assert.equal(selected.total,2);const row=selected.rows.find(r=>r.id===st);assert.equal(row.phone,'0770000000');assert.equal(row.phone2,'+967 711 111 111');assert.equal(row.guardianPhone,'00967 700 000 001');assert.equal(row.address,'حي السلام <غرب>');assert.equal(selected.rows.find(r=>r.id===f.student).address,'');
  assert.throws(()=>studentContactReport(f.db,f.uid,f.sid,{grade:'2',section:'د'}));assert.throws(()=>studentContactReport(f.db,f.uid,f.sid,{grade:'999'}));
 });assert.deepEqual(f.db.prepare('SELECT * FROM students ORDER BY id').all(),before);
 f.db.prepare('UPDATE students SET active=0 WHERE id=?').run(st);
 workspaceScope.run(f.context,()=>{assert.equal(studentContactReport(f.db,f.uid,f.sid,{grade:'2'}).total,1);assert.equal(studentContactReport(f.db,f.uid,f.sid,{grade:'2',status:'all'}).total,2);});
 }finally{f.db.close();}
});
test('contact report HTTP requires print permission and cannot expose another school',async()=>{
 const f=fixture();let handler;const server=createServer((q,s)=>handler(q,s));await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;handler=createApplication({db:f.db,origin,setupToken:''});
 try{
  saveAccessRole(f.db,f.uid,f.sid,{name:'شؤون الطلاب',baseRole:'student_affairs',permissions:['students.read'],makeDefault:true,reason:'اختبار'});
  const uid=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'No printing',role:'student_affairs'}),session=issueSession(f.db,uid);selectWorkspace(f.db,session.token,uid,{branchId:f.bid,periodId:f.p.id});
  for(const method of ['GET','POST']){const res=await fetch(origin+'/api/schools/'+f.sid+'/student-contact-report',{method,headers:{Cookie:'myschools_session='+session.token,Origin:origin,'X-CSRF-Token':session.csrf,'Content-Type':'application/json'},...(method==='POST'?{body:'{}'}:{})});assert.equal(res.status,403);}
  const admin=issueSession(f.db,f.uid);selectWorkspace(f.db,admin.token,f.uid,{branchId:f.bid,periodId:f.p.id});const res=await fetch(origin+'/api/schools/'+f.sid+'/student-contact-report',{method:'POST',headers:{Cookie:'myschools_session='+admin.token,Origin:origin,'X-CSRF-Token':admin.csrf,'Content-Type':'application/json'},body:'{}'});assert.equal(res.status,200);assert.equal((await res.json()).total,1);
  const other=await fetch(origin+'/api/schools/00000000-0000-0000-0000-000000000000/student-contact-report',{headers:{Cookie:'myschools_session='+admin.token}});assert.equal(other.status,403);
 }finally{await new Promise(r=>server.close(r));f.db.close();}
});

test('contact and mark reports select exact grade and section pairs in the current workspace',()=>{
 const f=fixture();
 try{
  const add=(gradeCode,gradeName,sectionName,n)=>{
   const sectionId=saveAcademicSection(f.db,f.owner,f.sid,{branchId:f.bid,periodId:f.p.id,gradeCode,gradeName,sectionName});
   const studentId=saveStudent(f.db,f.owner,f.sid,{branchId:f.bid,name:'طالب '+n});
   saveEnrollment(f.db,f.owner,f.sid,{studentId,periodId:f.p.id,fileNumber:n,formNumber:n,sectionId});
   return {sectionId,studentId};
  };
  add('2','الثاني','ب','2');add('4','الرابع','أ','3');
  const fourth=add('4','الرابع','ب','4');
  const args=[f.db,f.uid,f.sid];
  workspaceScope.run(f.context,()=>{
   const selection={sectionIds:[f.section,fourth.sectionId],gradeFrom:'2',gradeTo:'4',sectionNames:['أ','ب'],month:'1'};
   const contacts=input=>studentContactReport(...args,input);
   const grades=input=>academicRosterReport(...args,{kind:'monthly',...selection,...input});
   assert.equal(contacts({}).total,4);
   assert.deepEqual(contacts(selection).rows.map(r=>r.fileNumber),['1','4']);
   for(const kind of ['monthly','mid','final']){
    assert.deepEqual(grades({kind}).groups.map(g=>[g.gradeKey,g.section]),[['2','أ'],['4','ب']]);
   }
   for(const sectionIds of [[],[f.section,f.section],['missing'],null]){
    assert.throws(()=>contacts({sectionIds}));assert.throws(()=>grades({sectionIds}));
   }
   assert.throws(()=>grades({gradeTo:'2'}));
   f.db.prepare('UPDATE students SET active=0 WHERE id=?').run(fourth.studentId);
   assert.deepEqual(contacts(selection).rows.map(r=>r.id),[f.student]);
   assert.deepEqual(contacts({...selection,status:'inactive'}).rows.map(r=>r.id),[fourth.studentId]);
   assert.equal(contacts({...selection,status:'all'}).total,2);
  });
 }finally{f.db.close();}
});
