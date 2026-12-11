import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {createUser,updateSchoolUser} from '../src/modules/organization.mjs';
import {teacherAssignmentOptions,saveTeacherAssignments,teacherOptions,teacherRoster} from '../src/modules/teacher-access.mjs';
import {saveGradeRequest,transitionGradeRequest,gradeRequests} from '../src/modules/grade-requests.mjs';
import {saveMonthlyMarks,academicPortal,certificatePreview} from '../src/modules/monthly-marks.mjs';
import {studentDirectory,saveStudent} from '../src/modules/students.mjs';
import {studentRecords,saveStudentRecord} from '../src/modules/student-records.mjs';
function setup(){const f=fixture();f.teacher=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'Teacher',role:'teacher'});f.second=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'Other teacher',role:'teacher'});f.run=(uid,fn)=>workspaceScope.run({...f.context,userId:uid},fn);f.assign=()=>f.run(f.uid,()=>saveTeacherAssignments(f.db,f.uid,f.sid,{userId:f.teacher,token:teacherAssignmentOptions(f.db,f.uid,f.sid).token,rows:[{sectionId:f.section,subjectName:'الرياضيات'}]}));return f;}
test('teacher scope is explicit, only own subjects and no direct marks/printing/student access',()=>{const f=setup();try{
 f.run(f.teacher,()=>{assert.deepEqual(teacherOptions(f.db,f.teacher,f.sid).assignments,[]);assert.throws(()=>teacherRoster(f.db,f.teacher,f.sid,{sectionId:f.section,subjectName:'الرياضيات',kind:'monthly',key:'1'}));});f.assign();
 f.run(f.teacher,()=>{const input={sectionId:f.section,subjectName:'الرياضيات',kind:'monthly',key:'1'};assert.equal(teacherRoster(f.db,f.teacher,f.sid,input).rows.length,1);assert.throws(()=>teacherRoster(f.db,f.teacher,f.sid,{...input,subjectName:'العلوم'}));assert.throws(()=>teacherRoster(f.db,f.teacher,f.sid,{...input,sectionId:'other'}));assert.throws(()=>teacherAssignmentOptions(f.db,f.teacher,f.sid));assert.throws(()=>academicPortal(f.db,f.teacher,f.sid));assert.throws(()=>studentDirectory(f.db,f.teacher,f.sid));assert.throws(()=>certificatePreview(f.db,f.teacher,f.sid,{kind:'monthly',gradeFrom:'2',gradeTo:'2'}));assert.throws(()=>saveMonthlyMarks(f.db,f.teacher,f.sid,{month:'1',...input,rows:[{enrollmentId:f.eid,revision:0,values:[1,2,3,4]}]}));});
 f.run(f.second,()=>assert.equal(teacherOptions(f.db,f.second,f.sid).assignments.length,0));
}finally{f.db.close();}});
test('revoked teaching scope prevents approval and foreign branch cannot be forged',()=>{const f=setup();try{f.assign();let request;
 f.run(f.teacher,()=>{request=saveGradeRequest(f.db,f.teacher,f.sid,{kind:'monthly',month:'1',reason:'درجات',rows:[{enrollmentId:f.eid,subjectName:'الرياضيات',revision:0,values:[1,2,3,4]}]});request=transitionGradeRequest(f.db,f.teacher,f.sid,request.id,'submit',{revision:request.revision});});
 const other=f.db.prepare('SELECT id FROM branches WHERE school_id=? AND id<>?').get(f.sid,f.bid).id;
 workspaceScope.run({...f.context,userId:f.teacher,branchId:other},()=>assert.throws(()=>teacherOptions(f.db,f.teacher,f.sid)));
 f.run(f.uid,()=>{saveTeacherAssignments(f.db,f.uid,f.sid,{userId:f.teacher,token:teacherAssignmentOptions(f.db,f.uid,f.sid).token,rows:[]});assert.throws(()=>transitionGradeRequest(f.db,f.uid,f.sid,request.id,'post',{revision:request.revision}));});
 assert.equal(f.db.prepare('SELECT count(*) n FROM monthly_marks').get().n,0);
 f.assign();updateSchoolUser(f.db,f.uid,f.sid,{id:f.teacher,name:'Office',role:'administrative',branchId:f.bid});assert.equal(f.db.prepare('SELECT count(*) n FROM teacher_assignments WHERE user_id=?').get(f.teacher).n,0);
}finally{f.db.close();}});
test('teacher draft -> submitted -> manager approval, isolation and official marks remain unchanged until approval',()=>{const f=setup();try{f.assign();let r;f.run(f.teacher,()=>{
 r=saveGradeRequest(f.db,f.teacher,f.sid,{kind:'monthly',month:'1',reason:'رصد درجات',rows:[{enrollmentId:f.eid,subjectName:'الرياضيات',revision:0,values:[0,8,null,15]}]});assert.equal(r.request_origin,'teacher');assert.equal(f.db.prepare('SELECT count(*) n FROM monthly_marks').get().n,0);assert.throws(()=>transitionGradeRequest(f.db,f.teacher,f.sid,r.id,'post',{revision:r.revision}));
 });f.run(f.uid,()=>assert.throws(()=>transitionGradeRequest(f.db,f.uid,f.sid,r.id,'post',{revision:r.revision}),/لم يرسل/));
 f.run(f.second,()=>{assert.equal(gradeRequests(f.db,f.second,f.sid).rows.length,0);assert.throws(()=>gradeRequests(f.db,f.second,f.sid,r.id));assert.throws(()=>transitionGradeRequest(f.db,f.second,f.sid,r.id,'submit',{revision:r.revision}));});
 f.run(f.teacher,()=>{r=transitionGradeRequest(f.db,f.teacher,f.sid,r.id,'submit',{revision:r.revision});assert.ok(r.submitted_at);assert.throws(()=>saveGradeRequest(f.db,f.teacher,f.sid,{id:r.id,revision:r.revision,reason:'change',rows:[]}));assert.throws(()=>transitionGradeRequest(f.db,f.teacher,f.sid,r.id,'revert',{revision:r.revision}));});
 f.run(f.uid,()=>{r=transitionGradeRequest(f.db,f.uid,f.sid,r.id,'post',{revision:r.revision});assert.equal(r.status,'posted');assert.deepEqual(JSON.parse(f.db.prepare('SELECT values_json FROM monthly_marks').get().values_json),[0,8,null,15]);});
 assert.equal(f.db.prepare("SELECT count(*) n FROM audit_events WHERE action='grades.request.submitted'").get().n,1);
}finally{f.db.close();}});
test('assignment concurrency, revocation, and administrative role remain bounded',()=>{const f=setup();try{
 const first=f.run(f.uid,()=>teacherAssignmentOptions(f.db,f.uid,f.sid));f.assign();f.run(f.uid,()=>{assert.throws(()=>saveTeacherAssignments(f.db,f.uid,f.sid,{userId:f.teacher,token:first.token,rows:[]}),/تغير/);saveTeacherAssignments(f.db,f.uid,f.sid,{userId:f.teacher,token:teacherAssignmentOptions(f.db,f.uid,f.sid).token,rows:[]});});
 f.run(f.teacher,()=>assert.throws(()=>saveGradeRequest(f.db,f.teacher,f.sid,{kind:'monthly',month:'1',reason:'forged',rows:[{enrollmentId:f.eid,subjectName:'الرياضيات',revision:0,values:[1,1,1,1]}]})));
 const clerk=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'Office',role:'administrative'});f.run(clerk,()=>{assert.equal(studentDirectory(f.db,clerk,f.sid).students.length,1);assert.equal(studentRecords(f.db,clerk,f.sid).canEdit,false);assert.throws(()=>saveStudent(f.db,clerk,f.sid,{name:'Denied',branchId:f.bid}));assert.throws(()=>saveStudentRecord(f.db,clerk,f.sid,f.student,{}));assert.throws(()=>createUser(f.db,clerk,{schoolId:f.sid,branchId:f.bid,name:'Upgrade',role:'school_admin'}));assert.throws(()=>teacherAssignmentOptions(f.db,clerk,f.sid));});
 assert.deepEqual(f.db.prepare('PRAGMA foreign_key_check').all(),[]);
}finally{f.db.close();}});
