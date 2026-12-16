'use strict';
globalThis.buildStudentContactDocument=function(data){
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const status={active:'الطلاب النشطون المقيدون',inactive:'الطلاب المقيدون غير النشطين',all:'جميع الطلاب المقيدين'}[data.status];
 const scope=data.allSections&&data.sectionCount>1?'جميع الصفوف والشعب':data.sectionCount>1?'عدد الشعب المحددة: '+data.sectionCount:
  'الصف: '+esc(classLabels.grade(data.grade||(data.sectionCount===1?data.rows[0]?.grade_name:''))||'الجميع')+' · الشعبة: '+esc(classLabels.section(data.section||(data.sectionCount===1?data.rows[0]?.section_name:''))||'الجميع');
 const cell=v=>esc(String(v??'').trim()||'—');
 return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>كشف عناوين الطلاب</title><link rel="stylesheet" href="/student-contact-print.css"></head><body><section class="sheet"><header><h1>'+esc(data.school)+'</h1><h2>كشف عناوين الطلاب وأرقام التواصل</h2><p>الفرع: '+esc(data.branch)+' · العام الدراسي: '+esc(data.year)+'</p><p>'+scope+' · '+status+' · العدد: '+data.total+'</p></header><table><colgroup><col class="num"><col class="name"><col class="grade"><col class="address"><col class="phone"><col class="phone"><col class="phone"></colgroup><thead><tr>'+['م','اسم الطالب','الصف والشعبة','عنوان الطالب','الهاتف الأول','الهاتف الثاني','هاتف ولي الأمر'].map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+data.rows.map(r=>'<tr><td>'+r.sequence+'</td><td>'+cell(r.name)+'</td><td class="class">'+cell(classLabels.grade(r.grade_name||r.grade_code))+' '+esc(classLabels.section(r.section_name))+'</td><td>'+cell(r.address)+'</td><td class="phone">'+cell(r.phone)+'</td><td class="phone">'+cell(r.phone2)+'</td><td class="phone">'+cell(r.guardianPhone)+'</td></tr>').join('')+'</tbody></table></section></body></html>';
};
globalThis.paginateStudentContactDocument=function(doc){
 const first=doc.querySelector('.sheet'),rows=[...first.querySelectorAll('tbody tr')],template=first.cloneNode(true);template.querySelector('tbody').replaceChildren();
 const pages=[];let page;
 function next(){page=template.cloneNode(true);doc.body.append(page);pages.push(page);}
 first.remove();next();const maximum=page.getBoundingClientRect().height;
 for(const row of rows){page.querySelector('tbody').append(row);if(page.getBoundingClientRect().height>maximum+1&&page.querySelectorAll('tbody tr').length>1){row.remove();next();page.querySelector('tbody').append(row);}}
 pages.forEach((sheet,i)=>{const label=doc.createElement('span');label.className='contact-page-number';label.textContent='صفحة '+(i+1)+' من '+pages.length;sheet.querySelector('.platform-print-footer')?.append(label);});
};
const contactOriginalOverview=renderSystemOverview;
renderSystemOverview=async function(tab){if(tab!=='student-contacts')return contactOriginalOverview(tab);return renderStudentContacts();};
const contactPicker=createReportSectionPicker('contact',()=>contactPicker.field.dispatchEvent(new Event('reportselectionchange',{bubbles:true})),()=>contactPicker.field.hasAttribute('inert'));
async function renderStudentContacts(){
 const request=++systemGroupRequest,root=$('system-overview');root.replaceChildren();
 const messageNode=document.createElement('p');messageNode.setAttribute('role','status');messageNode.textContent='جارٍ تحميل الصفوف…';root.append(messageNode);
 try{
  const path='/api/schools/'+actor.schoolId+'/student-contact-report',options=await api(path);if(request!==systemGroupRequest||schoolPage!=='system-overview')return;
  const form=document.createElement('form');form.className='contact-report-filters';form.append(contactPicker.field);
  function select(id,label,items){const wrapper=document.createElement('label');wrapper.textContent=label;const el=document.createElement('select');el.id=id;for(const [value,text]of items)el.add(new Option(text,value));wrapper.append(el);form.append(wrapper);return el;}
  const status=select('contact-status','الحالة',[['active','النشطون'],['inactive','غير النشطين'],['all','الجميع']]);
  contactPicker.field.inert=false;contactPicker.reset(options.sections,true);
  const show=document.createElement('button');show.type='submit';show.textContent='عرض الكشف';show.id='contact-show';const print=document.createElement('button');print.type='button';print.textContent='طباعة / حفظ PDF';print.id='contact-print';print.disabled=true;
  const buttons=document.createElement('div');buttons.className='report-inline-buttons';buttons.append(show,print);form.append(buttons);
  const frame=document.createElement('iframe');frame.id='contact-preview';frame.title='معاينة كشف عناوين الطلاب';frame.hidden=true;
  root.insertBefore(form,messageNode);root.append(frame);let busy=false;
  const invalidate=()=>{print.disabled=true;frame.hidden=true;frame.removeAttribute('srcdoc');messageNode.textContent='اختر الصف والشعبة ثم اعرض الكشف. الخانات غير المسجلة تظهر بشرطة.';};
  form.addEventListener('reportselectionchange',invalidate);status.onchange=invalidate;
  invalidate();
  form.onsubmit=async e=>{
   e.preventDefault();if(busy)return;invalidate();
   const sectionIds=contactPicker.selected().map(s=>s.id);
   if(!sectionIds.length){messageNode.textContent='اختر صفًا وشعبة واحدة على الأقل.';return;}
   busy=true;contactPicker.field.inert=true;status.disabled=show.disabled=true;
   messageNode.textContent='جارٍ إعداد الكشف…';
   try{
    const data=await api(path,{method:'POST',body:{sectionIds,status:status.value}});
    if(request!==systemGroupRequest||!root.contains(frame))return;
    if(!data.total){messageNode.textContent='لا يوجد طلاب مطابقون للاختيار.';return;}
    await new Promise(resolve=>{frame.onload=resolve;frame.srcdoc=platformPrintDocument(buildStudentContactDocument(data));frame.hidden=false;});await frame.contentDocument.fonts.ready;paginateStudentContactDocument(frame.contentDocument);print.disabled=false;messageNode.textContent=data.total+' طالب · '+options.year+' · '+options.branch;
   }catch(error){messageNode.textContent=error.message;}finally{busy=false;status.disabled=show.disabled=false;if(request===systemGroupRequest)contactPicker.field.inert=false;}
  };
  print.onclick=()=>{if(!print.disabled&&frame.contentWindow){frame.contentWindow.focus();frame.contentWindow.print();}};
 }catch(error){if(request===systemGroupRequest)messageNode.textContent=error.message;}
}

