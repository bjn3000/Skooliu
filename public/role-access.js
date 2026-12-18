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
 const request=++systemGroupRequest,root=$('system-overview'),url=directoryPath('teacher-assignments');
 const active=()=>request===systemGroupRequest&&schoolPage==='system-overview';
 root.innerHTML='<h2>صفوف المعلمين وموادهم</h2><p role="status">جارٍ التحميل…</p>';
 try{
  let data=await api(url);if(!active())return;
  root.innerHTML=`<div id="teacher-duty">
   <header><h2>صفوف المعلمين وموادهم</h2><button type="button" id="teacher-assignment-save" disabled>حفظ التوزيع</button></header>
   <div class="ahmed-tools">
    <label>المصدر<select id="duty-source"><option value="staff">سجل الموظفين</option><option value="login">حسابات الدخول</option></select></label>
    <label>القسم<select id="duty-department"><option value="boys">البنين</option><option value="girls">البنات</option></select></label>
    <label>بحث المعلم<input id="duty-search" type="search" autocomplete="off" placeholder="اسم المعلم"></label>
    <label>المعلم<select id="teacher-assignee"></select></label>
   </div>
   <p><strong id="duty-selected"></strong> <span id="duty-note"></span></p>
   <div id="duty-link" hidden>
    <div class="ahmed-tools">
     <label>بحث الحساب<input id="duty-login-search" type="search" autocomplete="off" placeholder="الاسم أو رقم المستخدم"></label>
     <label>حساب دخول المعلم<select id="duty-login" aria-describedby="duty-link-note"></select></label>
    </div>
    <p id="duty-link-note" role="status"></p>
   </div>
   <div class="ahmed-tools">
    <label>الصف<select id="duty-grade"></select></label>
    <label>الشعبة<select id="duty-section"></select></label>
    <label>المادة<select id="duty-subject"></select></label>
    <span id="duty-count"></span>
   </div>
   <p id="teacher-assignment-message" role="status"></p>
   <div class="ahmed-table" id="teacher-assignment-table" tabindex="0" aria-label="الشعب والمواد"></div>
  </div>`;
  const source=$('duty-source'),dept=$('duty-department'),query=$('duty-search'),teacher=$('teacher-assignee');
  const grade=$('duty-grade'),section=$('duty-section'),subject=$('duty-subject'),area=$('teacher-assignment-table');
  const save=$('teacher-assignment-save'),status=$('teacher-assignment-message');
  let mode='staff',department='boys',selected='',options=[],checked=new Set(),original=new Set();
  const staff=()=>mode==='staff';
  const linkBox=$('duty-link'),login=$('duty-login'),search=$('duty-login-search'),note=$('duty-link-note');
  const people=()=>staff()?data.staff.filter(t=>[department,'both'].includes(t.department)):data.teachers.filter(t=>!t.managed);
  let linked='',picked='';
  const loginLabel=t=>t.name+' · '+t.loginNumber;
  function fillAccounts(){
   const matches=ahmedMatcher(search.value);
   const accounts=data.teachers.filter(t=>t.loginNumber&&(!t.staffId||t.staffId===selected));
   const filtered=accounts.filter(t=>matches(t.name,t.loginNumber));
   const pairs=accounts.filter(t=>t.id===picked||filtered.includes(t)).map(t=>[t.id,loginLabel(t)]);
   if(picked&&!pairs.some(([id])=>id===picked))pairs.push([picked,'حساب غير نشط']);
   fill(login,pairs,linked?'فك ارتباط الحساب':'بدون حساب دخول',picked);
   search.disabled=login.disabled=!accounts.length&&!linked;
   if(!accounts.length&&!linked)note.textContent='لا يوجد حساب متاح. أضف حسابًا بدور معلم في هذا الفرع من «المستخدمون والصلاحيات».';
   else if(search.value&&!filtered.length)note.textContent='لا يوجد حساب مطابق. لم يتغير الاختيار.';
   else if(linked&&!picked)note.textContent='سيتوقف الرصد بهذا الحساب عند الحفظ.';
   else if(picked)note.textContent='يعتمد الحساب على تكليفات هذا الموظف فقط في كل عام دراسي. لن تُضاف تكليفات الحساب اليدوية.';
   else note.textContent='اختياري. اختر حسابًا نشطًا بدور معلم، ثم اضغط «حفظ التوزيع».';
   return filtered;
  }
  login.onchange=()=>{picked=login.value;search.value='';fillAccounts();status.textContent='';update();};
  search.oninput=fillAccounts;
  search.onkeydown=e=>{
   if(e.key!=='Enter')return;
   e.preventDefault();const matches=fillAccounts();
   if(matches.length===1){login.value=matches[0].id;login.onchange();}
   else if(matches.length)login.focus();
  };
  const key=o=>JSON.stringify([o.sectionId,o.subjectName]);
  function fill(select,pairs,placeholder,value=''){
   select.replaceChildren(new Option(placeholder,''),...Array.from(new Map(pairs),([k,v])=>new Option(v,k)));
   select.value=value;if(select.selectedIndex<0)select.selectedIndex=0;
  }
  function listTeachers(){
   const matches=ahmedMatcher(query.value);
   const list=people().filter(t=>matches(t.name,t.number));
   fill(teacher,list.map(t=>[t.id,t.name+(staff()?' · '+t.number:'')]),list.length?'اختر المعلم':'لا توجد نتائج',selected);
   if(selected&&!list.some(t=>t.id===selected)){
    const t=people().find(t=>t.id===selected);
    if(t){teacher.add(new Option(t.name+' (الحالي)',selected));teacher.value=selected;}
   }
   return list;
  }
  function update(){
   assignmentDirty=picked!==linked||checked.size!==original.size||[...checked].some(k=>!original.has(k));
   save.disabled=assignmentBusy||!selected||!assignmentDirty;
   $('duty-count').textContent='التكليفات المحددة '+checked.size;
  }
  function draw(){
   area.replaceChildren();status.textContent='';update();
   if(!selected){
    status.textContent=people().length?'اختر المعلم لتحديد الشعب والمواد.':staff()?'لا يوجد معلمون نشطون في هذا القسم.':'لا توجد حسابات معلمين نشطة في الفرع.';
    return;
   }
   const groups=new Map();
   for(const o of options){
    if((grade.value&&o.gradeCode!==grade.value)||(section.value&&section.value!==o.section)||(subject.value&&o.subjectName!==subject.value))continue;
    if(!groups.has(o.sectionId))groups.set(o.sectionId,[]);
    groups.get(o.sectionId).push(o);
   }
   if(!groups.size){status.textContent='لا توجد شعب ومواد مطابقة. راجع دليل الشعب وخطة المواد.';return;}
   const table=reportTable(['الصف','الشعبة','المواد الدراسية'],[]),body=table.createTBody();
   for(const group of groups.values()){
    const first=group[0],tr=body.insertRow(),g=classLabels.grade(first.gradeCode),s=classLabels.section(first.section);
    tr.insertCell().textContent=g;tr.insertCell().textContent=s;
    const subjects=document.createElement('div');tr.insertCell().append(subjects);
    for(const o of group){
     const k=key(o),label=document.createElement('label'),input=document.createElement('input');
     input.type='checkbox';input.checked=checked.has(k);input.setAttribute('aria-label',g+' '+s+' '+o.subjectName);
     input.onchange=()=>{if(input.checked)checked.add(k);else checked.delete(k);status.textContent='';update();};
     label.append(input,o.subjectName);subjects.append(label);
    }
   }
   area.append(table);
  }
  function gradeChanged(){
   const all=options.filter(o=>!grade.value||o.gradeCode===grade.value);
   fill(section,all.map(o=>[o.section,classLabels.section(o.section)]),'كل الشعب');
   fill(subject,all.map(o=>[o.subjectName,o.subjectName]),'كل المواد');
   draw();
  }
  function loadTeacher(){
   const current=people().find(t=>t.id===selected);
   linked=picked=current?.loginId||'';search.value='';
   linkBox.hidden=!staff()||!current;
   if(!linkBox.hidden)fillAccounts();
   $('duty-selected').textContent=current?current.name+(staff()?' · '+current.number:'')+' — ':'';
   const saved=staff()?data.duties.filter(r=>r.staff_id===selected):data.rows.filter(r=>r.user_id===selected);
   const savedKeys=new Set(saved.map(r=>JSON.stringify([r.section_id,r.subject_name])));
   checked=new Set(options.map(key).filter(k=>savedKeys.has(k)));original=new Set(checked);
   fill(grade,options.map(o=>[o.gradeCode,classLabels.grade(o.gradeCode)]),'كل الصفوف');
   gradeChanged();
  }
  function reset(){
   query.value='';selected='';dept.parentElement.hidden=!staff();
   options=staff()?data.teachingOptions.filter(o=>o.department===department):data.options;
   $('duty-note').textContent=staff()?'التكليف للقسم والعام الحاليين.':'للحسابات اليدوية فقط. عدّل تكليفات الحسابات المرتبطة من سجل الموظفين.';
   listTeachers();loadTeacher();
  }
  const discard=()=>!assignmentDirty||confirm('تجاهل تغييرات توزيع المعلم غير المحفوظة؟');
  source.onchange=dept.onchange=()=>{
   if(!discard()){source.value=mode;dept.value=department;return;}
   mode=source.value;department=dept.value;reset();
  };
  teacher.onchange=()=>{
   if(!discard()){teacher.value=selected;return;}
   selected=teacher.value;query.value='';listTeachers();loadTeacher();
  };
  query.oninput=()=>{
   const matches=listTeachers();
   if(!query.value)status.textContent='';
   else if(!matches.length)status.textContent='لا يوجد معلم مطابق.';
   else status.textContent='نتائج البحث '+matches.length+' — اختر من قائمة المعلم.';
  };
  query.onkeydown=e=>{
   if(e.key!=='Enter')return;
   e.preventDefault();const matches=listTeachers();
   if(matches.length===1&&matches[0].id===selected){query.value='';listTeachers();status.textContent='';}
   else if(matches.length===1){teacher.value=matches[0].id;teacher.onchange();}
   else if(matches.length)teacher.focus();
  };
  grade.onchange=gradeChanged;section.onchange=subject.onchange=draw;
  save.onclick=async()=>{
   if(assignmentBusy||!selected||!assignmentDirty)return;
   const rows=options.filter(o=>checked.has(key(o))).map(({sectionId,subjectName})=>({sectionId,subjectName}));
   if(staff()&&picked!==linked){
    const action=picked?'ربط '+$('duty-selected').textContent+login.selectedOptions[0].textContent+'؟ سيُعتمد توزيع الموظف وحده في كل عام دراسي.'+(linked?' وسيتوقف الرصد بالحساب السابق.':''):'فك ارتباط الحساب وإيقاف الرصد به؟';
    if(!confirm(action))return;
   }
   const target=staff()?{staffId:selected,department,token:data.staffToken,loginId:picked||null}:{userId:selected,token:data.token};
   assignmentBusy=true;$('teacher-duty').inert=true;update();
   try{
    data=await api(url,{method:'POST',body:{...target,rows}});
    if(!active())return;
    original=new Set(checked);
    status.textContent=picked===linked?'تم حفظ توزيع المعلم.':picked?'تم حفظ التوزيع وربط الحساب.':'تم حفظ التوزيع وفك الارتباط.';
    linked=picked;if(staff())fillAccounts();
   }catch(e){if(active())status.textContent=e.message;}
   finally{assignmentBusy=false;if(active()){$('teacher-duty').inert=false;update();}}
  };
  reset();
 }catch(e){if(active())root.textContent=e.message;}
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
 const root=$('teacher-requests'),scope=teacherAssignments;
 const data=await api(directoryPath('grade-requests'));
 if(!root?.isConnected||scope!==teacherAssignments)return;
 const table=reportTable(['رقم الطلب','الفترة','الحالة','المراجعة'],[]),body=table.createTBody();table.classList.add('workspace-sheet');
 for(const row of data.rows){const tr=body.insertRow();for(const v of [row.number,(row.kind==='monthly'?'شهري ':'فصلي ')+row.period_key,row.submitted_at&&row.status==='draft'?'بانتظار المسؤول':gradeStatus[row.status]])tr.insertCell().textContent=v;const button=document.createElement('button');button.textContent='عرض';button.onclick=async()=>{if(teacherDirty&&!confirm('تجاهل التعديلات غير المحفوظة؟'))return;try{const r=await api(directoryPath('grade-requests')+'/'+row.id);if(!root.isConnected||scope!==teacherAssignments)return;drawTeacherGrades({labels:r.rows[0]?.labels||[],limits:r.rows[0]?.limits||[],rows:r.rows.map(x=>({...x,revision:x.baseRevision,values:x.after}))},r);}catch(e){$('teacher-message').textContent=e.message;}};tr.insertCell().append(button);}$('teacher-requests').replaceChildren(table);
}
// Refresh an open workspace without discarding edits to subjects still assigned.
function watchTeacherAssignments(request){
 const select=$('teacher-selection'),load=$('teacher-load');
 const current=()=>request===systemGroupRequest&&schoolPage==='system-overview'&&select.isConnected;
 const key=a=>JSON.stringify([a.sectionId,a.subjectName]);
 let refreshing=false;
 async function refresh(){
  if(!current()){
   clearInterval(timer);window.removeEventListener('focus',refresh);return;
  }
  if(refreshing||teacherBusy||document.hidden)return;
  refreshing=true;
  try{
   const {assignments}=await api(directoryPath('teacher-workspace'));
   if(!current()||teacherBusy||JSON.stringify(assignments)===JSON.stringify(teacherAssignments))return;
   const selected=teacherAssignments[Number(select.value)];
   const allowed=new Set(assignments.map(key));
   const revoked=teacherDraft?teacherDraft.rows.some(r=>!allowed.has(key(r))):
    teacherData&&teacherSelection&&!allowed.has(key(teacherSelection));
   teacherAssignments=assignments;
   const index=selected?assignments.findIndex(a=>key(a)===key(selected)):-1;
   receiptOptions('teacher-selection',assignments.map((a,i)=>({id:String(i),name:a.gradeCode+' '+classLabels.section(a.section)+' — '+a.subjectName})),String(Math.max(0,index)));
   load.disabled=!assignments.length;
   if(revoked){
    teacherDirty=false;teacherSelection=teacherDraft=teacherData=null;teacherRows=[];
    $('teacher-grade-table').replaceChildren();$('teacher-reason').value='';
    $('teacher-save').disabled=$('teacher-submit').disabled=true;
   }
   $('teacher-message').textContent=assignments.length?'تم تحديث تكليفاتك.':'لا توجد تكليفات متاحة حاليًا.';
   $('teacher-requests').replaceChildren();
   await loadTeacherRequests();
  }catch(e){
   if(current()&&[401,403].includes(e.status)){
    teacherDirty=false;teacherSelection=teacherDraft=teacherData=null;teacherRows=[];teacherAssignments=[];
    $('system-overview').textContent='تعذر الوصول إلى الدرجات. راجع مدير النظام.';
   }
  }finally{refreshing=false;}
 }
 const timer=setInterval(refresh,30000);
 window.addEventListener('focus',refresh);
}
async function renderTeacherWorkspace(){
 const request=++systemGroupRequest,root=$('system-overview');root.innerHTML='<h2>درجات صفوفي وموادي</h2><p>جارٍ التحميل…</p>';teacherDraft=null;teacherData=null;teacherRows=[];teacherDirty=false;
 try{const options=await api(directoryPath('teacher-workspace'));if(request!==systemGroupRequest||schoolPage!=='system-overview')return;teacherAssignments=options.assignments;
 root.innerHTML='<h2>درجات صفوفي وموادي</h2><div class="role-toolbar"><label>الصف والشعبة والمادة<select id="teacher-selection"></select></label><label>النوع<select id="teacher-kind"><option value="monthly">شهري</option><option value="term">اختبار فصلي</option></select></label><label>الفترة<select id="teacher-period"></select></label><button id="teacher-load">عرض الدرجات</button></div><p id="teacher-message" role="status"></p><div class="sheet-scroll" id="teacher-grade-table"></div><div class="role-toolbar"><label>وصف الإدخال أو سبب التصحيح<input id="teacher-reason" maxlength="500" value="رصد درجات"></label><button id="teacher-save" disabled>حفظ المسودة</button><button id="teacher-submit" disabled>إرسال للمراجعة</button></div><h3>طلباتي</h3><div class="sheet-scroll" id="teacher-requests"></div>';
 receiptOptions('teacher-selection',teacherAssignments.map((a,i)=>({id:String(i),name:a.gradeCode+' '+classLabels.section(a.section)+' — '+a.subjectName})));
 const periods=()=>receiptOptions('teacher-period',Array.from({length:$('teacher-kind').value==='monthly'?6:2},(_,i)=>({id:String(i+1),name:String(i+1)})));periods();$('teacher-kind').onchange=periods;
 $('teacher-load').onclick=async()=>{if(teacherDirty&&!confirm('تجاهل التعديلات غير المحفوظة؟'))return;const selection=teacherAssignments[Number($('teacher-selection').value)];if(!selection)return;try{const data=await api(directoryPath('teacher-workspace'),{method:'POST',body:{...selection,kind:$('teacher-kind').value,key:$('teacher-period').value}});if(request!==systemGroupRequest||!teacherAssignments.includes(selection))return;teacherSelection={...selection,kind:$('teacher-kind').value,key:$('teacher-period').value};drawTeacherGrades(data);}catch(e){$('teacher-message').textContent=e.message;}};
 $('teacher-reason').oninput=()=>{teacherDirty=true;};$('teacher-save').onclick=()=>teacherSave();$('teacher-submit').onclick=()=>teacherSave(true);
 if(!teacherAssignments.length){$('teacher-load').disabled=true;$('teacher-message').textContent='لم تُسند لك صفوف ومواد في هذا الفرع والعام. راجع مدير النظام.';}
 watchTeacherAssignments(request);await loadTeacherRequests();
 }catch(e){if(request===systemGroupRequest)root.textContent=e.message;}
}
let teacherSelection=null;
function roleCanLeave(){if(assignmentBusy||teacherBusy)return false;if(assignmentDirty&&!confirm('تجاهل توزيع المعلمين غير المحفوظ؟'))return false;if(teacherDirty&&!confirm('تجاهل درجات الطلب غير المحفوظة؟'))return false;assignmentDirty=false;teacherDirty=false;return true;}
const rolesOriginalOpenTab=openWorkspaceTab;openWorkspaceTab=async function(group,tab){if(!roleCanLeave())return;return rolesOriginalOpenTab(group,tab);};
const rolesOriginalShow=showWorkspace;showWorkspace=async function(session){await rolesOriginalShow(session);document.body.classList.toggle('teacher-role',actor?.role==='teacher');if(actor?.role==='teacher'&&!session.mustChangePassword)await openWorkspaceTab('school','teacher-grades');};
const rolesOriginalNavigate=navigateSchool;navigateSchool=async function(page){if(!roleCanLeave())return;return rolesOriginalNavigate(page);};
window.addEventListener('beforeunload',e=>{if(teacherDirty||teacherBusy||assignmentDirty||assignmentBusy){e.preventDefault();e.returnValue='';}});
