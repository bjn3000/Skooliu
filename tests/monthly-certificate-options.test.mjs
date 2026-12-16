import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {certificatePreview,saveMonthlyMarks,monthlyRanking} from '../src/modules/monthly-marks.mjs';
import {createUser} from '../src/modules/organization.mjs';
import {saveSubjectPlan,gradeCodes,saveStudent,saveEnrollment} from '../src/modules/students.mjs';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

test('monthly certificates show only ranks one through ten, including ties, without changing class rankings',()=>{
 const f=fixture();try{workspaceScope.run(f.context,()=>{
  const ids=[f.eid];
  for(let i=1;i<13;i++){
   const studentId=saveStudent(f.db,f.uid,f.sid,{name:'طالب '+i,branchId:f.bid});
   ids.push(saveEnrollment(f.db,f.uid,f.sid,{studentId,periodId:f.p.id,sectionId:f.section,fileNumber:String(i+1),formNumber:String(i+1)}));
  }
  saveMonthlyMarks(f.db,f.uid,f.sid,{sectionId:f.section,subjectName:'الرياضيات',month:'2',rows:ids.slice(0,12).map((enrollmentId,i)=>({enrollmentId,revision:0,values:[10,10,10,20-(i===10?9:i)]}))});
  const input={kind:'monthly',gradeFrom:'2',gradeTo:'2',sectionNames:['أ'],month:'2',mode:'class'};
  const ranks=monthlyRanking(f.db,f.uid,f.sid,{sectionId:f.section,month:'2'});
  const marks=f.db.prepare('SELECT * FROM monthly_marks ORDER BY enrollment_id').all();
  const data=certificatePreview(f.db,f.uid,f.sid,input);
  const byId=new Map(data.certificates.map(c=>[c.student.enrollmentId,c]));
  assert.equal(byId.get(ids[0]).ranking,'الأول');
  assert.equal(byId.get(ids[8]).ranking,'التاسع');
  assert.deepEqual([byId.get(ids[9]).ranking,byId.get(ids[10]).ranking].sort(),['العاشر','العاشر'].sort());
  assert.equal(byId.get(ids[11]).ranking,'');
  assert.equal(byId.get(ids[12]).ranking,null);
  assert.equal(ranks.rows.find(r=>r.enrollmentId===ids[11]).rank,11);
  assert.ok(certificatePreview(f.db,f.uid,f.sid,{...input,hideRanking:true}).certificates.every(c=>c.ranking===null));
  assert.deepEqual(monthlyRanking(f.db,f.uid,f.sid,{sectionId:f.section,month:'2'}),ranks);
  assert.deepEqual(f.db.prepare('SELECT * FROM monthly_marks ORDER BY enrollment_id').all(),marks);
  const renderer={};runInNewContext(readFileSync(new URL('../public/class-labels.js',import.meta.url),'utf8'),renderer);runInNewContext(readFileSync(new URL('../public/certificate-preview.js',import.meta.url),'utf8'),renderer);
  const html=renderer.buildCertificatePreview({...data,certificates:[byId.get(ids[11])]});
  assert.ok(html.includes('الترتيب:  · '));
  assert.ok(!html.includes('الترتيب: —'));
  assert.ok(!html.includes('المرتبة 12'));
  assert.ok(!renderer.buildCertificatePreview(data).includes('مكرر'));
  assert.equal(ranks.rows.filter(r=>r.label==='العاشر').length,2);
  saveMonthlyMarks(f.db,f.uid,f.sid,{sectionId:f.section,subjectName:'الرياضيات',month:'2',rows:[{enrollmentId:ids[1],revision:1,values:[10,10,10,20]}]});
  const tiedFirst=certificatePreview(f.db,f.uid,f.sid,input).certificates.filter(c=>ids.slice(0,2).includes(c.student.enrollmentId));
  assert.deepEqual(tiedFirst.map(c=>c.ranking),['الأول','الأول']);
 });}finally{f.db.close();}
});

test('first and second month certificates display rankings by default and respect the same admin print option',()=>{
 const f=fixture();try{
  const input={kind:'monthly',gradeFrom:'2',gradeTo:'2',sectionNames:['أ'],mode:'class'};
  const renderer={};
  for(const name of ['class-labels','certificate-preview'])runInNewContext(readFileSync(new URL('../public/'+name+'.js',import.meta.url),'utf8'),renderer);
  workspaceScope.run(f.context,()=>{
   for(const month of ['1','2'])saveMonthlyMarks(f.db,f.uid,f.sid,{month,sectionId:f.section,subjectName:'الرياضيات',rows:[{enrollmentId:f.eid,revision:0,values:[10,10,10,20]}]});
   for(const month of ['1','2']){
    const visible=certificatePreview(f.db,f.uid,f.sid,{...input,month});
    assert.equal(visible.hideRanking,false);
    assert.equal(visible.certificates[0].ranking,'الأول');
    assert.match(renderer.buildCertificatePreview(visible),/الترتيب: الأول/);
    const hidden=certificatePreview(f.db,f.uid,f.sid,{...input,month,hideRanking:true});
    assert.equal(hidden.hideRanking,true);
    assert.equal(hidden.certificates[0].ranking,null);
    assert.equal(hidden.certificates[0].total,50);
    assert.doesNotMatch(renderer.buildCertificatePreview(hidden),/الترتيب/);
    const again=certificatePreview(f.db,f.uid,f.sid,{...input,month,hideRanking:false});
    assert.equal(again.certificates[0].ranking,'الأول');
    assert.equal(monthlyRanking(f.db,f.uid,f.sid,{sectionId:f.section,month}).rows[0].rank,1);
   }
  });
  const manager=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'مراجع',role:'branch_manager'});
  workspaceScope.run({...f.context,userId:manager},()=>{
   const first=certificatePreview(f.db,manager,f.sid,{...input,month:'1'});
   assert.equal(first.hideRanking,false);
   assert.equal(first.certificates[0].ranking,'الأول');
   assert.throws(()=>certificatePreview(f.db,manager,f.sid,{...input,month:'1',hideRanking:true}),{code:'FORBIDDEN'});
  });
 }finally{f.db.close();}
});

