import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {fixture} from './monthly-marks.test.mjs';
import {initializeChart} from '../src/modules/accounts.mjs';
import {studentDirectory,saveStudent} from '../src/modules/students.mjs';
import {saveStudentGuardian} from '../src/modules/student-guardian.mjs';
import {workspaceScope} from '../src/core/workspace-scope.mjs';

const read=file=>readFileSync(new URL('../public/'+file,import.meta.url),'utf8');
const source=read('student-sheet.js'),ctx={};
runInNewContext(read('class-labels.js'),ctx);
runInNewContext(source.slice(source.indexOf('function proposedFatherName('),source.indexOf('function reviewGuardianDraft(')),ctx);
const student={name:'مريم',active:1,branch_id:'b',enrollment:{},file:'۰۱۴',form:'۰۰۹۱',grade:'2',section:'ه'};
const guardian={branch_id:'b',active:1,id:'g',name:'أحمد سالم علي حسن',account_id:'a',account_code:'1121001',account_usable:1};

test('guardian review keeps persistent controls outside the regenerated status filters',()=>{
 const start=source.indexOf('function renderGuardianReview()');
 const panel=source.slice(start,source.indexOf('root.append(panel)',start));
 const [query,toolbar]=panel.split('class="review-toolbar"');
 assert.match(query,/review-query[\s\S]*type="search"[\s\S]*<select>/);
 assert.doesNotMatch(query,/review-by-file|review-columns|review-refresh/);
 assert.match(toolbar,/class="review-filters"[^>]*><\/div>\s*<div class="ahmed-tools review-actions">/);
 for(const control of ['review-by-file','review-columns','review-refresh'])assert.ok(toolbar.includes(control));
});

test('father draft preserves stored name components and never creates links on read',()=>{
 const s=Object.freeze({...student,name_parts:JSON.stringify(['مريم','أحمد','سالم','علي','حسن'])});
 const [r]=ctx.guardianReviewRows([s],[guardian],'b');
 assert.equal(r.proposal,guardian.name);
 assert.equal(r.issue,'missing');
 assert.equal(r.guardian,undefined);
 assert.equal(ctx.proposedFatherName({...student,name:'عبد الله سالم علي'}),'');
 assert.equal(ctx.proposedFatherName({...student,name_parts:'?',father_name:'عبد الله سالم'}),'عبد الله سالم');
 for(const q of ['احـمَد','٠١٤','014','مريم','0091','٠٠٩١'])assert.equal(ctx.guardianReviewFilter([r],'current',q).length,1);
 assert.equal(ctx.guardianReviewFilter([r],'current','سعيد').length,0);
 assert.equal(ctx.guardianReviewRows([s],[],'other').length,0);
});
test('draft options flag existing records including inactive names and require exact branch',()=>{
 const g={...guardian,name:'فاطمة أحمد علي',active:0};
 const options=ctx.guardianDraftOptions('فاطمه احمد علي','b',[g,{...g,branch_id:'c'}],[g,{...g,branch_id:null}]);
 assert.equal(options.exact.length,1);
 assert.equal(options.exact[0],g);
 assert.equal(options.options.length,1);
 assert.equal(ctx.guardianDraftOptions('','b',[g],[g]).related.length,0);
});
test('review separates missing accounts, inactive links and possible siblings without merging records',()=>{
 const students=['g','h','i','j','k'].map((id,i)=>({...student,guardian_id:id,father_name:i===0?'أحمد سالم علي حسن':i===1?'احمد سالم علي حسن':'علي عمر'}));
 const rows=ctx.guardianReviewRows(students,[guardian,{...guardian,id:'h',account_id:'a2'},{...guardian,id:'i',account_id:null},{...guardian,id:'j',account_usable:0},{...guardian,id:'k',active:0}],'b');
 assert.equal(rows[0].peers.length,2);
 assert.equal(rows[1].guardian.account_id,'a2');
 assert.equal(rows[2].peers,null);
 assert.equal(rows[2].issue,'account');
 assert.equal(rows[3].issue,'blocked');
 assert.equal(rows[4].issue,'guardian');
 const family=ctx.guardianReviewRows([students[0],{...students[1],guardian_id:'g'}],[guardian],'b');
 assert.equal(family[0].peers,null);
 assert.equal(family[0].issue,'');
 assert.equal(ctx.guardianReviewFilter(family,'inactive','').length,0);
 assert.equal(ctx.guardianReviewFilter(family,'unregistered','').length,0);
});
test('explicit save creates one linked account, repeated stale save fails and disabled account is not marked ready',t=>{
 const f=fixture();t.after(()=>f.db.close());
 initializeChart(f.db,f.owner,f.sid);
 saveStudent(f.db,f.owner,f.sid,{id:f.student,nameParts:['محمد','أحمد','سالم','علي','حسن'],active:true});
 workspaceScope.run(f.context,()=>{
  const directory=()=>studentDirectory(f.db,f.uid,f.sid);
  const original=directory(),s=original.students.find(x=>x.id===f.student);
  const name=ctx.proposedFatherName(s);
  const request={studentId:s.id,token:s.edit_token,relationship:'الأب',name,createAccount:true};
  const save=()=>saveStudentGuardian(f.db,f.uid,f.sid,request);
  assert.equal(original.guardians.length,0);
  assert.equal(original.guardianCodePreview,'112101');
  assert.equal(directory().guardianCodePreview,original.guardianCodePreview);
  const result=save();
  assert.equal(result.guardian.account_code,original.guardianCodePreview);
  assert.equal(directory().guardianCodePreview,'112102');
  assert.equal(result.guardian.name,'أحمد سالم علي حسن');
  assert.throws(save);
  const after=directory();
  assert.equal(after.guardians.length,1);
  assert.equal(after.guardians[0].account_usable,1);
  assert.equal(after.students.find(x=>x.id===s.id).guardian_id,result.guardian.id);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM opening_lines').get().n,0);
  f.db.prepare('UPDATE accounts SET active=0 WHERE id=?').run(result.guardian.account_id);
  assert.equal(directory().guardians[0].account_usable,0);
 });
});

