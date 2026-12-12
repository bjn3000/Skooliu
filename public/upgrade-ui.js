 'use strict';
let tenantEditing=null,tenantLogo=null,tenantBackground=null;
let tenantReadinessTimer=null,tenantOriginalLogo=null,tenantOriginalBackground=null;
function tenantLinkPreview(){if(!tenantEditing)return;const url=new URL(tenantEditing.url);url.hostname=$('tenant-slug').value.trim().toLowerCase()+'.'+tenantContext.baseDomain;$('tenant-link-preview').textContent=url.href;}
$('tenant-slug').addEventListener('input',tenantLinkPreview);
async function openTenantSettings(sid){try{clearTimeout(tenantReadinessTimer);const data=await api('/api/schools/'+sid+'/tenant-settings');tenantEditing=data;tenantLogo=tenantOriginalLogo=data.logo;tenantBackground=tenantOriginalBackground=data.background;$('tenant-form').reset();$('tenant-dialog-title').textContent=data.canChangeSlug?'تعديل رابط المدرسة':'مظهر صفحة الدخول';$('tenant-slug').value=data.slug;$('tenant-slug').disabled=!data.canChangeSlug;$('tenant-domain-suffix').textContent='.'+tenantContext.baseDomain;$('tenant-slug-help').textContent=data.canChangeSlug?'عدّل الاسم قبل النطاق فقط. تغيير الرابط لا يغيّر بيانات المدرسة، ويحتاج الفريق إلى استخدام الرابط الجديد وتسجيل الدخول عليه. الرابط القديم يتوقف.':'تعديل اسم الرابط متاح لمدير المنصة. يمكنك تحديث شعار المدرسة والخلفية.';$('tenant-link').href=data.url;$('tenant-link').textContent=data.url;tenantLinkPreview();$('tenant-message').textContent='الصور حتى ميغابايت واحدة.';$('tenant-dialog').showModal();}catch(e){message(e.message,true);}}
$('apps-tenant').onclick=()=>openTenantSettings(actor.schoolId);$('tenant-close').onclick=()=>$('tenant-dialog').close();
for(const kind of ['logo','background']){$('tenant-'+kind+'-file').onchange=()=>{const file=$('tenant-'+kind+'-file').files[0];if(!file)return;if(file.size>1048576||!['image/png','image/jpeg','image/webp'].includes(file.type)){message('اختر صورة PNG أو JPEG أو WebP حتى ميغابايت واحدة',true);return;}const reader=new FileReader();reader.onload=()=>{if(kind==='logo')tenantLogo=reader.result;else tenantBackground=reader.result;};reader.readAsDataURL(file);};$('tenant-'+kind+'-remove').onclick=()=>{if(kind==='logo')tenantLogo=null;else tenantBackground=null;$('tenant-'+kind+'-file').value='';};}
$('tenant-form').onsubmit=async event=>{event.preventDefault();$('tenant-save').disabled=true;clearTimeout(tenantReadinessTimer);try{const previous=tenantEditing,body={};if(previous.canChangeSlug&&$('tenant-slug').value.trim().toLowerCase()!==previous.slug)body.slug=$('tenant-slug').value;if(tenantLogo!==tenantOriginalLogo)body.logo=tenantLogo;if(tenantBackground!==tenantOriginalBackground)body.background=tenantBackground;const data=await api('/api/schools/'+previous.id+'/tenant-settings',{method:'POST',body});tenantEditing=data;tenantOriginalLogo=data.logo;tenantOriginalBackground=data.background;$('tenant-slug').value=data.slug;tenantLinkPreview();$('tenant-link').href=data.url;$('tenant-link').textContent=data.url;$('tenant-message').textContent=data.slug!==previous.slug?'تم حفظ الاسم الجديد. جارٍ تجهيز الرابط الآمن…':'تم حفظ إعدادات المدرسة';await reloadSchools();if(data.slug!==previous.slug){let attempts=0;$('tenant-link').removeAttribute('href');async function check(){if(tenantEditing?.id!==data.id||tenantEditing?.slug!==data.slug||!$('tenant-dialog').open)return;try{const result=await api('/api/domain-ready?slug='+encodeURIComponent(data.slug));if(result.ready){$('tenant-link').href=data.url;$('tenant-message').textContent='الرابط الجديد جاهز. بيانات المدرسة محفوظة؛ شارك الرابط الجديد مع المستخدمين.';return;}}catch{}if(++attempts<60)tenantReadinessTimer=setTimeout(check,3000);else{$('tenant-message').textContent='الاسم الجديد محفوظ، وتجهيز الرابط يستغرق وقتًا إضافيًا. أعد فتح هذه الشاشة بعد قليل.';}}await check();}}catch(e){$('tenant-message').textContent=e.message;}finally{$('tenant-save').disabled=false;}};
let monthlyRequest=null,termRequest=null,termSaving=null;
let monthlyDraftRows=new Map(),monthlyDraftRequests=new Map(),monthlyDraftReady=true;
const monthlyDraftKey=row=>row.enrollmentId+'|'+(row.subjectName||monthlySelection?.subjectName||'');
function markMonthlyDrafts(){
 for(const tr of $('monthly-table').querySelectorAll('tbody tr')){
  const key=tr.dataset.enrollment+'|'+(tr.dataset.subject||monthlySelection?.subjectName||'');
  const request=monthlyDraftRows.get(key);tr.classList.toggle('monthly-draft-row',!!request);
  if(tr._monthlyRow){
   tr._monthlyRequest=request;
   updateMonthlyRowStatus(tr,[...tr.querySelectorAll('input')].map(input=>input.value));
   continue;
  }
  tr.querySelector('.monthly-draft-tag')?.remove();
  if(request){const badge=document.createElement('small');badge.className='monthly-draft-tag';badge.textContent='مسودة — غير معتمدة';badge.title='الطلب رقم '+request.number;tr.querySelector('.monthly-name')?.append(badge);}
 }
}
$('monthly-table').addEventListener('dblclick',event=>{if(!monthlyDraftReady){event.preventDefault();event.stopImmediatePropagation();}},true);
const monthlyRenderOfficial=renderMonthly;renderMonthly=function(){monthlyRenderOfficial();markMonthlyDrafts();};
const monthlyClearOfficial=monthlyClear;monthlyClear=function(){monthlyClearOfficial();const direct=delegatedCapability('grades.direct');const hint=$('monthly-request-open').nextElementSibling;if(hint)hint.textContent=direct?'التنقل يحفظ مسودة؛ زر حفظ يعتمد درجاتك مباشرة بصلاحية الاعتماد المباشر.':'تُحفظ التعديلات مسودة؛ يراجعها المسؤول لاعتماد الدرجات.';const foot=$('monthly-dialog').querySelector('.monthly-footnote');if(foot)foot.textContent=direct?'الفارغ: غير مدخل · الصفر: درجة فعلية · حفظ: اعتماد مباشر للمفوّض.':'الفارغ: غير مدخل · الصفر: درجة فعلية · الحفظ مسودة غير معتمدة.';$('monthly-save').title=direct?'حفظ واعتماد درجاتي مباشرة':'حفظ مسودة للمراجعة';monthlyRequest=null;monthlyDraftRows.clear();monthlyDraftRequests.clear();monthlyDraftReady=true;};
async function restoreMonthlyDrafts(){
 monthlyRequest=null;monthlyDraftRows.clear();monthlyDraftRequests.clear();monthlyDraftReady=false;monthlyLock(true);
 try{
  const list=await api(directoryPath('grade-requests'));
  const candidates=list.rows.filter(r=>r.kind==='monthly'&&r.period_key===String(monthlySelection.month)&&r.status==='draft'&&r.created_by===actor.id).sort((a,b)=>b.updated_at.localeCompare(a.updated_at)||b.number-a.number);
  const byKey=new Map(monthlyData.rows.map(row=>[monthlyDraftKey(row),row]));let conflicts=0,submitted=false;
  for(const candidate of candidates){
   const request=await api(directoryPath('grade-requests')+'/'+candidate.id);
   if(request.status!=='draft'||request.created_by!==actor.id)continue;
   let used=false;
   for(const saved of request.rows){if(JSON.stringify(saved.before)===JSON.stringify(saved.after))continue;const key=monthlyDraftKey(saved),row=byKey.get(key);if(!row||monthlyDraftRows.has(key))continue;
    if(row.revision!==saved.baseRevision){conflicts++;continue;}
    if(saved.after.length!==row.values.length)throw Error('اختلفت خانات الدرجات عن المسودة؛ افتح الطلب للمراجعة.');
    row.values=[...saved.after];monthlyDraftRows.set(key,request);used=true;
   }
   if(used){monthlyDraftRequests.set(request.id,request);monthlyRequest??=request;submitted||=!!request.submitted_at;}
  }
  if(monthlyRequest)$('monthly-request-reason').value=monthlyRequest.reason;
  renderMonthly();monthlyDirty=false;monthlyDraftReady=!conflicts&&!submitted;
  if(conflicts)monthlyMessage('توجد مسودة تتعارض مع درجات معتمدة أحدث؛ افتح قائمة الطلبات للمراجعة قبل الإدخال.',true);
  else if(submitted)monthlyMessage('مسودة محفوظة أُرسلت للمراجعة؛ التعديل متوقف حتى مراجعة المسؤول.');
  else if(monthlyDraftRows.size)monthlyMessage('المعروض بالرصاصي مسودة محفوظة — غير معتمدة. التعديل يُحفظ في الطلب نفسه.');
 }catch(e){monthlyMessage('تعذر استعادة المسودات؛ أعد عرض الطلاب قبل الإدخال: '+e.message,true);}
 finally{monthlyLock(false);if(!monthlyDraftReady){$('monthly-save').disabled=true;for(const input of $('monthly-table').querySelectorAll('input'))input.disabled=true;}}
}
const previousMonthlyLoad=$('monthly-load').onclick;
$('monthly-load').onclick=async()=>{const before=monthlyData;await previousMonthlyLoad();if(monthlyData&&monthlyData!==before)await restoreMonthlyDrafts();};
const previousTermLoad=loadTerm;loadTerm=async term=>{await previousTermLoad(term);termRequest=null;};
saveMonthlyAutomatically=async function(approveImmediately=false){
 approveImmediately=approveImmediately===true&&delegatedCapability('grades.direct');
 if(monthlySaving){await monthlySaving;if(!approveImmediately)return;}
 if(monthlyBusy||!monthlyDraftReady||!monthlyData||!monthlySelection||(!monthlyPendingRows().length&&!(approveImmediately&&monthlyDraftRows.size)))return Promise.resolve();
 const work=async()=>{try{while(true){
  const changed=monthlyPendingRows(),rows=[...changed];if(approveImmediately)for(const row of monthlyData.rows)if(monthlyDraftRows.has(monthlyDraftKey(row))&&!rows.some(r=>monthlyDraftKey(r)===monthlyDraftKey(row)))rows.push({...row,values:[...row.values]});if(!rows.length){monthlyDirty=false;return true;}monthlyDirty=true;monthlyMessage(approveImmediately?'جارٍ الحفظ والاعتماد…':'جارٍ حفظ المسودة…');
  const batches=new Map();for(const row of rows){const request=monthlyDraftRows.get(monthlyDraftKey(row))||monthlyRequest;const id=request?.id||'';if(!batches.has(id))batches.set(id,{request,rows:[]});batches.get(id).rows.push(row);}
  for(const batch of batches.values()){
   const request=monthlyDraftRequests.get(batch.request?.id)||batch.request;
   const result=await api(directoryPath('grade-requests'),{method:'POST',body:{id:request?.id,revision:request?.revision,kind:'monthly',approveImmediately,month:monthlySelection.month,reason:request?.reason||$('monthly-request-reason').value,rows:batch.rows.map(r=>({enrollmentId:r.enrollmentId,subjectName:r.subjectName||monthlySelection.subjectName,revision:r.revision,values:[...r.values]}))}});
   if(approveImmediately&&result.status!=='posted'){monthlyDirty=false;monthlyMessage('لا توجد درجات مختلفة لاعتمادها.');return true;}monthlyRequest=result.status==='posted'?null:result;monthlyDraftRequests.set(result.id,result);
   for(const [key,prior] of monthlyDraftRows)if(prior.id===result.id)monthlyDraftRows.set(key,result);
   for(const sent of batch.rows){const row=monthlyData.rows.find(r=>monthlyDraftKey(r)===monthlyDraftKey(sent));row.values=[...sent.values];if(result.status==='posted'){row.revision=result.rows.find(r=>monthlyDraftKey(r)===monthlyDraftKey(row))?.postedRevision??row.revision;monthlyDraftRows.delete(monthlyDraftKey(row));}else monthlyDraftRows.set(monthlyDraftKey(row),result);}
  }
  monthlyDirty=monthlyPendingRows().length>0;markMonthlyDrafts();monthlyMessage(approveImmediately?'تم حفظ الدرجات واعتمادها.':'تم حفظ المسودة — غير معتمدة. الدرجات الرسمية لم تتغير.');
 }}catch(e){monthlyDirty=true;monthlyMessage('لم تُحفظ المسودة: '+e.message,true);return false;}finally{monthlySaving=null;}};
 monthlySaving=work();return monthlySaving;
};


