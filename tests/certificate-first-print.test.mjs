import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {fixture} from './monthly-marks.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {certificatePreview,confirmCertificatePrint,saveMonthlyMarks,saveStudentTermExams} from '../src/modules/monthly-marks.mjs';
import {saveEnrollment,saveStudent} from '../src/modules/students.mjs';

const input={kind:'monthly',gradeFrom:'2',gradeTo:'2',sectionNames:['أ'],month:'1',mode:'class'};
function proof(data){
 return {kind:data.kind,month:data.kind==='mid'?'':data.month,items:data.certificates.filter(c=>c.firstPrint).map(c=>({
  ...c.firstPrint,id:c.student.enrollmentId,rows:c.rows.map(r=>[r.name,r.values])
 }))};
}
const render={};
for(const name of ['class-labels','certificate-preview'])runInNewContext(readFileSync(new URL('../public/'+name+'.js',import.meta.url),'utf8'),render);
function marks(data){
 return [...render.buildCertificatePreview(data).matchAll(/<td class="changed-mark"[^>]*>([^<]*)<\/td>/g)].map(match=>match[1]);
}
test('confirmed print, not preview, freezes only printed students and original official cells, including blanks and zero',()=>{
 const f=fixture();
 try{workspaceScope.run(f.context,()=>{
  const args=[f.db,f.uid,f.sid];
  const other=saveStudent(f.db,f.uid,f.sid,{name:'Other',branchId:f.bid});
  saveEnrollment(...args,{studentId:other,periodId:f.p.id,fileNumber:'2',formNumber:'2',sectionId:f.section});
  const read=extra=>certificatePreview(...args,{...input,...extra});
  const write=(revision,values)=>saveMonthlyMarks(...args,{sectionId:f.section,month:'1',subjectName:'الرياضيات',rows:[{enrollmentId:f.eid,revision,values}]});
  write(0,[10,null,0,15]);
  const first=read({mode:'students',enrollmentIds:[f.eid]});
  assert.deepEqual(marks(first),[]);
  const request=proof(first);
  write(1,[10,0,null,18]);
  const competing=proof(read({mode:'students',enrollmentIds:[f.eid]}));
  assert.deepEqual(marks(read()),[]);
  const tampered=structuredClone(request);tampered.items[0].rows[0][1][3]=20;
  for(const bad of [tampered,{...request,month:'2'},{...request,kind:'final'}, {...request,items:[...request.items,...tampered.items]}])
   assert.throws(()=>confirmCertificatePrint(...args,bad));
  assert.equal(f.db.prepare('SELECT count(*) n FROM certificate_first_prints').get().n,0);
  assert.equal(confirmCertificatePrint(...args,request).saved,1);
  assert.equal(confirmCertificatePrint(...args,competing).saved,0);
  assert.equal(confirmCertificatePrint(...args,request).saved,0);
  assert.equal(proof(read()).items.length,0);
  assert.deepEqual(marks(read()),['—','18']);
  assert.deepEqual(marks(read({month:'2'})),[]);
  assert.deepEqual(marks(read({kind:'mid'})),[]);
  assert.ok(read({kind:'final'}).certificates.every(c=>!c.firstPrint));
  write(2,[10,0,0,15]);
  assert.deepEqual(marks(read()),[]);
 });}finally{f.db.close();}
});
test('midyear print separates coursework and exam from monthly marks and does not modify official grades',()=>{
 const f=fixture();
 try{workspaceScope.run(f.context,()=>{
  const args=[f.db,f.uid,f.sid];
  f.db.prepare("UPDATE academic_sections SET grade_code='4' WHERE id=?").run(f.section);
  const read=kind=>certificatePreview(...args,{...input,gradeFrom:'4',gradeTo:'4',kind});
  const exam=(revision,mark)=>saveStudentTermExams(...args,{enrollmentId:f.eid,term:1,rows:[{subjectName:'الرياضيات',revision,mark}]});
  exam(0,20);
  const before=f.db.prepare('SELECT * FROM term_exam_marks').all();
  assert.equal(confirmCertificatePrint(...args,proof(read('mid'))).saved,1);
  assert.deepEqual(f.db.prepare('SELECT * FROM term_exam_marks').all(),before);
  exam(1,22);
  assert.deepEqual(marks(read('mid')),['22']);
  saveMonthlyMarks(...args,{sectionId:f.section,month:'1',subjectName:'الرياضيات',rows:[{enrollmentId:f.eid,revision:0,values:[5,10,5,20]}]});
  assert.deepEqual(read('mid').certificates[0].rows[0].changed,[false,true]);
  assert.deepEqual(marks(read('monthly')),[]);
  exam(2,20);
  assert.deepEqual(read('mid').certificates[0].rows[0].changed,[false,false]);
 });}finally{f.db.close();}
});

