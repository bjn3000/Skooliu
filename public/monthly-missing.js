'use strict';
(() => {
 const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
 const button=node('button','كشف الدرجات التي لم تُرصد');button.type='button';button.id='monthly-missing-open';
 document.getElementById('monthly-load').after(button);
 const original=openMonthlyEntry;openMonthlyEntry=async function(student){closeReport(false);button.hidden=!!student;return original(student);};
 const dialog=node('section',undefined,'monthly-missing-dialog');dialog.id='monthly-missing-dialog';dialog.dir='rtl';dialog.hidden=true;dialog.setAttribute('role','region');dialog.setAttribute('aria-labelledby','monthly-missing-title');
 button.setAttribute('aria-controls',dialog.id);button.setAttribute('aria-expanded','false');
 const header=node('div',undefined,'monthly-missing-header'),title=node('h2','متابعة رصد المواد حسب الصف');title.id='monthly-missing-title';
 const print=node('button','طباعة الكشف المختصر'),refresh=node('button','تحديث الكشف'),close=node('button','إغلاق الكشف');print.type=refresh.type=close.type='button';print.id='monthly-missing-print';refresh.id='monthly-missing-refresh';close.id='monthly-missing-close';
 header.append(title,refresh,print,close);
 const controls=node('div',undefined,'monthly-missing-controls'),scopeLabel=node('label','نطاق الكشف '),scopeSelect=node('select');scopeSelect.id='monthly-missing-scope';scopeSelect.add(new Option('جميع الصفوف والشعب','all'));scopeSelect.add(new Option('نطاق الصفوف والشعب المحدد في شاشة الإدخال','selected'));scopeLabel.append(scopeSelect);controls.append(scopeLabel,node('span','جميع المواد · الفرع والعام الدراسي الحاليان'));
 const views={unstarted:'لم يبدأ إدخالها',partial:'غير مكتملة',complete:'مكتملة'},tabs=node('div',undefined,'monthly-missing-tabs'),viewButtons={};tabs.setAttribute('role','group');tabs.setAttribute('aria-label','حالة رصد المادة');
 for(const [key,label] of Object.entries(views)){const tab=node('button',label);tab.type='button';tab.id='monthly-missing-view-'+key;tab.disabled=true;tab.onclick=()=>{view=key;detailKey=null;renderReport();};viewButtons[key]=tab;tabs.append(tab);}
 const status=node('p',undefined,'monthly-missing-status');status.setAttribute('role','status');const content=node('div');content.id='monthly-missing-content';dialog.append(header,controls,tabs,status,content);document.querySelector('#monthly-dialog .monthly-filters').after(dialog);
 const frame=node('iframe');frame.title='نسخة طباعة كشف متابعة رصد المواد';frame.className='monthly-missing-print-frame';frame.setAttribute('sandbox','allow-same-origin allow-modals');document.body.append(frame);
 let token=0,printToken=0,data=null,view='unstarted',detailKey=null;
 const keyOf=r=>JSON.stringify([r.sectionId,r.subject]);
 function closeReport(returnFocus){dialog.hidden=true;button.setAttribute('aria-expanded','false');token++;printToken++;data=null;frame.removeAttribute('srcdoc');if(returnFocus)button.focus();}
 close.onclick=()=>closeReport(true);refresh.onclick=()=>loadReport();
 new MutationObserver(()=>{if($('monthly-dialog').hidden&&!dialog.hidden)closeReport(false);}).observe($('monthly-dialog'),{attributes:true,attributeFilter:['hidden']});
 // The filters remain usable in the same workspace. Preserve their existing
 // save/discard guards, then refresh for the selection actually accepted.
 for(const id of ['monthly-month','monthly-section','monthly-section-to']){
  const select=$(id),previous=select.onchange;
  select.onchange=async function(...args){if(!dialog.hidden){token++;printToken++;data=null;print.disabled=true;for(const tab of Object.values(viewButtons))tab.disabled=true;content.replaceChildren();status.textContent='جارٍ تحديث الاختيار…';}try{return await previous.apply(this,args);}finally{if(!dialog.hidden)loadReport();}};
 }
 function table(headings,rows,cls){const wrap=node('div',undefined,'monthly-missing-table-wrap'),t=node('table',undefined,cls),head=node('thead'),tr=node('tr');for(const text of headings)tr.append(node('th',text));head.append(tr);t.append(head);const body=node('tbody');for(const cells of rows){const row=node('tr');for(const value of cells){const cell=node('td');if(value instanceof Node)cell.append(value);else cell.textContent=value??'—';row.append(cell);}body.append(row);}t.append(body);wrap.append(t);return wrap;}
 button.onclick=()=>{if(monthlyStudentMode)return;if(!dialog.hidden){closeReport(true);return;}scopeSelect.value='all';view='unstarted';detailKey=null;dialog.hidden=false;button.setAttribute('aria-expanded','true');loadReport();dialog.scrollIntoView({block:'start'});};
 scopeSelect.onchange=()=>loadReport();document.addEventListener('monthly-sections-changed',()=>{if(!dialog.hidden)loadReport();});
 async function loadReport(){
  if(monthlyStudentMode)return;
  const month=$('monthly-month').value,scope=scopeSelect.value;
  data=null;detailKey=null;content.replaceChildren();print.disabled=true;print.hidden=true;printToken++;frame.removeAttribute('srcdoc');for(const tab of Object.values(viewButtons))tab.disabled=true;status.textContent='جارٍ إعداد الكشف…';const request=++token;
  if(!month||(scope==='selected'&&!monthlySectionIds.size)){status.textContent=scope==='all'?'اختر الشهر في شاشة الإدخال، ثم افتح الكشف؛ لا يلزم تحديد الصف أو المادة.':'اختر الشهر والصفوف والشعب في شاشة الإدخال، ثم افتح الكشف.';return;}
  try{
   // Wait for the existing blur autosave; the report never saves or approves grades.
   if(monthlySaving)await monthlySaving;
   if(request!==token||dialog.hidden)return;
   const params={report:'missing',month,scope};if(scope==='selected')Object.assign(params,monthlySectionInput());
   const result=await api('/api/schools/'+monthlySid+'/monthly-marks?'+new URLSearchParams(params));if(request!==token||dialog.hidden)return;
   data=result;renderReport();
  }catch(error){if(request===token)status.textContent=error.message;}
 }
 // The API orders sections and their subjects. Group by ID, not the display name.
 function unstartedTable(selected){
  const groups=new Map();
  for(const row of selected){
   if(!groups.has(row.sectionId))groups.set(row.sectionId,[]);
   groups.get(row.sectionId).push(row);
  }
  const rows=Array.from(groups.values(),(subjects,index)=>{
   const {grade,section}=subjects[0],list=node('div',undefined,'monthly-missing-subjects');
   for(const r of subjects){
    const item=node('span',r.subject);
    item.title='رقم المادة: '+(r.subjectNumber??'—')+' · عدد الطلاب: '+r.total;
    if(list.childElementCount)list.append(document.createTextNode(' / '));
    list.append(item);
   }
   return [index+1,classLabels.grade(grade)+' '+classLabels.section(section),list,subjects.length];
  });
  return table(['م','الصف والشعبة','المواد التي لم تُرصد','عدد المواد'],rows,'monthly-missing-summary monthly-missing-grouped');
 }
 function renderReport(){
  if(!data||dialog.hidden)return;
  const selected=data.summaries.filter(r=>r.status===view);
  for(const [key,tab] of Object.entries(viewButtons)){tab.disabled=false;tab.textContent=views[key]+' ('+data.summaries.filter(r=>r.status===key).length+')';tab.setAttribute('aria-pressed',String(key===view));}
  const headings={unstarted:'مواد لم يبدأ إدخال درجاتها',partial:'مواد بدأ إدخالها ولم يكتمل اعتماد درجاتها',complete:'مواد اكتمل رصد درجاتها واعتمادها'};
  const counts=new Set(selected.map(r=>r.sectionId)).size;
  status.textContent=selected.length+' مادة بحسب الصف والشعبة · '+counts+' شعبة · '+views[view];
  content.replaceChildren(node('h3',data.school+' — '+data.branch),node('p','العام: '+data.year+' · الشهر '+data.month+' · '+(data.scope==='all'?'كشف شامل: جميع الصفوف والشعب وجميع المواد':'جميع مواد نطاق الصفوف المختار')),node('h3',headings[view]));
  content.append(node('p','الصفر درجة مدخلة. المسودة تعني أن الإدخال بدأ، لكن الاكتمال يعتمد على الدرجات الرسمية المعتمدة لجميع الطلاب.','monthly-missing-note'));
  if(data.skipped.length)content.append(node('p','شُعب مستثناة لأن الشهر غير معتمد في إعداداتها: '+data.skipped.map(classLabels.group).join('، '),'monthly-missing-note'));
  if(!selected.length)content.append(node('p',data.checked?'لا توجد مواد بهذه الحالة في النطاق والشهر المختارين.':'لا توجد مواد طلاب متاحة للرصد في النطاق والشهر المختارين.','monthly-missing-empty'));
  else if(view==='unstarted')content.append(unstartedTable(selected));
  else{
   const columns=['م','الصف والشعبة','رقم المادة','المادة','عدد الطلاب'];
   if(view==='partial')columns.push('مكتمل ومعتمد','متبقٍ','منهم مسودات','التفاصيل');
   const summary=table(columns,selected.map((r,i)=>{
    const cells=[i+1,classLabels.grade(r.grade)+' '+classLabels.section(r.section),r.subjectNumber??'—',r.subject,r.total];
    if(view==='partial'){
     const show=node('button',keyOf(r)===detailKey?'إخفاء المتبقين':'عرض المتبقين');show.type='button';show.className='monthly-missing-show-details';show.setAttribute('aria-expanded',String(keyOf(r)===detailKey));show.setAttribute('aria-controls','monthly-missing-student-details');show.onclick=()=>{detailKey=detailKey===keyOf(r)?null:keyOf(r);renderReport();};cells.push(r.complete,r.missing,r.drafts,show);
    }
    return cells;
   }),'monthly-missing-summary');
   if(view==='partial')for(const cell of summary.querySelectorAll('tr>:last-child'))cell.setAttribute('data-no-print','');
   content.append(summary);
  }
  const chosen=selected.find(r=>keyOf(r)===detailKey);
  if(chosen&&view==='partial'){
   const details=node('section');details.id='monthly-missing-student-details';details.append(node('h3','الطلاب المتبقون — '+classLabels.grade(chosen.grade)+' '+classLabels.section(chosen.section)+' — '+chosen.subject));
   const rows=data.rows.filter(r=>keyOf(r)===detailKey);
   details.append(table(['م','رقم الطالب','اسم الطالب','الخانات الناقصة في الرصد الرسمي','حالة الرصد / الطلب'],rows.map((r,i)=>[i+1,r.number,r.name,r.missing.join('، '),r.status+(r.requestNumber?' · طلب '+r.requestNumber:'')]),'monthly-missing-details'));content.append(details);
  }
  print.textContent=chosen?'طباعة الكشف مع المتبقين':'طباعة الكشف المختصر';print.hidden=!data.canPrint;print.disabled=true;
  const current=++printToken;
  if(data.canPrint){
   const clone=content.cloneNode(true);for(const el of clone.querySelectorAll('[data-no-print]'))el.remove();
   frame.onload=async()=>{await frame.contentDocument.fonts.ready;if(current===printToken&&!dialog.hidden)print.disabled=false;};
   frame.srcdoc=platformPrintDocument('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>كشف متابعة رصد المواد</title><link rel="stylesheet" href="/monthly-missing.css"></head><body class="monthly-missing-paper"><h1>كشف متابعة رصد المواد</h1>'+clone.innerHTML+'</body></html>');
  }
 }
 print.onclick=()=>{if(!print.disabled){frame.contentWindow.focus();frame.contentWindow.print();}};
})();
