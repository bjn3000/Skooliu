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
 vm.runInNewContext(readFileSync(new URL('../public/student-form-print.js',import.meta.url),'utf8'),context);
 return {context,button,set:(id,value,text)=>inputs.set('student-'+id,{value,selectedOptions:[{textContent:text}]}),
  render:()=>context.buildStudentFormDocument(context.studentPrintValues())};
}

test('student registration prints current values, preserves exact numbers and omits placeholders and accounts',()=>{
 const {set,render,context}=loadForm();
 assert.doesNotMatch(render(),/987654|undefined|إنشاء ملف للأب|tracker/);
 set('current-file','0050');set('name','أحمد <script>alert(1)<\/script>');
 set('annual-section','section-id','هـ');set('guardian','__father__');set('father','الاسم المجمع');
 const html=render();
 assert.match(html,/0050/);assert.match(html,/أحمد &lt;script&gt;/);assert.match(html,/هـ/);
 assert.doesNotMatch(html,/<script|__father__|section-id|<اختبار>/);
 assert.equal(html.split('الاسم المجمع').length,3);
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
