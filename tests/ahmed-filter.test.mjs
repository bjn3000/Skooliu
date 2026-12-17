import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {ahmedFilter} from '../src/core/ahmed-filter.mjs';
import {fixture} from './monthly-marks.test.mjs';
import {studentRecords} from '../src/modules/student-records.mjs';
import {saveStudent} from '../src/modules/students.mjs';

const ctx={};
runInNewContext(readFileSync(new URL('../public/class-labels.js',import.meta.url),'utf8'),ctx);
test('Ahmed filter gives the same search keys online, offline and on the server',()=>{
 for (const [query,expected] of [
  ['  أَحْـمَد   فاطمة ','احمد فاطمه'],['فاطمه','فاطمه'],['ٱلرَّحْمَٰن','الرحمن'],
  ['إبراهيم آمال مصطفى','ابراهيم امال مصطفي'],['۰۱٢٣ AbC','0123 abc'],[null,''],['محمد','محمد']
 ]){
  for(const filter of [ahmedFilter,ctx.ahmedFilter,ctx.normalizeStudentName])assert.equal(filter(query),expected);
 }
 assert.ok(ctx.classLabels.matches('رابعه ا','رابعة — أ'));
 assert.ok(!ctx.classLabels.matches('الخامس','الرابع'));
});
test('student document search preserves matching records with different spellings',()=>{
 const f=fixture();
 try{
  for(const name of ['فاطمة أحمد','فاطمه احمد'])saveStudent(f.db,f.owner,f.sid,{branchId:f.bid,name});
  const rows=studentRecords(f.db,f.uid,f.sid,{q:'فاطمه  أحمَد'}).rows;
  assert.deepEqual(rows.map(r=>r.name),['فاطمة أحمد','فاطمه احمد']);
  assert.notEqual(rows[0].id,rows[1].id);
 }finally{f.db.close();}
});
test('document lookup matches the enrolled file number in each digit set without changing it',()=>{
 const f=fixture();
 try{
  f.db.prepare('UPDATE student_enrollments SET file_number=? WHERE student_id=?').run('005813',f.student);
  for(const q of ['٠٠٥٨١٣','۵۸۱۳','  5813  ']){
   const rows=studentRecords(f.db,f.uid,f.sid,{periodId:f.p.id,q}).rows;
   assert.deepEqual(rows.map(s=>[s.id,s.enrollment.file_number]),[[f.student,'005813']]);
  }
 }finally{f.db.close();}
});
