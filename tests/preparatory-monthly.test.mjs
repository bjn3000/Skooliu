import test from 'node:test';import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {monthlyScheme,monthlyRoster,studentMonthlyRoster,saveMonthlyMarks,studentGradeSummary,studentTermExams,classTermExams,saveClassTermExams,saveStudentTermExams,certificatePreview,academicRosterReport} from '../src/modules/monthly-marks.mjs';
import {compareMonthlyMarks} from '../src/modules/monthly-fill.mjs';
test('preparatory grade zero uses upper-grade coursework out of 20 plus exams out of 30 in both terms and certificates',()=>{
 const f=fixture();try{
  f.db.prepare("UPDATE academic_sections SET grade_code='0',grade_name='تمهيدي' WHERE id=?").run(f.section);
  workspaceScope.run(f.context,()=>{
   const base={sectionId:f.section,subjectName:'الرياضيات'};
   assert.equal(monthlyRoster(f.db,f.uid,f.sid,{sectionId:f.section,month:'1'}).subjects[0].subject_name,'الرياضيات');
   const initial=studentMonthlyRoster(f.db,f.uid,f.sid,{enrollmentId:f.eid,month:'1'});assert.deepEqual(monthlyScheme('0'),monthlyScheme('4'));assert.equal(monthlyScheme('1').maximum,50);assert.equal(initial.scheme.maximum,40);assert.equal(initial.coursework.maximum,20);assert.equal(initial.coursework.divisor,4);assert.equal(studentGradeSummary(f.db,f.uid,f.sid,f.eid).rows[0].total,null);
   assert.equal(compareMonthlyMarks(f.db,f.uid,f.sid,{gradeFrom:'0',gradeTo:'0',sectionIds:[f.section],months:['1']}).rows.length,1);
   assert.throws(()=>saveMonthlyMarks(f.db,f.uid,f.sid,{...base,month:'1',rows:[{enrollmentId:f.eid,revision:0,values:[6,10,5,20]}]}));
   for(const month of ['1','2','4','5'])saveMonthlyMarks(f.db,f.uid,f.sid,{...base,month,rows:[{enrollmentId:f.eid,revision:0,values:Number(month)<=3?[5,10,5,20]:[5,10,5,10]}]});
   assert.equal(studentGradeSummary(f.db,f.uid,f.sid,f.eid).rows[0].total,null);
   assert.equal(classTermExams(f.db,f.uid,f.sid,{sectionId:f.section,term:1}).subjects[0].subject_name,'الرياضيات');
   const exam=(mark,revision=0)=>({enrollmentId:f.eid,term:2,rows:[{subjectName:'الرياضيات',mark,revision}]});assert.throws(()=>saveStudentTermExams(f.db,f.uid,f.sid,exam(31)));
   saveClassTermExams(f.db,f.uid,f.sid,{...base,term:1,rows:[{enrollmentId:f.eid,revision:0,mark:30}]});saveStudentTermExams(f.db,f.uid,f.sid,exam(30));
   const summary=studentGradeSummary(f.db,f.uid,f.sid,f.eid);assert.equal(summary.early,false);assert.equal(summary.rows[0].first.value,20);assert.equal(summary.rows[0].second.value,15);assert.equal(summary.rows[0].term1,50);assert.equal(summary.rows[0].term2,45);assert.equal(summary.rows[0].total,95);assert.equal(summary.rows[0].first.provisional,false);assert.equal(studentTermExams(f.db,f.uid,f.sid,{enrollmentId:f.eid,term:1}).rows[0].mark,30);
   const input={kind:'final',gradeFrom:'0',gradeTo:'0',sectionNames:['أ'],mode:'class'};const report=academicRosterReport(f.db,f.uid,f.sid,input);assert.deepEqual(report.groups[0].limits,[5,10,5,20]);assert.equal(report.groups[0].early,false);
   const certificate=certificatePreview(f.db,f.uid,f.sid,input).certificates[0];assert.equal(certificate.template,'preparatory');assert.equal(certificate.rows.find(r=>r.name==='الرياضيات').first,50);assert.equal(certificate.total,95);
   saveStudentTermExams(f.db,f.uid,f.sid,exam(null,1));assert.equal(studentGradeSummary(f.db,f.uid,f.sid,f.eid).rows[0].total,null);saveStudentTermExams(f.db,f.uid,f.sid,exam(0,2));assert.equal(studentGradeSummary(f.db,f.uid,f.sid,f.eid).rows[0].term2,15);
  });
  workspaceScope.run({...f.context,branchId:'wrong'},()=>assert.throws(()=>monthlyRoster(f.db,f.uid,f.sid,{sectionId:f.section,month:'1'})));
 }finally{f.db.close();}
});
