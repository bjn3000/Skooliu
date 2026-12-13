(()=>{
 'use strict';
 const make=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
 const controls=make('div');controls.id='monthly-copy-controls';controls.hidden=true;
 const label=make('label');label.className='monthly-copy-toggle';const toggle=make('input');toggle.id='monthly-copy-toggle';toggle.type='checkbox';toggle.setAttribute('aria-controls','monthly-copy-tools');toggle.setAttribute('aria-expanded','false');label.append(toggle,make('span','نسخ شهر'));
 const tools=make('div');tools.id='monthly-copy-tools';tools.hidden=true;const source=make('select');source.id='monthly-copy-source';source.setAttribute('aria-label','الشهر المصدر لنسخ الدرجات');
 const preview=make('button','نسخ');preview.id='monthly-copy-preview';preview.type='button';preview.title='معاينة النسخ قبل الحفظ والاعتماد';tools.append(source,preview);controls.append(label,tools);$('monthly-subject').closest('label').after(controls);
 const dialog=make('dialog');dialog.id='monthly-copy-dialog';dialog.setAttribute('aria-labelledby','monthly-copy-title');
 const title=make('h2','نسخ درجات المادة بين الأشهر');title.id='monthly-copy-title';
 const summary=make('p'),note=make('p','استبدال كامل: الفراغ في المصدر يمسح الدرجة المقابلة في الشهر المستهدف، والصفر يُنسخ صفرًا. الفراغ يعني غير مدخل ولا يسجل غيابًا مستقلًا.');
 const wrap=make('div');wrap.className='monthly-copy-table';const table=make('table');wrap.append(table);
 const status=make('p');status.id='monthly-copy-message';status.setAttribute('role','status');
 const actions=make('div');actions.className='monthly-copy-actions';const apply=make('button','حفظ النسخ واعتماده'),close=make('button','إلغاء');apply.type=close.type='button';apply.id='monthly-copy-apply';close.id='monthly-copy-close';actions.append(apply,close);dialog.append(title,summary,note,wrap,status,actions);document.body.append(dialog);
 let selected=null,prepared=null,working=false;
 function sync(){const visible=delegatedCapability('grades.copy')&&!monthlyStudentMode&&!!monthlyData?.rows.length&&!!monthlySelection?.subjectName;controls.hidden=!visible;if(!visible){toggle.checked=false;source.value='';}toggle.disabled=monthlyBusy||working||!monthlyDraftReady;tools.hidden=!toggle.checked;toggle.setAttribute('aria-expanded',String(toggle.checked));preview.disabled=toggle.disabled||!toggle.checked;source.disabled=preview.disabled;
  if(visible){const prior=source.value;source.replaceChildren(new Option('اختر الشهر',''),...[...$('monthly-month').options].filter(o=>o.value&&o.value!==String(monthlySelection.month)).map(o=>new Option(o.textContent,o.value)));source.value=[...source.options].some(o=>o.value===prior)?prior:'';}
 }
 toggle.onchange=()=>{if(!toggle.checked)source.value='';sync();};
 const oldRender=renderMonthly;renderMonthly=function(){oldRender();sync();};const oldClear=monthlyClear;monthlyClear=function(){oldClear();sync();};const oldLock=monthlyLock;monthlyLock=function(value){oldLock(value);sync();};
 const display=values=>values.map(v=>v===null?'—':String(v)).join(' / ');
 preview.onclick=async()=>{if(!toggle.checked||working||monthlyBusy||!delegatedCapability('grades.copy')||monthlyStudentMode)return;if(!source.value){monthlyMessage('اختر الشهر الذي تريد نسخ درجاته.',true);return;}
  if(monthlySaving)await monthlySaving;
  if(monthlyPendingRows().length||monthlyDraftRows.size||!monthlyDraftReady){monthlyMessage('احفظ واعتمد الإدخال الحالي أو راجع مسودته قبل النسخ.',true);return;}
  selected={...monthlySelection,sourceMonth:source.value,targetMonth:String(monthlySelection.month)};prepared=null;working=true;monthlyLock(true);
  try{prepared=await api('/api/schools/'+monthlySid+'/monthly-copy/preview',{method:'POST',body:selected});summary.textContent=prepared.subjectName+' · من الشهر '+prepared.sourceMonth+' إلى الشهر '+prepared.targetMonth+' · '+prepared.students+' طالب · سيتغير '+prepared.changedStudents+' · خانات ستصبح فارغة: '+prepared.clearedCells;
   table.replaceChildren();const heading=table.createTHead().insertRow();for(const name of ['م','الصف والشعبة','اسم الطالب','قبل النسخ','بعد النسخ'])heading.append(make('th',name));const body=table.createTBody();prepared.rows.forEach((row,i)=>{const tr=body.insertRow();for(const value of [String(i+1),gradeOptionLabel(row.gradeCode)+' '+classLabels.section(row.sectionName),row.name,display(row.before),display(row.values)])tr.insertCell().textContent=value;});
   status.textContent=prepared.changedStudents?'راجع الكشف ثم اضغط حفظ النسخ واعتماده. الشهر المصدر لن يتغير.':'درجات الشهرين متطابقة؛ لا يوجد تغيير لحفظه.';apply.disabled=!prepared.changedStudents;dialog.showModal();close.focus();
  }catch(e){monthlyMessage(e.message,true);}finally{working=false;if(!dialog.open)monthlyLock(false);}
 };
 close.onclick=()=>{if(!working)dialog.close();};dialog.addEventListener('cancel',event=>{if(working)event.preventDefault();});dialog.addEventListener('close',()=>{prepared=null;selected=null;monthlyLock(false);preview.focus();});
 apply.onclick=async()=>{if(working||!prepared||!selected)return;working=true;apply.disabled=true;close.disabled=true;status.textContent='جارٍ حفظ النسخ واعتماده…';
  try{const result=await api('/api/schools/'+monthlySid+'/monthly-copy/commit',{method:'POST',body:{...selected,fingerprint:prepared.fingerprint}});dialog.close();await $('monthly-load').onclick();monthlyMessage(result.request?'تم نسخ الدرجات واعتمادها في الشهر المستهدف — الطلب '+result.request.number+'.':'لا توجد درجات مختلفة.');}
  catch(e){status.textContent=e.message+'؛ أغلق النافذة وأعد المعاينة قبل المحاولة.';prepared=null;}
  finally{working=false;close.disabled=false;sync();}
 };
})();
