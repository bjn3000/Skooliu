'use strict';

// Read only values from the current form. Suggested numbers are placeholders until saved.
function studentPrintValues(){
 const field=id=>$('student-'+id);
 const value=id=>field(id).value.trim();
 const option=id=>value(id)?field(id).selectedOptions[0]?.textContent.trim():'';
 const school=schools.find(s=>s.id===actor.schoolId);
 const guardian=studentGuardianPicker.pending()?studentGuardianPicker.input.value.trim()
  :value('guardian')==='__father__'?value('father')
  :directory.guardians.find(g=>g.id===value('guardian'))?.name;
 return {
  school:school?.name,english:school?.nameEn,logo:school?.logo,
  branch:field('branch-context').textContent,year:field('year-context').textContent,
  name:value('name'),parts:Array.from({length:5},(_,i)=>value('part-'+i)),
  file:value('current-file'),previous:value('previous-file'),form:value('current-form'),number:value('record-number'),
  gender:option('gender'),birth:value('birth'),place:value('contact-birth_place'),
  nationality:value('contact-nationality'),religion:value('contact-religion'),external:value('contact-external_school_number'),
  state:option('active'),grade:option('annual-grade'),section:option('annual-section'),registration:option('annual-classification'),
  guardian,relation:guardian?guardianRelationValue(value('relationship')):'',
  phone:value('contact-phone'),phone2:value('contact-phone2'),address:value('contact-address')
 };
}

const studentFeeFields=[
 ['tuition','الدراسة'],['registration','التسجيل'],['books','الكتب'],
 ['uniform','الزي'],['activities','الأنشطة'],['transport','النقل']
];

function canPrintStudentFees(){
 return shellFinance()&&shellEffective('finance')&&accessAllowed('finance.reports')&&accessAllowed('finance.print');
}

// Monetary values stay in minor units. A family opening balance is never a student's fee.
function studentFeeEstimate(schedule,period,grade,enrollment,transportAllowed){
 const row=schedule?.rows?.find(r=>r.period_id===period&&r.grade_code===grade);
 const currency=schedule?.currency;
 if(!row||!currency||row.currency!==currency)return null;
 const fees={currency};
 let total=0;
 for(const [key] of studentFeeFields){
  let amount=row[key];
  if(key==='transport'){
   if(!enrollment?.bus_id)amount=0;
   else if(enrollment.period_id===period&&transportAllowed&&enrollment.bus_currency===currency)amount=enrollment.bus_fee;
   else amount=null;
  }
  fees[key]=Number.isSafeInteger(amount)&&amount>=0?amount:null;
  total=total===null||fees[key]===null?null:total+amount;
 }
 fees.total=Number.isSafeInteger(total)?total:null;
 return fees;
}

function studentPrintAmount(raw){
 const value=ahmedFilter(raw).replace('٫','.');
 if(!value)return null;
 if(!/^\d{1,10}(\.\d{1,2})?$/.test(value))throw new Error('أدخل مبلغًا موجبًا أو صفرًا، بمنزلتين عشريتين كحد أقصى.');
 const [whole,fraction='']=value.split('.');
 return Number(whole)*100+Number(fraction.padEnd(2,'0'));
}

function studentFeeSummary(fees,previous,discount){
 if(!fees)return {};
 const prior=studentPrintAmount(previous),reduction=studentPrintAmount(discount);
 if(fees.total!=null&&reduction>fees.total)throw new Error('الخصم أكبر من إجمالي رسوم العام.');
 const net=fees.total!=null&&reduction!=null?fees.total-reduction:null;
 return {...fees,prior,discount:reduction,net,grand:net!=null&&prior!=null?net+prior:null};
}

