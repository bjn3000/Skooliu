'use strict';
function openStudentGuardianCell(td,row){
 if(studentCellEdit||studentSheetSaving||studentSheetEdit)return;
 const relationship=document.createElement('input');relationship.value=guardianRelationDefault(row);relationship.placeholder='ولي أمر';relationship.setAttribute('aria-label','صلة ولي الأمر بالطالب');relationship.maxLength=200;
 relationship.title='صلة القرابة · إذا تركتها فارغة تُحفظ «ولي أمر»';
 const state={td,row,guardianPicker:true,saving:false,inputs:[]};studentCellEdit=state;
 const save=async data=>{
  state.saving=true;relationship.disabled=true;
  try{
   const result=await saveGuardianChoice({student:row,relationship:guardianRelationValue(relationship.value),...data});
   const root=$('student-list'),position={top:root.scrollTop,left:root.scrollLeft};
   picker.destroy();studentCellEdit=null;renderDirectory();sheetRestorePosition(position);
   cellStatus.textContent='تم حفظ ولي الأمر وربطه بالطالب';cellStatus.className='saved';
   if(result.guardian.account_code)cellStatus.textContent+=' · حساب '+result.guardian.account_code;
   return result.guardian;
  }finally{state.saving=false;relationship.disabled=false;}
 };
 const picker=makeGuardianPicker({value:row.guardian_id||'',branchId:row.branch_id,existingAction:'ربط',onChoose:g=>save({guardianId:g.id}),onCreate:name=>save({name}),onCancel:()=>cancelStudentCell()});state.picker=picker;state.inputs=[picker.input];state.editor=picker.root;picker.root.classList.add('guardian-cell-popup');
 const heading=document.createElement('div');heading.className='guardian-cell-heading';const title=document.createElement('strong');title.textContent='ولي أمر '+row.name;const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','إلغاء تعديل ولي الأمر');close.onclick=()=>cancelStudentCell();heading.append(title,close);picker.root.prepend(heading,relationship);td.append(picker.root);
 const rect=td.getBoundingClientRect(),width=Math.min(430,innerWidth-24);picker.root.style.width=width+'px';picker.root.style.left=Math.max(12,Math.min(rect.right-width,innerWidth-width-12))+'px';picker.root.style.top=Math.max(12,Math.min(rect.top,innerHeight-240))+'px';
 cellStatus.textContent='اختر ولي أمر أو اكتب اسمًا جديدًا ثم احفظ؛ Escape للإلغاء';picker.input.focus();
}
// Width changes are a per-user browser preference, never a student data update.
function attachStudentColumnResize(th,index,columns,table,colgroup,context=null){
 const [key,label]=columns[index],handle=document.createElement('span');
 handle.className='student-column-resize';handle.tabIndex=0;handle.setAttribute('role','separator');handle.setAttribute('aria-orientation','vertical');handle.setAttribute('aria-label','عرض عمود '+label);handle.setAttribute('aria-valuemin','48');handle.setAttribute('aria-valuemax','800');
 const apply=width=>{
  columns[index][2]=Math.max(48,Math.min(800,Math.round(width)));
  if(context)context.resize(key,columns[index][2]);
  else{
   colgroup.children[index].style.width=columns[index][2]+'px';
   table.style.width=columns.reduce((sum,c)=>sum+c[2],0)+'px';
   table.querySelectorAll('.sheet-pin-1').forEach(cell=>cell.style.right=columns[0][2]+'px');
  }
  handle.setAttribute('aria-valuenow',String(columns[index][2]));handle.title='اسحب لتغيير العرض أو استخدم الأسهم — '+columns[index][2]+' بكسل';};
 const save=before=>{try{const layout=studentColumnLayout(context);layout.widths[key]=columns[index][2];localStorage.setItem(columnScope(context),JSON.stringify(layout));}catch{apply(before);message('تعذر حفظ عرض العمود في المتصفح',true);}};
 handle.onclick=e=>e.stopPropagation();handle.ondblclick=e=>{e.stopPropagation();const before=columns[index][2];apply((context?.catalog||studentColumnCatalog).find(c=>c[0]===key)?.[2]||100);save(before);};
 handle.onpointerdown=e=>{if(e.button!==0||studentCellEdit||studentSheetEdit||studentSheetSaving)return;e.preventDefault();e.stopPropagation();const before=columns[index][2],x=e.clientX;handle.setPointerCapture(e.pointerId);document.body.classList.add('student-column-resizing');handle.onpointermove=move=>apply(before+x-move.clientX);const finish=cancel=>{handle.onpointermove=null;handle.onpointerup=null;handle.onpointercancel=null;handle.onlostpointercapture=null;document.body.classList.remove('student-column-resizing');if(cancel)apply(before);else save(before);};handle.onpointerup=()=>finish(false);handle.onpointercancel=()=>finish(true);handle.onlostpointercapture=()=>finish(true);};
 handle.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home'].includes(e.key))return;e.preventDefault();e.stopPropagation();const before=columns[index][2];apply(e.key==='Home'?((context?.catalog||studentColumnCatalog).find(c=>c[0]===key)?.[2]||100):before+(e.key==='ArrowLeft'?10:-10));save(before);};
 apply(columns[index][2]);th.append(handle);
}
globalThis.studentCellEdit=null;
let studentColumnCatalog=[];
const studentColumnKey=()=>['student-columns-v1',actor?.schoolId,actor?.id,globalThis.studentSheetMode].join(':');
const studentColumnLayoutKey=()=>['student-column-layout-v2',actor?.schoolId,actor?.id,globalThis.studentSheetMode].join(':');
const columnSheetRoot=()=>$(globalThis.studentSheetMode==='guardians'?'guardian-list':'student-list');
const studentColumnDefaults=()=>['guardians','sections'].includes(globalThis.studentSheetMode)?[]:['year','branch_name','father_name','guardian_phone'];
let studentColumnDraft=null,studentColumnDragKey=null;
// Other tables may reuse the editor without replacing the student directory's catalog.
let columnContext=null;
const columnScope=context=>context?context.key():studentColumnLayoutKey();
const editorCatalog=()=>columnContext?.catalog||studentColumnCatalog;
function studentColumnLayout(context=null){
 const keys=(context?.catalog||studentColumnCatalog).map(c=>c[0]);let hidden=context?[]:studentColumnDefaults(),order=[],widths={};
 try{const saved=JSON.parse(localStorage.getItem(columnScope(context)));if(saved&&Array.isArray(saved.order)&&Array.isArray(saved.hidden)){order=saved.order;hidden=saved.hidden;widths=saved.widths||{};}else if(!context){const legacy=JSON.parse(localStorage.getItem(studentColumnKey()));if(Array.isArray(legacy))hidden=legacy;}}catch{}
 order=[...new Set([...order.filter(k=>keys.includes(k)),...keys])];hidden=hidden.filter(k=>keys.includes(k));
 if(order.length&&order.every(k=>hidden.includes(k)))hidden=hidden.filter(k=>k!==order[0]);
 widths=Object.fromEntries(keys.filter(k=>Number.isFinite(widths[k])&&widths[k]>=48&&widths[k]<=800).map(k=>[k,widths[k]]));return {order,hidden,widths};
}
function studentHiddenColumns(){return new Set(studentColumnLayout().hidden);}
function visibleStudentColumns(columns,context=null){
 if(!context)studentColumnCatalog=columns;
 const {order,hidden,widths}=studentColumnLayout(context);
 return order.filter(key=>!hidden.includes(key)).map(key=>{
  const [,label,width]=columns.find(c=>c[0]===key);
  return [key,label,widths[key]??width];
 });
}
function closeStudentColumns(focus=false){const menu=$('student-columns-menu');menu.hidden=true;studentColumnDraft=null;studentColumnDragKey=null;const button=columnContext?.button||columnsButton;button.setAttribute('aria-expanded','false');if(focus)(columnContext?button:columnSheetRoot()).focus({preventScroll:true});columnContext=null;}
function moveStudentColumn(key,to,focusAction){
 if(!studentColumnDraft||studentColumnDraft.scope!==columnScope(columnContext))return;
 const order=studentColumnDraft.order,from=order.indexOf(key);if(from<0)return;
 to=Math.max(0,Math.min(to,order.length-1));order.splice(from,1);order.splice(to,0,key);renderStudentColumnChoices(key,focusAction);
 $('student-columns-status').textContent='تغيّر ترتيب الأعمدة؛ اضغط حفظ التنسيق لتطبيقه.';
}
function renderStudentColumnChoices(focusKey,focusAction){
 const list=$('student-column-choices'),scroll=list.scrollTop;list.replaceChildren();
 const labels=new Map(editorCatalog().map(c=>[c[0],c[1]]));
 const defaults=new Map(editorCatalog().map(c=>[c[0],c[2]]));
 studentColumnDraft.order.forEach((key,index)=>{
  const row=document.createElement('div');row.className='student-column-choice';row.dataset.columnKey=key;row.setAttribute('role','listitem');
  const drag=document.createElement('button');drag.type='button';drag.className='student-column-drag';drag.textContent='⠿';drag.draggable=true;drag.title='اسحب لتغيير ترتيب '+labels.get(key);drag.setAttribute('aria-label','تحريك '+labels.get(key)+'؛ استخدم Alt مع السهم للأعلى أو للأسفل');drag.dataset.columnAction='drag';
  drag.ondragstart=e=>{studentColumnDragKey=key;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',key);row.classList.add('dragging');};drag.ondragend=()=>{studentColumnDragKey=null;list.querySelectorAll('.drag-over,.dragging').forEach(el=>el.classList.remove('drag-over','dragging'));};
  drag.onkeydown=e=>{if(e.altKey&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();moveStudentColumn(key,index+(e.key==='ArrowUp'?-1:1),'drag');}};
  row.ondragover=e=>{if(!studentColumnDragKey||studentColumnDragKey===key)return;e.preventDefault();e.dataTransfer.dropEffect='move';row.classList.add('drag-over');};row.ondragleave=()=>row.classList.remove('drag-over');
  row.ondrop=e=>{e.preventDefault();const from=studentColumnDragKey;studentColumnDragKey=null;if(!from||from===key)return;const rect=row.getBoundingClientRect(),remaining=studentColumnDraft.order.filter(k=>k!==from);moveStudentColumn(from,remaining.indexOf(key)+(e.clientY>rect.top+rect.height/2?1:0),'drag');};
  const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.checked=!studentColumnDraft.hidden.includes(key);input.dataset.columnChoice=key;input.onchange=()=>{
   const next=new Set(studentColumnDraft.hidden);input.checked?next.delete(key):next.add(key);
   if(studentColumnDraft.order.every(k=>next.has(k))){input.checked=true;$('student-columns-status').textContent='أبقِ عمودًا واحدًا على الأقل ظاهرًا.';return;}
   studentColumnDraft.hidden=[...next];$('student-columns-status').textContent='اختيار الأعمدة غير محفوظ بعد.';
  };label.append(input,document.createTextNode(labels.get(key)));
  const position=document.createElement('select');position.dataset.columnAction='position';position.setAttribute('aria-label','موضع '+labels.get(key));position.title='موضع العمود في الجدول من اليمين';studentColumnDraft.order.forEach((k,i)=>position.add(new Option(String(i+1),String(i))));position.value=String(index);position.onchange=()=>moveStudentColumn(key,Number(position.value),'position');
  const width=document.createElement('input');
  width.className='student-column-width';width.inputMode='numeric';width.maxLength=3;width.dir='ltr';
  width.setAttribute('aria-label','عرض '+labels.get(key)+' بالبكسل');
  width.value=String(studentColumnDraft.widths[key]??defaults.get(key));
  width.onfocus=()=>width.select();
  width.oninput=()=>{
   const digits=ahmedFilter(width.value).replace(/[^0-9]/g,'');
   if(width.value!==digits)width.value=digits;
   const px=Number(digits);
   if(!digits)delete studentColumnDraft.widths[key];
   else studentColumnDraft.widths[key]=Math.max(48,Math.min(800,px));
   $('student-columns-status').textContent='العرض من 48 إلى 800 بكسل. امسح الرقم للعرض التلقائي.';
  };
  width.onblur=()=>{if(studentColumnDraft)width.value=String(studentColumnDraft.widths[key]??defaults.get(key));};
  width.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();width.blur();}};
  const arrow=(text,delta,title)=>{const b=document.createElement('button');b.type='button';const icon=document.createElement('span');icon.textContent=text;b.append(icon);b.dataset.columnAction=delta<0?'up':'down';b.title=title+' '+labels.get(key);b.setAttribute('aria-label',b.title);b.disabled=index+delta<0||index+delta>=studentColumnDraft.order.length;b.onclick=()=>moveStudentColumn(key,index+delta,b.dataset.columnAction);return b;};
  row.append(drag,label,position,width,arrow('↑',-1,'تقديم'),arrow('↓',1,'تأخير'));list.append(row);
 });
 list.scrollTop=scroll;
 if(focusKey){const row=[...list.children].find(el=>el.dataset.columnKey===focusKey),control=row?.querySelector('[data-column-action="'+focusAction+'"]');(control&&!control.disabled?control:row?.querySelector('select'))?.focus({preventScroll:true});row?.scrollIntoView({block:'nearest'});}
}
function saveStudentColumns(){
 if(!studentColumnDraft||studentColumnDraft.scope!==columnScope(columnContext)){closeStudentColumns();return;}
 if(studentCellEdit||studentSheetEdit||studentSheetSaving){$('student-columns-status').textContent='أكمل تعديل الطالب قبل حفظ تنسيق الجدول.';return;}
 try{localStorage.setItem(studentColumnDraft.scope,JSON.stringify({order:studentColumnDraft.order,hidden:studentColumnDraft.hidden,widths:studentColumnDraft.widths}));}catch{$('student-columns-status').textContent='تعذر حفظ التنسيق في هذا المتصفح؛ لم يُطبّق التغيير.';return;}
 if(columnContext){const context=columnContext;closeStudentColumns(true);context.apply();return;}
 const root=columnSheetRoot(),position={top:root.scrollTop,left:root.scrollLeft};closeStudentColumns();renderDirectory();root.scrollTop=position.top;root.scrollLeft=position.left;root.focus({preventScroll:true});message('تم حفظ تنسيق الأعمدة لهذا المستخدم على هذا المتصفح');
}
function positionStudentColumns(x,y){const menu=$('student-columns-menu');if(menu.hidden)return;const rect=(columnContext?.button||columnSheetRoot()).getBoundingClientRect();menu.style.left=Math.max(8,Math.min(x??rect.right-menu.offsetWidth,innerWidth-menu.offsetWidth-8))+'px';menu.style.top=Math.max(8,Math.min(y??rect.bottom+6,innerHeight-menu.offsetHeight-8))+'px';}
function openStudentColumns(x,y,context=null){
 if(studentCellEdit||studentSheetEdit||studentSheetSaving){message('أكمل تعديل الطالب قبل تنسيق الأعمدة',true);return;}
 columnContext=context;
 studentColumnDraft={...studentColumnLayout(context),scope:columnScope(context)};
 const menu=$('student-columns-menu');menu.dataset.sheetMode=context?.mode||(context?'monthly':globalThis.studentSheetMode);menu.innerHTML='<div class="student-columns-heading"><strong id="student-columns-title">إظهار وإخفاء الأعمدة</strong><p class="column-help-desktop">اسحب العمود أو غيّر موضعه من اليمين، ثم احفظ التنسيق.</p><p class="column-help-mobile">حدّد الأعمدة المطلوبة. يبدأ الترتيب من اليمين.</p><div class="column-help-mobile column-headings" aria-hidden="true"><span>العمود</span><span>الترتيب</span><span>العرض</span><span>تحريك</span></div></div><div id="student-column-choices" role="list" aria-label="ترتيب أعمدة الجدول"></div><div class="student-columns-footer"><p id="student-columns-status" role="status" aria-live="polite">يُحفظ لحسابك على هذا المتصفح فقط.</p><button type="button" id="student-columns-reset">استعادة الافتراضي</button><div><button type="button" id="student-columns-save">حفظ التنسيق</button><button type="button" id="student-columns-cancel">إلغاء</button></div></div>';
 renderStudentColumnChoices();$('student-columns-reset').onclick=()=>{studentColumnDraft={scope:columnScope(context),order:editorCatalog().map(c=>c[0]),hidden:context?[]:studentColumnDefaults(),widths:{}};renderStudentColumnChoices();$('student-columns-status').textContent='اضغط حفظ التنسيق لاعتماد الترتيب الافتراضي.';};$('student-columns-save').onclick=saveStudentColumns;$('student-columns-cancel').onclick=()=>closeStudentColumns(true);
 menu.hidden=false;(context?.button||columnsButton).setAttribute('aria-expanded','true');positionStudentColumns(x,y);menu.querySelector('input')?.focus({preventScroll:true});
}
const cellStatus=document.createElement('span');cellStatus.id='student-cell-status';cellStatus.setAttribute('role','status');cellStatus.setAttribute('aria-live','polite');$('sheet-export').before(cellStatus);
const columnsButton=document.createElement('button');columnsButton.id='sheet-columns';columnsButton.type='button';columnsButton.onclick=()=>{if($('student-columns-menu').hidden)openStudentColumns();else closeStudentColumns(true);};$('student-sheet-notice').after(columnsButton);
const exportButton=$('sheet-export');exportButton.classList.add('sheet-icon-button','sheet-excel-icon');exportButton.title='تصدير إلى إكسل — ملف CSV حسب العرض الحالي';exportButton.setAttribute('aria-label','تصدير إلى إكسل');exportButton.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect x="11" y="3" width="18" height="26" rx="2" fill="#e3f1e9" stroke="#217346" stroke-width="1.5"/><path d="M17 9h8M17 15h8M17 21h8M21 7v18" stroke="#217346" stroke-width="1.3"/><rect x="2" y="7" width="16" height="19" rx="2" fill="#217346"/><path d="m6 12 8 10m0-10L6 22" stroke="white" stroke-width="2.4"/></svg>';
columnsButton.classList.add('sheet-columns-button');columnsButton.title='إظهار وإخفاء الأعمدة وتغيير ترتيبها';columnsButton.setAttribute('aria-haspopup','dialog');columnsButton.setAttribute('aria-expanded','false');columnsButton.setAttribute('aria-controls','student-columns-menu');columnsButton.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18"/></svg><span>الأعمدة</span>';
const importControl=$('student-import-open');
importControl.title=importControl.textContent;
importControl.setAttribute('aria-label',importControl.title);
const importFull=document.createElement('span'),importShort=document.createElement('span');
importFull.className='sheet-import-full';importFull.textContent=importControl.title;
importShort.className='sheet-import-short';importShort.append(exportButton.querySelector('svg').cloneNode(true),'استيراد');
importControl.replaceChildren(importFull,importShort);
$('student-sheet-toolbar').append(exportButton,$('query-sort-checks'));
$('query-sort-file').parentElement.title='محدد: رقم الملف تصاعديًا لجميع النتائج. غير محدد: الصف ثم الشعبة ثم الاسم.';
const columnsMenu=document.createElement('div');columnsMenu.id='student-columns-menu';columnsMenu.hidden=true;columnsMenu.setAttribute('role','dialog');columnsMenu.setAttribute('aria-label','إظهار وإخفاء الأعمدة وترتيبها');document.body.append(columnsMenu);
document.addEventListener('pointerdown',e=>{if(!columnsMenu.hidden&&!columnsMenu.contains(e.target)&&!(columnContext?.button||columnsButton).contains(e.target))closeStudentColumns();});document.addEventListener('keydown',e=>{if(columnsMenu.hidden)return;if(e.key==='Escape'){e.preventDefault();closeStudentColumns(true);}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();saveStudentColumns();}});
window.addEventListener('resize',()=>positionStudentColumns());
const studentCellMap={genderLabel:'gender',state:'active',guardian:'guardian_id',guardian_number:'guardian_id',file:'file_number',form:'form_number',classification:'classification',section:'section_id',grade:'section_id'};
const editableStudentColumns=new Set(['name','name0','name1','name2','name3','name4','genderLabel','state','guardian','guardian_number','relationship','file','form','classification','section','grade','phone','phone2','birth_date','birth_place','nationality','religion','external_school_number','address']);
function canEditStudentCell(row,key){return directory.canManage&&!directory.branchOverview&&(globalThis.studentSheetMode!=='sections'||key==='section')&&editableStudentColumns.has(key)&&(!['file','form','classification','section','grade'].includes(key)||!!row.enrollment);}
function attachStudentCell(td,row,key){if(!canEditStudentCell(row,key))return;if(key==='guardian'){td.classList.add('sheet-editable');td.title='انقر لاختيار ولي الأمر أو إضافته';td.onclick=()=>openStudentGuardianCell(td,row);td.ondblclick=td.onclick;if(!row.guardian_id){const add=document.createElement('button');add.type='button';add.textContent='＋';add.title='إضافة ولي أمر';add.setAttribute('aria-label','إضافة ولي أمر للطالب '+row.name);td.replaceChildren(add);}return;}td.classList.add('sheet-editable');td.title+=' — انقر مرتين للتعديل';td.ondblclick=()=>startStudentCell(td,row,key);}
function handleStudentCellKey(e,td,row,key){if(!canEditStudentCell(row,key))return false;if(['Enter','F2'].includes(e.key)||(e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey)){e.preventDefault();startStudentCell(td,row,key,e.key.length===1?e.key:undefined);return true;}return false;}
function startStudentCell(td,row,key,typed,continuing=false){
 if(studentCellEdit||studentSheetSaving||studentSheetEdit)return;if(['guardian','guardian_number'].includes(key)){openStudentGuardianCell(td,row);return;}
 if(globalThis.studentSheetMode==='sections'&&key==='section'&&!continuing)sectionEditQueue={ids:studentSheetRows.map(r=>r.id),index:studentSheetRows.findIndex(r=>r.id===row.id)};
 let parts=[];try{parts=JSON.parse(row.name_parts||'[]');}catch{}
 const field=studentCellMap[key]||key,editor=document.createElement('div');editor.className='student-cell-editor';td.replaceChildren(editor);td.classList.add('sheet-cell-editing');
 const state={td,row,key,field,editor,saving:false,original:null,inputs:[]};studentCellEdit=state;
 const input=(value,type='text')=>{const el=document.createElement('input');el.type=type;el.value=value??'';el.setAttribute('aria-label',studentColumnCatalog.find(c=>c[0]===key)?.[1]||key);editor.append(el);state.inputs.push(el);return el;};
 const select=(options,value)=>{const el=document.createElement('select');for(const [v,label] of options)el.add(new Option(label,String(v)));el.value=String(value??'');el.setAttribute('aria-label',studentColumnCatalog.find(c=>c[0]===key)?.[1]||key);editor.append(el);state.inputs.push(el);return el;};
 if(key==='name'||/^name[0-4]$/.test(key)){
  state.field='nameParts';state.groupedName=key==='name'||parts.length!==5;
  if(state.groupedName){editor.classList.add('student-name-editor');const labels=['اسم الطالب','الأب','الجد','الجد الثاني','اللقب'];labels.forEach((label,i)=>{const el=input(parts[i]||'');el.placeholder=label;el.setAttribute('aria-label',label);if(i<2)el.required=true;});if(!parts.length){const hint=document.createElement('small');hint.textContent='الاسم المحفوظ: '+row.name+' — وزّعه كما هو، مع الحفاظ على الأسماء المركبة.';editor.append(hint);}state.read=()=>state.inputs.map(el=>el.value.trim());}
  else{input(parts[Number(key.slice(4))]||'');state.read=()=>{const next=[...parts];next[Number(key.slice(4))]=state.inputs[0].value.trim();return next;};}
 }else if(key==='section'){
  const names=studentSectionNames(row);state.field='section_name';
  select(names.map(name=>[name,studentSectionLabel(name)]),names.find(name=>normalizeSheetSection(name)===normalizeSheetSection(row.section))||row.section);
  state.read=()=>{const value=state.inputs[0].value;if(!names.includes(value))throw new Error('اختر شعبة من القائمة');return value;};
 }else if(key==='grade'){
  const options=directory.sections.filter(s=>s.active&&s.branch_id===row.branch_id&&s.period_id===workspaceContext?.periodId);
  select(options.map(s=>[s.id,gradeOptionLabel(s.grade_code)+' / '+classLabels.section(s.section_name)]),row.enrollment.section_id);
 }else if(key==='genderLabel')select([['','غير محدد'],['male','ذكر'],['female','أنثى']],row.gender);
 else if(key==='state')select([['true','نشط'],['false','غير نشط']],String(!!row.active));
 else if(key==='classification')select([['','غير محدد'],...Object.entries(sheetClasses)],row.enrollment.classification||'');
 else if(['guardian','guardian_number'].includes(key))select([['','غير مرتبط'],...directory.guardians.filter(g=>g.active||g.id===row.guardian_id).map(g=>[g.id,g.number+' — '+g.name])],row.guardian_id||'');
 else if(key==='relationship'&&row.guardian_id){
  const relation=input(guardianRelationDefault(row));relation.placeholder='ولي أمر';
  state.read=()=>guardianRelationValue(relation.value);
 }
 else input(row[key]||'',key==='birth_date'?'date':'text');
 state.read||=()=>key==='state'?state.inputs[0].value==='true':state.inputs[0].value.trim();state.original=JSON.stringify(key==='section'?row.section:state.read());
 if(typed!==undefined&&state.inputs.length===1&&state.inputs[0].tagName==='INPUT')state.inputs[0].value=typed;
 editor.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();sectionEditQueue=null;cancelStudentCell();}else if(event.key==='Enter'){event.preventDefault();event.stopPropagation();state.advance=globalThis.studentSheetMode==='sections'&&key==='section';commitStudentCell();}});
 editor.addEventListener('focusout',()=>setTimeout(()=>{if(studentCellEdit===state&&!editor.contains(document.activeElement))commitStudentCell();},0));
 if(state.groupedName){const rect=td.getBoundingClientRect();editor.style.position='fixed';editor.style.right='auto';editor.style.left=Math.max(8,Math.min(rect.left,innerWidth-316))+'px';editor.style.top=Math.max(8,Math.min(rect.top,innerHeight-310))+'px';editor.style.zIndex='1300';}
 state.inputs[0].focus();if(typed===undefined&&state.inputs[0].select)state.inputs[0].select();cellStatus.textContent='تعديل الخلية — Enter للحفظ، Escape للإلغاء';cellStatus.className='';
}
function sheetRestorePosition(position){const root=$('student-list');root.scrollTop=position.top;root.scrollLeft=position.left;}
function cancelStudentCell(){const state=studentCellEdit;if(!state||state.saving)return;state.picker?.destroy();studentCellEdit=null;const root=$('student-list'),position={top:root.scrollTop,left:root.scrollLeft};renderDirectory();sheetRestorePosition(position);cellStatus.textContent='أُلغي تعديل الخلية';}
async function commitStudentCell(){
 const state=studentCellEdit;if(!state||state.saving)return;if(state.guardianPicker)return;let value;try{value=state.read();}catch(error){cellStatus.className='error';cellStatus.textContent='لم يُحفظ: '+error.message;state.inputs[0].focus();return;}if(JSON.stringify(value)===state.original&&!state.saved){cancelStudentCell();cellStatus.textContent='';if(state.advance)await nextSectionStudent();return;}
 if(state.inputs.some(el=>!el.checkValidity())){state.inputs.find(el=>!el.checkValidity()).reportValidity();return;}
 state.saving=true;state.inputs.forEach(el=>el.disabled=true);cellStatus.className='';cellStatus.textContent='جارٍ حفظ الخلية…';
 try{
  if(!state.saved)await api(directoryPath('student-cell'),{method:'POST',body:{id:state.row.id,token:state.row.edit_token,field:state.field,value,enrollmentId:state.row.enrollment?.id,enrollmentToken:state.row.enrollment?.correction_token}});
  state.saved=true;
  const root=$('student-list'),position={top:root.scrollTop,left:root.scrollLeft};
  // Read the saved row before releasing the editor, so the next cell uses fresh tokens.
  const data=await api(directoryPath('student-directory')+'?viewBranch=current');directory=data;studentCellEdit=null;renderDirectory();sheetRestorePosition(position);cellStatus.className='saved';cellStatus.textContent='تم حفظ التعديل';if(state.advance)await nextSectionStudent();
 }catch(error){state.saving=false;state.inputs.forEach(el=>el.disabled=false);cellStatus.className='error';cellStatus.textContent=(state.saved?'حُفظ التعديل، لكن تعذر تحديث القائمة. اضغط Enter لإعادة تحميلها: ':'لم يُحفظ: ')+error.message;state.editor.classList.add('cell-error');state.inputs[0].focus();}
}
function normalizeSheetSection(value){const text=sheetNormalize(value).trim(),aliases={'الف':'ا','باء':'ب','جيم':'ج','دال':'د','هاء':'ه','واو':'و'};return aliases[text]||text;}
async function focusSectionStudent(id){
 const row=studentSheetRows.find(r=>r.id===id);if(!row||!canEditStudentCell(row,'section'))return;
 const index=studentSheetRows.indexOf(row),root=$('student-list');root.scrollTop=Math.max(0,index*36-72);await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 const cell=root.querySelector('[data-student-row="'+id+'"] [data-column="section"]');if(cell){cell.scrollIntoView({block:'nearest',inline:'nearest'});startStudentCell(cell,row,'section',undefined,true);}
}
async function beginSectionDistribution(){if(studentCellEdit||!directory.canManage||directory.branchOverview||!studentSheetRows.length)return;sectionEditQueue={ids:studentSheetRows.map(r=>r.id),index:0};await focusSectionStudent(sectionEditQueue.ids[0]);}
async function nextSectionStudent(){
 if(!sectionEditQueue||globalThis.studentSheetMode!=='sections')return;
 while(++sectionEditQueue.index<sectionEditQueue.ids.length){const id=sectionEditQueue.ids[sectionEditQueue.index];if(studentSheetRows.some(r=>r.id===id)){await focusSectionStudent(id);return;}}
 sectionEditQueue=null;cellStatus.className='saved';cellStatus.textContent='اكتمل المرور على الطلاب المعروضين';
}

function studentSectionLabel(name){return classLabels.section(name);}
function studentSectionNames(row){const names=[...(directory.sectionCatalog||[]).map(s=>s.name_ar),...directory.sections.filter(s=>s.active&&s.branch_id===row.branch_id&&s.period_id===workspaceContext?.periodId&&s.grade_code===row.gradeCode).map(s=>s.section_name)];if(row.section)names.push(row.section);const seen=new Set();return names.filter(name=>{const key=normalizeSheetSection(name);if(seen.has(key))return false;seen.add(key);return true;});}
