// Official basic and secondary mark sheets, one section and one outcome per page sequence.
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const pageSize=25;
const counts=['','واحد','اثنان','ثلاثة','أربعة','خمسة','ستة','سبعة','ثمانية','تسعة','عشرة',
 'أحد عشر','اثنا عشر','ثلاثة عشر','أربعة عشر','خمسة عشر','ستة عشر','سبعة عشر','ثمانية عشر','تسعة عشر','عشرون',
 'واحد وعشرون','اثنان وعشرون','ثلاثة وعشرون','أربعة وعشرون','خمسة وعشرون'];
const subjects=['القرآن الكريم','التربية الإسلامية','اللغة العربية','اللغة الإنجليزية','الرياضيات','الاجتماعيات','العلوم'];
const field=t=>'<div class="field">'+t+'<i></i></div>';
const signatures='<div class="sign"><section class="writer">'+['كتبه','راجعه'].map(label=>field('<b>'+label+'</b>')+field('التوقيع')).join('')+'</section>'+['مدير المدرسة','رئيس قسم الاختبارات','مدير التربية بالمديرية','مدير إدارة الاختبارات بالمحافظة'].map(role=>'<section><h3>'+role+'</h3>'+field('الاسم')+field('التوقيع')+field('الختم')+'</section>').join('')+'<section class="approve"><h3>يعتمد</h3><b>مدير مكتب التربية والتعليم</b>'+field('الاسم')+field('التوقيع والختم')+'</section></div>';

const cols=[0,1,2,3,3,4,3,3,4,3,3,4,3,3,4,3,3,4,3,3,4,3,3,4,5,6,6,7,8,9].map(i=>'<col class="w'+i+'">').join('');
const trs=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const td=(v,cl='')=>'<td class="'+cl+'">'+esc(v)+'</td>';

const secondarySubjects=['القرآن الكريم','التربية الإسلامية','اللغة العربية','اللغة الإنجليزية','الرياضيات','الفيزياء','الكيمياء','الأحياء','الجغرافيا','التاريخ','المجتمع المدني'];
const secondarySignatures=sci=>'<div class="sign"><section class="writer">'+(sci?['كتبه','راجعه']:['كتبه','أملاه','راجعه']).map(t=>field('<b>'+t+'</b> &nbsp; الاسم')+field('التوقيع')).join('')+'</section>'+[...(sci?[]:['الوكيل الفني']),'مدير المدرسة','رئيس قسم الاختبارات','مدير إدارة التربية','مدير إدارة الاختبارات بالمحافظة'].map(role=>'<section><h3>'+role+'</h3>'+field('الاسم')+field('التوقيع')+field('الختم')+'</section>').join('')+'<section class="approve"><h3>يعتمد</h3><b>مدير مكتب التربية والتعليم</b>'+field('الاسم')+field('التوقيع والختم')+'</section></div>';

function secondaryHeader(subjects,max){
 const columns=['serial','school-no','student-name',...subjects.flatMap(()=>['term','term','annual','share']),
  'computer','art','sports','overall','average','note'];
 return `<colgroup>${columns.map(key=>'<col class="'+key+'">').join('')}</colgroup>
 <thead><tr><th rowspan="3">م</th><th rowspan="3">الرقم<br>المدرسي</th><th rowspan="3" class="end">اسم الطالب / الطالبة<span class="small">الرباعي مع اللقب</span></th>
 ${subjects.map(v=>'<th class="main end" colspan="4"><span>'+v+'</span></th>').join('')}
 <th rowspan="3" class="short">الحاسوب</th><th rowspan="3" class="short">الفنية</th><th rowspan="3" class="short end">البدنية</th><th rowspan="3" class="all end">المجموع<br>الكلي<small>${esc(max)}</small></th><th rowspan="3">المعدل<br>٪</th><th rowspan="3">ملاحظات</th></tr>
 <tr class="sub">${trs(subjects.length,()=>'<th><span>الفصل الأول</span></th><th><span>الفصل الثاني</span></th><th class="sum"><span>المجموع</span></th><th class="end"><span>من المجموع</span></th>')}</tr>
 <tr class="cap">${trs(subjects.length,()=>'<th>50</th><th>50</th><th class="sum">100</th><th class="weight end" dir="ltr">20%</th>')}</tr></thead>`;
}

function primaryHeader(max){
 return `<colgroup>${cols}</colgroup>
 <thead><tr><th rowspan="3">م</th><th rowspan="3">الرقم<br>المدرسي</th><th rowspan="3" class="end">اسم التلميذ / التلميذة<span class="small">رباعيًا مع اللقب</span></th>
 ${subjects.map(v=>'<th class="main end" colspan="3">'+v+'</th>').join('')}
 <th rowspan="3">الحاسوب</th><th rowspan="3">الفنية</th><th rowspan="3" class="end">البدنية</th><th rowspan="3" class="all end">المجموع<br>الكلي<small>${esc(max)}</small></th><th rowspan="3">النتيجة<br>النهائية</th><th rowspan="3">ملاحظات</th></tr>
 <tr class="sub">${trs(7,()=>'<th class="first">الفصل<br>الأول</th><th>الفصل<br>الثاني</th><th class="sum end">المجموع</th>')}</tr>
 <tr class="cap">${trs(7,()=>'<th class="first">50</th><th>50</th><th class="sum end">100</th>')}</tr></thead>`;
}

