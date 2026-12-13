(function(){
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 globalThis.buildExamRoomReport=function(data){const pages=[];for(const room of data.rooms){const subjectBlocks=[];for(let i=0;i<room.subjects.length;i+=13)subjectBlocks.push(room.subjects.slice(i,i+13));if(!subjectBlocks.length)subjectBlocks.push([]);for(let offset=0;offset<room.rows.length;offset+=20){for(const subjects of subjectBlocks){const rows=room.rows.slice(offset,offset+20);pages.push(`<section class="control-sheet"><header>
 <div class="control-school"><h1>${esc(data.school)}</h1><div class="control-context"><b>قسم ${room.department==='girls'?'البنات':'البنين'}</b><b>الفترة ${room.shift==='evening'?'المسائية':'الصباحية'}</b></div></div>
 <div class="control-heading"><h2>كشف توزيع اللجان</h2><div>للفصل الدراسي ${data.term===2?'الثاني':'الأول'} · للعام الدراسي <bdi dir="ltr">${esc(data.year)}</bdi></div></div>
 <div class="control-committee"><b>رقم اللجنة [ ${esc(room.number)} ] · ${esc(room.numberWords)}</b><strong>عدد الطلاب [ ${esc(room.studentCount)} ]</strong></div>
</header><table><colgroup><col class="control-number"><col class="control-number"><col class="control-name">${subjects.map(()=>'<col>').join('')}</colgroup><thead><tr><th class="vertical"><span>رقم الجلوس</span></th><th class="vertical"><span>الرقم السري</span></th><th>اسم الطالب</th>${subjects.map(s=>'<th class="vertical"><span>'+esc(s)+'</span></th>').join('')}</tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.seatNumber)}</td><td>${esc(r.secretNumber)}</td><td class="student"><span class="student-class">${esc(r.gradeCode)} / ${esc(r.section)}</span>${esc(r.name)}</td>${subjects.map(s=>r.subjects.includes(s)?'<td></td>':'<td class="not-assigned">—</td>').join('')}</tr>`).join('')}</tbody></table><footer>موقع القاعة: ${esc(room.name)}${room.floor!=null?" · الدور "+esc(room.floor):""} <span>الطلاب ${offset+1}–${offset+rows.length} من ${room.studentCount}</span></footer></section>`);}}}return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>كشف توزيع لجان الكنترول</title><link rel="stylesheet" href="/design/fonts.css"><link rel="stylesheet" href="/exam-room-report.css"></head><body class="control-print">'+pages.join('')+'</body></html>';};
 const shiftLabel=document.createElement('label');shiftLabel.textContent='فترة الدوام';const shift=document.createElement('select');shift.id='seat-shift';shift.append(new Option('جميع الفترات',''),new Option('صباحية','morning'),new Option('مسائية','evening'));shiftLabel.append(shift);$('seat-department').closest('label').after(shiftLabel);shift.onchange=()=>loadSeatPreview(false);
 const tab=document.createElement('button');tab.type='button';tab.id='room-report-tab';tab.textContent='كشف الكنترول';$('room-tab').after(tab);
 const panel=document.createElement('section');panel.id='room-report-panel';panel.hidden=true;panel.innerHTML='<h2>كشف توزيع لجان الكنترول</h2><div class="control-tools"><label>الفصل الدراسي<select id="room-report-term"><option value="1">الأول</option><option value="2">الثاني</option></select></label><label>القسم<select id="room-report-department"><option value="">بنين/بنات</option><option value="boys">بنين</option><option value="girls">بنات</option></select></label><label>الفترة<select id="room-report-shift"><option value="">جميع الفترات</option><option value="morning">صباحية</option><option value="evening">مسائية</option></select></label><label>القاعة<select id="room-report-room"><option value="">جميع القاعات</option></select></label><button id="room-report-show" type="button">عرض الكشف</button><button id="room-report-print" type="button" disabled>طباعة / حفظ PDF بالعرض</button></div><p id="room-report-message" role="status"></p><iframe id="room-report-frame" title="معاينة كشف الكنترول" hidden></iframe>';$('exam-control-panel').append(panel);
 const previous=showExamTab;showExamTab=function(kind){previous(kind);panel.hidden=kind!=='report';tab.classList.toggle('selected',kind==='report');};
 const invalidate=()=>{$('room-report-frame').hidden=true;$('room-report-print').disabled=true;};for(const select of panel.querySelectorAll('select'))select.onchange=invalidate;
 tab.onclick=async()=>{showExamTab('report');invalidate();try{const data=await api(directoryPath('exam-rooms'));$('room-report-room').replaceChildren(new Option('جميع القاعات',''),...data.rows.map(r=>new Option(r.number+' · '+examDepartmentLabel(r.department)+' · '+(r.shift==='evening'?'مسائي':'صباحي')+' · '+r.name+(r.floor!=null?' · الدور '+r.floor:''),r.id)));$('room-report-message').textContent='يعرض الطلاب النشطين الموزعين على القاعات، والمواد من تسجيلاتهم. توزيع القاعات محفوظ للعام الدراسي؛ الفصل يحدد الأرقام السرية في الكشف.';}catch(e){$('room-report-message').textContent=e.message;}};
 $('room-report-show').onclick=async()=>{invalidate();const button=$('room-report-show');button.disabled=true;try{const data=await api(directoryPath('exam-room-report'),{method:'POST',body:{term:Number($('room-report-term').value),department:$('room-report-department').value,shift:$('room-report-shift').value,roomId:$('room-report-room').value}});if(!data.rooms.length)throw Error('لا يوجد طلاب موزعون على القاعات ضمن الاختيار.');const frame=$('room-report-frame');const ready=new Promise(resolve=>frame.onload=resolve);frame.srcdoc=platformPrintDocument(buildExamRoomReport(data));frame.hidden=false;await ready;await frame.contentDocument.fonts.ready;$('room-report-print').disabled=false;$('room-report-message').textContent=data.total+' طالب · '+data.rooms.length+' قاعة · خانات المواد مخصصة للرصد اليدوي.';}catch(e){$('room-report-message').textContent=e.message;}finally{button.disabled=false;}};
 async function printRoomReport(){
  const frame=$('room-report-frame'),source=frame.contentDocument;
  if(frame.hidden||!source?.querySelector('.control-sheet'))throw Error('اعرض كشف توزيع اللجان أولًا.');
  const report=window.open('','_blank');
  if(!report)throw Error('اسمح بالنوافذ المنبثقة لهذا الموقع ثم اضغط طباعة / حفظ PDF مجددًا.');
  try{
   const target=report.document;
   target.documentElement.lang='ar';target.documentElement.dir='rtl';
   target.title='كشف توزيع اللجان — A4 بالعرض';
   target.body.className='control-print';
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
