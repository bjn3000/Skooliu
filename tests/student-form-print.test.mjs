import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function loadForm(){
 const button={},inputs=new Map();
 const field=id=>inputs.get(id)??{value:'',textContent:'',placeholder:'987654'};
 const context={
  document:{getElementById:()=>button},$:field,accessAllowed:()=>false,
  schools:[{id:'s',name:'مدرسة <اختبار>',logo:'https://example.invalid/tracker'}],actor:{schoolId:'s'},
  studentGuardianPicker:{pending:()=>false},guardianRelationValue:v=>v||'ولي أمر',
  directory:{guardians:[{id:'g',name:'اسم المسؤول',account_code:'hidden-code'}]}
 };
 vm.runInNewContext(readFileSync(new URL('../public/class-labels.js',import.meta.url),'utf8'),context);
 vm.runInNewContext(readFileSync(new URL('../public/student-form-print.js',import.meta.url),'utf8'),context);
 return {context,button,set:(id,value,text)=>inputs.set('student-'+id,{value,selectedOptions:[{textContent:text}]}),
  render:()=>context.buildStudentFormDocument(context.studentPrintValues())};
}

test('student registration prints current values, preserves exact numbers and omits placeholders and accounts',()=>{
 const {set,render,context}=loadForm();
 assert.doesNotMatch(render(),/987654|undefined|إنشاء ملف للأب|tracker/);
 set('contact-external_school_number','0042');set('record-number','0291');set('current-file','0050');set('name','أحمد <script>alert(1)<\/script>');
 set('annual-section','section-id','هـ');set('guardian','__father__');set('father','الاسم المجمع');
 const html=render();
 assert.match(html,/مدرسة<.*0042.*رقم الطالب.*0291.*رقم الملف.*0050.*رقم الاستمارة.*رقم الملف السابق/);
 assert.doesNotMatch(html,/اسم الأب الكامل|الرقم المدرسي الخارجي/);
 assert.match(html,/0050/);assert.match(html,/أحمد &lt;script&gt;/);assert.match(html,/هـ/);
 assert.doesNotMatch(html,/<script|__father__|section-id|<اختبار>/);
 assert.equal(html.split('الاسم المجمع').length,2);
 set('guardian','g');
 assert.match(render(),/اسم المسؤول/);assert.doesNotMatch(render(),/hidden-code/);
 context.studentGuardianPicker={pending:()=>true,input:{value:'اسم مكتوب'}};
 assert.match(render(),/اسم مكتوب/);assert.doesNotMatch(render(),/اسم المسؤول/);
});

test('student print action checks permission before accessing any record',()=>{
 const {button,context}=loadForm();
 context.$=()=>assert.fail('unauthorized read');
 assert.equal(button.onclick(),undefined);
});

test('blank form keeps school identity, omits personal, fee and default values and leaves no dash placeholders',()=>{
 const {context,set}=loadForm();
 set('name','طالب خاص');set('gender','male','ذكر');set('contact-phone','055500055');
 set('guardian','g');set('current-file','00981');set('active','true','نشط');
 const values=context.studentPrintValues();
 values.logo='data:image/png;base64,AAAA';
 const html=context.buildStudentFormDocument(values,{blank:true,fees:{currency:'YER',tuition:234500}});
 assert.match(html,/مدرسة &lt;اختبار&gt;/);assert.match(html,/img src="data:image\/png;base64,AAAA"/);
 assert.match(html,/ولي الأمر المسؤول.*الرسوم/);
 assert.doesNotMatch(html,/طالب خاص|ذكر|055500055|اسم المسؤول|00981|>نشط<|YER|2,345|—/);
 assert.doesNotMatch(html,/<dd><bdi>[^<]+/);
 assert.match(context.buildStudentFormDocument(values),/055500055/);
});

test('registration estimate uses the selected grade and year, subscribed transport and print-only amounts',()=>{
 const {context:c}=loadForm();
 const row={grade_code:'0',period_id:'p',currency:'YER',tuition:10000,registration:1200,books:300,uniform:0,activities:100};
 const schedule={currency:'YER',rows:[{...row,period_id:'previous',tuition:10},row]};
 const bus={period_id:'p',bus_id:'b',bus_fee:505,bus_currency:'YER'};
 const estimate=c.studentFeeEstimate(schedule,'p','0',bus,true);
 assert.equal(estimate.total,12105);
 const summary=c.studentFeeSummary(estimate,'١٠٫٠٥','۵.۱۰');
 assert.equal(summary.net,11595);assert.equal(summary.grand,12600);
 assert.equal(c.studentFeeSummary(estimate,'','0').grand,null);
 assert.equal(c.studentFeeSummary(estimate,'0','0').grand,12105);
 assert.equal(c.studentFeeSummary(estimate,'0','').net,null);
 assert.throws(()=>c.studentFeeSummary(estimate,'','122'));
 assert.throws(()=>c.studentFeeSummary(estimate,'-1','0'));
 assert.equal(c.studentFeeEstimate(schedule,'p','2',bus,true),null);
 assert.equal(c.studentFeeEstimate(schedule,'p','0',bus,false).total,null);
 assert.equal(c.studentFeeEstimate(schedule,'p','0',{...bus,bus_currency:'USD'},true).total,null);
 assert.equal(c.studentFeeEstimate(schedule,'p','0',null,false).total,11600);
 row.books=null;
 assert.equal(c.studentFeeEstimate(schedule,'p','0',bus,true).total,null);
 row.currency='USD';
 assert.equal(c.studentFeeEstimate(schedule,'p','0',bus,true),null);
});

test('fee printing checks finance access, report and print rights separately',()=>{
 const {context:c}=loadForm();
 c.shellFinance=()=>true;c.shellEffective=()=>true;
 for(const except of ['finance.reports','finance.print','']){
  c.accessAllowed=key=>key!==except;
  assert.equal(c.canPrintStudentFees(),!except);
 }
 c.shellEffective=()=>false;
 assert.equal(c.canPrintStudentFees(),false);
});
