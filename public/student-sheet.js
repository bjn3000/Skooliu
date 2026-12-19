'use strict';
globalThis.studentSheetMode='query';
let studentSheetEdit=null,studentSheetSaving=false,studentSheetSort={key:'',direction:1},studentSheetRows=[],studentSheetColumns=[];
const sheetCollator=new Intl.Collator('ar',{numeric:true,sensitivity:'base'});
const sheetSortModes={query:'academic',sections:'file',guardians:'academic'};
let sectionEditQueue=null,querySortPreset='academic',sectionSortPreset='file';
const sheetNormalize=value=>String(value??'').normalize('NFKC').replace(/[\u064b-\u065f\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776));
function compareSheetStudents(a,b,mode){
 const names=()=>sheetCollator.compare(sheetNormalize(a.name),sheetNormalize(b.name))||Number(a.number)-Number(b.number);
 if(mode==='custom')return studentSheetSort.direction*sheetCollator.compare(String(a[studentSheetSort.key]??''),String(b[studentSheetSort.key]??''))||names();
 if(mode==='file')return Number(!String(a.file??'').trim())-Number(!String(b.file??'').trim())||sheetCollator.compare(sheetNormalize(a.file).trim(),sheetNormalize(b.file).trim())||names();
 const grade=row=>{const n=parseInt(row.gradeCode,10);return Number.isFinite(n)?n:/تمهيد|روض|kg/i.test(row.grade)?0:999;};

 const section=row=>{const value=sheetNormalize(row.section),aliases={'الف':'ا','باء':'ب','جيم':'ج','دال':'د','هاء':'ه'},letters=['ا','ب','ج','د','ه','و','ز','ح','ط','ي','ك','ل','م','ن','س','ع','ف','ص','ق','ر','ش','ت','ث','خ','ذ','ض','ظ','غ'];const n=letters.indexOf(aliases[value]||value);return n<0?999:n;};
 return grade(a)-grade(b)||sheetCollator.compare(a.gradeCode,b.gradeCode)||section(a)-section(b)||sheetCollator.compare(sheetNormalize(a.section),sheetNormalize(b.section))||names();
}
const sheetClasses={new:'مستجد',promoted:'منقول',repeating:'معيد'};
const sheetEscape=shellEscape;
const originalSheetDirectory=renderDirectory;
globalThis.studentSheetCanLeave=function(){if(globalThis.studentCellEdit){if(!studentCellEdit.saving)commitStudentCell();message('أكمل حفظ الخلية أو اضغط Escape لإلغاء التعديل',true);return false;}if(studentSheetSaving){message('انتظر اكتمال حفظ الشعبة',true);return false;}if(!studentSheetEdit)return true;if(!confirm('يوجد تعديل شعبة غير محفوظ. هل تريد المغادرة دون حفظه؟'))return false;studentSheetEdit=null;return true;};
const sheetPreviousNavigate=navigateSchool;navigateSchool=async function(page){if(schoolPage==='students'&&!studentSheetCanLeave())return;return sheetPreviousNavigate(page);};
window.addEventListener('beforeunload',event=>{if(studentSheetEdit||studentSheetSaving||globalThis.studentCellEdit){event.preventDefault();event.returnValue='';}});
function installStudentSheet(){
 const root=$('school-students');root.classList.add('student-sheet-page');root.querySelector(':scope>p').textContent='جداول الطلاب حسب الفرع والعام المحددين. اختر التبويب، وابحث أو صفِّ القائمة، وانقر مرتين على الخلية لتعديلها؛ تُحفظ عند الخروج منها.';
 for(const heading of root.querySelectorAll(':scope>h3'))heading.hidden=true;
 $('directory-search').placeholder='البحث بالاسم أو الرقم';
 const toolbar=root.querySelector('.toolbar');toolbar.id='student-sheet-toolbar';toolbar.classList.add('sheet-filters');
 const year=document.createElement('label');year.innerHTML='العام الدراسي<input id="sheet-year" readonly>';year.hidden=true;toolbar.prepend(year);
 const sort=document.createElement('label');sort.id='sheet-sort-label';sort.innerHTML='الترتيب<select id="sheet-sort"><option value="academic">الصف ← الشعبة ← الاسم</option><option value="file">رقم الملف تصاعديًا</option><option value="custom" disabled>حسب العمود المحدد</option></select>';toolbar.append(sort);$('sheet-sort').onchange=()=>{sheetSortModes[globalThis.studentSheetMode]=$('sheet-sort').value;studentSheetSort={key:'',direction:1};sectionEditQueue=null;renderDirectory();};
 const presets=document.createElement('div');presets.id='query-sort-checks';presets.innerHTML='<label><input type="checkbox" id="query-sort-file"><span><span class="sheet-sort-prefix">ترتيب </span>حسب الملف</span></label>';toolbar.append(presets);$('query-sort-file').onchange=()=>{const preset=$('query-sort-file').checked?'file':'academic';if(globalThis.studentSheetMode==='sections'){sectionSortPreset=preset;sheetSortModes.sections=preset;}else{querySortPreset=preset;sheetSortModes.query=preset;}sectionEditQueue=null;studentSheetSort={key:'',direction:1};renderDirectory();};
 for(const [key,label] of [['grade','الصف'],['section','الشعبة'],['state','الحالة']]){const box=document.createElement('label');box.className='sheet-filter';
 box.innerHTML='<span class="sheet-filter-name">'+label+'</span><select aria-label="'+label+'" id="sheet-'+key+'"><option value="">الكل</option></select><span class="sheet-filter-value" aria-hidden="true"></span>';toolbar.append(box);}
 $('sheet-state').innerHTML='<option value="">كل الطلاب</option><option value="active">نشط</option><option value="inactive">غير نشط</option><option value="unenrolled">غير مقيد هذا العام</option>';
 const actions=document.createElement('div');actions.className='sheet-heading';actions.innerHTML='<strong id="student-sheet-count"></strong><span id="student-sheet-notice"></span><button type="button" id="sheet-export">تصدير الجدول</button>';toolbar.after(actions);const heading=document.createElement('div');heading.id='student-sheet-title-row';const title=root.querySelector(':scope>h2');title.before(heading);heading.append(title,$('student-sheet-count'));
 const edit=document.createElement('form');edit.id='student-sheet-edit';edit.hidden=true;edit.innerHTML='<strong id="student-sheet-edit-name"></strong><label>سبب تعديل الشعبة أو الصف<input id="student-sheet-reason" required minlength="5" maxlength="1000"></label><button type="submit">حفظ التعديل</button><button type="button" id="student-sheet-cancel">إلغاء</button><p id="student-sheet-error" role="alert"></p>';actions.after(edit);
 edit.onsubmit=saveSheetSection;$('student-sheet-cancel').onclick=()=>{if(studentSheetSaving)return;studentSheetEdit=null;renderDirectory();};
 $('directory-search').oninput=()=>renderDirectory();for(const key of ['grade','section','state'])$('sheet-'+key).onchange=()=>renderDirectory();$('sheet-export').onclick=exportStudentSheet;
}
// Virtual rows need stable column widths even when the widest record is off screen.
// Measure the whole directory, not just the visible rows, and retain manual widths.
const directorySizes=new WeakMap();
function fitDirectoryColumns(columns,rows,mode){
 const cacheKey=mode+':'+workspaceContext?.periodId+':'+document.fonts?.status;
 const cached=directorySizes.get(directory);
 if(cached?.key===cacheKey)return cached.columns.map(c=>c.slice());
 const sheetTextWidths=new Map();
 const ctx=document.createElement('canvas').getContext('2d');
 if(!ctx)return columns;
 const family=getComputedStyle($('school-students')).fontFamily;
 ctx.font='500 14px '+family;
 const width=value=>{
  const text=String(value??'');
  if(!text)return 0;
  if(!sheetTextWidths.has(text))sheetTextWidths.set(text,Math.ceil(ctx.measureText(text).width));
  return sheetTextWidths.get(text);
 };
 const minimum={name:185,guardian:150,address:120,section:84,phone:110,phone2:110,guardian_phone:110};
 const fitted=columns.map(([key,label,fallback])=>{
  if(key==='actions')return [key,label,fallback];
  const cap=key==='name'||key==='guardian'||key==='address'||key==='father_name'?440:265;
  let size=Math.max(minimum[key]||62,width(label)+(mode==='query'?35:30));
  for(const row of rows){
   const measured=width(row[key]);
   size=Math.max(size,mode==='guardians'&&key==='guardian'?Math.ceil(measured*1.25)+30:measured+27);
   if(size>=cap)break;
  }
  return [key,label,Math.min(cap,size)];
 });
 directorySizes.set(directory,{key:cacheKey,columns:fitted});
 return fitted.map(c=>c.slice());
}
function sheetData(){const enrollments=new Map(directory.enrollments.filter(e=>e.period_id===workspaceContext?.periodId).map(e=>[e.student_id,e])),sections=new Map(directory.sections.map(s=>[s.id,s])),guardians=new Map(directory.guardians.map(g=>[g.id,g]));return directory.students.map(s=>{const e=enrollments.get(s.id),section=sections.get(e?.section_id);let parts=[];try{parts=JSON.parse(s.name_parts||'[]');}catch{}return {...s,...Object.fromEntries(Array.from({length:5},(_,i)=>['name'+i,parts[i]||''])),guardian_number:guardians.get(s.guardian_id)?.number||'',guardian_phone:guardians.get(s.guardian_id)?.phone||'',enrollment:e,grade:section?.grade_code||'غير مقيد',gradeCode:section?.grade_code||'',section:section?.section_name||'',guardian:guardians.get(s.guardian_id)?.name||'',file:e?.file_number||'',form:e?.form_number||'',classification:sheetClasses[e?.classification]||'',year:workspaceContext?.periodName||'',genderLabel:{male:'ذكر',female:'أنثى'}[s.gender]||'',state:s.active?'نشط':'غير نشط'};});}
function updateCompactFilters(){
 for(const key of ['grade','section','state']){
  const select=$('sheet-'+key),label=select.parentElement;
  const text=select.selectedOptions[0]?.textContent||'';
  let value=text;
  if(key==='grade')value=select.value;
  if(key==='state'&&select.value==='unenrolled')value='غير مقيد';
  label.querySelector('.sheet-filter-value').textContent=select.value?value:select.getAttribute('aria-label');
  label.classList.toggle('filtered',!!select.value);
  select.title=select.getAttribute('aria-label')+' — '+text;
 }
}
function sheetUpdateFilters(rows){for(const key of ['grade','section']){const select=$('sheet-'+key),value=select.value,entries=[...new Set(rows.map(r=>r[key]).filter(Boolean))].sort(sheetCollator.compare);select.replaceChildren(new Option('الكل',''));for(const entry of entries)select.add(new Option(key==='grade'?gradeOptionLabel(entry):classLabels.section(entry),entry));select.value=entries.includes(value)?value:'';}}
renderDirectory=function(){
 if(!$('student-sheet-toolbar'))return originalSheetDirectory();if(globalThis.studentCellEdit)return;
 const mode=globalThis.studentSheetMode||'query';$('school-students').dataset.sheetMode=mode;
 if(mode==='guardian-review'){
  studentSheetRows=[];studentSheetColumns=[];
  $('student-list').replaceChildren();$('guardian-list').replaceChildren();
  renderGuardianReview();
  return;
 }
 $('guardian-review')?.remove();
 $('sheet-year').value=workspaceContext?.periodName||'لم يحدد';$('guardian-new').hidden=!directory.canManage||mode!=='guardians';$('student-new').hidden=!directory.canManage||mode!=='query';$('student-import-open').hidden=!directory.canManage||mode!=='query';
 const branch=$('directory-branch-view-label');if(branch){$('student-sheet-toolbar').append(branch);branch.hidden=true;}
 $('guardian-list').hidden=mode!=='guardians';$('student-list').hidden=mode==='guardians';
 for(const key of ['grade','section','state'])$('sheet-'+key).parentElement.hidden=mode==='guardians'||mode==='sections';$('sheet-sort-label').hidden=true;$('query-sort-checks').hidden=mode==='guardians';$('query-sort-file').checked=mode==='sections'?sectionSortPreset==='file':querySortPreset==='file';$('sheet-sort').value=sheetSortModes[mode]||'academic';
 $('student-sheet-edit').hidden=!studentSheetEdit;$('student-sheet-notice').textContent=directory.branchOverview?'عرض جميع الفروع للقراءة؛ اختر فرع الطالب عند الدخول لتعديله.':'انقر مرتين للتعديل';
 $('student-sheet-title-row').querySelector('h2').textContent={roster:'تسجيل ولوائح الطلاب',sections:'توزيع الطلاب على الشعب',query:'استعلام وتعديل بيانات الطلاب',guardians:'أولياء الأمور والطلاب المرتبطون'}[mode];
 $('school-students').querySelector(':scope>p').hidden=true;if($('sheet-columns')){const toolbar=$('student-sheet-toolbar');if(mode==='sections')toolbar.append($('query-sort-checks'),$('sheet-export'));else toolbar.append($('sheet-export'),$('query-sort-checks'));}
 const controls=$('student-sheet-toolbar').querySelectorAll('input,select,button');controls.forEach(c=>{if(c.id!=='sheet-year')c.disabled=!!studentSheetEdit||studentSheetSaving;});

 if(mode==='guardians'){renderGuardianSheet();return;}
 const all=sheetData().filter(r=>mode!=='sections'||(r.active&&r.enrollment));sheetUpdateFilters(all);if(mode==='query')updateCompactFilters();const query=normalizeStudentName($('directory-search').value);
 const rows=all.filter(r=>(!query||normalizeStudentName([r.number,r.name,r.file,r.form,r.external_school_number,r.phone,r.guardian,r.branch_number,r.branch_name].join(' ')).includes(query))&&(mode==='sections'||!$('sheet-grade').value||r.grade===$('sheet-grade').value)&&(mode==='sections'||!$('sheet-section').value||r.section===$('sheet-section').value)&&(mode==='sections'||!$('sheet-state').value||($('sheet-state').value==='unenrolled'?!r.enrollment:$('sheet-state').value==='active'?r.active:!r.active)));
 rows.sort((a,b)=>compareSheetStudents(a,b,sheetSortModes[mode]||'academic')); 
 const basic=[['number','رقم الطالب',90],['branch_number','الفرع',52],['name','اسم الطالب كاملًا',280],...['اسم الطالب','الأب','الجد','الجد الثاني','اللقب'].map((label,i)=>['name'+i,label,140]),['grade','الصف',54],['section','الشعبة',60],['external_school_number','الرقم المدرسي',115],['file','رقم الملف',100],['form','رقم الاستمارة',110],['classification','التصنيف',100],['genderLabel','الجنس',60],['state','نشط',70],['guardian_number','رقم ولي الأمر',120],['guardian','اسم ولي الأمر',230],['relationship','صلة ولي الأمر',130],['phone','الهاتف الأول',145],['phone2','الهاتف الثاني',145],['guardian_phone','هاتف ولي الأمر',145],['birth_date','تاريخ الميلاد',125],['birth_place','محل الميلاد',150],['nationality','الجنسية',110],['religion','الديانة',100],['address','العنوان',260],['father_name','اسم الأب كاملًا',250],['year','العام الدراسي',125],['branch_name','اسم الفرع',145],['actions','الإجراء',245]];
 const available=fitDirectoryColumns(mode==='sections'?[['file','رقم الملف',110],['name','اسم الطالب',380],['grade','الصف',100],['section','الشعبة',140]]:basic,all,mode);
 // Fit the four default columns on phones before applying any saved widths.
 if(mode==='sections'&&matchMedia('(max-width:700px)').matches){
  // Keep the measured name width. Narrow screens can scroll inside the sheet.
  const widths={file:67,grade:48,section:55};
  for(const column of available)if(column[0] in widths)column[2]=Math.min(column[2],widths[column[0]]);
 }
 studentSheetColumns=typeof visibleStudentColumns==='function'?visibleStudentColumns(available):available;studentSheetRows=rows;
 $('student-sheet-count').textContent=rows.length+' طالبًا من '+all.length+' — جميع النتائج في جدول واحد';
 if(mode==='sections'){
  const notice=$('student-sheet-notice');
  if(!directory.branchOverview)notice.textContent=!directory.canManage?'عرض فقط':studentSheetColumns.some(c=>c[0]==='section')?'انقر مرتين على الشعبة لتعديلها.':'أظهر عمود الشعبة لبدء التوزيع.';
 }
 renderVirtualStudentSheet(rows,studentSheetColumns);
 if(studentSheetEdit){$('student-sheet-edit-name').textContent='تعديل قيد '+studentSheetEdit.row.name;$('student-sheet-reason').value=studentSheetEdit.reason||'';}
};
// Refit the table when the viewport width changes, keeping the current scroll position.
let sectionSheetFrame,sectionViewportWidth=innerWidth;
window.addEventListener('resize',()=>{
 if(sectionViewportWidth===innerWidth)return;
 sectionViewportWidth=innerWidth;
 if(globalThis.studentSheetMode!=='sections')return;
 cancelAnimationFrame(sectionSheetFrame);
 sectionSheetFrame=requestAnimationFrame(()=>{
  if(globalThis.studentSheetMode!=='sections'||studentCellEdit||studentSheetSaving||studentSheetEdit||!$('student-sheet-toolbar').offsetWidth||!$('student-columns-menu').hidden)return;
  const root=$('student-list'),top=root.scrollTop,left=root.scrollLeft;
  renderDirectory();root.scrollTop=top;root.scrollLeft=left;
 });
});
function renderVirtualStudentSheet(rows,columns){
 const root=$('student-list');root.className='sheet-scroll';root.tabIndex=0;root.setAttribute('aria-label','جدول الطلاب — تمرير لجميع السجلات');root.replaceChildren();const table=document.createElement('table');table.className='workspace-sheet';table.style.width=columns.reduce((sum,c)=>sum+c[2],0)+'px';table.setAttribute('aria-rowcount',String(rows.length+1));const cg=document.createElement('colgroup');for(const [,label,width] of columns){const col=document.createElement('col');col.style.width=width+'px';cg.append(col);}table.append(cg);const head=table.createTHead().insertRow();for(const [index,[key,label]]of columns.entries()){const th=document.createElement('th');th.scope='col';th.dataset.column=key;if(index<2){th.className='sheet-pin-'+index;th.style.right=(index===0?0:columns[0][2])+'px';}th.oncontextmenu=e=>{e.preventDefault();openStudentColumns(e.clientX,e.clientY);};if(globalThis.studentSheetMode==='sections'&&key==='section'){th.title='انقر مرتين لبدء توزيع الشعب؛ Enter يحفظ وينتقل للطالب التالي';th.ondblclick=()=>beginSectionDistribution();}if(!['actions','target'].includes(key)){const b=document.createElement('button');b.type='button';b.textContent=label+(studentSheetSort.key===key?(studentSheetSort.direction===1?' ↑':' ↓'):'');b.onclick=()=>{if(studentSheetEdit||globalThis.studentCellEdit||(globalThis.studentSheetMode==='sections'&&key==='section'))return;sheetSortModes[globalThis.studentSheetMode]='custom';if(globalThis.studentSheetMode==='query')querySortPreset='';else if(globalThis.studentSheetMode==='sections')sectionSortPreset='';sectionEditQueue=null;studentSheetSort={key,direction:studentSheetSort.key===key?-studentSheetSort.direction:1};renderDirectory();};th.append(b);th.setAttribute('aria-sort',studentSheetSort.key===key?(studentSheetSort.direction===1?'ascending':'descending'):'none');}else th.textContent=label;head.append(th);if(['query','sections'].includes(globalThis.studentSheetMode)&&typeof attachStudentColumnResize==='function')attachStudentColumnResize(th,index,columns,table,cg);}
 const body=table.createTBody();let first=-1,last=-1,scheduled=false;
 const draw=()=>{scheduled=false;const start=Math.max(0,Math.floor((root.scrollTop-36)/36)-8),end=Math.min(rows.length,start+Math.max(45,Math.ceil(root.clientHeight/36)+16));if(globalThis.studentCellEdit)return;if(start===first&&end===last)return;first=start;last=end;const fragment=document.createDocumentFragment();const spacer=height=>{if(height<1)return;const tr=document.createElement('tr');tr.className='sheet-spacer';tr.setAttribute('aria-hidden','true');const td=tr.insertCell();td.colSpan=columns.length;td.style.height=height+'px';fragment.append(tr);};spacer(start*36);
  for(let i=start;i<end;i++){const row=rows[i],tr=document.createElement('tr');tr.dataset.studentRow=row.id;tr.setAttribute('aria-rowindex',String(i+2));if(studentSheetEdit?.row.id===row.id)tr.className='sheet-editing';for(const [j,[key]]of columns.entries()){const td=tr.insertCell();td.dataset.column=key;if(j<2){td.className='sheet-pin-'+j;td.style.right=(j===0?0:columns[0][2])+'px';}if(key==='actions'){const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;td.append(b);};if(directory.canManage){if(globalThis.studentSheetMode==='sections'){if(row.enrollment)button('تعديل الشعبة',()=>startSheetSection(row));else button('تسجيل سنوي',()=>openEnrollment(row));}else{button('تعديل البيانات',()=>openStudent(row));button('القيد',()=>openEnrollment(row));}}if(groupRecords()&&!directory.branchOverview&&globalThis.studentSheetMode!=='sections')button('الوثائق',()=>openStudentRecords(row.id));if(!td.children.length)td.textContent='عرض فقط';}
    else if(key==='target'&&studentSheetEdit?.row.id===row.id){const select=document.createElement('select');select.id='sheet-target-section';select.setAttribute('aria-label','الشعبة الجديدة للطالب '+row.name);for(const s of directory.sections.filter(s=>s.active&&s.period_id===workspaceContext?.periodId&&s.branch_id===row.branch_id))select.add(new Option(gradeOptionLabel(s.grade_code)+' / '+classLabels.section(s.section_name),s.id));select.value=studentSheetEdit.sectionId;select.disabled=studentSheetSaving;select.onchange=()=>{studentSheetEdit.sectionId=select.value;};td.append(select);}
    else{const value=key==='target'?'—':row[key]??'';td.textContent=value===''?'—':key==='section'&&typeof studentSectionLabel==='function'?studentSectionLabel(String(value)):String(value);td.title=td.textContent;td.tabIndex=0;td.onclick=()=>{root.querySelector('.sheet-cell-selected')?.classList.remove('sheet-cell-selected');td.classList.add('sheet-cell-selected');};if(typeof attachStudentCell==='function')attachStudentCell(td,row,key);td.onkeydown=e=>{if(e.target!==td)return;if(typeof handleStudentCellKey==='function'&&handleStudentCellKey(e,td,row,key))return;if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const next=tr.cells[j+(e.key==='ArrowLeft'?1:-1)];next?.focus();}else if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();const next=e.key==='ArrowDown'?tr.nextElementSibling:tr.previousElementSibling;next?.cells[j]?.focus();}};}}
   if(row.guardian_id){
    const cell=tr.querySelector('td[data-column="guardian"]');
    if(cell){
     const inspect=document.createElement('button');
     inspect.type='button';inspect.className='guardian-family-preview';inspect.textContent='عرض';
     inspect.title='عرض الطلاب المرتبطين بولي الأمر';inspect.setAttribute('aria-label',inspect.title+' '+row.guardian);
     inspect.setAttribute('aria-haspopup','dialog');
     inspect.onclick=event=>{
      event.stopPropagation();
      const guardian=directory.guardians.find(g=>g.id===row.guardian_id);
      if(guardian)showGuardianFamily(guardian,row.id);
     };
     inspect.ondblclick=event=>event.stopPropagation();
     cell.prepend(inspect);
    }
   }
   fragment.append(tr);
  }spacer((rows.length-end)*36);body.replaceChildren(fragment);
 };root.onscroll=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(draw);}};root.onkeydown=e=>{if(e.target!==root)return;if(e.ctrlKey&&['End','Home'].includes(e.key)){e.preventDefault();root.scrollTop=e.key==='End'?root.scrollHeight:0;}};root.append(table);draw();if(!rows.length){const p=document.createElement('p');p.textContent='لا توجد نتائج تطابق البحث.';root.append(p);}
 if(studentSheetEdit){const at=rows.findIndex(r=>r.id===studentSheetEdit.row.id);root.scrollTop=Math.max(0,at*36-36);draw();}
}
function startSheetSection(row){if(!directory.canManage||!row.enrollment)return;if(studentSheetEdit&&!studentSheetCanLeave())return;studentSheetEdit={row,sectionId:row.enrollment.section_id,reason:'',token:row.enrollment.correction_token};$('student-sheet-error').textContent='';renderDirectory();$('student-sheet-edit').scrollIntoView({block:'nearest'});}
async function saveSheetSection(event){event.preventDefault();if(!studentSheetEdit||studentSheetSaving)return;const current=studentSheetEdit;current.reason=$('student-sheet-reason').value;studentSheetSaving=true;$('student-sheet-edit').querySelectorAll('input,button').forEach(e=>e.disabled=true);const selector=$('sheet-target-section');if(selector)selector.disabled=true;
 try{const e=current.row.enrollment;await api(directoryPath('enrollment-corrections'),{method:'POST',body:{id:e.id,token:current.token,sectionId:current.sectionId,fileNumber:e.file_number,formNumber:e.form_number,classification:e.classification||'',reason:current.reason}});studentSheetEdit=null;await loadDirectory();message('تم تعديل القيد وتسجيل السبب والقيم السابقة والجديدة.');}catch(error){$('student-sheet-error').textContent=error.message;}finally{studentSheetSaving=false;$('student-sheet-edit').querySelectorAll('input,button').forEach(e=>e.disabled=false);renderDirectory();}}
