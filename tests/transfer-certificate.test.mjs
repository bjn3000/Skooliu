import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {studentTransferCertificate,saveMonthlyMarks,saveStudentTermExams} from '../src/modules/monthly-marks.mjs';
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
test('transfer: grades 1–3 average 50-point months twice, no exam, 100 total',()=>{
 for(const grade of ['1','2','3'])scenario(grade,(f,get,save)=>{
  const keys=get().available;
  assert.deepEqual(keys,['1','2','3','4','5','6']);
  assert.throws(()=>get(['mid']));
  for(const k of keys)save(k,[10,10,10,Number(k)]);
  const data=get(keys);
  assert.deepEqual(data.rows[0].scores,[31,32,33,32,34,35,36,35,67]);
  assert.equal(data.maximum,100);
  assert.equal(data.absent,5);
  assert.doesNotMatch(buildTransferCertificate(data),/امتحان|undefined|null/);
  assert.match(buildTransferCertificate(data),/سبعة وستون/);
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
  assert.deepEqual(data.rows[0].scores,[0,0,0]);
  assert.match(buildTransferCertificate(data),/صفر/);
  assert.doesNotMatch(buildTransferCertificate(data),/امتحان|الثانية/);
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
  assert.deepEqual(data.rows[0].scores,[19.5,19,19,28,20,20,67]);
  assert.equal(data.maximum,70);
  assert.deepEqual(get(['mid']).rows[0].scores,[28,28]);
  assert.equal(f.db.prepare('SELECT total_changes() n').get().n,before);
  const html=buildTransferCertificate({...data,student:'<img onerror="x">'});
  assert.match(html,/امتحان<br>الفصل الأول/);
  assert.doesNotMatch(html,/<img onerror/);
 });
});