test('monthly result requires complete marks and half of each counted subject for both marking schemes',()=>{
 for(const grade of ['0','2','4']){
  const f=fixture();try{workspaceScope.run(f.context,()=>{
   f.db.prepare('UPDATE academic_sections SET grade_code=? WHERE id=?').run(grade,f.section);
   saveSubjectPlan(f.db,f.uid,f.sid,{periodId:f.p.id,rows:['الرياضيات','القرآن الكريم'].map(name=>({name,kinds:gradeCodes.map(()=>1)}))});
   const input={kind:'monthly',gradeFrom:grade,gradeTo:grade,sectionNames:['أ'],month:'1',mode:'class'};
   const preview=()=>certificatePreview(f.db,f.uid,f.sid,input).certificates[0];
   const save=(subjectName,values,revision=0)=>saveMonthlyMarks(f.db,f.uid,f.sid,{month:'1',sectionId:f.section,subjectName,rows:[{enrollmentId:f.eid,revision,values}]});
   const early=grade==='2',threshold=early?[5,5,5,10]:[5,5,0,10],full=early?[10,10,10,20]:[5,10,5,20];
   assert.equal(preview().result,'غير مكتملة');
   save('الرياضيات',threshold);
   assert.equal(preview().result,'غير مكتملة');
   save('القرآن الكريم',full);
   assert.equal(preview().result,'ناجح');
   const below=[...threshold];below[3]-=1;save('الرياضيات',below,1);
   const failed=preview();assert.ok(failed.total>failed.maximum/2);assert.equal(failed.result,'راسب');
   save('الرياضيات',[0,0,0,0],2);assert.equal(preview().result,'راسب');
   save('الرياضيات',[0,0,0,null],3);assert.equal(preview().result,'غير مكتملة');
   save('الرياضيات',threshold,4);
   const before=f.db.prepare('SELECT * FROM monthly_marks ORDER BY subject_name').all();
   assert.equal(certificatePreview(f.db,f.uid,f.sid,{...input,hideRanking:true}).certificates[0].result,'ناجح');
   assert.deepEqual(f.db.prepare('SELECT * FROM monthly_marks ORDER BY subject_name').all(),before);
  });}finally{f.db.close();}
 }
});
test('monthly certificates preserve incomplete and zero marks; only system admin may hide ranking for this print',()=>{
 const f=fixture();try{const input={kind:'monthly',gradeFrom:'2',gradeTo:'2',sectionNames:['أ'],month:'2',mode:'class'};
 workspaceScope.run(f.context,()=>{
  let c=certificatePreview(f.db,f.uid,f.sid,input).certificates[0];assert.equal(c.complete,false);assert.equal(c.total,null);assert.deepEqual(c.rows[0].values,[null,null,null,null]);
  saveMonthlyMarks(f.db,f.uid,f.sid,{month:'2',sectionId:f.section,subjectName:'الرياضيات',rows:[{enrollmentId:f.eid,revision:0,values:[0,0,0,0]}]});
  const saved=f.db.prepare('SELECT * FROM monthly_marks').all();const ranking=monthlyRanking(f.db,f.uid,f.sid,{sectionId:f.section,month:'2'});
  assert.equal(certificatePreview(f.db,f.uid,f.sid,input).certificates[0].ranking,'الأول');
  const hidden=certificatePreview(f.db,f.uid,f.sid,{...input,hideRanking:true});assert.equal(hidden.hideRanking,true);assert.equal(hidden.certificates[0].ranking,null);assert.equal(hidden.certificates[0].total,0);
  assert.equal(certificatePreview(f.db,f.uid,f.sid,input).certificates[0].ranking,'الأول');assert.deepEqual(monthlyRanking(f.db,f.uid,f.sid,{sectionId:f.section,month:'2'}),ranking);assert.deepEqual(f.db.prepare('SELECT * FROM monthly_marks').all(),saved);
  assert.throws(()=>certificatePreview(f.db,f.uid,f.sid,{...input,kind:'final',hideRanking:true}));
 });
 const manager=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'مراجع',role:'branch_manager'});
 workspaceScope.run({...f.context,userId:manager},()=>{assert.throws(()=>certificatePreview(f.db,manager,f.sid,{...input,hideRanking:true}));assert.equal(certificatePreview(f.db,manager,f.sid,input).hideRanking,false);});
 }finally{f.db.close();}
});
