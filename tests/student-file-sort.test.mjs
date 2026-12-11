import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
const source=readFileSync(new URL('../public/student-sheet.js',import.meta.url),'utf8').split('const sheetClasses=')[0];
test('file sorting is numeric across grades, normalizes Arabic digits and puts missing files last',()=>{
 const context=vm.createContext({});vm.runInContext(source,context);
 const rows=[{file:'12',gradeCode:'1'},{file:'4',gradeCode:'12'},{file:'١٣',gradeCode:'3'},{file:'۲',gradeCode:'9'},{file:'',gradeCode:'1'},{file:'001',gradeCode:'8'},{file:' 15 ',gradeCode:'4'}].map((r,i)=>({...r,name:'طالب',number:i,section:'أ'}));
 context.rows=rows;vm.runInContext("rows.sort((a,b)=>compareSheetStudents(a,b,'file'))",context);assert.deepEqual(rows.map(r=>r.file),['001','۲','4','12','١٣',' 15 ','']);
 vm.runInContext("rows.sort((a,b)=>compareSheetStudents(a,b,'academic'))",context);assert.deepEqual(rows.map(r=>r.gradeCode),['1','1','3','4','8','9','12']);
});
