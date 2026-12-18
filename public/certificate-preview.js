// Shared monthly and midyear certificate based on the approved monthly design.
// Filter the complete selection after batch validation and before pagination.
globalThis.filterBlankCertificates=function(data,exclude){
 if(!exclude||!['monthly','mid'].includes(data.kind))return data;
 const certificates=data.certificates.filter(card=>card.rows.some(row=>row.values.some(Number.isInteger)));
 if(!certificates.length)throw Error('جميع الشهادات المحددة فارغة. ألغِ خيار «استبعاد الشهادات الفارغة» لعرضها وطباعتها.');
 return {...data,certificates};
};

globalThis.certificateScoreWords=(()=>{
const ones=['صفر','واحد','اثنان','ثلاثة','أربعة','خمسة','ستة','سبعة','ثمانية','تسعة','عشرة','أحد عشر','اثنا عشر','ثلاثة عشر','أربعة عشر','خمسة عشر','ستة عشر','سبعة عشر','ثمانية عشر','تسعة عشر'];
const tens=['','','عشرون','ثلاثون','أربعون','خمسون','ستون','سبعون','ثمانون','تسعون'];
function words(n){if(!Number.isInteger(n)||n<0||n>9999)return '—';if(n<20)return ones[n];if(n<100)return (n%10?ones[n%10]+' و':'')+tens[Math.floor(n/10)];if(n<1000){const h=['','مائة','مائتان','ثلاثمائة','أربعمائة','خمسمائة','ستمائة','سبعمائة','ثمانمائة','تسعمائة'];return h[Math.floor(n/100)]+(n%100?' و'+words(n%100):'');}const t=Math.floor(n/1000);return (t===1?'ألف':t===2?'ألفان':ones[t]+' آلاف')+(n%1000?' و'+words(n%1000):'');}
return words;
})();
globalThis.buildCertificatePreview=function(data){
const e=v=>String(v??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const words=globalThis.certificateScoreWords;
const branding=data.branding||{ar:'سكوليو — منصة إدارة المدارس السحابية',en:'Skooliu — Cloud School Management Platform'};
const profile=data.school.profile||{},monthNames=['','الشهر الأول','الشهر الثاني','الشهر الثالث','الشهر الرابع','الشهر الخامس','الشهر السادس'];
const monthly=data.kind==='monthly';
const title=monthly
 ?`<section class="title"><h2>نتيجة امتحان <span class="period">${e(monthNames[Number(data.month)])} للفصل ${Number(data.month)>3?'الثاني':'الأول'} لعام <bdi>${e(data.year)}</bdi></span></h2></section>`
 :`<section class="title"><h2>نتيجة الامتحان النصفي للعام الدراسي <bdi class="period" dir="ltr">${e(data.year)}</bdi></h2></section>`;
const cards=data.certificates.map(c=>`<article class="certificate ${monthly?'monthly-certificate':'mid-certificate'} ${c.rows.length>8?'dense':''}"><header><div class="ministry"><img class="republic" src="/republic-calligraphy.png" alt="الجمهورية اليمنية">${[profile.ministry||'وزارة التربية والتعليم',profile.educationOffice,profile.district].filter(Boolean).map(e).join('<br>')}</div><div class="brand">${data.school.logo?`<img class="logo" src="${e(data.school.logo)}" alt="شعار المدرسة">`:''}<h1>${e(data.school.name)}</h1></div><div class="photo"><strong class="file-number"><bdi>${e((monthly?c.student.fileNumber:c.student.number)||"—")}</bdi></strong></div></header>
${title}
<section class="student"><div><span>الطالبـ/ـة:</span> <strong>${e(c.student.name)}</strong></div><div><span>الصف:</span> <strong>${e(classLabels.grade(c.student.grade))} — ${e(classLabels.section(c.student.section))}</strong></div></section>
<table><thead><tr><th>المادة</th>${c.scheme.labels.map((x,i)=>`<th>${e(x)}<small>${e(c.scheme.limits[i])}</small></th>`).join('')}<th class="total">المجموع<small>${e(c.scheme.maximum)}</small></th><th class="words">المجموع كتابةً</th><th class="rating">التقدير</th></tr></thead><tbody>${c.rows.map(r=>`<tr><th>${e(r.name)}</th>${r.values.map((v,i)=>`<td${r.changed?.[i]?' class="changed-mark" title="تغيّرت الدرجة منذ الطباعة الأولى"':''}>${e(v)}</td>`).join('')}<td class="total">${e(r.total)}</td><td>${e(words(r.total))}</td><td>${e(r.rating)}</td></tr>`).join('')}</tbody></table><section class="summary"><div><small>المجموع الكلي</small><strong><bdi>${e(c.total)} <i>/ ${e(c.maximum)}</i></bdi></strong><span>${e(words(c.total))}</span></div><div><small>النسبة المئوية</small><strong>${c.total===null||!c.maximum?'—':(c.total/c.maximum*100).toFixed(2)+'٪'}</strong><span>التقدير: ${e(c.rating)}</span></div><div><small>النتيجة</small><strong>${e(c.result)}</strong><span>${data.kind==='monthly'&&data.hideRanking?'':'الترتيب: '+e(c.ranking)+' · '}المستوى: ${e(c.level)}</span></div></section><section class="notes"><div><h3>ملاحظات وتوقيع رائد الصف</h3><p>................................</p><p class="sign">التوقيع: ................................</p></div><div><h3>ملاحظات وتوقيع ولي الأمر</h3><p>................................</p><p class="sign">التوقيع: ................................</p></div></section>${data.kind==='monthly'?'<section class="principal"><span class="stamp">الختم</span><div class="school-director"><span>مدير المدرسة</span><span class="director-name">'+e(profile.principalName?.trim()||'........................')+'</span><span class="sign">التوقيع: ........................</span></div></section>':'<section class="principal"><span>وكيل المدرسة<br>........................</span><span class="stamp">الختم</span><span class="sign">التوقيع: ........................</span></section>'}<footer class="platform-certificate-footer"><span>${e(branding.ar)}</span><span dir="ltr">${e(branding.en)}</span></footer></article>`);
let pages='',pageCards=[],previousGroup=null;
const flushPage=()=>{if(pageCards.length){pages+='<section class="sheet certificate-sheet">'+pageCards.join('')+'</section>';pageCards=[];}};
for(let i=0;i<cards.length;i++){
 const student=data.certificates[i].student,group=JSON.stringify([student.grade,student.section]);
 if(previousGroup!==null&&group!==previousGroup)flushPage();
 pageCards.push(cards[i]);previousGroup=group;if(pageCards.length===2)flushPage();
}
flushPage();
return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><link rel="stylesheet" href="/certificate-preview.css"><link rel="stylesheet" href="/certificate-design-style.css?design='+encodeURIComponent(JSON.stringify(['monthly','mid'].includes(data.kind)&&data.design?data.design:{parts:{}}))+'"><title>معاينة الشهادات</title></head><body>'+pages+'</body></html>';
};

// Print the already prepared certificates as a top-level document, retaining their stylesheet and page size.
globalThis.printCertificateDocument=async function(frame,onPrinted,popup){
 const source=frame?.contentDocument;
 if(!source?.querySelector('.certificate-sheet'))throw Error('اعرض الشهادات أولًا قبل الطباعة.');
 const printWindow=popup||window.open('','_blank');
 if(!printWindow)throw Error('تعذر فتح صفحة الطباعة. اسمح بالنوافذ المنبثقة لهذا الموقع ثم اضغط طباعة مجددًا.');
 try{
  const doc=new DOMParser().parseFromString('<!doctype html>'+source.documentElement.outerHTML,'text/html');
  doc.querySelectorAll('script,base').forEach(el=>el.remove());
  doc.querySelectorAll('[data-designer-selected]').forEach(el=>{el.style.outline='none';el.removeAttribute('data-designer-selected');});
  if(!source.querySelector('.transfer-sheet,.fee-sheet')){const base=doc.createElement('base');base.href=location.origin+'/';doc.head.prepend(base);}
  doc.title=source.querySelector('.fee-sheet')?'إشعار الرسوم المدرسية':source.querySelector('.transfer-sheet')?'شهادة نقل طالب':'الشهادات — A4 بالعرض';
  printWindow.document.open();
  const loaded=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('تأخر تجهيز صفحة الطباعة؛ أعد المحاولة.')),45000);printWindow.addEventListener('load',()=>{clearTimeout(timer);resolve();},{once:true});});
  printWindow.document.write('<!doctype html>'+doc.documentElement.outerHTML);printWindow.document.close();
  await loaded;await printWindow.document.fonts.ready;
  await Promise.all([...printWindow.document.images].map(img=>img.decode()));
  // afterprint fires for cancellation too. Ask only after the native dialog closes.
  if(onPrinted)printWindow.addEventListener('afterprint',()=>setTimeout(()=>onPrinted(printWindow),0));
  if(source.querySelector('.fee-sheet')&&printWindow.getComputedStyle(printWindow.document.querySelector('.fee-sheet')).display!=='flex')throw Error('لم يكتمل تحميل تنسيق الإشعار. أعد الطباعة من السجل.');
  printWindow.focus();printWindow.print();
 }catch(error){if(!printWindow.closed)printWindow.close();throw error;}
};
