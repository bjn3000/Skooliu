import test from 'node:test';import assert from 'node:assert/strict';
import {rangeFixture} from './monthly-range.test.mjs';import {workspaceScope} from '../src/core/workspace-scope.mjs';
import {monthlyRangeRoster,monthlyMissingReport} from '../src/modules/monthly-marks.mjs';import {previewMonthlyCopy,commitMonthlyCopy} from '../src/modules/monthly-copy.mjs';import {saveGradeRequest} from '../src/modules/grade-requests.mjs';
test('explicit sections exclude intervening groups from entry, missing report and copy',()=>{const f=rangeFixture();try{workspaceScope.run(f.context,()=>{
 const ids=[f.range[3].id,f.range[0].id],input={month:'1',sectionIds:ids,subjectName:'الرياضيات'};let data=monthlyRangeRoster(f.db,f.uid,f.sid,input);assert.deepEqual(data.rows.map(r=>r.enrollmentId),[f.range[0].enrollmentId,f.range[3].enrollmentId]);assert.equal(data.sectionCount,2);
 assert.deepEqual(monthlyRangeRoster(f.db,f.uid,f.sid,{...input,sectionIds:JSON.stringify(ids)}).rows,data.rows);
 for(const invalid of [[],[ids[0],ids[0]],['outside'],[null],{},'not json',Array(101).fill(ids[0])])assert.throws(()=>monthlyRangeRoster(f.db,f.uid,f.sid,{...input,sectionIds:invalid}));
 const mixed=monthlyRangeRoster(f.db,f.uid,f.sid,{...input,sectionIds:[f.section,ids[0]]});assert.deepEqual(mixed.groups.map(g=>g.scheme.maximum),[50,40]);
 const report=monthlyMissingReport(f.db,f.uid,f.sid,{...input,scope:'selected'});assert.equal(report.sectionCount,2);assert.deepEqual([...new Set(report.rows.map(r=>r.sectionId))],ids.toReversed());
 saveGradeRequest(f.db,f.uid,f.sid,{kind:'monthly',month:'1',approveImmediately:true,reason:'اختبار اختيار شعب متفرقة',rows:data.rows.map(r=>({enrollmentId:r.enrollmentId,subjectName:r.subjectName,revision:r.revision,values:[0,10,null,20]}))});
 const copy={sectionIds:JSON.stringify(ids),subjectName:'الرياضيات',sourceMonth:'1',targetMonth:'2'},plan=previewMonthlyCopy(f.db,f.uid,f.sid,copy);assert.equal(plan.students,2);commitMonthlyCopy(f.db,f.uid,f.sid,{...copy,fingerprint:plan.fingerprint});
 const after=monthlyRangeRoster(f.db,f.uid,f.sid,{...input,month:'2'});assert.ok(after.rows.every(r=>JSON.stringify(r.values)==='[0,10,null,20]'));
 for(const section of [f.range[1],f.range[2]])assert.equal(f.db.prepare('SELECT count(*) n FROM monthly_marks WHERE enrollment_id=?').get(section.enrollmentId).n,0);
 });workspaceScope.run({...f.context,branchId:'wrong'},()=>assert.throws(()=>monthlyRangeRoster(f.db,f.uid,f.sid,{month:'1',sectionIds:[f.range[0].id]})));}finally{f.db.close();}});
