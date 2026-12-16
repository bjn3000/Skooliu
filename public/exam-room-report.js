(function(){
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 globalThis.buildExamRoomReport=function(data){const pages=[];for(const room of data.rooms){const subjectBlocks=[];for(let i=0;i<room.subjects.length;i+=13)subjectBlocks.push(room.subjects.slice(i,i+13));if(!subjectBlocks.length)subjectBlocks.push([]);for(let offset=0;offset<room.rows.length;offset+=20){for(const subjects of subjectBlocks){const rows=room.rows.slice(offset,offset+20);pages.push(`<section class="control-sheet"><header>
 <div class="control-school"><h1>${esc(data.school)}</h1><div class="control-context"><b>قسم ${room.department==='girls'?'البنات':'البنين'}</b><b>الفترة ${room.shift==='evening'?'المسائية':'الصباحية'}</b></div></div>
 <div class="control-heading"><h2>كشف توزيع اللجان</h2><div>للفصل الدراسي ${data.term===2?'الثاني':'الأول'} · للعام الدراسي <bdi dir="ltr">${esc(data.year)}</bdi></div></div>
 <div class="control-committee"><b>رقم اللجنة [ ${esc(room.number)} ] · ${esc(room.numberWords)}</b><strong>عدد الطلاب [ ${esc(room.studentCount)} ]</strong></div>
</header><table><colgroup><col class="control-number"><col class="control-number"><col class="control-name">${subjects.map(()=>'<col>').join('')}</colgroup><thead><tr><th class="vertical"><span>رقم الجلوس</span></th><th class="vertical"><span>الرقم السري</span></th><th>اسم الطالب</th>${subjects.map(s=>'<th class="vertical"><span>'+esc(s)+'</span></th>').join('')}</tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.seatNumber)}</td><td>${esc(r.secretNumber)}</td><td class="student"><span class="student-class">${esc(r.gradeCode)} / ${esc(classLabels.section(r.section))}</span><div class="roster-name"><span>${esc(r.name)}</span></div></td>${subjects.map(s=>r.subjects.includes(s)?'<td></td>':'<td class="not-assigned">—</td>').join('')}</tr>`).join('')}</tbody></table><footer>موقع القاعة: ${esc(room.sectionId?classLabels.group(room.name):room.name)}${room.floor!=null?" · الدور "+esc(room.floor):""} <span>الطلاب ${offset+1}–${offset+rows.length} من ${room.studentCount}</span></footer></section>`);}}}return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>كشف توزيع لجان الكنترول</title><link rel="stylesheet" href="/design/fonts.css"><link rel="stylesheet" href="/exam-room-report.css"></head><body class="control-print">'+pages.join('')+'</body></html>';};
 // Door copies deliberately omit secret numbers, files and marks.
 const compareText=new Intl.Collator('ar',{numeric:true,sensitivity:'base'}).compare;
 function doorOrder(sort){
  return (a,b)=>{
   if(sort==='grade'||sort==='section'){
    const grade=compareText(a.gradeCode??'',b.gradeCode??'');
    if(grade)return grade;
    if(sort==='section'){
     const section=compareText(classLabels.section(a.section),classLabels.section(b.section));
     if(section)return section;
    }
   }
   if(sort==='name'){
    const name=compareText(a.name,b.name);
    if(name)return name;
   }
   return (a.seatNumber??Infinity)-(b.seatNumber??Infinity)||0;
  };
 }
 globalThis.buildRoomDoorReport=function(data,sort='seat'){
  const pages=[],limit=30;
  for(const room of data.rooms){
   const students=[...room.rows].sort(doorOrder(sort));
   for(let offset=0;offset<students.length;offset+=limit){
    const group=students.slice(offset,offset+limit);
    const section=room.department==='girls'?'البنات':'البنين';
    const period=room.shift==='evening'?'المسائية':'الصباحية';
    pages.push(`<section class="control-sheet door-sheet">
     <div class="door-school"><strong>${esc(data.school)}</strong><span>الفصل الدراسي ${data.term===2?'الثاني':'الأول'} · <bdi dir="ltr">${esc(data.year)}</bdi></span></div>
     <div class="door-title">
      <div class="door-room"><span>قاعة رقم</span><b dir="ltr">${esc(room.number)}</b></div>
      <div><h2>كشف طلاب القاعة</h2><b>قسم ${section} · الفترة ${period}</b></div>
      <div class="door-place"><strong>${esc(room.sectionId?classLabels.group(room.name):room.name)}</strong><span>${room.floor!=null?'الدور '+esc(room.floor)+' · ':''}عدد الطلاب ${students.length}</span></div>
     </div>
     <table><colgroup><col><col><col><col><col></colgroup>
      <thead><tr><th>م</th><th>رقم الجلوس</th><th>اسم الطالب/ـة</th><th>الصف</th><th>الشعبة</th></tr></thead>
      <tbody>${group.map((r,i)=>`<tr><td>${offset+i+1}</td><td dir="ltr">${esc(r.seatNumber??'—')}</td><td><div class="roster-name"><span>${esc(r.name)}</span></div></td><td>${esc(r.gradeCode)}</td><td>${esc(classLabels.section(r.section))}</td></tr>`).join('')}</tbody>
     </table>
     <footer><span>القاعة ${esc(room.number)} · ${section}</span><span>صفحة ${1+offset/limit} من ${Math.ceil(students.length/limit)}</span></footer>
    </section>`);
   }
  }
  return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>كشف القاعات</title><link rel="stylesheet" href="/design/fonts.css"><link rel="stylesheet" href="/exam-room-report.css"></head><body class="control-print door-print">'+pages.join('')+'</body></html>';
 };
 if(typeof document==='undefined')return;
 const shiftLabel=document.createElement('label');shiftLabel.textContent='فترة الدوام';const shift=document.createElement('select');shift.id='seat-shift';shift.append(new Option('جميع الفترات',''),new Option('صباحية','morning'),new Option('مسائية','evening'));shiftLabel.append(shift);$('seat-department').closest('label').after(shiftLabel);shift.onchange=()=>loadSeatPreview(false);
 const tab=document.createElement('button');tab.type='button';tab.id='room-report-tab';tab.textContent='كشف الكنترول';$('room-tab').after(tab);
 const panel=document.createElement('section');panel.id='room-report-panel';panel.hidden=true;panel.innerHTML='<h2>كشف توزيع لجان الكنترول</h2><div class="control-tools"><label>الفصل الدراسي<select id="room-report-term"><option value="1">الأول</option><option value="2">الثاني</option></select></label><label>القسم<select id="room-report-department"><option value="">بنين/بنات</option><option value="boys">بنين</option><option value="girls">بنات</option></select></label><label>الفترة<select id="room-report-shift"><option value="">جميع الفترات</option><option value="morning">صباحية</option><option value="evening">مسائية</option></select></label><label>القاعة<select id="room-report-room"><option value="">جميع القاعات</option></select></label><button id="room-report-show" type="button">عرض الكشف</button><button id="room-report-print" type="button" disabled>طباعة / حفظ PDF بالعرض</button></div><p id="room-report-message" role="status"></p><iframe id="room-report-frame" title="معاينة كشف الكنترول" hidden></iframe>';$('exam-control-panel').append(panel);
 const sortLabel=document.createElement('label'),sort=document.createElement('select');
 sortLabel.hidden=true;sortLabel.textContent='ترتيب الكشف';
 sort.id='room-door-sort';
 sort.append(new Option('فرز','seat'),new Option('حسب الصف','grade'),new Option('حسب الصف والشعبة','section'),new Option('حسب الاسم','name'));
 sortLabel.append(sort);$('room-report-show').before(sortLabel);
 const doorTab=document.createElement('button');
 doorTab.id='room-door-tab';doorTab.type='button';doorTab.textContent='كشف القاعات';tab.after(doorTab);
 const previous=showExamTab;
 showExamTab=function(kind){
  previous(kind);
  const canPrint=accessAllowed('exams.print');
  tab.hidden=doorTab.hidden=!canPrint;
  $('seat-format').closest('label').hidden=!canPrint;
  panel.hidden=kind!=='report'&&kind!=='doors';
  tab.classList.toggle('selected',kind==='report');
  doorTab.classList.toggle('selected',kind==='doors');
 };
 let doors=false,version=0;
 const invalidate=()=>{
  version++;
  $('room-report-frame').hidden=true;
  $('room-report-print').disabled=true;
  $('room-report-message').textContent='';
 };
 for(const select of panel.querySelectorAll('select'))select.onchange=invalidate;
 sort.onchange=()=>{
  if(doors&&!$('room-report-frame').hidden&&!$('room-report-show').disabled)$('room-report-show').click();
  else invalidate();
 };
 async function openReport(useDoors){
  if(seatBusy||seatChangesPending()||!accessAllowed('exams.print'))return;
  const resetFilters=doors!==useDoors;
  doors=useDoors;sortLabel.hidden=!doors;sort.value='seat';
  if(resetFilters){$('room-report-department').value='';$('room-report-shift').value='';}
  showExamTab(doors?'doors':'report');invalidate();
  const request=version;
  panel.querySelector('h2').textContent=doors?'كشف القاعات · للتعليق على الباب':'كشف توزيع لجان الكنترول';
  $('room-report-print').textContent='طباعة / حفظ PDF '+(doors?'بالطول':'بالعرض');
  $('room-report-frame').title=doors?'معاينة كشف القاعات':'معاينة كشف الكنترول';
  $('room-report-show').disabled=true;
  for(const field of panel.querySelectorAll('select'))field.disabled=true;
  try{
   const data=await api(directoryPath('exam-rooms'));
   if(request!==version)return;
   $('room-report-room').replaceChildren(new Option('جميع القاعات',''),...data.rows.map(r=>new Option(r.number+' · '+examDepartmentLabel(r.department)+' · '+(r.shift==='evening'?'مسائي':'صباحي')+' · '+(r.sectionId?classLabels.group(r.name):r.name)+(r.floor!=null?' · الدور '+r.floor:''),r.id)));
   $('room-report-message').textContent=doors?'تبدأ كل قاعة في صفحة جديدة، بأسماء الطلاب وأرقام الجلوس دون الأرقام السرية.':'يعرض الطلاب النشطين الموزعين على القاعات، والمواد من تسجيلاتهم. توزيع القاعات محفوظ للعام الدراسي؛ الفصل يحدد الأرقام السرية في الكشف.';
   $('room-report-show').disabled=false;
  }catch(e){if(request===version)$('room-report-message').textContent=e.message;}
  finally{if(request===version)for(const field of panel.querySelectorAll('select'))field.disabled=false;}
 }
 tab.onclick=()=>openReport(false);
 doorTab.onclick=()=>openReport(true);
 $('room-report-show').onclick=async()=>{
  if(!accessAllowed('exams.print'))return;
  invalidate();const request=version,button=$('room-report-show');
  button.disabled=true;
  try{
   const data=await api(directoryPath('exam-room-report'),{method:'POST',body:{term:Number($('room-report-term').value),department:$('room-report-department').value,shift:$('room-report-shift').value,roomId:$('room-report-room').value}});
   if(request!==version)return;
   if(!data.rooms.length)throw Error('لا يوجد طلاب موزعون على القاعات ضمن الاختيار.');
   const frame=$('room-report-frame');
   const ready=new Promise(resolve=>frame.onload=resolve);
   frame.srcdoc=platformPrintDocument(doors?buildRoomDoorReport(data,sort.value):buildExamRoomReport(data));
   frame.hidden=false;await ready;await frame.contentDocument.fonts.ready;
   if(request!==version)return;
   const names=Array.from(frame.contentDocument.querySelectorAll('.roster-name span'),el=>[el,el.parentElement.clientWidth/Math.max(el.offsetWidth,1)]);
   for(const [el,ratio] of names)if(ratio>0&&ratio<1)el.style.transform='scaleX('+ratio+')';
   const missing=doors?data.rooms.flatMap(r=>r.rows).filter(r=>!r.seatNumber).length:0;
   $('room-report-print').disabled=false;
   const sorting=doors&&sort.value!=='seat'?' · '+sort.selectedOptions[0].textContent:'';
   $('room-report-message').textContent=data.total+' طالب · '+data.rooms.length+' قاعة'+sorting+(doors?(missing?' · بدون رقم جلوس: '+missing:''):' · خانات المواد مخصصة للرصد اليدوي.');
  }catch(e){if(request===version)$('room-report-message').textContent=e.message;}
  finally{button.disabled=false;}
 };
 async function printRoomReport(){
  const frame=$('room-report-frame'),source=frame.contentDocument;
  if(!accessAllowed('exams.print')||frame.hidden||!source?.querySelector('.control-sheet'))throw Error('اعرض الكشف أولًا.');
  const report=window.open('','_blank');
  if(!report)throw Error('اسمح بالنوافذ المنبثقة لهذا الموقع ثم اضغط طباعة / حفظ PDF مجددًا.');
  try{
   const target=report.document;
   target.documentElement.lang='ar';target.documentElement.dir='rtl';
   target.title=doors?'كشف القاعات — A4 بالطول':'كشف توزيع اللجان — A4 بالعرض';
   target.body.className=source.body.className;
   const sheets=Array.from(source.querySelectorAll('.control-sheet'));
   target.body.replaceChildren(...sheets.map(sheet=>target.importNode(sheet,true)));
   const links=Array.from(source.querySelectorAll('link[rel="stylesheet"]'));
   await Promise.all(links.map(sourceLink=>new Promise((resolve,reject)=>{
    const link=target.createElement('link');
    link.rel='stylesheet';link.href=new URL(sourceLink.getAttribute('href'),location.origin).href;
    const timer=setTimeout(()=>reject(Error('تأخر تحميل كشف اللجان. أعد المحاولة.')),30000);
    link.onload=()=>{clearTimeout(timer);resolve();};
    link.onerror=()=>{clearTimeout(timer);reject(Error('تعذر تحميل تنسيق الكشف. أعد المحاولة.'));};
    target.head.append(link);
   })));
   target.body.getBoundingClientRect();
   await target.fonts.ready;
   report.focus();report.print();
  }catch(error){
   if(!report.closed)report.close();
   throw error;
  }
 }
 $('room-report-print').onclick=async()=>{
  const button=$('room-report-print');
  button.disabled=true;
  try{await printRoomReport();}
  catch(error){$('room-report-message').textContent=error.message;}
  finally{button.disabled=$('room-report-frame').hidden;}
 };
})();