function renderGuardianSheet(){
 // Keep the original per-guardian controls and their permission checks.
 originalSheetDirectory();$('student-list').hidden=true;
 const root=$('guardian-list'),cards=[...root.children];
 root.hidden=false;root.className='sheet-scroll guardian-sheet';root.tabIndex=0;
 root.setAttribute('aria-label','جدول أولياء الأمور');
 const byGuardian=new Map();
 for(const student of directory.students){
  if(!student.guardian_id)continue;
  if(!byGuardian.has(student.guardian_id))byGuardian.set(student.guardian_id,[]);
  byGuardian.get(student.guardian_id).push(student.name);
 }
 const all=directory.guardians.map(g=>{
  const names=byGuardian.get(g.id)||[];
  return {number:g.number,guardian:g.name,phone:g.phone,address:g.address,children:names.join('، '),
   account:g.account_code||'غير مرتبط',state:g.active?'نشط':'غير نشط',count:names.length,record:g,searchNames:names.join(' ')};
 });
 const query=normalizeStudentName($('directory-search').value);
 const rows=all.filter(r=>!query||ahmedFilter([r.number,r.guardian,r.searchNames,r.phone,r.record.account_code].join(' ')).includes(query));
 const catalog=fitDirectoryColumns([
  ['number','رقم ولي الأمر',112],['guardian','الاسم',200],['phone','الهاتف',110],['address','العنوان',120],
  ['children','الطلاب المرتبطون',200],['account','الحساب',120],['state','الحالة',80],['actions','الإجراءات',directory.canLinkAccounts?340:100]
 ],all,'guardians');
 const columns=visibleStudentColumns(catalog);
 studentSheetColumns=columns.map(([key,label,width])=>[key,key==='account'?'الحساب المحاسبي':label,width]);studentSheetRows=rows;
 const table=document.createElement('table');table.className='workspace-sheet';
 const group=document.createElement('colgroup');table.append(group);
 const head=table.createTHead().insertRow();
 for(const [index,[key,label,width]] of columns.entries()){
  const col=document.createElement('col');col.style.width=width+'px';group.append(col);
  const th=document.createElement('th');th.scope='col';th.dataset.column=key;th.textContent=label;th.title=label;
  th.oncontextmenu=e=>{e.preventDefault();openStudentColumns(e.clientX,e.clientY);};head.append(th);
  attachStudentColumnResize(th,index,columns,table,group);
 }
 const body=table.createTBody();
 rows.forEach((row,i)=>{
  const g=row.record,tr=body.insertRow();
  tr.onclick=event=>{if(!event.target.closest('[data-column="actions"]'))showGuardianFamily(g);};
  for(const [key] of columns){
   const cell=tr.insertCell();cell.dataset.column=key;
   if(key==='actions'){
    for(const control of [...(cards[i]?.children||[])])if(['BUTTON','SELECT'].includes(control.tagName))cell.append(control);
   }else if(key==='guardian'){
    const button=document.createElement('button');button.type='button';button.className='guardian-family-open';
    button.textContent=g.name;button.title=g.name+' · عرض الطلاب المرتبطين · '+row.count;
    button.setAttribute('aria-haspopup','dialog');cell.append(button);
   }else if(key==='children'){
    cell.title=row.children;cell.textContent=row.count+' · '+(row.children||'لا يوجد');
   }else{
    cell.textContent=row[key]||'—';cell.title=cell.textContent;
    if(key==='account'&&g.account_code){cell.className='guardian-account-code';cell.dir='ltr';}
    if(key==='phone')cell.dir='ltr';
   }
  }
 });
 root.replaceChildren(table);
 $('student-sheet-notice').textContent='اضغط على الصف لعرض الطلاب المرتبطين.';
 $('student-sheet-count').textContent=rows.length+' ولي أمر — جميع النتائج';
 if(!rows.length)root.insertAdjacentHTML('beforeend','<p>لا يوجد أولياء أمور يطابقون البحث.</p>');
}
function exportStudentSheet(){const cols=studentSheetColumns.filter(c=>!['actions','target'].includes(c[0])),quote=value=>'"'+String(value??'').replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"';const csv='\uFEFF'+[cols.map(c=>c[1]),...studentSheetRows.map(r=>cols.map(c=>r[c[0]]??''))].map(row=>row.map(quote).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='كشف-'+(globalThis.studentSheetMode==='guardians'?'أولياء-الأمور':'الطلاب')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
installStudentSheet();

// Keep the form within the current directory and reuse the sheet's numeric file ordering.
function installStudentNavigator(){
 const form=$('student-form'),dialog=$('student-dialog'),nav=document.createElement('div');
 nav.className='student-navigator';nav.hidden=true;
 nav.innerHTML='<div class="form-student-search"><input type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="form-student-options" aria-label="بحث باسم الطالب أو رقم الملف" placeholder="اسم الطالب أو رقم الملف" autocomplete="off"><div id="form-student-options" role="listbox" hidden></div></div><select aria-label="ترتيب التنقل"><option value="academic">حسب الصف</option><option value="file">حسب الملف</option></select><button type="button" title="الطالب السابق" aria-label="الطالب السابق">→</button><button type="button" title="الطالب التالي" aria-label="الطالب التالي">←</button>';
 form.querySelector('.student-context').append(nav);
 const search=nav.querySelector('input'),list=$('form-student-options'),sort=nav.querySelector('select'),[previous,next]=nav.querySelectorAll('button');
 let rows=[],directoryRows=[],matches=[],index=-1,highlight=-1,baseline='',opening=false;
 const snapshot=()=>JSON.stringify([...form.elements].filter(el=>!nav.contains(el)&&el.matches('input,select,textarea')).map(el=>el.type==='checkbox'?el.checked:el.value));
 function hide(){
  list.hidden=true;list.replaceChildren();matches=[];highlight=-1;
  search.setAttribute('aria-expanded','false');search.removeAttribute('aria-activedescendant');
 }
 function reorder(){
  const compare=(a,b)=>compareSheetStudents(a,b,sort.value);
  directoryRows.sort(compare);
  if(rows!==directoryRows)rows.sort(compare);
  index=rows.findIndex(s=>s.id===studentEditing.id);
  previous.disabled=index<=0;next.disabled=index<0||index===rows.length-1;
  search.value=rows[index]?.name||studentEditing.name;
  search.title=search.value;
  hide();
 }
 function move(target){
  if(!target||$('student-save').disabled||studentGuardianPicker?.input.disabled)return;
  if(target.id!==studentEditing.id){
   if(snapshot()!==baseline&&!confirm('هناك تعديلات غير محفوظة. هل تريد تركها والانتقال إلى '+target.name+'؟')){
    reorder();return;
   }
   if(!rows.some(r=>r.id===target.id))rows=directoryRows;
   opening=true;
   try{openStudent(directory.students.find(s=>s.id===target.id)||target);}finally{opening=false;}
  }else reorder();
 }
 function mark(i){
  if(!matches.length)return;
  highlight=Math.max(0,Math.min(i,matches.length-1));
  for(const [n,option] of [...list.children].entries())option.setAttribute('aria-selected',String(n===highlight));
  const item=list.children[highlight];
  search.setAttribute('aria-activedescendant',item.id);
  item.scrollIntoView({block:'nearest'});
 }
 function show(value){
  hide();
  const q=normalizeStudentName(value);
  matches=q?directoryRows.filter(s=>normalizeStudentName(s.name).includes(q)||ahmedFilter(s.file).includes(q)):rows;
  const fragment=document.createDocumentFragment();
  for(const [i,row] of matches.entries()){
   const option=document.createElement('div');option.id='form-student-'+i;option.role='option';
   option.textContent=[row.file||'—',row.name,row.grade+' '+classLabels.section(row.section),!row.active?'غير نشط':''].filter(Boolean).join(' · ');
   option.onmousedown=e=>e.preventDefault();option.onclick=()=>move(row);fragment.append(option);
  }
  if(!matches.length){const empty=document.createElement('div');empty.textContent='لا يوجد طالب مطابق';fragment.append(empty);}
  list.append(fragment);list.hidden=false;search.setAttribute('aria-expanded','true');
  const exact=q?matches.findIndex(r=>ahmedFilter(r.file)===q):index;
  mark(Math.max(0,exact));
 }
 search.onfocus=()=>{search.select();show('');};
 search.onclick=()=>{if(list.hidden){search.select();show('');}};
 search.oninput=()=>show(search.value);
 search.onkeydown=e=>{
  if(e.isComposing||!['ArrowUp','ArrowDown','Enter','Escape'].includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  if(e.key==='Escape'){reorder();search.select();}
  else if(e.key==='Enter')move(matches[highlight]);
  else if(list.hidden)show('');
  else mark(highlight+(e.key==='ArrowDown'?1:-1));
 };
 search.onblur=()=>{if(!list.hidden)reorder();};
 sort.onchange=reorder;previous.onclick=()=>move(rows[index-1]);next.onclick=()=>move(rows[index+1]);
 const original=openStudent;
 openStudent=function(row=null){
  const order=opening?sort.value:querySortPreset==='file'?'file':'academic';
  hide();nav.hidden=true;
  original(row);
  if(!row||directory.branchOverview||!directory.canManage)return;
  if(!opening){
   const inSheet=schoolPage==='students'&&['query','roster'].includes(studentSheetMode)&&studentSheetRows.some(r=>r.id===row.id);
   directoryRows=sheetData().filter(s=>s.branch_id===row.branch_id);
   rows=inSheet?studentSheetRows.filter(s=>s.branch_id===row.branch_id):directoryRows;
  }
  nav.hidden=false;sort.value=order;reorder();baseline=snapshot();
  if(opening){
   form.querySelector('.dialog-body')?.scrollTo(0,0);
   dialog.scrollTop=0;
  }
 };
 dialog.addEventListener('close',()=>{hide();rows=[];directoryRows=[];baseline='';search.value='';});
}
installStudentNavigator();

// A suggestion has no ID. Only an explicit save may link the student.
function proposedFatherName(s){
 let parts;
 try{parts=JSON.parse(s.name_parts||'[]');}catch{}
 if(Array.isArray(parts)&&parts.length===5&&parts[1]&&parts[4]){
  return parts.slice(1,5).map(x=>String(x||'').trim()).filter(Boolean).join(' ');
 }
 return String(s.father_name||'').trim()||(Array.isArray(parts)?parts.slice(1,5).filter(Boolean).join(' '):'');
}

function guardianDraftOptions(name,branchId,guardians,accounts){
 const key=ahmedFilter(name),matches=ahmedMatcher(name);
 const related=guardians.filter(g=>g.branch_id===branchId&&key&&matches(g.name,g.number,g.account_code));
 const exact=related.filter(g=>ahmedFilter(g.name)===key);
 const options=accounts.filter(a=>a.branch_id===branchId&&key&&ahmedFilter(a.name)===key);
 return {related,exact,options};
}

// Names can flag a comparison, never a link.

function guardianReviewRows(students,guardians,branchId){
 const byId=new Map(guardians.map(g=>[g.id,g])),families=new Map();
 const rows=students.filter(s=>!branchId||s.branch_id===branchId).map(s=>{
  const guardian=byId.get(s.guardian_id);
  const issue=!s.guardian_id?'missing':!guardian||!guardian.active||guardian.branch_id!==s.branch_id?'guardian':
   !guardian.account_id?'account':!guardian.account_code||!guardian.account_usable?'blocked':'';
  const proposal=proposedFatherName(s);
  const row={student:s,guardian,issue,peers:null,proposal};
  const father=ahmedFilter(proposal);
  if(father.split(' ').length>=3){
   const key=JSON.stringify([s.branch_id,father]);
   if(!families.has(key))families.set(key,[]);
   families.get(key).push(row);
  }
  return row;
 });
 for(const family of families.values()){
  const links=new Set(family.map(r=>r.student.guardian_id).filter(Boolean));
  if(links.size>1)for(const row of family)if(row.student.guardian_id)row.peers=family;
 }
 return rows;
}

function guardianReviewFilter(rows,scope,query){
 const matches=ahmedMatcher(query);
 return rows.filter(({student:s,guardian:g,proposal})=>
  (scope==='all'||(scope==='current'?s.active&&s.enrollment:scope==='inactive'?!s.active:!s.enrollment))&&
  matches(s.name,s.file,s.form,proposal,g?.name,g?.account_code,classLabels.group(s.grade+' '+s.section)));
}

function orderGuardianReview(rows,byFile){
 const ready=row=>!row.issue&&!row.peers;
 return rows.sort((a,b)=>(byFile?0:Number(ready(a))-Number(ready(b)))||compareSheetStudents(a.student,b.student,'file'));
}

function reviewGuardianDraft({student,proposal,guardian:linked}){
 const dialog=document.createElement('dialog');
 dialog.className='review-detail guardian-draft-dialog';
 dialog.setAttribute('aria-label','مراجعة ولي الأمر');
 dialog.innerHTML=`<div class="dialog-header"><h2>مراجعة ولي الأمر</h2><button type="button">إلغاء</button></div>
  <div class="dialog-body">
   <strong></strong>
   <div class="ahmed-tools review-fields">
    <label>اسم ولي الأمر <span class="review-draft">مسودة</span>
     <input type="search" maxlength="200" autocomplete="off" placeholder="اكتب الاسم أو ابحث عن ولي أمر" aria-controls="review-matches">
    </label>
    <label>صلة القرابة<input type="text" maxlength="200" placeholder="ولي أمر"></label>
    <div id="review-matches" role="group" aria-label="أولياء الأمور المطابقون"></div>
    <label class="review-account"><span>رقم الحساب</span><input dir="ltr" readonly></label>
    <label class="review-options" hidden>اختر الحساب المطابق<select></select></label>
   </div>
   <p role="status"></p><p role="alert"></p>
   <div class="ahmed-tools"><button type="button" class="primary">حفظ</button></div>
  </div>`;
 const [cancel,save]=dialog.querySelectorAll('button');
 const [input,relationship,code]=dialog.querySelectorAll('input');
 const account=dialog.querySelector('select'),matches=dialog.querySelector('#review-matches');
 const status=dialog.querySelector('[role=status]'),error=dialog.querySelector('[role=alert]');
 const branch=student.branch_id;
 let busy=false,choice=linked||null,options=[];
 dialog.querySelector('strong').textContent=student.name+' · ملف '+(student.file||'—')+' · استمارة '+(student.form||'—');
 input.value=linked?.name||proposal;
 relationship.value=guardianRelationDefault(student);
 if(linked){
  input.readOnly=relationship.readOnly=true;
  dialog.querySelector('.review-draft').hidden=true;
 }else attachGuardianRelation(relationship);
 function update(){
  error.textContent='';
  const existing=choice?.account_id,blocked=existing&&!choice.account_usable;
  const selected=options.find(a=>a.id===account.value);
  const pending=!choice||!input.value.trim()||blocked||options.length&&!selected;
  save.disabled=busy||!!pending;
  code.value=!choice?'':existing?choice.account_code||'':options.length?selected?.code||'':directory.guardianCodePreview||'';
  code.placeholder=pending?'—':'يُحدّد عند الحفظ';
  code.previousElementSibling.textContent=choice&&!existing&&!options.length?'رقم الحساب المقترح':'رقم الحساب';
  status.textContent=!input.value.trim()?'اكتب اسم ولي الأمر أولًا.':
   !choice?'اختر السجل الصحيح أو أكمل الاسم.':
   blocked?'الحساب غير متاح. راجع دليل الحسابات.':
   options.length&&!selected?'يوجد حساب بهذا الاسم. تحقّق من رقمه قبل الربط.':
   existing||selected?'سيُستخدم الحساب المحدد دون إنشاء حساب آخر.':
   'يُنشأ الحساب دون رصيد، ويُعتمد الرقم عند الحفظ.';
 }
 function choose(g){
  choice=g;matches.replaceChildren();
  if(g?.id)input.value=g.name;
  options=g&&!g.account_id?guardianDraftOptions(input.value,branch,[],directory.guardianAccountOptions||[]).options:[];
  account.parentElement.hidden=!options.length;
  account.replaceChildren(new Option('اختر رقم الحساب',''));
  for(const a of options)account.add(new Option(a.code+' — '+a.name,a.id));
  update();
 }
 function suggest(){
  const name=input.value.trim();
  const {related,exact}=guardianDraftOptions(name,branch,directory.guardians,[]);
  const allowNew=name&&!exact.length&&!/^[0-9]+$/.test(ahmedFilter(name));
  choose(allowNew&&!related.length?{}:null);
  function offer(text,g,disabled=false){
   const button=document.createElement('button');
   button.type='button';button.disabled=disabled;button.textContent=text;
   button.onclick=()=>{if(!busy){choose(g);relationship.focus();}};
   matches.append(button);
  }
  for(const g of related){
   offer(g.name+' · رقم '+g.number+(g.account_code?' · حساب '+g.account_code:'')+(g.active?'':' · غير نشط'),g,!g.active);
  }
  if(related.length&&allowNew)offer('إضافة ولي أمر جديد بهذا الاسم',{});
 }
 input.oninput=suggest;
 input.onkeydown=e=>{
  if(e.key==='ArrowDown'||e.key==='Enter'){
   e.preventDefault();(matches.querySelector('button:enabled')||relationship).focus();
  }
 };
 account.onchange=update;
 cancel.onclick=()=>dialog.close();
 dialog.oncancel=e=>{if(busy)e.preventDefault();};
 dialog.onclose=()=>dialog.remove();
 save.onclick=async()=>{
  if(save.disabled||busy||!choice)return;
  const accountId=account.value||undefined;
  const body=linked?{guardianId:linked.id,accountId}:{
   studentId:student.id,token:student.edit_token,relationship:guardianRelationValue(relationship.value),
   guardianId:choice.id,name:choice.id?undefined:input.value.trim(),createAccount:!choice.account_id,accountId};
  busy=true;
  for(const el of [save,cancel,input,relationship,account])el.disabled=true;
  status.textContent='جارٍ الحفظ…';
  let saved;
  try{
   saved=await api(directoryPath(linked?'guardian-account':'student-guardian'),{method:'POST',body});
  }catch(e){
   busy=false;cancel.disabled=input.disabled=relationship.disabled=account.disabled=false;
   update();error.textContent=e.message;return;
  }
  dialog.close();
  try{
   await loadDirectory();
   const number=saved.guardian?.account_code||directory.guardians.find(g=>g.id===linked?.id)?.account_code;
   message('تم حفظ الارتباط'+(number?' · رقم الحساب '+number:''));
  }catch{message('تم الحفظ. تعذر تحديث القائمة، اضغط تحديث لعرض الارتباط.',true);}
 };
 if(linked)choose(linked);else suggest();
 document.body.append(dialog);dialog.showModal();
 (linked?options.length?account:save:input).focus();
}

function renderGuardianReview(){
 const root=$('school-students');
 let panel=$('guardian-review');
 if(!panel){
  panel=document.createElement('section');panel.id='guardian-review';
  panel.innerHTML=`<div class="review-heading"><h2>مراجعة ارتباط الطلاب بأولياء الأمور</h2><span></span></div>
   <div class="ahmed-tools review-query">
    <label class="review-search"><span>بحث</span><input type="search" placeholder="الاسم، الملف، الاستمارة أو الحساب"></label>
    <label><span>الطلاب</span><select><option value="current">النشطون المقيدون هذا العام</option><option value="all">جميع الطلاب</option><option value="inactive">غير النشطين</option><option value="unregistered">غير المقيدين هذا العام</option></select></label>
   </div>
   <div class="review-toolbar">
    <div class="review-filters" role="group" aria-label="تصفية حسب الارتباط"></div>
    <div class="ahmed-tools review-actions">
     <label class="review-sort"><input type="checkbox" id="review-by-file">ترتيب حسب الملف</label>
     <button type="button" class="review-columns" aria-expanded="false" aria-controls="student-columns-menu">الأعمدة</button>
     <button type="button" class="review-refresh">تحديث</button>
    </div>
   </div>
   <div class="ahmed-table" tabindex="0" role="region" aria-label="روابط الطلاب">
    <table><colgroup></colgroup><thead><tr></tr></thead><tbody></tbody></table>
   </div>
   <div class="review-pages"><button type="button">السابق</button><span role="status"></span><button type="button">التالي</button></div>`;
  root.append(panel);
 }
 const search=panel.querySelector('input[type=search]'),scope=panel.querySelector('select'),byFile=panel.querySelector('#review-by-file');
 const refresh=panel.querySelector('.review-refresh'),filters=panel.querySelector('.review-filters');
 const body=panel.querySelector('tbody'),status=panel.querySelector('[role=status]');
 const [back,next]=panel.querySelectorAll('.review-pages button'),scroll=panel.querySelector('.ahmed-table');
 panel.querySelector('.review-heading span').textContent=workspaceContext?.periodName||'';
 const rows=guardianReviewRows(sheetData(),directory.guardians,directory.branchId);
 const labels={missing:'بلا ولي أمر',guardian:'مراجعة ولي الأمر',account:'بلا حساب',blocked:'حساب غير متاح',similar:'إخوة محتملون',ready:'مكتمل'};
 const groups=[
  ['all','الكل',()=>true],
  ['missing','بلا ولي أمر',r=>r.issue==='missing'],
  ['account','بلا حساب',r=>r.issue==='account'],
  ['other','رابط غير متاح',r=>['guardian','blocked'].includes(r.issue)],
  ['similar','إخوة محتملون',r=>!!r.peers],
  ['ready','مكتمل',r=>!r.issue&&!r.peers]
 ];
 const pageSize=30;
 let page=Number(panel.dataset.page)||0,selected=panel.dataset.filter||'all';
 const key=r=>r.issue||(r.peers?'similar':'ready');
 orderGuardianReview(rows,byFile.checked);
 const table=body.closest('table'),head=table.tHead.rows[0],colgroup=table.querySelector('colgroup');
 const columnsButton=panel.querySelector('.review-columns');
 const catalog=[
  ['file','رقم الملف',73],['form','رقم الاستمارة',93],['name','الطالب',180],['class','الصف والشعبة',98],
  ['guardian','ولي الأمر',172],['relation','صلة القرابة',81],['code','رقم الحساب',90],
  ['status','حالة الربط',107],['action','المراجعة',103]
 ];
 let columns=[];
 const context={
  mode:'guardian-review',button:columnsButton,catalog,
  key:()=>['guardian-review-columns-v1',actor.schoolId,actor.id].join(':'),
  resize(key,width){
   colgroup.children[columns.findIndex(c=>c[0]===key)].style.width=width+'px';
   table.style.width=columns.reduce((sum,c)=>sum+c[2],0)+'px';
  },
  apply(){
   if(!panel.isConnected)return;
   columns=visibleStudentColumns(catalog,context);
   colgroup.replaceChildren(...columns.map(()=>document.createElement('col')));
   head.replaceChildren(...columns.map(([key,label],index)=>{
    const th=document.createElement('th');th.dataset.key=key;th.scope='col';th.textContent=label;
    attachStudentColumnResize(th,index,columns,table,colgroup,context);
    return th;
   }));
   draw();
  }
 };
 columnsButton.onclick=()=>columnContext===context?closeStudentColumns(true):openStudentColumns(undefined,undefined,context);
 head.oncontextmenu=e=>{e.preventDefault();openStudentColumns(e.clientX,e.clientY,context);};
 function renderRow(row){
  const s=row.student,g=row.guardian,tr=body.insertRow(),missing=row.issue==='missing';
  const canLink=!directory.branchOverview&&guardianFinancialAllowed()&&!!s.branch_id&&s.branch_id===workspaceContext?.branchId;
  const offer=canLink&&((missing&&directory.canManage&&accessAllowed('students.write'))||row.issue==='account');
  const values={
   file:s.file,form:s.form,name:s.name,guardian:missing?row.proposal:g?.name,
   class:s.enrollment?[classLabels.grade(s.grade),classLabels.section(s.section)].join(' '):'غير مقيد',
   relation:missing?'الأب':s.relationship||'ولي أمر',code:g?.account_code
  };
  for(const [field] of columns){
   const cell=tr.insertCell();cell.className='review-'+field;
   if(field==='status'){
    const tag=document.createElement('span');tag.dataset.issue=key(row);
    tag.textContent=missing&&row.proposal?'مسودة':labels[key(row)];
    cell.append(tag);
   }else if(field==='action'){
    const button=document.createElement('button');button.type='button';
    button.textContent=offer?(missing?'مراجعة وحفظ':'ربط الحساب'):row.peers?'مقارنة':'عرض';
    button.setAttribute('aria-label',button.textContent+' · '+s.name);
    button.onclick=()=>offer?reviewGuardianDraft(row):inspect(row);
    if(offer)button.className='review-save';
    cell.append(button);
    if(offer&&row.peers){
     const compare=document.createElement('button');compare.type='button';compare.textContent='مقارنة';
     compare.onclick=()=>inspect(row);cell.append(compare);
    }
   }else{
    cell.textContent=values[field]||'—';
    if(field==='name'&&!s.active){const small=document.createElement('small');small.textContent='غير نشط';cell.append(small);}
   }
  }
 }
 function inspect(row){
  const dialog=document.createElement('dialog');dialog.className='review-detail';
  dialog.setAttribute('aria-label','تفاصيل الارتباط');
  dialog.innerHTML=`<div class="dialog-header"><h2></h2><button type="button">إغلاق</button></div>
   <div class="dialog-body"><p></p><div class="ahmed-table" tabindex="0"><table><thead><tr><th>الملف</th><th>الاستمارة</th><th>الطالب</th><th>ولي الأمر</th><th>رقم الحساب</th></tr></thead><tbody></tbody></table></div></div>`;
  dialog.querySelector('h2').textContent=row.peers?'مقارنة الارتباطات':'تفاصيل الارتباط';
  const notes={missing:'لم يُحدّد ولي أمر لهذا الطالب. الاسم المقترح مسودة فقط.',guardian:'راجع حالة ولي الأمر والفرع المرتبط به.',account:'ولي الأمر مرتبط بالطالب دون حساب محاسبي.',blocked:'راجع حالة الحساب ونوعه وفرعه في دليل الحسابات.',ready:'الطالب مرتبط بولي أمر وحساب محاسبي.'};
  dialog.querySelector('p').textContent=(row.issue?notes[row.issue]+' ':'')+(row.peers?'تطابق اسم الأب مع اختلاف ولي الأمر. تحقّق من صلة القرابة قبل أي تعديل.':row.issue?'':notes.ready);
  for(const item of row.peers||[row]){
   const tr=dialog.querySelector('tbody').insertRow();
   if(item===row)tr.className='review-current';
   for(const value of [item.student.file,item.student.form,item.student.name,item.guardian?.name,item.guardian?.account_code])tr.insertCell().textContent=value||'—';
  }
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();
 }
 function draw(){
  const list=guardianReviewFilter(rows,scope.value,search.value);
  for(const [index,[id,,test]] of groups.entries()){
   const button=filters.children[index],count=list.filter(test).length;
   button.hidden=id==='other'&&!count&&selected!==id;
   button.setAttribute('aria-pressed',String(id===selected));
   button.lastChild.textContent=count;
  }
  const result=list.filter(groups.find(g=>g[0]===selected)[2]);
  body.replaceChildren();scroll.scrollTop=0;
  page=Math.min(page,Math.max(0,Math.ceil(result.length/pageSize)-1));
  panel.dataset.page=String(page);
  const start=page*pageSize;
  for(const row of result.slice(start,start+pageSize))renderRow(row);
  scroll.hidden=!result.length;
  status.textContent=result.length?(start+1)+' – '+Math.min(result.length,start+pageSize)+' من '+result.length+' طالب':'لا توجد نتائج مطابقة';
  back.hidden=next.hidden=result.length<=pageSize;back.disabled=!page;next.disabled=start+pageSize>=result.length;
 }
 filters.replaceChildren();
 for(const [id,label] of groups){
  const button=document.createElement('button');button.type='button';button.dataset.group=id;
  button.append(label,document.createElement('b'));
  button.onclick=()=>{panel.dataset.filter=selected=id;page=0;draw();};
  filters.append(button);
 }
 search.oninput=scope.onchange=()=>{page=0;draw();};
 byFile.onchange=()=>{page=0;orderGuardianReview(rows,byFile.checked);draw();};
 back.onclick=()=>{if(page){page--;draw();}};
 next.onclick=()=>{page++;draw();};
 refresh.onclick=async()=>{
  refresh.disabled=true;
  try{await loadDirectory();}catch(e){message(e.message,true);}finally{refresh.disabled=false;}
 };
 context.apply();
}