function sheet(report,group,students,page,pages){
 const mid=report.kind==='mid',profile=report.school.profile||{};
 const department={boys:' (بنين)',girls:' (بنات)'}[group.department]||'';
 const science=group.gradeKey==='11S',secondary=science||group.gradeKey==='10';
 const names=secondary?(science?secondarySubjects.slice(0,8):secondarySubjects):subjects;
 const grade=classLabels.grade(group.gradeCode);
 const cls=grade+' '+classLabels.section(group.section)+department;
 const stage=secondary?'الثانوي ( الصف '+esc(grade)+' )'+(science?' القسم العلمي':''):'الأساسي ( الصف الأول - التاسع )';
 const max=group.students.every(s=>s.maximum===group.students[0].maximum)?group.students[0].maximum||'':'';
 const title=mid?'كشف رصد درجات الفصل الدراسي الأول':'كشف رصد درجات أعمال السنة واختبار النقل';
 const rows=trs(pageSize,i=>{
  const student=students[i];
  const failed=value=>!mid&&group.outcome==='راسب'&&Number.isFinite(value)&&value<50?' failed-mark':'';
  const grades=trs(names.length,j=>{
   const [first,second,total,share]=student?.marks[j]||[];
   const pair=td(first,'first')+td(mid?'':second);
   if(secondary)return pair+td(mid?'':total,'sum'+failed(total))+td(mid?'':share,'end weight'+failed(total));
   return pair+td(mid?'':total,'sum end'+failed(total));
  });
  const extra=trs(3,j=>{
   const mark=student?.marks[names.length+j][mid?0:2];
   return td(mark,(j===2?'end':'')+failed(mark));
  });
  return '<tr>'+td(student?(page-1)*pageSize+i+1:'','index')+td(student?.schoolNumber,'code')+
   td(student?.name,'name end')+grades+extra+td(student?.total,'all end')+
   (secondary?td(student?.rate,'rate')+td(student&&!mid?group.outcome:'','result'):
    td(student&&!mid?group.outcome:'','result')+td(''))+'</tr>';
 });
 return `<article class="sheet ${secondary?(science?'secondary science ':'secondary common '):''}${mid?'mid':group.outcome==='راسب'?'final failed':'final'}">
 <header class="excel">
 <div class="ministry cell0">${esc(profile.country||'الجمهورية اليمنية')}</div>
 <div class="ministry cell1">${esc(profile.ministry||'وزارة التربية و التعليم')}</div>
 <div class="ministry office cell2">${esc(profile.educationOffice)}</div>
 <img src="/transfer-emblem.jpg" alt="شعار الجمهورية اليمنية">
 <div class="category cell3">${mid?'':group.outcome==='راسب'?'(الراسبون)':'(الناجحون)'}</div>
 <div class="cell4">مديرية :</div><div class="val cell5">${esc(profile.district)}</div>
 <div class="cell6">${secondary?'ثانوية':'مدرسة'} :</div><div class="val cell7">${esc(report.school.name)}</div>
 <div class="cell8">الصف :</div><div class="val cell9">${esc(cls)}</div>
 <div class="cell10">رقم الصفحة</div>
 <div class="pt pageNo cell11" dir="ltr">(${page}-${pages})</div>
 <h1 class="pt cell12">${title} في مرحلة التعليم ${stage} للعام الدراسي</h1>
 <div class="pt period cell13" dir="ltr">${esc(report.year)}</div>
 <div class="pt count cell14">العدد (${students.length}) ${counts[students.length]} لا غير</div>
 <div class="idBox cell15">
  ${secondary?'<b>اسم أول طالب / طالبة</b><b>اسم آخر طالب / طالبة</b>':'<b>اسم أول تلميذ / تلميذة</b><b>اسم آخر تلميذ / تلميذة</b>'}
  <span>${esc(students[0].name)}</span><span>${esc(students.at(-1).name)}</span>
 </div>
 </header>
 <table>${secondary?secondaryHeader(names,max):primaryHeader(max)}
 <tbody>${rows}</tbody></table>
 <p class="statement"><b>إقرار وتعهد</b> أقرّ أنا مدير المدرسة بأن جميع الطلاب الواردة أسماؤهم أعلاه مقيدون بالمدرسة ومنتظمون في الدراسة في صفوفهم الدراسية بحسب ما تنص عليه اللوائح والأدلة المنظمة لعملية القيد والقبول والتسجيل، وعلى مسؤوليتي صحة ما ورد في هذا الكشف من معلومات وبيانات.</p>
 ${secondary?secondarySignatures(science):signatures}</article>`;
}

export function buildPrimaryRosterDocument(report){
 const body=report.groups.map(group=>{
  const pages=Math.ceil(group.students.length/pageSize);
  return trs(pages,i=>sheet(report,group,group.students.slice(i*pageSize,(i+1)*pageSize),i+1,pages));
 }).join('');
 return '<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>كشف رصد الدرجات</title>'+
  '<link rel="stylesheet" href="/design/fonts.css"><link rel="stylesheet" href="/primary-roster.css"></head><body>'+body+'</body></html>';
}

