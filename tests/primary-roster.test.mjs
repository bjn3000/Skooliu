import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {saveStudent,saveEnrollment,saveAcademicSection} from '../src/modules/students.mjs';
import {primaryRosterReport,saveMonthlyMarks} from '../src/modules/monthly-marks.mjs';
import '../public/class-labels.js';
import {buildPrimaryRosterDocument} from '../public/primary-roster.js';

const input={kind:'final',gradeFrom:2,gradeTo:2,sectionNames:['أ']};
function enroll(f,name,n,sectionId=f.section){
 const id=saveStudent(f.db,f.owner,f.sid,{name,branchId:f.bid});
 f.db.prepare('UPDATE students SET external_school_number=? WHERE id=?').run(String(n),id);
 return saveEnrollment(f.db,f.owner,f.sid,{studentId:id,periodId:f.p.id,fileNumber:String(n),formNumber:String(n),sectionId});
}
function seed(f,sectionId,months,rows){
 for(const month of months)saveMonthlyMarks(f.db,f.uid,f.sid,{month,sectionId,subjectName:'الرياضيات',
  rows:rows.map(([enrollmentId,values])=>({enrollmentId,revision:0,values}))});
}
test('primary rosters sort by Arabic name, separate results, preserve zero and omit unfinished finals',()=>{
 const f=fixture();
 try{
  const z=enroll(f,'زيد سالم',2),a=enroll(f,'أحمد علي',99),b=enroll(f,'بدر سالم',3);
  const high=[10,10,10,20],low=[0,0,0,0];
  workspaceScope.run(f.context,()=>{
   const report=opts=>primaryRosterReport(f.db,f.uid,f.sid,{...input,...opts});
   seed(f,f.section,['1','2','3'],[[z,high],[a,high],[b,low],[f.eid,high]]);
   seed(f,f.section,['4','5','6'],[[z,high],[a,low],[b,low]]);
   const mid=report({kind:'mid'});
   assert.equal(mid.groups[0].outcome,'');
   assert.equal(mid.incomplete,0);
   assert.deepEqual(mid.groups[0].students.find(s=>s.schoolNumber==='99').marks[4],[50,null,null]);
   assert.doesNotMatch(buildPrimaryRosterDocument(mid),/نصفي|ناجح|راسب/);
   const final=report({});
   assert.equal(final.incomplete,1);
   assert.deepEqual(final.groups.map(g=>g.outcome),['ناجح','راسب']);
   assert.deepEqual(final.groups[0].students.map(s=>s.schoolNumber),['99','2']);
   assert.deepEqual(final.groups[0].students.map(s=>s.total),[50,100]);
   assert.equal(final.groups[1].students[0].total,0);
   assert.deepEqual(report({outcome:'failed'}).groups,[final.groups[1]]);
   assert.deepEqual(report({outcome:'passed'}).groups,[final.groups[0]]);
   assert.throws(()=>report({gradeTo:9}));
   assert.throws(()=>report({kind:'monthly'}));
   assert.throws(()=>report({sectionIds:['other']}));
   assert.throws(()=>report({kind:'mid',outcome:'failed'}));
  });
 }finally{f.db.close();}
});
test('fourth grade requires term exams and complete coursework; a missing grade stays blank',()=>{
 const f=fixture();
 try{
  const section=saveAcademicSection(f.db,f.owner,f.sid,{branchId:f.bid,periodId:f.p.id,gradeName:'الرابع',gradeCode:'4',sectionName:'أ'});
  const id=enroll(f,'طالب تجريبي',8,section);
  workspaceScope.run(f.context,()=>{
   const report=kind=>primaryRosterReport(f.db,f.uid,f.sid,{...input,kind,gradeFrom:4,gradeTo:4});
   seed(f,section,['1','2','4','5'],[[id,[5,10,5,20]]]);
   const exam=f.db.prepare('INSERT INTO term_exam_marks VALUES(?,?,?,?,1,?,?)');
   const blank=report('mid');
   assert.equal(blank.incomplete,1);
   assert.equal(blank.groups[0].students[0].total,null);
   exam.run(id,'الرياضيات',1,30,f.uid,new Date().toISOString());
   assert.equal(report('mid').groups[0].students[0].total,50);
   assert.equal(report('final').groups.length,0);
   exam.run(id,'الرياضيات',2,20,f.uid,new Date().toISOString());
   assert.deepEqual(report('final').groups[0].students[0].marks[4],[50,40,90]);
  });
 }finally{f.db.close();}
});
test('25 lines per page, real first and last names and separate page counters',()=>{
 const students=Array.from({length:26},(_,i)=>({name:'اسم '+i,marks:Array(10).fill([50,30,80]),total:800,maximum:1000}));
 const group={gradeCode:3,section:'ه',students,outcome:'ناجح'};
 const html=buildPrimaryRosterDocument({kind:'final',year:'2026',school:{name:'<school>'},
  groups:[group,{...group,outcome:'راسب',students:[students[0]]}]});
 const pages=html.split('<article ').slice(1);
 assert.equal(pages.length,3);
 assert.match(pages[0],/\(الناجحون\)/);
 assert.match(pages[0],/class="result">ناجح</);
 assert.match(pages[0],/\(1-2\)/);
 assert.match(pages[0],/<span>اسم 0<\/span><span>اسم 24<\/span>/);
 assert.match(pages[1],/<span>اسم 25<\/span><span>اسم 25<\/span>/);
 assert.match(pages[2],/\(الراسبون\)/);
 assert.match(pages[2],/class="result">راسب</);
 assert.match(pages[2],/\(1-1\)/);
 for(const page of pages)assert.equal(page.split('<tbody>')[1].match(/<tr>/g).length,25);
 assert.doesNotMatch(html,/<school>|style="/);
});

test('primary printout keeps the declaration directly below the table and marks actual failed totals only',()=>{
 const marks=[[25,24,49],[25,25,50],[0,0,0],...Array(7).fill([null,null,null])];
 const group={gradeCode:4,section:'ب',outcome:'راسب',students:[{name:'طالب',marks,maximum:300,total:99}]};
 const report={school:{},groups:[group],kind:'final'};
 const html=buildPrimaryRosterDocument(report);
 assert.match(html,/class="sheet final failed"/);
 assert.match(html,/failed-mark">49<\/td>/);
 assert.match(html,/failed-mark">0<\/td>/);
 assert.equal(html.match(/failed-mark/g).length,2);
 for(const page of [html,buildPrimaryRosterDocument({...report,kind:'mid'})]){
  assert.doesNotMatch(page,/class="explain"|تُستكمل الدرجات السنوية/);
  assert.match(page,/<\/table>\s*<p class="statement"><b>إقرار وتعهد<\/b> أقرّ/);
 }
 assert.doesNotMatch(buildPrimaryRosterDocument({...report,kind:'mid'}),/failed-mark|final failed/);
});
