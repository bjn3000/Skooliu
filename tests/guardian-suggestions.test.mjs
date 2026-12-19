import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const ctx={};
for(const file of ['class-labels','guardian-suggestions']){
 runInNewContext(readFileSync(new URL('../public/'+file+'.js',import.meta.url),'utf8'),ctx);
}
const guardian=(name,number=1)=>Object.freeze({name,number,id:'g'+number,branch_id:'b',active:1});
const matches=(name,...names)=>Array.from(ctx.guardianSuggestions(name,names.map((n,i)=>guardian(n,i+1)),'b'),g=>g.name);

test('father suggestions use Ahmed variants and keep the original record, number and exact spelling first',()=>{
 const record=guardian('أحمد علي سالم',7);
 const rows=Object.freeze([guardian('احمد علي سالم',1),guardian('احمد سالم',4),record,guardian('أحمد علي سالم',9)]);
 assert.deepEqual(ctx.guardianSuggestions(record.name,rows,'b'),[record,rows[3],rows[0],rows[1]]);
 assert.deepEqual(matches('احمد فاطمه ١٢','أَحْـمَد فاطِمة ۱۲'),['أَحْـمَد فاطِمة ۱۲']);
});

test('father suggestions allow missing names, a different middle name, joined words and a one-letter difference',()=>{
 for(const [name,other] of [
  ['علي محمد','علي محمد باجحنون'],['علي محمد باجحنون','علي عمر علي باجحنون'],
  ['سالم علي العامري','سالم علي أحمد العامري'],['محمد أحمد علي','محمد احمد عي'],
  ['عبد الله سالم حسن','عبدالله سالم حسن'],['خالد علي محمد','خالد علي محمذ'],
  ['علي عمر حسن','علي عمرو حسن'],['احمد علي سعيد','احم علي سعيد']
 ]){
  assert.deepEqual(matches(name,other),[other],name);
  assert.deepEqual(matches(other,name),[name],other);
 }
});

test('a surname alone, different branch, inactive record or empty search cannot suggest a link',()=>{
 const similar=guardian('خالد علي سالم');
 assert.deepEqual(ctx.guardianSuggestions(similar.name,[{...similar,active:0},{...similar,branch_id:'other'}],'b'),[]);
 for(const input of ['','سالم','أحمد علي سالم','خالد','محمد سعيد سالم']){
  assert.deepEqual(matches(input,similar.name),[]);
 }
});