export function fitPrimaryRoster(doc){
 // CSS classes survive printing a serialized preview under the application CSP.
 const cells=[...doc.querySelectorAll('.name,.code,.val,.ministry,.idBox span,.period,h1,.secondary th.main,.secondary th.short')];
 const sizes=cells.map(el=>{
  if(!el.textContent)return 0;
  const range=doc.createRange();
  range.selectNodeContents(el);
  const width=range.getBoundingClientRect().width;
  const style=doc.defaultView.getComputedStyle(el);
  const space=el.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)-2;
  return width>space?Math.max(1,Math.floor(parseFloat(style.fontSize)*space/width)):0;
 });
 cells.forEach((el,i)=>{if(sizes[i])el.classList.add('fit-'+sizes[i]);});
 mountPreview(doc);
}

// The preview lives in the report iframe. Its scale applies only to screen media.
function mountPreview(doc){
 const win=doc.defaultView;
 const sheets=[...doc.querySelectorAll('article')];
 if(!sheets.length)return;
 const tools=doc.createElement('nav');
 tools.className='preview-tools';
 tools.setAttribute('aria-label','معاينة كشف الرصد');
 tools.innerHTML=`<button type="button" data-action="fit" title="عرض الصفحة كاملة">ملاءمة</button>
  <button type="button" data-action="out" aria-label="تصغير">−</button>
  <output dir="ltr"></output>
  <button type="button" data-action="in" aria-label="تكبير">+</button>
  <button type="button" data-action="prev" aria-label="الصفحة السابقة">‹</button>
  <span dir="ltr"></span>
  <button type="button" data-action="next" aria-label="الصفحة التالية">›</button>`;
 const view=doc.createElement('div'),stack=doc.createElement('div');
 view.className='preview-view';view.tabIndex=0;
 view.setAttribute('aria-label','صفحات الكشف، استخدم Ctrl وبكرة الماوس للتكبير والتصغير');
 stack.className='preview-stack';
 stack.append(...sheets);view.append(stack);
 doc.body.append(tools,view);
 doc.body.classList.add('preview');
 const action=name=>tools.querySelector('[data-action="'+name+'"]');
 const {width,height}=sheets[0].getBoundingClientRect();
 let scale=1,auto=true,current=0;
 function pageNumber(){
  const step=stack.getBoundingClientRect().height/sheets.length;
  if(!step)return;
  current=Math.min(sheets.length-1,Math.max(0,Math.floor((view.scrollTop+Math.min(step,view.clientHeight)/2)/step)));
  tools.querySelector('span').textContent=(current+1)+' / '+sheets.length;
  action('prev').disabled=current===0;
  action('next').disabled=current===sheets.length-1;
 }
 function go(index){
  view.scrollTop=index*stack.getBoundingClientRect().height/sheets.length;
  pageNumber();
 }
 function resize(value,x=view.clientWidth/2,y=view.clientHeight/2){
  if(!view.clientWidth||!view.clientHeight)return;
  const fit=Math.min((view.clientWidth-12)/width,(view.clientHeight-12)/height);
  auto=value===null;
  const old=stack.getBoundingClientRect(),box=view.getBoundingClientRect();
  const rx=(box.left+x-old.left)/old.width,ry=(box.top+y-old.top)/old.height;
  scale=auto?fit:Math.min(3,Math.max(Math.min(fit,0.15),value));
  stack.style.setProperty('--scale',String(scale));
  // Allow the last page to reach the top even on tall phone screens.
  const step=stack.getBoundingClientRect().height/sheets.length;
  view.style.setProperty('--tail',Math.max(0,view.clientHeight-step)+'px');
  if(auto){view.scrollLeft=0;go(current);}
  else{
   const rect=stack.getBoundingClientRect();
   view.scrollLeft+=rect.left+rx*rect.width-box.left-x;
   view.scrollTop+=rect.top+ry*rect.height-box.top-y;
  }
  tools.querySelector('output').textContent=Math.round(scale*100)+'%';
  action('fit').setAttribute('aria-pressed',String(auto));
  action('in').disabled=scale>=3;
  action('out').disabled=scale<=Math.min(fit,0.15);
  pageNumber();
 }
 action('fit').onclick=()=>resize(null);
 action('in').onclick=()=>resize(scale*1.25);
 action('out').onclick=()=>resize(scale/1.25);
 action('prev').onclick=()=>go(current-1);
 action('next').onclick=()=>go(current+1);
 view.addEventListener('scroll',pageNumber,{passive:true});
 view.addEventListener('wheel',event=>{
  if(!event.ctrlKey||!event.deltaY)return;
  event.preventDefault();
  const rect=view.getBoundingClientRect();
  resize(scale*(event.deltaY<0?1.15:1/1.15),event.clientX-rect.left,event.clientY-rect.top);
 },{passive:false});
 win.addEventListener('resize',()=>{if(auto&&!win.matchMedia('print').matches)resize(null);});
 resize(null);
}
