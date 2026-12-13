'use strict';
// Roles govern server access. This screen explains the current policy and assigns
// teacher scope; it does not grant access by showing a menu item.
let teacherDraft=null,teacherData=null,teacherDirty=false,teacherBusy=false,teacherRows=[],teacherAssignments=[],assignmentDirty=false,assignmentBusy=false;
const roleAccessRows=[
 ['مدير النظام','جميع فروع المدرسة','إدارة المستخدمين والأدوار والإعدادات والطلاب والدرجات والاعتماد والحسابات'],
 ['مدير المدرسة / الفرع','فرعه فقط','إدارة الطلاب والوثائق والدرجات والكنترول؛ مراجعة واعتماد طلبات الدرجات؛ إدارة مستخدمي الفرع بتفويض'],
 ['المعلم','صفوفه ومواده المسندة في السنة المختارة','عرض وإدخال درجات في مسودات وإرسالها للمراجعة؛ دون اعتماد أو طباعة أو وصول للحسابات'],
 ['الوكيل','فرعه فقط','استعراض الطلاب وأولياء الأمور ومتابعة الوثائق؛ دون تعديل أو اعتماد أو صلاحيات مالية'],
 ['المحاسب العام / محاسب الفرع','المدرسة / الفرع حسب الدور','الحسابات والسندات والتقارير المالية واستعراض الطلاب؛ دون تعديل درجات أو إدارة مستخدمين'],
 ['إداري','فرعه فقط','استعراض بيانات الطلاب وأولياء الأمور ومتابعة الملفات والوثائق؛ دون تعديل أو اعتماد أو صلاحيات مالية'],
 ['شؤون الطلاب','فرعه فقط','تسجيل وتعديل الطلاب والقيد والوثائق؛ إدخال طلبات الدرجات دون اعتماد نهائي']
];
const roleOriginalSystem=renderSystemOverview;
renderSystemOverview=async function(tab){
 if(tab==='role-access'){
  ++systemGroupRequest;const root=$('system-overview');root.replaceChildren();const title=document.createElement('h2');title.textContent='الأدوار وصلاحيات الوصول';root.append(title);const wrap=document.createElement('div');wrap.className='sheet-scroll';const table=reportTable(['الدور','النطاق','الصلاحيات الحالية'],roleAccessRows);table.classList.add('workspace-sheet','role-policy-table');wrap.append(table);root.append(wrap);return;
 }
 if(tab==='teacher-assignments')return renderTeacherAssignments();
 if(tab==='teacher-grades')return renderTeacherWorkspace();
 return roleOriginalSystem(tab);
};
async function renderTeacherAssignments(){
 const request=++systemGroupRequest,root=$('system-overview');root.innerHTML='<h2>صفوف المعلمين وموادهم</h2><p role="status">جارٍ التحميل…</p>';
 try{let data=await api(directoryPath('teacher-assignments'));if(request!==systemGroupRequest||schoolPage!=='system-overview')return;
 root.innerHTML='<h2>صفوف المعلمين وموادهم</h2><div class="role-toolbar"><label>المعلم<select id="teacher-assignee"></select></label><button id="teacher-assignment-save">حفظ التوزيع</button><span id="teacher-assignment-message" role="status"></span></div><div class="sheet-scroll" id="teacher-assignment-table"></div>';
 receiptOptions('teacher-assignee',data.teachers.map(t=>({id:t.id,name:t.name})));assignmentDirty=false;let selected=$('teacher-assignee').value;
 const draw=()=>{const table=reportTable(['إتاحة','الصف','الشعبة','المادة'],[]),body=table.createTBody();table.classList.add('workspace-sheet');data.options.forEach((o,i)=>{const tr=body.insertRow(),check=document.createElement('input');check.type='checkbox';check.dataset.index=i;check.setAttribute('aria-label',o.gradeCode+' '+classLabels.section(o.section)+' '+o.subjectName);check.checked=data.rows.some(r=>r.user_id===selected&&r.section_id===o.sectionId&&r.subject_name===o.subjectName);check.onchange=()=>{assignmentDirty=true;};tr.insertCell().append(check);for(const value of [o.gradeCode,classLabels.section(o.section),o.subjectName])tr.insertCell().textContent=value;});$('teacher-assignment-table').replaceChildren(table);$('teacher-assignment-save').disabled=!selected;};draw();
 $('teacher-assignee').onchange=()=>{if(assignmentDirty&&!confirm('تجاهل تغييرات توزيع المعلم غير المحفوظة؟')){$('teacher-assignee').value=selected;return;}selected=$('teacher-assignee').value;assignmentDirty=false;draw();};
 $('teacher-assignment-save').onclick=async()=>{const button=$('teacher-assignment-save');button.disabled=true;assignmentBusy=true;try{data=await api(directoryPath('teacher-assignments'),{method:'POST',body:{userId:selected,token:data.token,rows:[...root.querySelectorAll('input:checked')].map(c=>data.options[Number(c.dataset.index)])}});assignmentDirty=false;draw();$('teacher-assignment-message').textContent='تم حفظ نطاق المعلم وتسجيل التغيير.';}catch(e){$('teacher-assignment-message').textContent=e.message;}finally{assignmentBusy=false;button.disabled=!selected;}};
 if(!data.teachers.length)$('teacher-assignment-message').textContent='أضف حساب المعلم في الفرع الحالي من المستخدمين والصلاحيات أولًا.';
 }catch(e){if(request===systemGroupRequest)root.textContent=e.message;}
}
function teacherValues(){return teacherRows.map((row,i)=>({...row,values:[...document.querySelectorAll('#teacher-grade-table input[data-row="'+i+'"]')].map(c=>c.value===''?null:Number(c.value))}));}
function drawTeacherGrades(data,request=null){
 teacherData=data;teacherDraft=request;teacherRows=data.rows;teacherDirty=false;const locked=!!request&&(request.status!=='draft'||!!request.submitted_at);
 const table=reportTable(['م','اسم الطالب',...data.labels],[]);table.classList.add('workspace-sheet');const body=table.createTBody();
 data.rows.forEach((row,i)=>{const tr=body.insertRow();tr.insertCell().textContent=i+1;tr.insertCell().textContent=row.name;row.values.forEach((value,j)=>{const input=document.createElement('input');input.type='number';input.min=0;input.max=data.limits[j];input.step=1;input.value=value??'';input.dataset.row=i;input.disabled=locked;input.setAttribute('aria-label',row.name+' '+data.labels[j]);input.oninput=()=>{teacherDirty=true;};tr.insertCell().append(input);});});
 $('teacher-grade-table').replaceChildren(table);$('teacher-reason').value=request?.reason||'رصد درجات';$('teacher-reason').disabled=locked;$('teacher-save').disabled=locked||!data.rows.length;$('teacher-submit').disabled=locked||!data.rows.length;
 $('teacher-message').textContent=request?'الطلب '+request.number+' — '+(request.submitted_at&&request.status==='draft'?'بانتظار مراجعة المسؤول':gradeStatus[request.status]):'الدرجات المعروضة رسمية؛ التعديلات تُحفظ في طلب مستقل للمراجعة.';
}
async function teacherSave(submit=false){
 if(teacherBusy||!teacherData)return;teacherBusy=true;const controls=[...$('system-overview').querySelectorAll('button,select,input')];controls.forEach(c=>c.disabled=true);
 try{if([...$('teacher-grade-table').querySelectorAll('input')].some(c=>!c.checkValidity()))throw Error('راجع الدرجات وحدودها');
 const body={id:teacherDraft?.id,revision:teacherDraft?.revision,kind:teacherDraft?.kind||teacherSelection.kind,month:teacherDraft?.period_key||teacherSelection.key,term:teacherDraft?.period_key||teacherSelection.key,reason:$('teacher-reason').value,rows:teacherValues()};
 if(!teacherDraft||teacherDirty)teacherDraft=await api(directoryPath('grade-requests'),{method:'POST',body});
 teacherDirty=false;
 if(submit)teacherDraft=await api(directoryPath('grade-requests')+'/'+teacherDraft.id+'/submit',{method:'POST',body:{revision:teacherDraft.revision}});
 drawTeacherGrades({...teacherData,rows:teacherDraft.rows.map(r=>({...r,revision:r.baseRevision,values:r.after}))},teacherDraft);await loadTeacherRequests();
 }catch(e){$('teacher-message').textContent='لم تكتمل العملية: '+e.message;}finally{teacherBusy=false;controls.forEach(c=>c.disabled=false);const locked=teacherDraft&&(teacherDraft.status!=='draft'||teacherDraft.submitted_at);$('teacher-reason').disabled=!!locked;for(const input of $('teacher-grade-table').querySelectorAll('input'))input.disabled=!!locked;$('teacher-save').disabled=!!locked||!teacherRows.length;$('teacher-submit').disabled=!!locked||!teacherRows.length;}
}
async function loadTeacherRequests(){
 const data=await api(directoryPath('grade-requests'));const table=reportTable(['رقم الطلب','الفترة','الحالة','المراجعة'],[]),body=table.createTBody();table.classList.add('workspace-sheet');
 for(const row of data.rows){const tr=body.insertRow();for(const v of [row.number,(row.kind==='monthly'?'شهري ':'فصلي ')+row.period_key,row.submitted_at&&row.status==='draft'?'بانتظار المسؤول':gradeStatus[row.status]])tr.insertCell().textContent=v;const button=document.createElement('button');button.textContent='عرض';button.onclick=async()=>{if(teacherDirty&&!confirm('تجاهل التعديلات غير المحفوظة؟'))return;try{const r=await api(directoryPath('grade-requests')+'/'+row.id);drawTeacherGrades({labels:r.rows[0]?.labels||[],limits:r.rows[0]?.limits||[],rows:r.rows.map(x=>({...x,revision:x.baseRevision,values:x.after}))},r);}catch(e){$('teacher-message').textContent=e.message;}};tr.insertCell().append(button);}$('teacher-requests').replaceChildren(table);
}
async function renderTeacherWorkspace(){
 const request=++systemGroupRequest,root=$('system-overview');root.innerHTML='<h2>درجات صفوفي وموادي</h2><p>جارٍ التحميل…</p>';teacherDraft=null;teacherData=null;teacherRows=[];teacherDirty=false;
 try{const options=await api(directoryPath('teacher-workspace'));if(request!==systemGroupRequest||schoolPage!=='system-overview')return;teacherAssignments=options.assignments;
 root.innerHTML='<h2>درجات صفوفي وموادي</h2><div class="role-toolbar"><label>الصف والشعبة والمادة<select id="teacher-selection"></select></label><label>النوع<select id="teacher-kind"><option value="monthly">شهري</option><option value="term">اختبار فصلي</option></select></label><label>الفترة<select id="teacher-period"></select></label><button id="teacher-load">عرض الدرجات</button></div><p id="teacher-message" role="status"></p><div class="sheet-scroll" id="teacher-grade-table"></div><div class="role-toolbar"><label>وصف الإدخال أو سبب التصحيح<input id="teacher-reason" maxlength="500" value="رصد درجات"></label><button id="teacher-save" disabled>حفظ المسودة</button><button id="teacher-submit" disabled>إرسال للمراجعة</button></div><h3>طلباتي</h3><div class="sheet-scroll" id="teacher-requests"></div>';
 receiptOptions('teacher-selection',teacherAssignments.map((a,i)=>({id:String(i),name:a.gradeCode+' '+classLabels.section(a.section)+' — '+a.subjectName})));
 const periods=()=>receiptOptions('teacher-period',Array.from({length:$('teacher-kind').value==='monthly'?6:2},(_,i)=>({id:String(i+1),name:String(i+1)})));periods();$('teacher-kind').onchange=periods;
 $('teacher-load').onclick=async()=>{if(teacherDirty&&!confirm('تجاهل التعديلات غير المحفوظة؟'))return;const selection=teacherAssignments[Number($('teacher-selection').value)];if(!selection)return;try{const data=await api(directoryPath('teacher-workspace'),{method:'POST',body:{...selection,kind:$('teacher-kind').value,key:$('teacher-period').value}});teacherSelection={kind:$('teacher-kind').value,key:$('teacher-period').value};drawTeacherGrades(data);}catch(e){$('teacher-message').textContent=e.message;}};
 $('teacher-reason').oninput=()=>{teacherDirty=true;};$('teacher-save').onclick=()=>teacherSave();$('teacher-submit').onclick=()=>teacherSave(true);
 if(!teacherAssignments.length){$('teacher-load').disabled=true;$('teacher-message').textContent='لم تُسند لك صفوف ومواد في هذا الفرع والعام. راجع مدير النظام.';}
 await loadTeacherRequests();
 }catch(e){if(request===systemGroupRequest)root.textContent=e.message;}
}
let teacherSelection=null;
function roleCanLeave(){if(assignmentBusy||teacherBusy)return false;if(assignmentDirty&&!confirm('تجاهل توزيع المعلمين غير المحفوظ؟'))return false;if(teacherDirty&&!confirm('تجاهل درجات الطلب غير المحفوظة؟'))return false;assignmentDirty=false;teacherDirty=false;return true;}
const rolesOriginalOpenTab=openWorkspaceTab;openWorkspaceTab=async function(group,tab){if(!roleCanLeave())return;return rolesOriginalOpenTab(group,tab);};
const rolesOriginalShow=showWorkspace;showWorkspace=async function(session){await rolesOriginalShow(session);document.body.classList.toggle('teacher-role',actor?.role==='teacher');if(actor?.role==='teacher'&&!session.mustChangePassword)await openWorkspaceTab('school','teacher-grades');};
const rolesOriginalNavigate=navigateSchool;navigateSchool=async function(page){if(!roleCanLeave())return;return rolesOriginalNavigate(page);};
window.addEventListener('beforeunload',e=>{if(teacherDirty||teacherBusy||assignmentDirty||assignmentBusy){e.preventDefault();e.returnValue='';}});
