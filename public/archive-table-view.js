'use strict';
const archiveTableFields={schoolNumber:'الرقم المدرسي',birthDate:'تاريخ الميلاد',birthPlace:'محل الميلاد',gender:'الجنس',nationality:'الجنسية',teacherName:'مربي الصف',schoolName:'اسم المدرسة',governorate:'المحافظة',district:'المديرية',principalName:'مدير المدرسة',districtSpecialist:'مختص المديرية',districtExamHead:'رئيس قسم الاختبارات بالمديرية',districtEducationDirector:'مدير التربية بالمديرية',governorateSpecialist:'مختص المحافظة',governorateExamDirector:'مدير الاختبارات بالمحافظة',governorateEducationDirector:'مدير التربية بالمحافظة',generalExamDirector:'مدير عام الاختبارات',attestationDirector:'مدير التصديقات',attendanceDays:'أيام الحضور',teacherRemarks:'ملاحظات المربي',principalRemarks:'ملاحظات المدير',guardianRemarks:'ملاحظات ولي الأمر'};
globalThis.renderArchiveEditGrid=function(data){
 const root=$('archive-list');root.replaceChildren();
 const note=document.createElement('p');note.className='archive-table-help';note.textContent='جميع النتائج في جدول واحد. مرّر لأسفل لبقية الطلاب، وأفقيًا لبقية البيانات والمواد. اختر «تعديل» أمام الطالب لتصحيح سجله.';root.append(note);
 const wrap=document.createElement('div');wrap.className='archive-sheet-scroll';wrap.tabIndex=0;wrap.setAttribute('aria-label','جدول الأرشيف الكامل');
 const table=document.createElement('table');table.className='archive-sheet';table.setAttribute('aria-rowcount',data.total+1);
 const cols=[{label:'م',width:55,get:(_,i)=>i+1},{label:'اسم الطالب',width:300,get:r=>r.name},{label:'الإجراءات',width:data.canEdit?155:100,actions:true},{label:'الحالة',width:85,get:r=>r.active===true?'نشط':r.active===false?'غير نشط':'غير محدد'},{label:'العام الدراسي',width:125,get:r=>r.year},{label:'رقم الطالب',width:90,get:r=>r.number},{label:'الصف',width:150,get:r=>classLabels.grade(r.grade)},{label:'الشعبة',width:65,get:r=>classLabels.section(r.section)},{label:'اللقب',width:160,get:r=>r.fields.surname},{label:'العام الهجري',width:125,get:r=>r.fields.hijriYear},...Object.entries(archiveTableFields).map(([key,label])=>({label,key,width:key==='schoolName'?200:150,get:r=>key==='gender'?({male:'ذكر',female:'أنثى'}[r.fields[key]]||''):r.fields[key]})),...Object.entries({total:'المجموع',percentage:'النسبة',result:'النتيجة',ranking:'الترتيب'}).map(([key,label])=>({label,width:110,get:r=>r.summary?.[key]}))];
 const subjects=[...new Set(data.rows.flatMap(r=>(r.subjects||[]).map(s=>s.name)))];
 for(const subject of subjects)for(const [key,label] of Object.entries({first:'الأول',second:'الثاني',total:'المحصلة',twenty:'من 20'}))cols.push({label:subject+' — '+label,width:155,get:r=>r.subjects?.find(s=>s.name===subject)?.[key]});
 // Measure metadata once for the entire result so scrolling never shifts the grid.
 const measure=document.createElement('canvas').getContext('2d');
 if(measure){
  const family=getComputedStyle(root).fontFamily,measured=new Map();
  measure.font='bold 13px '+family;
  const metadataEnd=cols.length-subjects.length*4;
  for(let i=1;i<cols.length;i++){
   const col=cols[i];
   if(col.actions)continue;
   const header=Math.ceil(measure.measureText(col.label).width)+25;
   col.width=Math.max(header,i===1?175:64);
  }
  measure.font='13px '+family;
  for(const [index,row] of data.rows.entries()){
   for(let i=1;i<metadataEnd;i++){
    const col=cols[i];
    if(col.actions||col.width>=410)continue;
    const text=String(col.get(row,index)??'');
    if(!text)continue;
    if(!measured.has(text))measured.set(text,Math.ceil(measure.measureText(text).width)+26);
    col.width=Math.max(col.width,Math.min(410,measured.get(text)));
   }
  }
  table.style.setProperty('--archive-actions-right',(cols[0].width+cols[1].width)+'px');
 }
 const cg=document.createElement('colgroup');for(const col of cols){const c=document.createElement('col');c.width=col.width;cg.append(c);}table.append(cg);table.width=cols.reduce((n,c)=>n+c.width,0);
 const head=table.createTHead().insertRow();head.setAttribute('aria-rowindex','1');for(const [i,col]of cols.entries()){const th=document.createElement('th');th.textContent=col.label;th.scope='col';if(i<3)th.className='archive-pin-'+i;head.append(th);}
 const body=table.createTBody();let lastStart=-1,lastEnd=-1,scheduled=false;
 const open=async(id,edit)=>{await showArchivedCertificate(id);if(edit&&archiveSelected?.id===id)editArchivedCertificate();};
 const render=()=>{scheduled=false;const rowHeight=32,first=Math.max(0,Math.floor((wrap.scrollTop-34)/rowHeight)-12),end=Math.min(data.rows.length,first+Math.max(50,Math.ceil(wrap.clientHeight/rowHeight)+24));if(first===lastStart&&end===lastEnd)return;lastStart=first;lastEnd=end;const fragment=document.createDocumentFragment();
  const spacer=height=>{if(height<=0)return;const tr=document.createElement('tr');tr.className='archive-sheet-spacer';tr.setAttribute('aria-hidden','true');const td=tr.insertCell();td.colSpan=cols.length;td.height=height;fragment.append(tr);};spacer(first*rowHeight);
  for(let i=first;i<end;i++){const row=data.rows[i],tr=document.createElement('tr');tr.dataset.archiveRow=row.id;tr.setAttribute('aria-rowindex',String(i+2));
   for(const [j,col] of cols.entries()){const td=tr.insertCell();if(j<3)td.className='archive-pin-'+j;
    if(col.actions){const preview=document.createElement('button');preview.type='button';preview.textContent='عرض';preview.dataset.archiveId=row.id;preview.setAttribute('aria-label','عرض شهادة '+row.name);preview.onclick=()=>open(row.id,false);td.append(preview);if(data.canEdit){const edit=document.createElement('button');edit.type='button';edit.textContent='تعديل';edit.dataset.archiveEdit=row.id;edit.setAttribute('aria-label','تعديل سجل '+row.name);edit.onclick=()=>open(row.id,true);td.append(edit);}}
    else{const value=col.get(row,i);td.textContent=value===null||value===undefined||value===''?'—':String(value);td.title=td.textContent;if(col.key&&row.missingRequired?.some(f=>f.key===col.key)){td.classList.add('archive-cell-missing');td.title=col.label+' — حقل إلزامي ناقص';}}
   }fragment.append(tr);
  }spacer((data.rows.length-end)*rowHeight);body.replaceChildren(fragment);
 };
 wrap.addEventListener('scroll',()=>{if(!scheduled){scheduled=true;requestAnimationFrame(render);}});wrap.addEventListener('keydown',e=>{if(e.target!==wrap)return;if(e.key==='End'&&e.ctrlKey){e.preventDefault();wrap.scrollTop=wrap.scrollHeight;}if(e.key==='Home'&&e.ctrlKey){e.preventDefault();wrap.scrollTop=0;}});
 wrap.append(table);root.append(wrap);render();
 globalThis.refreshArchiveVisibleRows=()=>{lastStart=-1;render();};
};
globalThis.updateArchiveTableRecord=function(detail){
 if(detail.revision!==detail.currentRevision||!archiveData)return;const row=archiveData.rows.find(r=>r.id===detail.id);if(!row)return;const s=detail.snapshot,c=s.certificates[0];Object.assign(row,{classification:detail.classification,active:detail.active,name:c.student.name,grade:c.student.grade,gradeCode:c.student.gradeKey,section:c.student.section,revision:detail.revision,fields:{...c.student,schoolName:s.school.name,...s.school.profile,...c.annotations,hijriYear:s.hijriYear},subjects:c.rows,summary:{total:c.total,percentage:c.percentage,result:c.result,ranking:c.ranking},missingRequired:detail.missingRequired,printable:!!c.template&&c.complete&&!detail.missingRequired.length});renderArchiveEditGrid(archiveData);
};
