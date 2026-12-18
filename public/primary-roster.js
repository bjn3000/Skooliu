// Official primary stage mark sheets, one section and one outcome per page sequence.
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

function sheet(report,group,students,page,pages){
 const mid=report.kind==='mid',profile=report.school.profile||{};
 const department={boys:' (بنين)',girls:' (بنات)'}[group.department]||'';
 const cls=classLabels.grade(group.gradeCode)+' '+classLabels.section(group.section)+department;
 const max=group.students.every(s=>s.maximum===group.students[0].maximum)?group.students[0].maximum||'':'';
 const title=mid?'كشف رصد درجات الفصل الدراسي الأول':'كشف رصد درجات أعمال السنة واختبار النقل';
 const rows=trs(pageSize,i=>{
  const student=students[i];
  const grades=trs(7,j=>{
   const [first,second,total]=student?.marks[j]||[];
   return td(first,'first')+td(mid?'':second)+td(mid?'':total,'sum end');
  });
  const extra=trs(3,j=>td(student?.marks[7+j][mid?0:2],j===2?'end':''));
  return '<tr>'+td(student?(page-1)*pageSize+i+1:'','index')+td(student?.schoolNumber,'code')+
   td(student?.name,'name end')+grades+extra+td(student?.total,'all end')+
   td(student&&!mid?group.outcome:'','result')+td('')+'</tr>';
 });
 return `<article class="sheet ${mid?'mid':'final'}">
 <header class="excel">
 <div class="ministry cell0">${esc(profile.country||'الجمهورية اليمنية')}</div>
 <div class="ministry cell1">${esc(profile.ministry||'وزارة التربية و التعليم')}</div>
 <div class="ministry office cell2">${esc(profile.educationOffice)}</div>
 <img src="/transfer-emblem.jpg" alt="شعار الجمهورية اليمنية">
 <div class="category cell3">${mid?'':'('+esc(group.outcome)+')'}</div>
 <div class="cell4">مديرية :</div><div class="val cell5">${esc(profile.district)}</div>
 <div class="cell6">مدرسة :</div><div class="val cell7">${esc(report.school.name)}</div>
 <div class="cell8">الصف :</div><div class="val cell9">${esc(cls)}</div>
 <div class="cell10">رقم الصفحة</div>
 <div class="pt pageNo cell11" dir="ltr">(${page}-${pages})</div>
 <h1 class="pt cell12">${title} في مرحلة التعليم الأساسي ( الصف الأول - التاسع ) للعام الدراسي</h1>
 <div class="pt period cell13" dir="ltr">${esc(report.year)}</div>
 <div class="pt count cell14">العدد (${students.length}) ${counts[students.length]} لا غير</div>
 <div class="idBox cell15">
  <b>اسم أول تلميذ / تلميذة</b><b>اسم آخر تلميذ / تلميذة</b>
  <span>${esc(students[0].name)}</span><span>${esc(students.at(-1).name)}</span>
 </div>
 </header>
 <table><colgroup>${cols}</colgroup>
 <thead><tr><th rowspan="3">م</th><th rowspan="3">الرقم<br>المدرسي</th><th rowspan="3" class="end">اسم التلميذ / التلميذة<span class="small">رباعيًا مع اللقب</span></th>
 ${subjects.map(v=>'<th class="main end" colspan="3">'+v+'</th>').join('')}
 <th rowspan="3">الحاسوب</th><th rowspan="3">الفنية</th><th rowspan="3" class="end">البدنية</th><th rowspan="3" class="all end">المجموع<br>الكلي<small>${esc(max)}</small></th><th rowspan="3">النتيجة<br>النهائية</th><th rowspan="3">ملاحظات</th></tr>
 <tr class="sub">${trs(7,()=>'<th class="first">الفصل<br>الأول</th><th>الفصل<br>الثاني</th><th class="sum end">المجموع</th>')}</tr>
 <tr class="cap">${trs(7,()=>'<th class="first">50</th><th>50</th><th class="sum end">100</th>')}</tr></thead>
 <tbody>${rows}</tbody></table>
 <div class="explain">${mid?'المجموع الكلي للفصل الأول فقط. تُستكمل الدرجات السنوية والنتيجة النهائية في نهاية العام.':'يشمل المجموع الكلي المواد المحتسبة في النتيجة السنوية.'}</div>
 <div class="statement"><b>إقرار وتعهد</b><p>أقرّ أنا مدير المدرسة بأن جميع الطلاب الواردة أسماؤهم أعلاه مقيدون بالمدرسة ومنتظمون في الدراسة في صفوفهم الدراسية بحسب ما تنص عليه اللوائح والأدلة المنظمة لعملية القيد والقبول والتسجيل، وعلى مسؤوليتي صحة ما ورد في هذا الكشف من معلومات وبيانات.</p></div>
 ${signatures}</article>`;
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
 const cells=[...doc.querySelectorAll('.name,.code,.val,.ministry,.idBox span,.period,h1')];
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
}
