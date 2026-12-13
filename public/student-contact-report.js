'use strict';
globalThis.buildStudentContactDocument=function(data){
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const cell=v=>esc(String(v??'').trim()||'—');
 return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>كشف عناوين الطلاب</title><link rel="stylesheet" href="/student-contact-print.css"></head><body><section class="sheet"><header><h1>'+esc(data.school)+'</h1><h2>كشف عناوين الطلاب وأرقام التواصل</h2><p>الفرع: '+esc(data.branch)+' · العام الدراسي: '+esc(data.year)+'</p><p>الصف: '+esc(classLabels.grade(data.grade)||'الجميع')+' · الشعبة: '+esc(classLabels.section(data.section)||'الجميع')+' · '+(data.status==='all'?'جميع الطلاب المقيدين':'الطلاب النشطون المقيدون')+' · العدد: '+data.total+'</p></header><table><colgroup><col class="num"><col class="name"><col class="grade"><col class="address"><col class="phone"><col class="phone"><col class="phone"></colgroup><thead><tr>'+['م','اسم الطالب','الصف والشعبة','عنوان الطالب','الهاتف الأول','الهاتف الثاني','هاتف ولي الأمر'].map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+data.rows.map(r=>'<tr><td>'+r.sequence+'</td><td>'+cell(r.name)+'</td><td class="class">'+cell(r.grade_code)+' '+esc(classLabels.section(r.section_name))+'</td><td>'+cell(r.address)+'</td><td class="phone">'+cell(r.phone)+'</td><td class="phone">'+cell(r.phone2)+'</td><td class="phone">'+cell(r.guardianPhone)+'</td></tr>').join('')+'</tbody></table></section></body></html>';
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
async function renderStudentContacts(){
 const request=++systemGroupRequest,root=$('system-overview');root.replaceChildren();const heading=document.createElement('h2');heading.textContent='كشف عناوين الطلاب';root.append(heading);
 const messageNode=document.createElement('p');messageNode.setAttribute('role','status');messageNode.textContent='جارٍ تحميل الصفوف…';root.append(messageNode);
 try{
  const path='/api/schools/'+actor.schoolId+'/student-contact-report',options=await api(path);if(request!==systemGroupRequest||schoolPage!=='system-overview')return;
  const form=document.createElement('form');form.className='access-toolbar';
  function select(id,label,items){const wrapper=document.createElement('label');wrapper.textContent=label;const el=document.createElement('select');el.id=id;for(const [value,text]of items)el.add(new Option(text,value));wrapper.append(el);form.append(wrapper);return el;}
  const grades=[...new Set(options.sections.map(s=>s.grade_code))],grade=select('contact-grade','الصف',[['','الجميع'],...grades.map(g=>[g,g])]),section=select('contact-section','الشعبة',[['','الجميع']]),status=select('contact-status','الحالة',[['active','النشطون المقيدون'],['all','جميع المقيدين']]);
  const show=document.createElement('button');show.type='submit';show.textContent='عرض الكشف';show.id='contact-show';const print=document.createElement('button');print.type='button';print.textContent='طباعة';print.id='contact-print';print.disabled=true;form.append(show,print);
  const frame=document.createElement('iframe');frame.id='contact-preview';frame.title='معاينة كشف عناوين الطلاب';frame.hidden=true;
  root.insertBefore(form,messageNode);root.append(frame);let busy=false;
  const invalidate=()=>{print.disabled=true;frame.hidden=true;frame.removeAttribute('srcdoc');messageNode.textContent='اختر الصف والشعبة ثم اعرض الكشف. الخانات غير المسجلة تظهر بشرطة.';};
  function sections(){const names=[...new Set(options.sections.filter(s=>!grade.value||s.grade_code===grade.value).map(s=>s.section_name))];section.replaceChildren(new Option('الجميع',''));for(const name of names)section.add(new Option(classLabels.section(name),name));invalidate();}
  grade.onchange=sections;section.onchange=status.onchange=invalidate;sections();
  form.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;invalidate();messageNode.textContent='جارٍ إعداد الكشف…';for(const el of [grade,section,status,show])el.disabled=true;
   try{const data=await api(path,{method:'POST',body:{grade:grade.value,section:section.value,status:status.value}});if(request!==systemGroupRequest||!root.contains(frame))return;if(!data.total){messageNode.textContent='لا يوجد طلاب مطابقون للاختيار.';return;}
    await new Promise(resolve=>{frame.onload=resolve;frame.srcdoc=platformPrintDocument(buildStudentContactDocument(data));frame.hidden=false;});await frame.contentDocument.fonts.ready;paginateStudentContactDocument(frame.contentDocument);print.disabled=false;messageNode.textContent=data.total+' طالب · '+options.year+' · '+options.branch;
   }catch(error){messageNode.textContent=error.message;}finally{busy=false;for(const el of [grade,section,status,show])el.disabled=false;}
  };
  print.onclick=()=>{if(!print.disabled&&frame.contentWindow){frame.contentWindow.focus();frame.contentWindow.print();}};
 }catch(error){if(request===systemGroupRequest)messageNode.textContent=error.message;}
}