test('monthly first entry after printing is unmarked, later edits compare per cell even without a reprint',()=>{
 const f=fixture();
 try{workspaceScope.run(f.context,()=>{
  const args=[f.db,f.uid,f.sid];
  const read=()=>certificatePreview(...args,input);
  const write=(revision,values,extra=[])=>saveMonthlyMarks(...args,{sectionId:f.section,month:'1',subjectName:'الرياضيات',rows:[{enrollmentId:f.eid,revision,values},...extra]});
  write(0,[null,7,null,null]);
  assert.equal(confirmCertificatePrint(...args,proof(read())).saved,1);
  assert.throws(()=>write(1,[5,7,3,12],[{enrollmentId:'invalid'}]));
  write(1,[0,7,null,15]);
  assert.deepEqual(marks(read()),[]);
  write(2,[1,8,3,15]);
  assert.deepEqual(marks(read()),['1','8']);
  write(3,[0,7,4,18]);
  assert.deepEqual(marks(read()),['4','18']);
  write(4,[0,7,3,15]);
  assert.deepEqual(marks(read()),[]);
  assert.equal(proof(read()).items.length,0);
 });}finally{f.db.close();}
});
test('blank midyear cards stay unconfirmed until a grade exists, including a zero exam',()=>{
 const f=fixture();
 try{workspaceScope.run(f.context,()=>{
  const args=[f.db,f.uid,f.sid];
  f.db.prepare("UPDATE academic_sections SET grade_code='4' WHERE id=?").run(f.section);
  const read=()=>certificatePreview(...args,{...input,kind:'mid',gradeFrom:'4',gradeTo:'4'});
  const exam=(revision,mark)=>saveStudentTermExams(...args,{enrollmentId:f.eid,term:1,rows:[{subjectName:'الرياضيات',revision,mark}]});
  const monthly=(revision,last)=>saveMonthlyMarks(...args,{sectionId:f.section,month:'1',subjectName:'الرياضيات',rows:[{enrollmentId:f.eid,revision,values:[5,10,5,last]}]});
  assert.equal(proof(read()).items.length,0);
  exam(0,0);
  assert.equal(confirmCertificatePrint(...args,proof(read())).saved,1);
  monthly(0,20);
  assert.deepEqual(marks(read()),[]);
  exam(1,12);monthly(1,10);
  assert.deepEqual(read().certificates[0].rows[0].changed,[true,true]);
  exam(2,0);monthly(2,20);
  assert.deepEqual(marks(read()),[]);
 });}finally{f.db.close();}
});

test('print all keeps blank certificates visible but freezes only cards with at least one official grade',()=>{
 const f=fixture();
 try{workspaceScope.run(f.context,()=>{
  const args=[f.db,f.uid,f.sid];
  const other=saveStudent(f.db,f.uid,f.sid,{name:'Other',branchId:f.bid});
  const second=saveEnrollment(...args,{studentId:other,periodId:f.p.id,fileNumber:'2',formNumber:'2',sectionId:f.section});
  const read=()=>certificatePreview(...args,input);
  const save=(id,revision,value)=>saveMonthlyMarks(...args,{sectionId:f.section,month:'1',subjectName:'الرياضيات',rows:[{enrollmentId:id,revision,values:[null,null,null,value]}]});
  assert.equal(proof(read()).items.length,0);
  save(f.eid,0,0);
  save(second,0,null);
  const batch=read();
  assert.equal(batch.certificates.length,2);
  assert.deepEqual(proof(batch).items.map(i=>i.id),[f.eid]);
  assert.equal(confirmCertificatePrint(...args,proof(batch)).saved,1);
  assert.equal(proof(read()).items.length,0);
  save(second,1,15);
  save(second,2,18);
  assert.deepEqual(marks(read()),[]);
  assert.deepEqual(proof(read()).items.map(i=>i.id),[second]);
  assert.equal(confirmCertificatePrint(...args,proof(read())).saved,1);
  save(second,3,17);
  assert.deepEqual(marks(read()),['17']);
  save(f.eid,1,null);
  assert.equal(proof(read()).items.length,0);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM certificate_first_prints').get().n,2);
 });}finally{f.db.close();}
});

test('print filter keeps zeros and partial cards in order, without modifying selection or final certificates',()=>{
 const blank={rows:[{values:[null,null]}]},partial={rows:[{values:[null,10]}]},zero={rows:[{values:[0,null]}]};
 for(const kind of ['monthly','mid']){
  const data={kind,certificates:[blank,zero,...Array(301).fill(blank),partial,{rows:[]}]};
  const filtered=render.filterBlankCertificates(data,true);
  assert.deepEqual(filtered.certificates,[zero,partial]);
  assert.equal(data.certificates.length,305);
  assert.equal(render.filterBlankCertificates(data,false),data);
  assert.throws(()=>render.filterBlankCertificates({kind,certificates:[blank]},true),/استبعاد الشهادات الفارغة/);
 }
 const final={kind:'final',certificates:[{template:'final'}]};
 assert.equal(render.filterBlankCertificates(final,true),final);
});

test('midyear uses the monthly heading and student line, keeping the midyear title, number and signatures',()=>{
 const f=fixture();
 try{workspaceScope.run(f.context,()=>{
  const renderKind=kind=>{
   const data=certificatePreview(f.db,f.uid,f.sid,{...input,kind});
   const student=data.certificates[0].student;
   assert.ok(student.number);
   Object.assign(student,{number:'1234',fileNumber:'0042'});
   data.year='2026 / 2027';
   data.school={name:'School & Co',profile:{ministry:'Ministry'},logo:'/test.png'};
   return render.buildCertificatePreview(data);
  };
  const mid=renderKind('mid'),monthly=renderKind('monthly');
  const school=html=>html.match(/<header>[\s\S]*?<div class="photo">/)[0];
  const line=html=>html.match(/<section class="student">.*?<\/section>/)[0];
  assert.equal(school(mid),school(monthly));
  assert.equal(line(mid),line(monthly));
  assert.match(mid,/mid-certificate/);
  assert.match(mid,/نتيجة الامتحان النصفي للعام الدراسي <bdi[^>]*>2026 \/ 2027<\/bdi>/);
  assert.match(mid,/<bdi>1234<\/bdi>/);
  assert.match(mid,/وكيل المدرسة/);
  assert.doesNotMatch(mid,/شهادة نصف العام|مجموع الفصل|صورة الطالب/);
  assert.match(monthly,/<bdi>0042<\/bdi>/);
  assert.match(monthly,/مدير المدرسة/);
 });}finally{f.db.close();}
});
