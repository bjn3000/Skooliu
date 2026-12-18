import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {studentTransferCertificate,saveMonthlyMarks,saveStudentTermExams,saveCourseworkSettings,certificatePreview} from '../src/modules/monthly-marks.mjs';
import '../public/class-labels.js';
import '../public/certificate-preview.js';
import '../public/transfer-certificate.js';

const details={reference:'55',days:60,present:55,excused:2,remarks:'جيد',office:'المكتب',governorate:'محافظة',teacher:'مرشد',principal:'مدير'};
function scenario(code,work){
 const f=fixture();
 try{
  f.db.prepare('UPDATE academic_sections SET grade_code=? WHERE id=?').run(code,f.section);
  const get=(periods,info=details)=>studentTransferCertificate(f.db,f.uid,f.sid,{enrollmentId:f.eid,periods,details:info});
  const save=(month,values)=>saveMonthlyMarks(f.db,f.uid,f.sid,{month,sectionId:f.section,subjectName:'الرياضيات',rows:[{enrollmentId:f.eid,revision:0,values}]});
  workspaceScope.run(f.context,()=>work(f,get,save));
 }finally{f.db.close();}
}
test('transfer: grades 1–3 only print a completed first average and never total unfinished terms',()=>{
 for(const grade of ['1','2','3'])scenario(grade,(f,get,save)=>{
  const keys=get().available;
  assert.deepEqual(keys,['1','2','3','4','5']);
  assert.throws(()=>get(['mid']));
  assert.throws(()=>get(['1','6']));
  for(const k of keys){
   save(k,[10,10,10,Number(k)]);
   const n=Number(k);
   if(n<3)assert.throws(()=>get(['1','2','3']),/استكمل الدرجات/);
   const data=get(keys.slice(0,n));
   assert.deepEqual(data.rows[0].scores,[31,n>=2?32:null,n>=3?33:null,n>=3?32:null,n>=4?34:null,n>=5?35:null,null,null]);
   assert.equal(data.maximum,100);
   assert.equal(data.absent,5);
   const html=buildTransferCertificate(data);
   assert.doesNotMatch(html,/امتحان|السادس|undefined|null/);
   assert.match(html,/المحصلة<br>الثانية/);
   assert.match(html,/من ١٠٠/);
   for(const part of ['tbody','tfoot']){
    const row=html.split('<'+part+'>')[1].split('</'+part+'>')[0];
    assert.deepEqual([...row.matchAll(/<td class="avg">(.*?)<\/td>/g)].map(m=>m[1]),[n>=3?'٣٢':'','']);
    assert.match(row,/<td class="total"><\/td><td><\/td>/);
   }
  }
  assert.deepEqual(get(['1','3','4','5']).rows[0].scores,[31,null,33,null,34,35,null,null]);
  const invalid=get(keys);
  invalid.rows[0].scores[7]=32;
  assert.throws(()=>buildTransferCertificate(invalid),/استكمل/);
 });
});
test('transfer: a recorded sixth assessment requires the final report, even after preview',()=>{
 for(const grade of ['1','2','3'])scenario(grade,(f,get,save)=>{
  const keys=get().available;
  for(const k of keys)save(k,[10,10,10,20]);
  assert.equal(get(keys).rows[0].scores[3],50);
  save('6',[10,10,10,20]);
  for(const periods of [undefined,keys,['1']])assert.throws(()=>get(periods),/الشهادة النهائية/);
  const final=certificatePreview(f.db,f.uid,f.sid,{kind:'final',gradeFrom:grade,gradeTo:grade,sectionNames:['أ'],mode:'class'});
  assert.equal(final.certificates[0].total,100);
 });
});
test('transfer: zero is recorded, an empty sixth assessment is not',()=>{
 scenario('2',(f,get,save)=>{
  for(const k of ['1','2','3'])save(k,[0,0,0,0]);
  save('6',[null,null,null,null]);
  const data=get(['1','2','3']);
  assert.deepEqual(data.rows[0].scores,[0,0,0,0,null,null,null,null]);
  assert.match(buildTransferCertificate(data),/<td class="avg">٠<\/td>/);
 });
 scenario('2',(f,get,save)=>{
  save('6',[0,0,0,0]);
  assert.throws(()=>get(),/الشهادة النهائية/);
 });
});
test('transfer: only selected periods, missing and partial grades block, zero is valid',()=>{
 scenario('4',(f,get,save)=>{
  assert.deepEqual(get().available,['1','2','mid','4','5']);
  assert.throws(()=>get(['3']));
  assert.throws(()=>get(['1','1']));
  assert.throws(()=>get([]));
  save('1',[0,0,0,0]);save('2',[5,10,5,null]);
  assert.throws(()=>get(['1','2']),/الرياضيات — الشهر الثاني/);
  assert.throws(()=>get(['1','mid']),/الرياضيات — اختبار الفصل الأول/);
  const data=get(['1']);
  assert.deepEqual(data.rows[0].scores,[0,null,null,0,null,null,null,null,null,0]);
  assert.equal(data.maximum,20);
  assert.match(buildTransferCertificate(data),/صفر/);
  const html=buildTransferCertificate(data);
  assert.match(html,/امتحان<br>الفصل الأول/);
  assert.match(html,/المحصلة<br>الثانية/);
  for(const section of ['tbody','tfoot']){
   const sectionHtml=html.split('<'+section+'>')[1].split('</'+section+'>')[0];
   assert.deepEqual([...sectionHtml.matchAll(/<td class="\w+">(.*?)<\/td>/g)].map(m=>m[1]),
    ['٠','','','٠','','','','','','٠']);
  }
  const broken=structuredClone(data);
  broken.rows[0].scores[0]=null;
  assert.throws(()=>buildTransferCertificate(broken),/استكمل/);
  assert.throws(()=>get(['1'],{...details,days:null}));
  assert.throws(()=>get(['1'],{...details,reference:' '}));
  assert.throws(()=>get(['1'],{...details,present:61}));
  assert.throws(()=>workspaceScope.run({...f.context,branchId:'other'},()=>get(['1'])));
 });
});
test('transfer: upper grade 40-point months displayed out of 20, midterm 30, no final exam',()=>{
 scenario('12S',(f,get,save)=>{
  save('1',[5,10,5,19]);save('2',[5,10,5,18]);save('4',[5,10,5,20]);
  saveStudentTermExams(f.db,f.uid,f.sid,{term:1,enrollmentId:f.eid,rows:[{subjectName:'الرياضيات',mark:28,revision:0}]});
  const before=f.db.prepare('SELECT total_changes() n').get().n;
  const data=get(['4','mid','1','2']);
  assert.deepEqual(data.rows[0].scores,[19.5,19,null,19,28,20,null,null,20,67]);
  assert.equal(data.maximum,70);
  assert.deepEqual(get(['mid']).rows[0].scores,[null,null,null,null,28,null,null,null,null,28]);
  assert.equal(f.db.prepare('SELECT total_changes() n').get().n,before);
  const html=buildTransferCertificate({...data,student:'<img onerror="x">'});
  assert.match(html,/امتحان<br>الفصل الأول/);
  assert.doesNotMatch(html,/<img onerror/);
 });
});
test('transfer: keep each month in its slot, including unselected months with saved grades',()=>{
 scenario('4',(f,get,save)=>{
  saveCourseworkSettings(f.db,f.uid,f.sid,{sectionId:f.section,previousDivisor:4,divisor:6});
  for(let k=1;k<=6;k++)save(String(k),[5,10,5,2*k]);
  const two=get(['2','1']);
  assert.deepEqual(two.rows[0].scores,[11,12,null,12,null,null,null,null,null,12]);
  const split=get(['6','2','4']);
  assert.deepEqual(split.rows[0].scores,[null,12,null,12,null,14,null,16,15,27]);
  assert.equal(split.maximum,40);
  const six=get(['1','2','3','4','5','6']);
  assert.deepEqual(six.rows[0].scores,[11,12,13,12,null,14,15,16,15,27]);
  const header=d=>buildTransferCertificate(d).match(/<colgroup>.*?<\/thead>/s)[0].replace(/من [٠-٩]+/,'من');
  assert.equal(header(get(['1'])),header(two));
  assert.equal(header(two),header(six));
  assert.equal(header(split),header(six));
 });
 scenario('2',(f,get,save)=>{
  save('2',[10,10,10,7]);
  save('5',[10,10,10,9]);
  const later=get(['5']);
  assert.equal(later.maximum,100);
  assert.deepEqual(later.rows[0].scores,[null,null,null,null,null,39,null,null]);
  assert.doesNotMatch(buildTransferCertificate(later),/امتحان/);
 });
});
