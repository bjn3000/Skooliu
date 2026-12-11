import test from 'node:test';
import assert from 'node:assert/strict';
import {buildYearEndCertificates,templateForGrade,yearEndTemplates} from '../src/modules/year-end-certificates.mjs';
import {fixture} from './monthly-marks.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {certificatePreview,saveMonthlyMarks} from '../src/modules/monthly-marks.mjs';

function sample(code='11S',extra={}){
  const report={school:{name:'مدرسة تجريبية',profile:{}},year:'2026 / 2027',kind:'final',groups:[{gradeKey:code,grade:'الثاني الثانوي علمي',section:'أ',students:[{name:'طالب تجريبي',enrollmentId:'one'},{name:'طالب آخر',enrollmentId:'two'}]}]};
  const row={name:'الرياضيات',kind:1,first:{provisional:false,over:false},second:{provisional:false,over:false},term1:50,term2:40,...extra};
  return {report,input:{mode:'students',enrollmentIds:['one']},summaryFor:()=>({rows:[row]}),studentDetails:()=>({})};
}
test('reference title maps scientific second secondary, not misleading filename',()=>{
  for(const code of ['1','2','3','4','5','6'])assert.equal(templateForGrade(code),'1-6');
  for(const code of ['7','8'])assert.equal(templateForGrade(code),'7-8');
  assert.equal(templateForGrade('0'),'preparatory');assert.equal(templateForGrade('10'),'10');assert.equal(templateForGrade('11S'),'12S');
  for(const code of ['9','11L','12S','12L'])assert.equal(templateForGrade(code),null);
  assert.throws(()=>buildYearEndCertificates(sample('12S')),/لا يوجد قالب/);
});
test('saved values, zero and missing marks remain distinct and do not certify provisional marks',()=>{
  let c=buildYearEndCertificates(sample()).certificates[0];assert.equal(c.total,90);assert.equal(c.percentage,90);assert.equal(c.rows[4].twenty,18);assert.equal(c.result,'ناجح');
  c=buildYearEndCertificates(sample('11S',{term1:0,term2:0})).certificates[0];assert.equal(c.total,0);assert.equal(c.complete,true);assert.equal(c.result,'غير ناجح');
  for(const extra of [{term2:null},{first:{provisional:true}},{second:{over:true}},{term1:51}]){
    c=buildYearEndCertificates(sample('11S',extra)).certificates[0];assert.equal(c.total,null);assert.equal(c.complete,false);assert.equal(c.result,'غير مكتملة');
  }
});
test('subject matching is explicit, preserves printed order, rejects omitted and duplicate graded subjects',()=>{
  const s=sample('7',{name:'الكمبيوتر'});let c=buildYearEndCertificates(s).certificates[0];assert.equal(c.rows[7].total,90);assert.equal(c.rows[4].active,false);
  assert.throws(()=>buildYearEndCertificates(sample('7',{name:'مادة جديدة'})),/غير موجودة/);
  s.summaryFor=()=>({rows:[{name:'الكمبيوتر',kind:1},{name:'الحاسوب',kind:1}]});assert.throws(()=>buildYearEndCertificates(s),/مادتان/);
});
test('selection never allows another enrollment and reports two-sided templates',()=>{
  const s=sample();s.input.enrollmentIds=['outside'];assert.throws(()=>buildYearEndCertificates(s),/خارج/);
  s.input.enrollmentIds=[];assert.throws(()=>buildYearEndCertificates(s),/حدد/);
  s.input={mode:'class'};assert.equal(buildYearEndCertificates(s).certificates.length,2);
  assert.equal(yearEndTemplates['10'].length,14);assert.equal(yearEndTemplates['12S'].length,11);
});
test('final certificates use official scoped coursework and do not write marks',()=>{
  const f=fixture();try{
    const input={kind:'final',gradeFrom:'2',gradeTo:'2',sectionNames:['أ'],mode:'class'};
    assert.throws(()=>certificatePreview(f.db,f.uid,f.sid,input));
    workspaceScope.run(f.context,()=>{
      assert.equal(certificatePreview(f.db,f.uid,f.sid,input).certificates[0].total,null);
      for(const month of ['1','2','3','4','5','6'])saveMonthlyMarks(f.db,f.uid,f.sid,{month,sectionId:f.section,subjectName:'الرياضيات',rows:[{enrollmentId:f.eid,revision:0,values:[10,10,10,20]}]});
      const before=f.db.prepare('SELECT * FROM monthly_marks ORDER BY month').all();
      const c=certificatePreview(f.db,f.uid,f.sid,input).certificates[0];assert.equal(c.total,100);assert.equal(c.template,'1-6');assert.equal(c.student.fileNumber,'1');assert.equal(c.rows[4].first,50);
      assert.deepEqual(f.db.prepare('SELECT * FROM monthly_marks ORDER BY month').all(),before);
    });
    workspaceScope.run({...f.context,branchId:'other'},()=>assert.throws(()=>certificatePreview(f.db,f.uid,f.sid,input)));
  }finally{f.db.close();}
});