function buildStudentFormDocument(values,{blank=false,fees={}}={}){
 const {school,english,logo:schoolLogo,branch,year}=values;
 const data=blank?{school,english,logo:schoolLogo,branch,year,parts:[]}:values;
 if(blank)fees={};
 const money=n=>Number.isSafeInteger(n)?(n/100).toLocaleString('en-US',{maximumFractionDigits:2}):'';
 const escape=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const logo=/^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(data.logo)
  ?'<img src="'+data.logo+'" alt="">':'';
 const fields=(items)=>items.map(([label,value,span=1])=>
  '<div class="span-'+span+'"><dt>'+label+'</dt><dd><bdi>'+escape(value)+'</bdi></dd></div>').join('');
 const section=(title,items)=>'<section><h2>'+title+'</h2><dl>'+fields(items)+'</dl></section>';
 return [
  '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>استمارة الطالب</title>',
  '<link rel="stylesheet" href="/design/fonts.css"><link rel="stylesheet" href="/student-form-print.css"></head>',
  '<body><article class="sheet'+(blank?' blank':'')+'">',
  '<header><div class="logo">'+logo+'</div>'+'<div><strong>'+escape(data.school)+'</strong><div dir="ltr">'+escape(data.english)+'</div>',
  '<p>'+escape(data.branch)+'</p></div><aside>صورة الطالب</aside></header>',
  '<h1>استمارة الطالب <bdi>'+escape(data.year)+'</bdi></h1>',
  '<dl class="numbers">'+fields([['مدرسة',data.external],['رقم الطالب',data.number],['رقم الملف',data.file],['رقم الاستمارة',data.form],['رقم الملف السابق',data.previous]])+'</dl>',
  '<section><h2>بيانات الطالب</h2><dl>'+fields([['اسم الطالب',data.name,4]])+'</dl>',
  '<dl class="parts">'+fields(['الاسم الأول','اسم الأب','اسم الجد','اسم الجد الثاني','اللقب'].map((label,i)=>[label,data.parts[i]]))+'</dl>',
  '<dl class="details">'+fields([
   ['الجنس',data.gender],['تاريخ الميلاد',data.birth],['محل الميلاد',data.place],
   ['الجنسية',data.nationality],['الديانة',data.religion]
  ])+'</dl></section>',
  section('التسجيل السنوي',[['الصف',data.grade],['الشعبة',data.section],['حالة التسجيل',data.registration],['حالة الطالب',data.state]]),
  section('ولي الأمر وبيانات التواصل',[
   ['ولي الأمر المسؤول',data.guardian,3],['صلة القرابة',data.relation],
   ['العنوان',data.address,2],['هاتف 1',data.phone],['هاتف 2',data.phone2]
  ]),
  '<section class="fees"><h2>الرسوم'+(fees.currency?'<small>تقديرية · '+escape(fees.currency)+'</small>':'')+'</h2>',
  '<dl class="items">'+fields(studentFeeFields.map(([key,label])=>[label,money(fees[key])]))+'</dl>',
  '<dl class="summary">'+fields([['رسوم سابقة',money(fees.prior)],['إجمالي رسوم العام',money(fees.total)],
   ['الخصم',money(fees.discount)],['صافي العام',money(fees.net)],['الإجمالي مع السابق',money(fees.grand)]])+'</dl></section>',
  '<footer><div>توقيع ولي الأمر</div><div>توقيع مسؤول التسجيل</div><div>التاريخ</div></footer>',
  '</article></body></html>'
 ].join('');
}

