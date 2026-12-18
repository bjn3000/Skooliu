import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {saveStudent,saveEnrollment,saveAcademicSection,saveSubjectPlan,gradeCodes} from '../src/modules/students.mjs';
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
test('official grade scope merges sections before sorting each sex and outcome',()=>{
 const f=fixture();
 try{
  const section=saveAcademicSection(f.db,f.owner,f.sid,{branchId:f.bid,periodId:f.p.id,gradeName:'الثاني',gradeCode:'2',sectionName:'ب'});
  const z=enroll(f,'زيد سالم',2),a=enroll(f,'أحمد علي',99,section);
  const y=enroll(f,'يسرى علي',3),b=enroll(f,'بتول سالم',4,section);
  const gender=f.db.prepare('UPDATE students SET gender=? WHERE id=(SELECT student_id FROM student_enrollments WHERE id=?)');
  for(const id of [z,a,f.eid])gender.run('male',id);
  for(const id of [y,b])gender.run('female',id);
  const high=[10,10,10,20],low=[0,0,0,0];
  workspaceScope.run(f.context,()=>{
   const report=opts=>primaryRosterReport(f.db,f.uid,f.sid,{kind:'final',gradeKeys:['2'],...opts});
   const months=['1','2','3','4','5','6'];
   seed(f,f.section,months,[[z,high],[y,low]]);
   seed(f,section,months,[[a,high],[b,low]]);
   const final=report();
   assert.deepEqual(final.groups.map(g=>[g.department,g.outcome,g.students.map(s=>s.schoolNumber)]),[
    ['boys','ناجح',['99','2']],['girls','راسب',['4','3']],
   ]);
   const mid=report({kind:'mid'});
   assert.deepEqual(mid.groups.map(g=>g.department),['boys','girls']);
   assert.equal(mid.groups[0].students.length,3);
   assert.ok(mid.groups.every(g=>!g.section&&!g.outcome));
   const html=buildPrimaryRosterDocument(mid);
   assert.match(html,/الثاني \(بنين\)/);assert.match(html,/الثاني \(بنات\)/);
   for(const gradeKeys of [[],['2','2'],['2','9'],['11L'],['1'],null])assert.throws(()=>report({gradeKeys}));
   assert.throws(()=>report({sectionIds:[f.section]}));
  });
 }finally{f.db.close();}
});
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

test('secondary rosters use posted terms, round the annual share once and keep it out of the total',()=>{
 const f=fixture();
 try{
  const subjects=['القرآن الكريم','التربية الإسلامية','اللغة العربية','اللغة الإنجليزية','الرياضيات',
   'الفيزياء','الكيمياء','الأحياء','الجغرافيا','التاريخ','المجتمع','الكمبيوتر'];
  saveSubjectPlan(f.db,f.owner,f.sid,{periodId:f.p.id,rows:subjects.map((name,i)=>({
   name,kinds:gradeCodes.map(c=>Number(c==='10'||(c==='11S'&&(i<8||i===11))||(name==='الرياضيات'&&c==='2')))
  }))});
  const sections=['10','11S','11L','12S'].map((gradeCode,i)=>{
   const sectionId=saveAcademicSection(f.db,f.owner,f.sid,{branchId:f.bid,periodId:f.p.id,
    gradeName:['الأول الثانوي','الثاني الثانوي العلمي','الثاني الثانوي الأدبي','الثالث الثانوي العلمي'][i],gradeCode,sectionName:'أ'});
   return {sectionId,id:enroll(f,'طالب تجريبي '+i,100+i,sectionId)};
  });
  workspaceScope.run(f.context,()=>{
   const report=(kind,idx=[0,1])=>primaryRosterReport(f.db,f.uid,f.sid,{
    ...input,kind,gradeFrom:10,gradeTo:11,sectionIds:idx.map(i=>sections[i].sectionId)
   });
   assert.throws(()=>report('final',[2]));
   assert.throws(()=>report('mid',[3]));
   assert.equal(report('final').incomplete,2);
   const exam=f.db.prepare('INSERT INTO term_exam_marks VALUES(?,?,?,?,1,?,?)');
   for(const [i,{sectionId,id}] of sections.slice(0,2).entries()){
    for(const [j,subjectName] of subjects.entries()){
     if(i===1&&j>=8&&j<11)continue;
     for(const month of ['1','2','4','5'])saveMonthlyMarks(f.db,f.uid,f.sid,{
      month,sectionId,subjectName,rows:[{enrollmentId:id,revision:0,values:[5,10,5,20]}]
     });
     exam.run(id,subjectName,1,30,f.uid,new Date().toISOString());
     exam.run(id,subjectName,2,[18,30,17][j]??25,f.uid,new Date().toISOString());
    }
   }
   const mid=report('mid'),final=report('final');
   const html=buildPrimaryRosterDocument(mid);
   assert.doesNotMatch(html,/ناجح|راسب|failed-mark/);
   assert.equal(mid.incomplete,0);
   for(const group of mid.groups){
    const s=group.students[0];
    assert.equal(s.total,group.gradeKey==='10'?600:450);
    assert.equal(s.rate,'100.0');
    assert(s.marks.every(m=>m.slice(1).every(x=>x===null)));
   }
   assert.deepEqual(final.groups.map(g=>g.gradeKey),['10','11S']);
   for(const group of final.groups){
    const s=group.students[0],first=group.gradeKey==='10';
    assert.deepEqual(s.marks.slice(0,3).map(m=>m[3]),[18,20,17]);
    assert.equal(s.maximum,first?1200:900);
    assert.equal(s.total,first?1130:845);
    assert.equal(s.rate,first?'94.2':'93.9');
    assert.equal(s.marks.at(-3)[2],95);
    assert.equal(s.marks.at(-1)[3],null);
    const page=buildPrimaryRosterDocument({...final,groups:[group]});
    assert.equal(page.split('<tbody>')[1].split('</tr>')[0].match(/<td /g).length,first?53:41);
    assert.equal(page.includes('المجتمع المدني'),first);
    assert.match(page,/class="end weight">18</);
   }
  });
 }finally{f.db.close();}
});