test('guardian forms default to father on a new link, preserve existing relationships and interpret explicit clearing',()=>{
 const app=read('app.js'),helpers={};
 runInNewContext(app.slice(app.indexOf('function guardianRelationDefault('),app.indexOf('function makeGuardianPicker(')),helpers);
 assert.equal(helpers.guardianRelationDefault({guardian_id:null,relationship:''}),'الأب');
 assert.equal(helpers.guardianRelationDefault({guardian_id:'g',relationship:'الأم'}),'الأم');
 assert.equal(helpers.guardianRelationValue('  '),'ولي أمر');
 assert.equal(helpers.guardianRelationValue('  العم '),'العم');
});
test('student and review editors share editable kinship options with Ahmed matching',()=>{
 const list=read('index.html').match(/<datalist id="guardian-relations">([\s\S]*?)<\/datalist>/)[1];
 const values=Array.from(list.matchAll(/<option value="([^"]+)"/g),m=>m[1]);
 assert.equal(new Set(values).size,values.length);
 for(const name of ['الأب','الأم','الجد','العم','الخال','ولي أمر'])assert.ok(values.includes(name));
 for(const [query,expected] of [['الام','الأم'],['خاله','الخالة']]){
  const match=ctx.ahmedMatcher(query);
  assert.deepEqual(values.filter(value=>match(value)),[expected]);
 }
 assert.match(read('student-sheet.js'),/attachGuardianRelation\(relationship\)/);
 const cell=read('student-cell.js');
 assert.match(cell,/attachGuardianRelation\(relationship\)/);
 assert.match(cell,/attachGuardianRelation\(relation\)/);
 assert.match(read('app.js'),/attachGuardianRelation\(\$\('student-relationship'\)\)/);
});
test('shared column preferences keep the review layout independent and preserve leading zeroes',()=>{
 const cell=read('student-cell.js');
 const view={localStorage:{getItem:key=>key==='review'?JSON.stringify({hidden:['code'],order:['form','file'],widths:{form:105}}):null}};
 runInNewContext(cell.slice(cell.indexOf('const columnScope='),cell.indexOf('function closeStudentColumns(')),view);
 const catalog=[['file','رقم الملف',73],['form','رقم الاستمارة',93],['code','رقم الحساب',90]];
 const cols=view.visibleStudentColumns(catalog,{key:()=>'review',catalog});
 assert.deepEqual(Array.from(cols,c=>c[0]),['form','file']);
 assert.equal(cols[0][2],105);
 assert.equal(view.visibleStudentColumns(catalog,{key:()=>'other',catalog}).length,3);
 assert.equal(student.form,'۰۰۹۱');
});

test('file ordering overrides review priority across all rows and restores it when cleared',()=>{
 const code=source.split('const sheetClasses=')[0];
 runInNewContext(code,ctx);
 const rows=[['۱۲','missing'],['',null],['٤','account'],['2',null],['001',null]].map(([file,issue],i)=>({student:{file,name:String(i)},issue}));
 const files=byFile=>ctx.orderGuardianReview(rows,byFile).map(row=>row.student.file);
 assert.deepEqual(files(true),['001','2','٤','۱۲','']);
 assert.deepEqual(files(false),['٤','۱۲','001','2','']);
 assert.deepEqual(files(true),['001','2','٤','۱۲','']);
});
