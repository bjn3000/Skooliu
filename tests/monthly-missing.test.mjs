import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {monthlyMissingReport,saveMonthlyMarks} from '../src/modules/monthly-marks.mjs';
import {saveGradeRequest,transitionGradeRequest} from '../src/modules/grade-requests.mjs';
import {saveAcademicSection,saveStudent,saveEnrollment} from '../src/modules/students.mjs';
import {createUser} from '../src/modules/organization.mjs';
import {saveAccessRole,assignAccessRole,accessOverview} from '../src/modules/access-control.mjs';
test('report honours grade reading and independent printing permissions',()=>{
 const f=fixture();try{
  const uid=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'Staff',role:'student_affairs'});
  function role(permissions){const r=saveAccessRole(f.db,f.uid,f.sid,{name:'دور '+permissions.join(' '),baseRole:'student_affairs',permissions,reason:'اختبار صلاحية الكشف'}),user=accessOverview(f.db,f.uid,f.sid).users.find(u=>u.id===uid);assignAccessRole(f.db,f.uid,f.sid,{userId:uid,userToken:user.token,roleId:r.id,roleToken:r.token,branchId:f.bid,reason:'اختبار التقرير'});}
  const report=()=>workspaceScope.run({...f.context,userId:uid},()=>monthlyMissingReport(f.db,uid,f.sid,{month:'1',sectionId:f.section}));
  role(['grades.read']);assert.equal(report().canPrint,false);
  role(['students.read']);assert.throws(report,e=>e.code==='FORBIDDEN');
 }finally{f.db.close();}
});
test('missing report separates zero, partial official marks and drafts without mutation',()=>{
 const f=fixture(),run=fn=>workspaceScope.run(f.context,fn),input={month:'1',sectionId:f.section};
 try{run(()=>{
  const report=()=>monthlyMissingReport(f.db,f.uid,f.sid,input);
  let result=report();assert.equal(result.missing,1);assert.equal(result.rows[0].missing.length,4);assert.equal(result.summaries[0].status,'unstarted');
  let request=saveGradeRequest(f.db,f.uid,f.sid,{kind:'monthly',month:'1',reason:'رصد تجريبي',rows:[{enrollmentId:f.eid,subjectName:'الرياضيات',revision:0,values:[0,10,10,20]}]});
  result=report();assert.equal(result.missing,1);assert.equal(result.rows[0].status,'مسودة غير معتمدة');assert.equal(result.rows[0].requestNumber,request.number);assert.equal(result.summaries[0].status,'partial');assert.equal(result.summaries[0].started,1);
  transitionGradeRequest(f.db,f.uid,f.sid,request.id,'cancel',{revision:request.revision});assert.equal(report().rows[0].requestNumber,null);assert.equal(report().summaries[0].status,'unstarted');
  saveMonthlyMarks(f.db,f.uid,f.sid,{...input,subjectName:'الرياضيات',rows:[{enrollmentId:f.eid,revision:0,values:[0,10,null,20]}]});
  result=report();assert.equal(result.rows[0].missing.length,1);assert.equal(result.rows[0].status,'رصد غير مكتمل');
  request=saveGradeRequest(f.db,f.uid,f.sid,{kind:'monthly',month:'1',reason:'رصد تجريبي جديد',rows:[{enrollmentId:f.eid,subjectName:'الرياضيات',revision:1,values:[0,10,10,20]}]});
  f.db.prepare('UPDATE grade_change_requests SET submitted_at=? WHERE id=?').run(new Date().toISOString(),request.id);
  assert.equal(report().rows[0].status,'طلب بانتظار الاعتماد');
  saveMonthlyMarks(f.db,f.uid,f.sid,{...input,subjectName:'الرياضيات',rows:[{enrollmentId:f.eid,revision:1,values:[0,null,null,20]}]});
  assert.equal(report().rows[0].status,'مسودة تحتاج مراجعة التعارض');
  saveMonthlyMarks(f.db,f.uid,f.sid,{...input,subjectName:'الرياضيات',rows:[{enrollmentId:f.eid,revision:2,values:[0,0,0,0]}]});
  result=report();assert.equal(result.missing,0);assert.equal(result.complete,1);assert.equal(result.summaries[0].complete,1);assert.equal(result.summaries[0].status,'complete');
  const before=f.db.prepare('SELECT total_changes() n').get().n;report();assert.equal(f.db.prepare('SELECT total_changes() n').get().n,before);
  assert.equal(monthlyMissingReport(f.db,f.uid,f.sid,{...input,month:'2'}).missing,1);
  assert.throws(()=>monthlyMissingReport(f.db,f.uid,f.sid,{...input,month:'7'}));
  assert.throws(()=>monthlyMissingReport(f.db,f.uid,f.sid,{...input,sectionToId:'wrong'}));
  f.db.prepare('UPDATE students SET active=0 WHERE id=?').run(f.student);assert.equal(report().checked,0);
  f.db.prepare('UPDATE students SET active=1 WHERE id=?').run(f.student);f.db.prepare('UPDATE enrollment_subjects SET active=0 WHERE enrollment_id=?').run(f.eid);assert.equal(report().checked,0);
 });assert.throws(()=>monthlyMissingReport(f.db,f.uid,f.sid,input));workspaceScope.run({...f.context,branchId:'wrong'},()=>assert.throws(()=>monthlyMissingReport(f.db,f.uid,f.sid,input)));}finally{f.db.close();}
});
test('subject status is calculated per section and needs every enrolled student complete',()=>{
 const f=fixture();try{
  const student=saveStudent(f.db,f.owner,f.sid,{name:'طالب ثان',branchId:f.bid});const eid=saveEnrollment(f.db,f.owner,f.sid,{studentId:student,periodId:f.p.id,fileNumber:'2',formNumber:'2',sectionId:f.section});
  workspaceScope.run(f.context,()=>{
   const input={month:'1',sectionId:f.section,subjectName:'الرياضيات'},report=()=>monthlyMissingReport(f.db,f.uid,f.sid,input);
   saveMonthlyMarks(f.db,f.uid,f.sid,{...input,rows:[{enrollmentId:f.eid,revision:0,values:[0,0,0,0]}]});
   let r=report();assert.equal(r.summaries[0].status,'partial');assert.equal(r.summaries[0].complete,1);assert.equal(r.summaries[0].missing,1);assert.equal(r.rows[0].enrollmentId,eid);
   saveMonthlyMarks(f.db,f.uid,f.sid,{...input,rows:[{enrollmentId:eid,revision:0,values:[null,null,null,null]}]});assert.equal(report().summaries[0].status,'partial');
   saveMonthlyMarks(f.db,f.uid,f.sid,{...input,rows:[{enrollmentId:eid,revision:1,values:[0,0,0,0]}]});r=report();assert.equal(r.summaries[0].status,'complete');assert.equal(r.rows.length,0);
  });
 }finally{f.db.close();}
});
test('range includes all subjects and flags unavailable months rather than missing marks',()=>{
 const f=fixture();try{
  const upper=saveAcademicSection(f.db,f.owner,f.sid,{branchId:f.bid,periodId:f.p.id,gradeName:'الرابع',gradeCode:'4',sectionName:'ب'});
  const student=saveStudent(f.db,f.owner,f.sid,{name:'طالب رابع',branchId:f.bid});saveEnrollment(f.db,f.owner,f.sid,{studentId:student,periodId:f.p.id,fileNumber:'2',formNumber:'2',sectionId:upper});
  workspaceScope.run(f.context,()=>{
   const input={sectionId:f.section,sectionToId:upper,month:'1',subjectName:'مادة لا تحد التقرير'};
   assert.equal(monthlyMissingReport(f.db,f.uid,f.sid,input).checked,2);
   const result=monthlyMissingReport(f.db,f.uid,f.sid,{...input,month:'3'});assert.equal(result.checked,1);assert.deepEqual(result.skipped,['الرابع ب']);
   assert.throws(()=>monthlyMissingReport(f.db,f.uid,f.sid,{...input,sectionId:upper,sectionToId:f.section}));
   f.db.prepare('INSERT INTO enrollment_subjects(enrollment_id,subject_name,subject_number,kind,active) VALUES(?,?,?,?,?)').run(f.eid,'القرآن الكريم',2,1,1);
   const all=monthlyMissingReport(f.db,f.uid,f.sid,{month:'1',scope:'all',subjectName:'الرياضيات'});
   assert.equal(all.scope,'all');assert.equal(all.sectionCount,2);assert.equal(all.checked,3);assert.equal(all.summaries.length,3);
   assert.ok(all.summaries.some(r=>r.subject==='القرآن الكريم'));
   assert.throws(()=>monthlyMissingReport(f.db,f.uid,f.sid,{month:'1',scope:'invalid'}));
  });
 }finally{f.db.close();}
});