saveTerm=async function(){if(termSaving)return termSaving;if(termBusy)return false;if(!termPending().length)return true;const work=async()=>{try{while(true){const rows=termPending();if(!rows.length)return true;$('term-message').textContent='جارٍ حفظ المسودة…';const result=await api(directoryPath('grade-requests'),{method:'POST',body:{id:termRequest?.id,revision:termRequest?.revision,kind:'term',term:termSelection.term,reason:$('term-request-reason').value,rows:rows.map(row=>({enrollmentId:termStudent?termStudent.enrollment_id:row.enrollmentId,subjectName:termStudent?row.subjectName:termSelection.subjectName,revision:row.revision,values:[row.mark]}))}});termRequest=result;for(const row of rows){const found=termData.rows.find(r=>(termStudent||r.enrollmentId===row.enrollmentId)&&(r.subjectName||r.name)===row.subjectName);if(found)found.mark=row.mark;}$('term-message').textContent='تم حفظ مسودة الطلب رقم '+result.number+'؛ افتح الطلب لترحيله.';}}catch(e){$('term-message').textContent='لم تُحفظ المسودة: '+e.message;return false;}finally{termSaving=null;}};termSaving=work();return termSaving;};
const previousTermDiscard=termDiscard;termDiscard=async()=>{if(termSaving)await termSaving;return previousTermDiscard();};
$('monthly-save').textContent='حفظ';$('term-save').textContent='حفظ';$('monthly-form').onsubmit=async e=>{e.preventDefault();const direct=delegatedCapability('grades.direct');const saved=await saveMonthlyAutomatically(direct);if(saved!==false&&!monthlyPendingRows().length){if(direct){await $('monthly-load').onclick();if(monthlyDraftReady)monthlyMessage('الدرجات المعروضة محفوظة ومعتمدة.');}else monthlyMessage(monthlyRequest?'تم حفظ الطلب رقم '+monthlyRequest.number+' كمسودة، بانتظار مراجعة المدير وترحيله.':'لا توجد تعديلات جديدة لحفظها.');}};$('term-save').onclick=async()=>{if(await saveTerm())$('term-message').textContent=termRequest?'تم حفظ الطلب رقم '+termRequest.number+' كمسودة، بانتظار مراجعة المدير وترحيله.':'لا توجد تعديلات جديدة لحفظها.';};
$('monthly-table').addEventListener('focusout',event=>{if(event.target.tagName==='INPUT')saveMonthlyAutomatically();});$('term-table').addEventListener('focusout',event=>{if(event.target.tagName==='INPUT')saveTerm();});
let gradeRequestCurrent=null,gradeRequestSaving=null,gradeRequestBusy=false,gradeRequestRows=[];
const gradeStatus={draft:'مسودة',posted:'تم الترحيل',reverted:'تم التراجع',cancelled:'ملغى'};
function gradeRequestNeedsReview(row){return row.awaitingReview??(row.status==='draft'&&!!row.submitted_at);}
function gradeRequestStatusLabel(row){return gradeRequestNeedsReview(row)?'بانتظار المراجعة والاعتماد':gradeStatus[row.status];}
function gradeRequestMatchesStatus(row,status){return !status||(status==='review'?gradeRequestNeedsReview(row):status==='unsubmitted'?row.status==='draft'&&!gradeRequestNeedsReview(row):row.status===status);}
function gradeManager(){return ['school_admin','branch_manager'].includes(actor?.role);}
function gradeCanEdit(){return gradeRequestCurrent?.status==='draft'&&!gradeRequestCurrent.submitted_at&&(gradeManager()||gradeRequestCurrent.created_by===actor?.id);}
async function openGradeRequests(id=null,status='draft'){
 if(schoolPage==='grade-requests'&&!(await gradeRequestCanLeave()))return;
 await navigateSchool('grade-requests');if(schoolPage!=='grade-requests')return;
 gradeRequestCurrent=null;$('grade-request-detail').hidden=true;$('grade-request-list-view').hidden=false;$('grade-request-message').textContent='';
 $('grade-request-status').value=status;$('grade-request-search').value='';
 await refreshGradeRequests();if(id)await loadGradeRequest(id);document.querySelector('#workspace>main').scrollTop=0;
}
let gradeRequestListSequence=0;
async function refreshGradeRequests(){const sequence=++gradeRequestListSequence,status=$('grade-request-status').value,scope=JSON.stringify([actor?.id,workspaceContext]);try{const data=await api(directoryPath('grade-requests')+(status==='review'?'?status=review':status===''?'?status=all':''));if(sequence!==gradeRequestListSequence||status!==$('grade-request-status').value||scope!==JSON.stringify([actor?.id,workspaceContext]))return;gradeRequestRows=data.rows;renderGradeRequestList();}catch(e){if(sequence===gradeRequestListSequence)$('grade-request-message').textContent=e.message;}}
function renderGradeRequestList(){
 const status=$('grade-request-status').value,q=$('grade-request-search').value.trim().toLocaleLowerCase();
 const rows=gradeRequestRows.filter(r=>gradeRequestMatchesStatus(r,status)&&(!q||[r.number,r.createdByName,r.reason].join(' ').toLocaleLowerCase().includes(q)));
 const table=document.createElement('table');table.className='accounts-table';const header=table.createTHead().insertRow();
 for(const label of ['الطلب','الموظف','تاريخ الحفظ','الصف والشعبة','النوع / الفترة','رقم المادة','الحالة','السبب','التغييرات','التفاصيل']){const th=document.createElement('th');th.textContent=label;header.append(th);}
 const body=table.createTBody();
 for(const row of rows){const tr=body.insertRow();tr.dataset.requestId=row.id;
  for(const value of [row.number,row.createdByName,new Date(row.updated_at).toLocaleString('ar'),(row.sections||[]).map(gradeReviewSection).filter(Boolean).join('، ')||'—',(row.kind==='monthly'?'شهري ':'فصلي ')+row.period_key,(row.subjects||[]).map(subject=>subject.number??'—').join('، ')||'—',gradeRequestStatusLabel(row),row.reason,row.count])tr.insertCell().textContent=value;
  tr.cells[3].title=(row.sections||[]).map(section=>[section.grade,section.section].filter(Boolean).join(' / ')).join('، ');
  tr.cells[5].title=(row.subjects||[]).map(subject=>(subject.number??'—')+' — '+subject.name).join('، ');
  const button=document.createElement('button');button.type='button';button.textContent=row.status==='posted'?'عرض المرحّل':row.status==='draft'?(gradeRequestNeedsReview(row)?'مراجعة واعتماد':'استكمال المسودة'):'عرض التفاصيل';button.onclick=()=>loadGradeRequest(row.id);tr.insertCell().append(button);
 }
 $('grade-requests-list').replaceChildren(table);if(!rows.length){const empty=document.createElement('p');empty.textContent='لا توجد طلبات مطابقة.';$('grade-requests-list').append(empty);}
}
async function loadGradeRequest(id){try{if(!(await gradeRequestCanLeave()))return;const request=await api(directoryPath('grade-requests')+'/'+id);gradeRequestCurrent=request;$('grade-request-list-view').hidden=true;$('grade-request-message').textContent='';renderGradeRequest();document.querySelector('#workspace>main').scrollTop=0;}catch(e){$('grade-request-message').textContent=e.message;}}
function gradeReviewSection(row){
 const numeric=['تمهيدي','أول','ثاني','ثالث','رابع','خامس','سادس','سابع','ثامن','تاسع','أول ثانوي','ثاني ثانوي','ثالث ثانوي'];
 const raw=String(row.grade??'').trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632));
 const code=/^(\d{1,2})(?:S|L)?$/.exec(raw);
 const words={'التمهيدي':'تمهيدي','الأول':'أول','الاول':'أول','الثاني':'ثاني','الثالث':'ثالث','الرابع':'رابع','الخامس':'خامس','السادس':'سادس','السابع':'سابع','الثامن':'ثامن','التاسع':'تاسع','الثانوي':'ثانوي'};
 const label=code&&numeric[Number(code[1])]?numeric[Number(code[1])]:raw.split(/\s+/).filter(w=>!['الصف','الابتدائي','ابتدائي','الأساسي','الاساسي','أساسي','العلمي','علمي','الأدبي','الادبي','أدبي'].includes(w)).map(w=>words[w]||w).join(' ');
 return [label,row.section].filter(Boolean).join(' ');
}
function renderGradeRequest(){
 const request=gradeRequestCurrent,editable=gradeCanEdit();$('grade-request-detail').hidden=false;
 $('grade-request-title').textContent='طلب رقم '+request.number+' · '+request.createdByName+' · '+gradeRequestStatusLabel(request);
 $('grade-request-meta').textContent='أنشأه: '+request.createdByName+' · '+new Date(request.created_at).toLocaleString('ar')+(request.postedByName?' · رحّله: '+request.postedByName:'')+(request.revertedByName?' · تراجع عنه: '+request.revertedByName+' · '+request.reversal_reason:'');
 $('grade-request-reason').value=request.reason;$('grade-request-reason').disabled=!editable;
 const table=document.createElement('table');table.className='accounts-table';const header=table.createTHead().insertRow();
 for(const label of ['م','الطالب','الصف والشعبة','المادة','قبل التعديل',request.status==='posted'?'الدرجات المرحّلة':'التعديل المقترح']){const th=document.createElement('th');th.textContent=label;header.append(th);}
 const body=table.createTBody();for(const [index,row] of request.rows.entries()){
  const tr=body.insertRow();tr.dataset.index=index;const sequence=tr.insertCell();sequence.className='grade-review-sequence';sequence.textContent=index+1;tr.insertCell().textContent=row.name;const section=tr.insertCell();section.textContent=gradeReviewSection(row);section.title=row.grade+' / '+row.section;tr.insertCell().textContent=row.subjectName;
  for(const [kind,values] of [['before',row.before],['proposed',row.after]]){
   const cell=tr.insertCell();cell.className='grade-comparison-cell';const fields=document.createElement('div');fields.className='grade-comparison-values';cell.append(fields);
   for(const [i,value] of values.entries()){
    const label=document.createElement('label');label.textContent=row.labels[i];const input=document.createElement('input');input.value=value??'';
    if(kind==='before'){input.type='text';input.readOnly=true;input.tabIndex=-1;input.dataset.gradeBefore='';input.setAttribute('aria-label',row.name+' — قبل التعديل — '+row.labels[i]);}
    else{input.type='number';input.min=0;input.max=row.limits[i];input.step=1;input.disabled=!editable;input.dataset.gradeProposed='';input.setAttribute('aria-label',row.name+' '+row.labels[i]);input.onchange=()=>saveGradeRequestEditor();}
    label.append(input);fields.append(label);
   }
  }
 }
 $('grade-request-rows').replaceChildren(table);$('grade-request-save').hidden=!editable;$('grade-request-cancel').hidden=!editable&&!(gradeManager()&&request.status==='draft'&&request.submitted_at);$('grade-request-cancel').textContent=request.submitted_at?'رفض الطلب':'إلغاء المسودة';
 $('grade-request-post').hidden=request.status!=='draft'||!gradeManager()||(request.request_origin==='teacher'&&!request.submitted_at);$('grade-request-revert').hidden=request.status!=='posted'||!gradeManager();$('grade-reversal-label').hidden=request.status!=='posted'||!gradeManager();$('grade-reversal-reason').value='';
 lockGradeRequest(false);
}
function gradeEditorValues(){return [...$('grade-request-rows').querySelectorAll('tbody tr')].map(tr=>{const row=gradeRequestCurrent.rows[Number(tr.dataset.index)];return {enrollmentId:row.enrollmentId,subjectName:row.subjectName,revision:row.baseRevision,values:[...tr.querySelectorAll('input[data-grade-proposed]')].map(input=>input.value===''?null:Number(input.value))};});}
function gradeEditorDirty(){if(!gradeCanEdit()||$('grade-request-detail').hidden)return false;return $('grade-request-reason').value!==gradeRequestCurrent.reason||JSON.stringify(gradeEditorValues().map(r=>r.values))!==JSON.stringify(gradeRequestCurrent.rows.map(r=>r.after));}
async function saveGradeRequestEditor(){
 if(gradeRequestSaving)return gradeRequestSaving;if(!gradeEditorDirty())return true;
 gradeRequestSaving=(async()=>{try{while(gradeEditorDirty()){
  if([...$('grade-request-rows').querySelectorAll('input[data-grade-proposed]')].some(input=>!input.checkValidity()))throw Error('راجع الدرجات وحدودها قبل الحفظ.');
  gradeRequestCurrent=await api(directoryPath('grade-requests')+'/'+gradeRequestCurrent.id,{method:'POST',body:{revision:gradeRequestCurrent.revision,reason:$('grade-request-reason').value,rows:gradeEditorValues()}});
 }$('grade-request-message').textContent='تم حفظ الطلب رقم '+gradeRequestCurrent.number+' كمسودة، بانتظار مراجعة المدير وترحيله.';return true;
 }catch(e){$('grade-request-message').textContent='لم يتم الحفظ: '+e.message;return false;}finally{gradeRequestSaving=null;if(!gradeRequestBusy)lockGradeRequest(false);}})();return gradeRequestSaving;
}
async function gradeRequestCanLeave(){if(gradeRequestBusy)return false;if(gradeRequestSaving&&!(await gradeRequestSaving))return false;return gradeEditorDirty()?saveGradeRequestEditor():true;}
function lockGradeRequest(busy){
 for(const button of $('grade-request-detail').querySelectorAll('button'))button.disabled=busy;
 for(const input of $('grade-request-rows').querySelectorAll('input[data-grade-proposed]'))input.disabled=busy||!gradeCanEdit();$('grade-request-reason').disabled=busy||!gradeCanEdit();$('grade-reversal-reason').disabled=busy;
 if(!busy)$('grade-request-post').disabled=!gradeRequestCurrent?.rows.some(r=>JSON.stringify(r.before)!==JSON.stringify(r.after));
}
async function actOnGradeRequest(action){
 if(gradeRequestBusy)return;gradeRequestBusy=true;lockGradeRequest(true);
 try{
  if(gradeRequestSaving&&!(await gradeRequestSaving))return;
  if(action==='post'&&!(await saveGradeRequestEditor()))return;
  gradeRequestCurrent=await api(directoryPath('grade-requests')+'/'+gradeRequestCurrent.id+'/'+action,{method:'POST',body:{revision:gradeRequestCurrent.revision,reason:$('grade-reversal-reason').value}});
  if(monthlyRequest?.id===gradeRequestCurrent.id)monthlyRequest=null;if(termRequest?.id===gradeRequestCurrent.id)termRequest=null;
  renderGradeRequest();await refreshGradeRequests();$('grade-request-message').textContent=action==='post'?'تم ترحيل الطلب واعتماد الدرجات رسميًا. يمكنك الرجوع للقائمة لمراجعة الطلب التالي.':action==='revert'?'تمت استعادة الدرجات السابقة والاحتفاظ بسجل الطلب.':'تم إلغاء المسودة.';
 }catch(e){$('grade-request-message').textContent=e.message;}finally{gradeRequestBusy=false;lockGradeRequest(false);}
}
for(const action of ['post','revert','cancel'])$('grade-request-'+action).onclick=()=>actOnGradeRequest(action);
$('grade-request-reason').onchange=()=>{if(!gradeRequestBusy)saveGradeRequestEditor();};$('grade-request-save').onclick=saveGradeRequestEditor;
$('grade-request-status').onchange=refreshGradeRequests;$('grade-request-search').oninput=renderGradeRequestList;
$('grade-requests-nav').onclick=()=>openGradeRequests();$('grade-requests-open').onclick=()=>openGradeRequests();$('grade-requests-refresh').onclick=refreshGradeRequests;
$('grade-requests-close').onclick=()=>navigateSchool('academic');
$('grade-request-back').onclick=async()=>{if(!(await gradeRequestCanLeave()))return;gradeRequestCurrent=null;$('grade-request-detail').hidden=true;$('grade-request-list-view').hidden=false;$('grade-request-message').textContent='';await refreshGradeRequests();};
$('monthly-request-open').onclick=async()=>{await saveMonthlyAutomatically();if(monthlyPendingRows().length)return;await openGradeRequests();};
$('term-request-open').onclick=async()=>{if(await saveTerm())await openGradeRequests();};
window.addEventListener('beforeunload',event=>{if(gradeRequestSaving||termSaving||gradeEditorDirty()){event.preventDefault();event.returnValue='';}});
