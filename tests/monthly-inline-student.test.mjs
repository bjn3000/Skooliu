import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
function screen(){
 const elements=new Map();
 const current={name:'أحمد',enrollment_id:'one',section_id:'a',file_number:'10',active:1};
 const loads=[];
 const state={
  $(id){
   if(!elements.has(id))elements.set(id,{focus(){},querySelector(){return null;}});
   return elements.get(id);
  },
  academicStudent:current,monthlyStudentMode:true,monthlySubmitting:false,lockStudentSearch(){},monthlyBusy:false,monthlyStudentSwitching:false,
  academicHideSuggestions(){},monthlyMessage(){},academicInactive:s=>s.active===0,
  monthlyClear(){state.monthlyData=null;},
  academicRender(student){state.academicStudent=student;},
  monthlyDiscard:async()=>true,monthlyData:{old:true},loads
 };
 state.$('monthly-month').value='2';
 state.$('monthly-load').onclick=async()=>loads.push([state.academicStudent.enrollment_id,state.$('monthly-month').value]);
 const source=(from,to)=>app.slice(app.indexOf(from),app.indexOf(to,app.indexOf(from)));
 runInNewContext(source('function canEnterMonthly','function setMonthlyLayout')+source('async function academicChoose','function academicPickList'),state);
 return state;
}
const next={name:'عمر',enrollment_id:'two',section_id:'b',file_number:'11',active:1};
test('switching waits for the previous draft and keeps the month when the student changes',async()=>{
 const s=screen();let finish;
 s.monthlyDiscard=()=>new Promise(resolve=>{finish=resolve;});
 const switching=s.academicChoose(next);
 assert.equal(s.academicStudent.enrollment_id,'one');
 assert.equal(s.monthlyData.old,true);assert.equal(s.loads.length,0);
 await s.academicChoose({...next,enrollment_id:'third'});
 finish(true);await switching;
 assert.deepEqual(s.loads,[['two','2']]);assert.equal(s.$('academic-number').value,'11');
 assert.equal(s.$('monthly-form').inert,false);
});
test('cancel keeps the old student and marks, unregistered or inactive students cannot load grades',async()=>{
 const s=screen();s.monthlyDiscard=async()=>false;
 await s.academicChoose(next);
 assert.equal(s.$('academic-search').value,'أحمد');assert.equal(s.monthlyData.old,true);
 s.monthlyDiscard=async()=>true;
 for(const student of [{...next,active:0},{...next,enrollment_id:null},{...next,section_id:null}]){
  await s.academicChoose(student);
  assert.equal(s.monthlyData,null);assert.equal(s.$('monthly-month').disabled,true);
 }
 s.$('monthly-month').value='';await s.academicChoose(next);
 assert.equal(s.loads.length,0);assert.equal(s.$('monthly-month').disabled,false);
});

test('month one never displays a rank and changing months removes any previous label',()=>{
 const summary={textContent:'old'};
 const state={monthlyStudentMode:true,monthlySelection:{month:'2'},monthlyData:{rows:[{}],ranking:{label:'الثالث'}},
  $(id){assert.equal(id,'monthly-summary');return summary;}};
 runInNewContext(app.slice(app.indexOf('function monthlyRankVisible('),app.indexOf('\n}',app.indexOf('function updateMonthlyRanks()'))+2),state);
 for(const month of [2,'3','4','5','6']){
  state.monthlySelection.month=month;state.updateMonthlyRanks();
  assert.equal(summary.textContent,'ترتيب الشهر: الثالث');
 }
 for(const month of ['1',1,'',undefined]){
  state.monthlySelection.month=month;state.updateMonthlyRanks();assert.equal(summary.textContent,'');
 }
});