function previewStudentForm(){
 if(!accessAllowed('students.print'))return;
 const values=studentPrintValues();
 const dialog=document.createElement('dialog');
 dialog.className='student-print-preview';
 dialog.setAttribute('aria-label','معاينة استمارة الطالب');
 dialog.innerHTML='<div class="ahmed-tools"><strong>معاينة استمارة الطالب</strong>'+
  '<label><input type="checkbox" name="blank"> استمارة فارغة</label>'+
  '<button type="button" class="primary" disabled>طباعة / حفظ PDF</button><button type="button" aria-label="إغلاق المعاينة">إغلاق</button></div>'+
  '<div class="student-fee-options ahmed-tools" hidden>'+
  '<label>رسوم سابقة<input name="prior" inputmode="decimal" placeholder="إن وجدت"></label>'+
  '<label>الخصم<input name="discount" inputmode="decimal" placeholder="إن وجد"></label>'+
  '<small>للطباعة فقط. اكتب 0 إذا لم يوجد مبلغ.</small></div>'+
  '<p role="status"></p><div class="student-print-scroll"><div><iframe title="استمارة الطالب"></iframe></div></div>';
 const frame=dialog.querySelector('iframe'),scroll=frame.parentElement.parentElement;
 const [print,close]=dialog.querySelectorAll('button');
 const [blank,prior,discount]=dialog.querySelectorAll('input');
 const options=dialog.querySelector('.student-fee-options'),note=dialog.querySelector('p');
 const grade=$('student-annual-grade').value,period=workspaceContext?.periodId;
 const enrollment=studentAnnualCurrent;
 const canRead=canPrintStudentFees()&&!!grade&&!!period;
 let estimate=null,loading=canRead,failed=false,version=0;
 const fit=()=>{
  const sheet=frame.contentDocument?.querySelector('.sheet');
  if(!sheet)return;
  const scale=Math.min(1,scroll.clientWidth/sheet.offsetWidth);
  frame.style.height=sheet.offsetHeight+'px';
  frame.style.transform='scale('+scale+')';
  frame.parentElement.style.height=Math.ceil(sheet.offsetHeight*scale)+'px';
 };
 const observer=new ResizeObserver(fit);
 function render(){
  const draw=++version;
  print.disabled=true;
  options.hidden=blank.checked||!estimate;
  let fees={};
  try{
   if(!options.hidden)fees=studentFeeSummary(estimate,prior.value,discount.value);
  }catch(error){
   note.textContent=error.message;frame.hidden=true;return;
  }
  note.textContent=blank.checked?'نسخة للتعبئة اليدوية. اختر عدد النسخ من نافذة الطباعة.'
   :loading?'جارٍ قراءة لائحة الرسوم…'
   :failed?'تعذّر تحميل الرسوم. يمكنك طباعة الاستمارة دون مبالغ.'
   :!estimate?'خانات الرسوم فارغة للتعبئة اليدوية. الطباعة لا تحفظ البيانات.'
   :estimate.total==null?'بعض الرسوم غير محددة أو بعملة مختلفة. تُترك المجاميع فارغة.'
   :'الرسوم تقديرية قبل سداد الأقساط. تُضاف الرسوم السابقة بعد خصم العام الحالي.';
  frame.hidden=false;
  frame.onload=async()=>{
   const doc=frame.contentDocument;
   if(doc?.body?.dataset.preview!==String(draw))return;
   await doc.fonts.ready;
   if(!dialog.open||version!==draw||doc!==frame.contentDocument)return;
   fit();observer.observe(scroll);print.disabled=loading&&!blank.checked;
  };
  const html=buildStudentFormDocument(values,{blank:blank.checked,fees});
  frame.srcdoc=platformPrintDocument(html.replace('<body>','<body data-preview="'+draw+'">'));
 }
 blank.onchange=render;
 prior.oninput=discount.oninput=render;
 print.onclick=()=>{
  if(!accessAllowed('students.print')||(!blank.checked&&estimate&&!canPrintStudentFees()))return;
  frame.contentWindow.focus();
  frame.contentWindow.print();
 };
 close.onclick=()=>dialog.close();
 dialog.onclose=()=>{observer.disconnect();dialog.remove();};
 document.body.append(dialog);
 dialog.showModal();
 render();
 if(canRead){
  api(directoryPath('fee-schedule')).then(schedule=>{
   if(dialog.open&&canPrintStudentFees()&&workspaceContext?.periodId===period)
    estimate=studentFeeEstimate(schedule,period,grade,enrollment,shellEffective('transport'));
  }).catch(()=>{failed=true;}).finally(()=>{
   loading=false;
   if(dialog.open&&!blank.checked)render();
  });
 }
}

document.getElementById('student-form-print').onclick=previewStudentForm;
