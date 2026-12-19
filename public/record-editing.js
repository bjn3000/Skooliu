'use strict';
// Keep permanent student identity and the annual enrollment as separate edits.
const originalOpenStudentForCorrection=openStudent;
openStudent=function(row=null){
 originalOpenStudentForCorrection(row);
 let label=$('student-correction-reason-label');if(!label){label=document.createElement('label');label.id='student-correction-reason-label';label.textContent='سبب تعديل بيانات الطالب';const input=document.createElement('textarea');input.id='student-correction-reason';input.minLength=5;input.maxLength=1000;label.append(input);$('student-save').closest('.student-form-actions').before(label);}
 label.hidden=!row;$('student-correction-reason').required=!!row;$('student-correction-reason').value='';
};
const originalOpenEnrollmentForCorrection=openEnrollment,originalEnrollmentSubmit=$('enrollment-form').onsubmit;
let currentEnrollmentCorrection=null;
openEnrollment=function(student){
 originalOpenEnrollmentForCorrection(student);
 currentEnrollmentCorrection=directory.enrollments.find(e=>e.student_id===student.id&&e.period_id===enrollmentPeriod?.id)||null;
 let label=$('enrollment-correction-reason-label');if(!label){label=document.createElement('label');label.id='enrollment-correction-reason-label';label.textContent='سبب تعديل الصف أو الشعبة أو القيد';const input=document.createElement('textarea');input.id='enrollment-correction-reason';input.minLength=5;input.maxLength=1000;label.append(input);$('enrollment-save').before(label);}
 label.hidden=!currentEnrollmentCorrection;$('enrollment-correction-reason').required=!!currentEnrollmentCorrection;$('enrollment-correction-reason').value='';
 $('enrollment-save').textContent=currentEnrollmentCorrection?'حفظ تصحيح القيد':'حفظ التسجيل السنوي';
 if(currentEnrollmentCorrection){for(const id of ['enrollment-grade','enrollment-section','enrollment-classification','enrollment-file','enrollment-number','enrollment-save'])$(id).disabled=false;$('enrollment-error').textContent='يمكن تعديل الصف والشعبة وأرقام القيد. تغيير الصف مع وجود درجات يحتاج مراجعة مطابقة المواد؛ الرسوم والباص لا يتغيران هنا.';}
};
$('enrollment-form').onsubmit=async e=>{
 if(!currentEnrollmentCorrection)return originalEnrollmentSubmit(e);
 e.preventDefault();const current=currentEnrollmentCorrection;$('enrollment-save').disabled=true;
 try{await api(directoryPath('enrollment-corrections'),{method:'POST',body:{id:current.id,token:current.correction_token,reason:$('enrollment-correction-reason').value,sectionId:$('enrollment-section').value,classification:$('enrollment-classification').value,fileNumber:$('enrollment-file').value,formNumber:$('enrollment-number').value}});await loadDirectory();$('enrollment-dialog').close();message('تم تصحيح القيد وتسجيل السبب والقيم السابقة والجديدة');}catch(error){$('enrollment-error').textContent=error.message;}finally{$('enrollment-save').disabled=false;}
};

globalThis.mountArchiveAssessment=function(form,detail){
 const c=detail.snapshot.certificates[0],panel=document.createElement('fieldset');panel.className='archive-assessment';const legend=document.createElement('legend');legend.textContent='تصحيح المواد والمحصلة من الوثيقة الأصلية';panel.append(legend);
 if(!c.rows?.length){const note=document.createElement('p');note.textContent='لا توجد مواد مطابقة لقالب معتمد في هذا السجل. يمكن تصحيح بيانات الطالب، وتحتاج المواد وقالب الصف إلى المطابقة أولًا.';panel.append(note);form.querySelector('button[type="submit"]').before(panel);return;}
 const note=document.createElement('p');note.textContent='تظل المواد في خانات القالب المعتمد. أدخل الدرجات والمجموع والنسبة والنتيجة كما في الوثيقة؛ الأرشيف لا يعيد حسابها تلقائيًا. راجعها كلها قبل الاعتماد.';panel.append(note);
 const wrap=document.createElement('div');wrap.className='archive-grid-wrap';const table=document.createElement('table');table.className='archive-table';const head=table.createTHead().insertRow();for(const label of ['المادة','محتسبة','الأول / 50','الثاني / 50','المحصلة / 100','من 20']){const th=document.createElement('th');th.textContent=label;head.append(th);}
 const controls=[];for(const row of c.rows){const tr=table.createTBody().insertRow();tr.insertCell().textContent=row.name;const active=document.createElement('input');active.type='checkbox';active.checked=!!row.active;active.setAttribute('aria-label','احتساب '+row.name);tr.insertCell().append(active);const inputs={};for(const key of ['first','second','total','twenty']){const input=document.createElement('input');input.type='number';input.min=0;input.max=key==='total'?100:key==='twenty'?20:50;input.step='any';input.value=row[key]??'';input.setAttribute('aria-label',row.name+' — '+key);tr.insertCell().append(input);inputs[key]=input;}controls.push({name:row.name,active,inputs});}
 wrap.append(table);panel.append(wrap);const summary={};for(const [key,label] of Object.entries({total:'المجموع العام',percentage:'النسبة',result:'النتيجة',ranking:'الترتيب'})){const wrapper=document.createElement('label');wrapper.textContent=label;const input=document.createElement('input');input.type=['total','percentage'].includes(key)?'number':'text';input.value=c[key]??'';input.maxLength=80;if(input.type==='number'){input.min=0;input.max=key==='percentage'?100:c.rows.length*100;input.step='any';}wrapper.append(input);panel.append(wrapper);summary[key]=input;}
 const approval=document.createElement('label'),check=document.createElement('input');check.type='checkbox';approval.append(check,document.createTextNode('راجعت المواد والمجموع والنسبة والنتيجة وهي مطابقة للوثيقة'));panel.append(approval);
 const read=()=>({rows:controls.map(r=>({name:r.name,active:r.active.checked,...Object.fromEntries(Object.entries(r.inputs).map(([k,i])=>[k,i.value===''?null:Number(i.value)]))})),summary:Object.fromEntries(Object.entries(summary).map(([k,i])=>[k,['total','percentage'].includes(k)?i.value===''?null:Number(i.value):i.value]))});
 form._assessment={read,initial:JSON.stringify(read()),check};panel.addEventListener('input',()=>{check.required=JSON.stringify(read())!==form._assessment.initial;});form.querySelector('button[type="submit"]').before(panel);
};
globalThis.readArchiveAssessment=function(form){const state=form._assessment;if(!state)return;const value=state.read();if(JSON.stringify(value)===state.initial)return;return {...value,confirmReviewed:state.check.checked};};
