'use strict';
(() => {
 let dirty=false,busy=false;
 const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
 const priorLeave=roleCanLeave;roleCanLeave=function(){if(busy){message('انتظر اكتمال حفظ مسميات الصفوف.',true);return false;}if(dirty&&!confirm('توجد مسميات صفوف غير محفوظة. هل تريد المغادرة دون حفظها؟'))return false;if(!priorLeave())return false;dirty=false;return true;};
 const previous=renderSystemOverview;renderSystemOverview=async function(tab){if(tab!=='grade-catalog')return previous(tab);return renderGradeCatalog();};
 async function renderGradeCatalog(){
  const request=++systemGroupRequest,root=$('system-overview');root.replaceChildren(node('p','جارٍ تحميل الصفوف الدراسية…'));dirty=false;
  try{
   let data=await api('/api/schools/'+actor.schoolId+'/grade-catalog');if(request!==systemGroupRequest||schoolPage!=='system-overview')return;
   const panel=node('section',undefined,'grade-catalog-panel'),title=node('h2','الصفوف الدراسية'),note=node('p','تعديل المسميات فقط. الرموز والترتيب والمرحلة والقسم ثابتة؛ لا تُحذف صفوف ولا تتغير مواد الطلاب أو درجاتهم.');
   const form=node('form'),bar=node('div',undefined,'grade-catalog-actions'),save=node('button','حفظ المسميات'),reset=node('button','إلغاء التعديلات'),status=node('p');save.type='submit';save.id='grade-catalog-save';save.disabled=true;reset.type='button';reset.id='grade-catalog-reset';status.id='grade-catalog-status';status.setAttribute('role','status');bar.append(save,reset);
   const wrap=node('div',undefined,'grade-catalog-table-wrap'),table=node('table');table.id='grade-catalog-table';const head=table.createTHead().insertRow();for(const label of ['الترتيب','رمز الصف','اسم الصف','المرحلة','القسم'])head.append(node('th',label));const body=table.createTBody();
   body.addEventListener('focusin',event=>{if(event.target.tagName==='INPUT')event.target.select();});
   body.addEventListener('keydown',event=>{if(event.target.tagName!=='INPUT'||event.isComposing||event.ctrlKey||event.altKey||event.metaKey||!['Enter','ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();const fields=[...body.querySelectorAll('input:not(:disabled)')],direction=event.key==='ArrowUp'||event.key==='Enter'&&event.shiftKey?-1:1;fields[fields.indexOf(event.target)+direction]?.focus();});
   function fill(){body.replaceChildren();for(const row of data.rows){const tr=body.insertRow();tr.dataset.code=row.code;tr.insertCell().textContent=row.order;const code=tr.insertCell();code.textContent=row.code;code.dir='ltr';const field=node('input');field.value=classLabels.grade(row.name);field.dataset.original=row.name;field.required=true;field.maxLength=80;field.dataset.code=row.code;field.setAttribute('aria-label','اسم الصف '+row.code);field.oninput=()=>{dirty=[...body.querySelectorAll('input')].some(i=>i.value!==classLabels.grade(i.dataset.original));save.disabled=!dirty;status.textContent=dirty?'توجد تعديلات غير محفوظة.':'';};tr.insertCell().append(field);tr.insertCell().textContent=row.stage;tr.insertCell().textContent=row.track;}}
   fill();wrap.append(table);form.append(bar,wrap,status);panel.append(title,note,form);root.replaceChildren(panel);
   reset.onclick=()=>{if(busy)return;fill();dirty=false;save.disabled=true;status.textContent='تم إلغاء التعديلات غير المحفوظة.';};
   form.onsubmit=async event=>{event.preventDefault();if(busy||!dirty)return;const rows=[...body.querySelectorAll('input')].map(i=>({code:i.dataset.code,name:classLabels.original(i.value,i.dataset.original,classLabels.grade)}));busy=true;save.disabled=reset.disabled=true;for(const input of body.querySelectorAll('input'))input.disabled=true;status.textContent='جارٍ حفظ المسميات…';
    try{data=await api('/api/schools/'+actor.schoolId+'/grade-catalog',{method:'POST',body:{revision:data.revision,rows}});const school=schools.find(s=>s.id===actor.schoolId);if(school)school.profile={...school.profile,gradeCatalog:{revision:data.revision,names:data.names}};dirty=false;fill();status.textContent='تم حفظ مسميات الصفوف. الرموز وتسجيل الطلاب والدرجات لم تتغير.';}
    catch(error){status.textContent=error.message;}
    finally{busy=false;reset.disabled=false;save.disabled=!dirty;for(const input of body.querySelectorAll('input'))input.disabled=false;}
   };
  }catch(error){if(request===systemGroupRequest)root.replaceChildren(node('p',error.message));}
 }
})();
