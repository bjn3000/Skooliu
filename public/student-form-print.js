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
  name:value('name'),father:value('father'),parts:Array.from({length:5},(_,i)=>value('part-'+i)),
  file:value('current-file'),previous:value('previous-file'),form:value('current-form'),number:value('record-number'),
  gender:option('gender'),birth:value('birth'),place:value('contact-birth_place'),
  nationality:value('contact-nationality'),religion:value('contact-religion'),external:value('contact-external_school_number'),
  state:option('active'),grade:option('annual-grade'),section:option('annual-section'),registration:option('annual-classification'),
  guardian,relation:guardian?guardianRelationValue(value('relationship')):'',
  phone:value('contact-phone'),phone2:value('contact-phone2'),address:value('contact-address')
 };
}

function buildStudentFormDocument(data){
 const escape=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const logo=/^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(data.logo)
  ?'<img src="'+data.logo+'" alt="">':'';
 const fields=(items)=>items.map(([label,value,span=1])=>
  '<div class="span-'+span+'"><dt>'+label+'</dt><dd><bdi>'+escape(value||'—')+'</bdi></dd></div>').join('');
 const section=(title,items)=>'<section><h2>'+title+'</h2><dl>'+fields(items)+'</dl></section>';
 return [
  '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>استمارة الطالب</title>',
  '<link rel="stylesheet" href="/student-form-print.css"></head><body><article class="sheet">',
  '<header>'+logo+'<div><strong>'+escape(data.school)+'</strong><div dir="ltr">'+escape(data.english)+'</div>',
  '<p>'+escape(data.branch)+'</p></div><aside>صورة الطالب</aside></header>',
  '<h1>استمارة الطالب <bdi>'+escape(data.year)+'</bdi></h1>',
  '<dl class="numbers">'+fields([['رقم الملف',data.file],['رقم الاستمارة',data.form],['رقم الملف السابق',data.previous],['رقم الطالب',data.number]])+'</dl>',
  '<section><h2>بيانات الطالب</h2><dl>'+fields([['اسم الطالب الكامل',data.name,4]])+'</dl>',
  '<dl class="parts">'+fields(['الاسم الأول','اسم الأب','اسم الجد','اسم الجد الثاني','اللقب'].map((label,i)=>[label,data.parts[i]]))+'</dl>',
  '<dl class="details">'+fields([
   ['الجنس',data.gender],['تاريخ الميلاد',data.birth],['محل الميلاد',data.place],
   ['الجنسية',data.nationality],['الديانة',data.religion]
  ])+'</dl></section>',
  section('التسجيل السنوي',[['الصف',data.grade],['الشعبة',data.section],['حالة التسجيل',data.registration],['حالة الطالب',data.state]]),
  section('ولي الأمر وبيانات التواصل',[
   ['اسم الأب الكامل',data.father,4],['ولي الأمر المسؤول',data.guardian,3],['صلة القرابة',data.relation],
   ['العنوان',data.address,4],['الهاتف الأول',data.phone],['الهاتف الثاني',data.phone2],['الرقم المدرسي الخارجي',data.external,2]
  ]),
  '<footer><div>توقيع ولي الأمر</div><div>توقيع مسؤول التسجيل</div><div>التاريخ</div></footer>',
  '</article></body></html>'
 ].join('');
}

function previewStudentForm(){
 if(!accessAllowed('students.print'))return;
 const dialog=document.createElement('dialog');
 dialog.className='student-print-preview';
 dialog.setAttribute('aria-label','معاينة استمارة الطالب');
 dialog.innerHTML='<div class="ahmed-tools"><strong>معاينة استمارة الطالب</strong><button type="button" class="primary" disabled>طباعة / حفظ PDF</button><button type="button" aria-label="إغلاق المعاينة">إغلاق</button></div>'+
  '<p>تظهر القيم المكتوبة حاليًا. الطباعة لا تحفظ التعديلات ولا تعتمد الأرقام المقترحة.</p>'+
  '<div class="student-print-scroll"><div><iframe title="استمارة الطالب"></iframe></div></div>';
 const frame=dialog.querySelector('iframe'),scroll=frame.parentElement.parentElement;
 const [print,close]=dialog.querySelectorAll('button');
 const fit=()=>{
  const sheet=frame.contentDocument?.querySelector('.sheet');
  if(!sheet)return;
  const scale=Math.min(1,scroll.clientWidth/sheet.offsetWidth);
  frame.style.height=sheet.offsetHeight+'px';
  frame.style.transform='scale('+scale+')';
  frame.parentElement.style.height=Math.ceil(sheet.offsetHeight*scale)+'px';
 };
 const observer=new ResizeObserver(fit);
 frame.onload=async()=>{
  const doc=frame.contentDocument;
  if(!doc?.querySelector('.sheet'))return;
  await doc.fonts.ready;
  if(!dialog.open)return;
  fit();observer.observe(scroll);print.disabled=false;
 };
 frame.srcdoc=platformPrintDocument(buildStudentFormDocument(studentPrintValues()));
 print.onclick=()=>{
  if(!accessAllowed('students.print'))return;
  frame.contentWindow.focus();
  frame.contentWindow.print();
 };
 close.onclick=()=>dialog.close();
 dialog.onclose=()=>{observer.disconnect();dialog.remove();};
 document.body.append(dialog);
 dialog.showModal();
}

document.getElementById('student-form-print').onclick=previewStudentForm;
