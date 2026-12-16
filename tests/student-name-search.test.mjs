import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8');
const search={value:''},ctx={$:id=>{assert.equal(id,'search');return search;}};
runInNewContext(source('class-labels.js'),ctx);
const workbench=source('school-workbench.js');
runInNewContext(workbench.slice(workbench.indexOf('function studentFilter('),workbench.indexOf('function render()')),ctx);

test('mobile and desktop student search use the same Arabic spelling variants without changing names',()=>{
 const rows=['فاطمة أحمد','فاطمه احمد','فَاطِـمَة  أَحْمَد','فاطمة إبراهيم','فاطن محمد'].map((name,i)=>Object.freeze({name,values:{file_number:i===0?'0012':null}}));
 const find=value=>{search.value=value;return rows.filter(ctx.studentFilter());};
 for(const q of ['فاطمة','فاطمه','  فاطِمه  '])assert.deepEqual(find(q),rows.slice(0,4));
 for(const q of ['احمد','أحمد','آحمد','إحمد','فاطمه   احمد','فاطمة أَحمد'])assert.deepEqual(find(q),rows.slice(0,3));
 assert.deepEqual(find('ابراهيم'),[rows[3]]);
 assert.deepEqual(find('محمّد'),[rows[4]]);
 assert.deepEqual(find('فاطمة علي'),[]);
 for(const q of ['0012','٠٠١٢','۰۰۱۲'])assert.deepEqual(find(q),[rows[0]]);
 assert.deepEqual(find('null'),[]);
 assert.deepEqual(find(''),rows);
 assert.equal(rows[2].name,'فَاطِـمَة  أَحْمَد');
});
