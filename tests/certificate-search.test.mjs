import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const ctx={};
runInNewContext(readFileSync(new URL('../public/class-labels.js',import.meta.url),'utf8'),ctx);
for(const name of ['normalizeAccountSearch','academicFileKey']){
 const line=app.split('\n').find(s=>s.startsWith('function '+name+'('));
 runInNewContext(line,ctx);
}
runInNewContext(app.slice(app.indexOf('function certificateSearchEntry('),app.indexOf('let certificateEntries=')),ctx);

test('certificate lookup accepts exact student and file numbers and keeps ambiguous matches distinct',()=>{
 const rows=[{number:11,fileNumber:'023',name:'أحمد علي'},{number:23,fileNumber:110,name:'أحمد علي'},{number:110,fileNumber:null,name:'عمر'}];
 const entries=rows.map((row,i)=>ctx.certificateSearchEntry(row,i));
 const find=(q,numeric=true)=>Array.from(ctx.certificateSearch(entries,q,numeric),e=>e.box);
 assert.deepEqual(find('٠١١'),[0]);
 assert.deepEqual(find('۲۳'),[0,1]);
 assert.deepEqual(find('١'),[]);
 assert.deepEqual(find('أَحْمَد علي',false),[0,1]);
 assert.deepEqual(find('عمر',false),[2]);
 assert.deepEqual(find('   ',false),[]);
 assert.deepEqual(find('999'),[]);
});

test('adding to the print selection checks only the chosen row and keeps existing choices',()=>{
 const rows=[true,false,false].map(checked=>({checked,closest:()=>row}));
 const row={classList:{add(){}},closest:()=>({tHead:{offsetHeight:40}}),offsetHeight:30,getBoundingClientRect:()=>({top:200})};
 const container={querySelector:()=>null,scrollTop:0,clientHeight:180,getBoundingClientRect:()=>({top:0})};
 const input={value:'علي',focus(){}};
 let invalidations=0,updates=0;
 const state={rosterBusy:false,certificateMatches:rows.map(box=>({student:{name:'علي'},box})),
  $:id=>id==='certificate-students'?container:{},closeCertificateResults(){},
  syncCertificateSelection(){updates++;},invalidateCertificatePreview(){invalidations++;}};
 runInNewContext(app.slice(app.indexOf('function pickCertificateStudent('),app.indexOf('\n}',app.indexOf('function pickCertificateStudent('))+2),state);
 state.pickCertificateStudent(input,-1);
 assert.deepEqual(rows.map(b=>b.checked),[true,false,false]);
 state.pickCertificateStudent(input,2);
 assert.equal(input.value,'');
 state.pickCertificateStudent(input,2);
 assert.deepEqual(rows.map(b=>b.checked),[true,false,true]);
 assert.equal(invalidations,1);assert.equal(updates,1);
});
