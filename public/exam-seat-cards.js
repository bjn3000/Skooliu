(function(){
 const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 function renderCard(data,card){
  const code=card.department==='boys'?'1':card.department==='girls'?'2':'';
  const department=card.department==='boys'?'البنين':card.department==='girls'?'البنات':'';
  return `<article class="seat-card">
   <div class="card-main">
    <header class="card-header">
     <div class="card-emblem"><img src="${esc(data.emblemSource||'/exam-card-reference.jpg')}" alt="شعار الجمهورية"></div>
     <div class="card-authority">
      <div class="republic">الجمهورية اليمنية</div>
      <div class="school-name"><span data-fit>${esc(data.school.name)}</span></div>
     </div>
    </header>
    <div class="card-term"><span data-fit>الفصل الدراسي ${data.term===2?'الثاني':'الأول'} لعام <bdi dir="ltr">${esc(data.year)}</bdi></span></div>
    <h2 class="card-title">بطاقة رقم الجلوس</h2>
    <div class="card-meta">
     <div><span>رقم الملف</span><b><bdi data-fit>${esc(card.fileNumber)}</bdi></b></div>
     <div><span>الصف الدراسي</span><b><span data-fit>${esc(classLabels.grade(card.gradeName))}</span></b></div>
     <div><span>الشعبة</span><b><span data-fit>${esc(classLabels.section(card.section))}</span></b></div>
    </div>
    <div class="student-name"><span>اسم الطالب/ـة</span><strong><span data-fit>${esc(card.name)}</span></strong></div>
    <footer class="card-footer">
     <p><span data-fit>١) الطالب الذي لا يحمل هذه البطاقة لا يحق له دخول قاعة الامتحانات.</span></p>
     <p><span data-fit>٢) إدارة المدرسة ليست مسؤولة عن الطلاب الذين لم يسددوا الرسوم.</span></p>
    </footer>
   </div>
   <aside class="card-side">
    <div class="logo-slot">${data.school.logo?`<img class="school-logo" src="${esc(data.school.logo)}" alt="شعار المدرسة">`:''}</div>
    <div class="seat-detail"><label>رقم الجلوس</label><strong><bdi dir="ltr" data-fit>${esc(card.seatNumber)}</bdi></strong></div>
    <div class="room-detail">
     <label>القاعة</label>
     <strong aria-label="القاعة ${esc(card.roomNumber)}، قسم ${department}"><bdi class="location-number" dir="ltr" data-fit>[${esc(card.roomNumber)}] - ${code}</bdi></strong>
     ${card.roomLocation?`<div class="room-custom"><span data-fit>${esc(card.roomLocation)}</span></div>`:''}
    </div>
    <div class="department">قسم ${department}<b>إدارة المدرسة</b></div>
   </aside>
  </article>`;
 }
 function renderLabel(data,card){
  const code=card.department==='boys'?'1':card.department==='girls'?'2':'';
  return `<article class="seat-card seat-label">
   <div class="label-info">
    <div class="label-school"><span data-fit>${esc(data.school.name)}</span></div>
    <div class="label-name"><span data-fit>${esc(card.name)}</span></div>
    <div class="label-class"><span data-fit>${esc(classLabels.grade(card.gradeName))} · ${esc(classLabels.section(card.section))} · ${card.department==='girls'?'بنات':'بنين'}</span></div>
    <div class="label-term"><span data-fit>الفصل ${data.term===2?'الثاني':'الأول'} · <bdi dir="ltr">${esc(data.year)}</bdi></span></div>
   </div>
   <div class="label-numbers">
    <span>رقم الجلوس</span>
    <strong><bdi data-fit dir="ltr">${esc(card.seatNumber)}</bdi></strong>
    <div><span data-fit>القاعة <bdi dir="ltr">[${esc(card.roomNumber)}] - ${code}</bdi></span></div>
   </div>
  </article>`;
 }
 const arabicDigits=value=>String(value??'').replace(/[0-9]/g,n=>'٠١٢٣٤٥٦٧٨٩'[n]);
 function renderLargeLabel(data,card){
  const code=card.department==='boys'?'١':card.department==='girls'?'٢':'';
  const gender=card.gender==='male'?'ذكر':card.gender==='female'?'أنثى':'—';
  return `<article class="seat-card large-label">
   <div class="large-school"><span data-fit>${esc(data.school.name)}</span></div>
   <div class="large-fields">
    <div><b>رقم القاعة</b><strong><bdi data-fit dir="ltr"><span>[${esc(arabicDigits(card.roomNumber))}]</span> - <span>${code}</span></bdi></strong></div>
    <div><b>الصـــف</b><strong><span data-fit>${esc(classLabels.grade(card.gradeName))}</span></strong></div>
    <div><b>الجـنـس</b><strong><span data-fit>${gender}</span></strong></div>
   </div>
   <div class="large-number"><bdi data-fit dir="ltr">${esc(arabicDigits(card.seatNumber))}</bdi></div>
   <div class="large-student"><span data-fit>${esc(card.name)}</span></div>
  </article>`;
 }
 globalThis.buildExamSeatCards=function(data,format='card'){
  const cards=data.cards||[],sheets=[],large=format==='label-large',label=large||format==='label';
  const perPage=large?8:label?16:10,render=large?renderLargeLabel:label?renderLabel:renderCard;
  for(let offset=0;offset<cards.length;offset+=perPage){
   sheets.push('<section class="seat-card-sheet'+(large?' large-label-sheet':label?' label-sheet':'')+'">'+cards.slice(offset,offset+perPage).map(card=>render(data,card)).join('')+'</section>');
  }
  const title=label?'لاصق أرقام الجلوس':'بطاقات أرقام الجلوس';
  return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>'+title+'</title><link rel="stylesheet" href="/design/fonts.css"><link rel="stylesheet" href="'+esc(data.stylesheet||'/exam-seat-cards.css')+'"></head><body>'+sheets.join('')+'</body></html>';
 };
 // Measure after fonts load. Only condense strings wider than their own field.
 globalThis.fitExamSeatCards=function(doc){
  const sizes=Array.from(doc.querySelectorAll('.seat-card [data-fit]'),el=>{
   const available=el.parentElement.getBoundingClientRect().width;
   return [el,available/Math.max(1,el.offsetWidth)];
  });
  for(const [el,scale] of sizes)if(scale>0&&scale<1)el.style.transform='scaleX('+scale+')';
 };
})();
