import test from 'node:test';import assert from 'node:assert/strict';
import {rangeFixture} from './monthly-range.test.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {saveMonthlyMarks} from '../src/modules/monthly-marks.mjs';
import {saveGradeRequest,transitionGradeRequest} from '../src/modules/grade-requests.mjs';
import {previewMonthlyCopy,commitMonthlyCopy} from '../src/modules/monthly-copy.mjs';
import {applicationForRoute} from '../src/modules/applications.mjs';
const selection=f=>({sectionId:f.range[0].id,sectionToId:f.range[1].id,subjectName:'الرياضيات',sourceMonth:'1',targetMonth:'2'});
function put(f,index,month,values,revision=0){return saveMonthlyMarks(f.db,f.uid,f.sid,{sectionId:f.range[index].id,month,subjectName:'الرياضيات',rows:[{enrollmentId:f.range[index].enrollmentId,revision,values}]});}
const values=(f,index,month)=>JSON.parse(f.db.prepare('SELECT values_json FROM monthly_marks WHERE enrollment_id=? AND month=?').get(f.range[index].enrollmentId,month)?.values_json||'[null,null,null,null]');
test('full copy keeps zeros and blanks, clears existing target, preserves source/outside scope and records reversible approval',()=>{const f=rangeFixture();try{workspaceScope.run(f.context,()=>{
 put(f,0,'1',[0,10,null,20]);put(f,0,'2',[5,9,4,19]);put(f,1,'2',[5,10,5,20]);put(f,2,'2',[2,3,4,5]);
 const input=selection(f),before=f.db.prepare('SELECT * FROM monthly_marks ORDER BY enrollment_id,month').all();const plan=previewMonthlyCopy(f.db,f.uid,f.sid,input);
 assert.equal(plan.students,2);assert.equal(plan.changedStudents,2);assert.equal(plan.clearedCells,5);assert.deepEqual(f.db.prepare('SELECT * FROM monthly_marks ORDER BY enrollment_id,month').all(),before);
 const result=commitMonthlyCopy(f.db,f.uid,f.sid,{...input,fingerprint:plan.fingerprint});assert.equal(result.request.status,'posted');assert.deepEqual(values(f,0,'2'),[0,10,null,20]);assert.deepEqual(values(f,1,'2'),[null,null,null,null]);assert.deepEqual(values(f,0,'1'),[0,10,null,20]);assert.deepEqual(values(f,2,'2'),[2,3,4,5]);
 assert.throws(()=>commitMonthlyCopy(f.db,f.uid,f.sid,{...input,fingerprint:plan.fingerprint}),/تغيرت/);const same=previewMonthlyCopy(f.db,f.uid,f.sid,input);assert.equal(commitMonthlyCopy(f.db,f.uid,f.sid,{...input,fingerprint:same.fingerprint}).request,null);assert.equal(f.db.prepare('SELECT COUNT(*) n FROM grade_change_requests').get().n,1);
 const req=f.db.prepare('SELECT * FROM grade_change_requests WHERE id=?').get(result.request.id);assert.match(req.reason,/نسخ كامل/);transitionGradeRequest(f.db,f.uid,f.sid,req.id,'revert',{revision:req.revision,reason:'اختبار الرجوع'});assert.deepEqual(values(f,0,'2'),[5,9,4,19]);assert.deepEqual(values(f,1,'2'),[5,10,5,20]);
 });}finally{f.db.close();}});
test('copy rejects stale source or target atomically',()=>{const f=rangeFixture();try{workspaceScope.run(f.context,()=>{
 const input=selection(f);put(f,0,'1',[1,2,3,4]);let plan=previewMonthlyCopy(f.db,f.uid,f.sid,input);put(f,0,'1',[2,2,3,4],1);assert.throws(()=>commitMonthlyCopy(f.db,f.uid,f.sid,{...input,fingerprint:plan.fingerprint}),/تغيرت/);assert.deepEqual(values(f,0,'2'),[null,null,null,null]);
 plan=previewMonthlyCopy(f.db,f.uid,f.sid,input);put(f,1,'2',[1,1,1,1]);assert.throws(()=>commitMonthlyCopy(f.db,f.uid,f.sid,{...input,fingerprint:plan.fingerprint}),/تغيرت/);assert.deepEqual(values(f,0,'2'),[null,null,null,null]);assert.equal(f.db.prepare('SELECT COUNT(*) n FROM grade_change_requests').get().n,0);
 });}finally{f.db.close();}});
test('copy blocks overlapping source/target drafts and validates months, subject and workspace',()=>{const f=rangeFixture();try{workspaceScope.run(f.context,()=>{
 const input=selection(f);for(const sourceMonth of ['2','0','7'])assert.throws(()=>previewMonthlyCopy(f.db,f.uid,f.sid,{...input,sourceMonth}));assert.throws(()=>previewMonthlyCopy(f.db,f.uid,f.sid,{...input,subjectName:'مادة أخرى'}));assert.throws(()=>previewMonthlyCopy(f.db,f.uid,f.sid,{...input,sectionId:'foreign'}));
 for(const month of ['1','2']){const draft=saveGradeRequest(f.db,f.uid,f.sid,{kind:'monthly',month,reason:'مسودة تجريبية',rows:[{enrollmentId:f.range[0].enrollmentId,subjectName:'الرياضيات',revision:0,values:[1,2,3,4]}]});assert.throws(()=>previewMonthlyCopy(f.db,f.uid,f.sid,input),/مسودة غير معتمدة/);transitionGradeRequest(f.db,f.uid,f.sid,draft.id,'cancel',{revision:draft.revision});}
 assert.equal(previewMonthlyCopy(f.db,f.uid,f.sid,input).changedStudents,0);
 });for(const scope of [{...f.context,branchId:'wrong'},{...f.context,periodId:'wrong'}])workspaceScope.run(scope,()=>assert.throws(()=>previewMonthlyCopy(f.db,f.uid,f.sid,selection(f))));}finally{f.db.close();}});
test('only system administrator may preview or commit and route belongs to academics',()=>{const f=rangeFixture();try{assert.equal(applicationForRoute('monthly-copy/preview'),'academics');for(const role of ['branch_manager','student_affairs','teacher','general_accountant']){f.db.prepare('UPDATE users SET role=?,branch_id=? WHERE id=?').run(role,role==='general_accountant'?null:f.bid,f.uid);workspaceScope.run(f.context,()=>{assert.throws(()=>previewMonthlyCopy(f.db,f.uid,f.sid,selection(f)));assert.throws(()=>commitMonthlyCopy(f.db,f.uid,f.sid,{...selection(f),fingerprint:'anything'}));});}assert.equal(f.db.prepare('SELECT COUNT(*) n FROM monthly_marks').get().n,0);}finally{f.db.close();}});
