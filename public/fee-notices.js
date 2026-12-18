'use strict';
(()=>{
 const money=n=>new Intl.NumberFormat('en-US',{maximumFractionDigits:2}).format(n/100);
 const date=d=>d.split('-').reverse().join('/');
 const terms=['','الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع','العاشر','الحادي عشر','الثاني عشر'];
 const group=s=>classLabels.grade(s.grade)+' ('+classLabels.section(s.section)+')';
 const currency=c=>c==='YER'?'ريال يمني':c;
 const escape=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 const row=(label,values)=>'<tr><th scope="row">'+label+'</th>'+values.map(v=>'<td><bdi>'+money(v)+'</bdi></td>').join('')+'</tr>';
 globalThis.buildFeeNotice=function(n,issued){
  const e=escape,s=n.student,late=n.totals[2]-n.amount,unit=e(currency(n.currency));
  const logo=/^data:image\/(png|jpeg|webp);base64,/.test(n.logo)?'<img alt="" src="'+e(n.logo)+'">':'';
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>إشعار الرسوم المدرسية</title><link rel="stylesheet" href="${escape(globalThis.location?.origin||'')}/fee-notice.css"></head>
<body><article class="certificate-sheet fee-sheet">
<header><div class="brand">${logo}<div><h2>${e(n.school)}</h2><small>${e(n.branch)} · الشؤون المالية</small></div></div>
<div class="title"><h1>إشعار الرسوم المدرسية</h1><small>العام الدراسي <bdi>${e(n.year)}</bdi></small></div>
<div class="meta"><span>رقم الصادر</span><bdi>${e(n.reference)}</bdi><span>تاريخ الإصدار</span><bdi>${e(date(n.date))}</bdi></div></header>
<div class="letter"><b>إلى ولي الأمر الكريم، ${e(s.guardian)}</b><span>رقم الحساب <bdi>${e(s.code)}</bdi></span></div>
<div class="pupil"><span>اسم الطالب</span><b>${e(s.student)}</b><span>الصف والشعبة</span><b>${e(group(s))}</b><span>رقم الملف</span><b><bdi>${e(s.file||'—')}</bdi></b></div>
<div class="amount"><strong>المطلوب سداده الآن</strong><b><bdi>${money(n.amount)}</bdi> ${unit}</b><span>آخر موعد للسداد <bdi>${e(date(n.deadline))}</bdi></span></div>
<section><div class="breakdown"><strong>حساب ولي الأمر · القسط ${terms[n.installment]}</strong><small>الفترة المالية <bdi>${e(n.period)}</bdi> · ${unit}</small></div>
<div class="ahmed-table"><table><thead><tr><th>البيان</th><th>مدين</th><th>دائن</th><th>الصافي</th></tr></thead>
<tbody>${n.rows.map((r,i)=>row(['الرصيد الافتتاحي','القيود اليومية','سندات القبض والصرف'][i],r)).join('')}</tbody>
<tfoot>${row('إجمالي الحساب',n.totals)}</tfoot></table></div></section>
<p>الرصيد لجميع الأبناء في حساب ولي الأمر بالفرع. بعد السداد يتبقى <b><bdi>${money(late)}</bdi> ${unit}</b>.
حسب الحركات المرحّلة حتى تاريخ الإصدار.</p>
<footer><span>مسؤول الحسابات</span><span>ختم المدرسة</span><span>مدير المدرسة</span></footer>
${issued?'':'<div class="draft">معاينة قبل الإصدار</div>'}</article></body></html>`;
 };

 globalThis.openFeeNotices=async function(){
  const host=$('shell-reports-panel'),url='/api/schools/'+actor.schoolId+'/fee-notices';
  const box=document.createElement('div');box.id='fee-notices';host.replaceChildren(box);
  const active=()=>box.isConnected&&schoolPage==='report-center'&&url==='/api/schools/'+actor?.schoolId+'/fee-notices';
  box.innerHTML=`<form class="ahmed-tools">
<label>الفترة المالية<select name="period" required></select></label>
<label>رقم الملف<input name="file" type="search" inputmode="numeric" autocomplete="off" placeholder="الملف"></label>
<label>الاسم أو الحساب<input name="query" type="search" autocomplete="off" placeholder="الطالب أو ولي الأمر"></label>
<label>الطالب وحساب ولي الأمر<select name="student" required></select></label>
<button type="button" name="reload" class="secondary">تحديث الرصيد</button></form>
<p role="status">جارٍ تحميل الحسابات…</p>
<form class="ahmed-tools" hidden>
<label>القسط<select name="term"></select></label>
<label>المطلوب الآن<input name="amount" maxlength="24" required inputmode="decimal" autocomplete="off"></label>
<label>آخر موعد للسداد<input name="deadline" type="date" required></label>
<button type="submit">عرض الإشعار</button></form>
<div class="ahmed-tools" hidden><label>الإشعارات الصادرة<select></select></label><button type="button" class="secondary">عرض لإعادة الطباعة</button></div>
<div class="ahmed-tools" hidden><button type="button"></button><span></span></div>
<iframe hidden title="معاينة إشعار الرسوم"></iframe>`;
  const [filter,form,history,actions]=box.querySelectorAll('.ahmed-tools');
  const {period,file,query,student,reload}=filter.elements,{term,amount,deadline}=form.elements;
  const status=box.querySelector('[role=status]'),frame=box.querySelector('iframe');
  const records=history.querySelector('select'),print=actions.querySelector('button'),tip=actions.querySelector('span');
  const post=body=>api(url,{method:'POST',body});
  let people=[],rev=0,ready,summary='',selection;
  function clear(){
   rev++;ready=null;frame.hidden=actions.hidden=true;frame.removeAttribute('srcdoc');status.textContent=summary;
  }
  function reset(){
   summary='';clear();selection=null;history.hidden=form.hidden=true;amount.value=deadline.value='';
  }
  function search(){
   reset();
   const match=ahmedMatcher(query.value);
   const byFile=ahmedMatcher(file.value);
   const list=people.filter(s=>byFile(s.file)&&match(s.guardian,s.student,s.code,s.file));
   student.replaceChildren(new Option(list.length?'اختر الطالب من النتائج':'لا توجد نتائج',''));
   for(const s of list)student.add(new Option(s.student+' · '+group(s)+' · '+(s.file||'—')+' — '+s.guardian+' · '+s.code,s.id));
   status.textContent=list.length?'اختر الطالب لتحديد صف الإشعار. الرصيد يخص حساب ولي الأمر بكامله.':'لا يوجد طالب مطابق مرتبط بحساب مالي في الفرع والعام الحاليين.';
  }
  async function load(){
   reset();
   const selected=people.find(s=>s.id===student.value);
   if(!selected||!period.value){status.textContent='اختر الفترة والطالب أولًا.';return;}
   const id=rev;
   status.textContent='جارٍ مراجعة الرصيد…';
   const keys={periodId:period.value,enrollmentId:selected.id,accountId:selected.accountId};
   try{
    const data=await post({...keys,mode:'balance'});
    if(!active()||rev!==id)return;
    selection=keys;
    records.replaceChildren(...data.history.map(h=>new Option('القسط '+terms[h.installment]+' · '+h.reference,h.installment)));
    history.hidden=!data.history.length;
    const identity=selected.student+' · ملف '+(selected.file||'—')+' · '+group(selected);
    summary=identity+' — ('+selected.code+') '+(data.blocked||'رصيد حساب '+selected.guardian+' في الفرع حتى '+date(data.date)+' بعد الترحيل '+money(data.balance)+' '+currency(data.currency)+' · يشمل جميع الأبناء في الحساب.');
    term.replaceChildren();
    for(let i=1;i<terms.length;i++)if(!data.history.some(h=>h.installment===i))term.add(new Option(terms[i],i));
    if(!data.blocked&&data.balance<=0)summary+=' لا يوجد مبلغ مستحق.';
    if(!term.length)summary+=' صدرت جميع الأقساط.';
    status.textContent=summary;
    if(!data.blocked&&data.balance>0&&term.length){
     form.hidden=false;deadline.min=data.date;amount.placeholder='حتى '+money(data.balance);
    }
   }catch(err){if(active()&&rev===id)status.textContent=err.message;}
  }
  function render(result,id){
   const {notice,issued}=result;
   frame.hidden=false;
   frame.onload=()=>{
    if(!active()||rev!==id||!frame.contentDocument?.querySelector('.fee-sheet'))return;
    frame.onload=null;ready=result;print.disabled=false;actions.hidden=false;
    print.textContent=issued?'إعادة الطباعة':'إصدار وطباعة';
    tip.textContent=issued?'نسخة الإشعار المحفوظة · '+notice.reference:'يثبت الرقم عند الإصدار حتى إذا ألغيت الطباعة.';
   };
   frame.srcdoc=buildFeeNotice(notice,issued);
  }
  async function preview(reprint){
   if(!selection)return;
   clear();const id=rev;
   const text=reprint?'0':ahmedFilter(amount.value).replace(/٫/g,'.');
   if(!reprint&&!/^(?:\d+|\d{1,3}(?:[,٬]\d{3})+)(?:\.\d{1,2})?$/.test(text)){status.textContent='أدخل المبلغ بأرقام وبمنزلتين عشريتين على الأكثر.';return;}
   const req=reprint?{mode:'reprint',installment:Number(records.value)}:
    {mode:'preview',installment:Number(term.value),amount:Number(BigInt(unformatAmount(text).split('.')[0]||'0')*100n+BigInt((text.split('.')[1]||'').padEnd(2,'0'))),deadline:deadline.value};
   try{
    const result=await post({...selection,...req});
    if(active()&&rev===id)render(result,id);
   }catch(err){if(active()&&rev===id)status.textContent=err.message;}
  }
  print.onclick=async()=>{
   if(!ready||print.disabled)return;
   const popup=window.open('','_blank');
   if(!popup){status.textContent='اسمح بفتح نافذة الطباعة ثم أعد المحاولة.';return;}
   print.disabled=true;
   const {notice:n,issued}=ready,id=rev;
   try{
    const result=await post({...selection,installment:n.installment,mode:issued?'reprint':'issue',amount:n.amount,deadline:n.deadline,token:n.token});
    if(!active()||rev!==id){popup.close();return;}
    if(result.notice.token!==n.token||!result.issued)throw Error('تغيّر الإشعار. حدّث الرصيد ثم أعد المعاينة.');
    if(!issued){
     ready=result;
     records.add(new Option('القسط '+terms[n.installment]+' · '+n.reference,n.installment,true,true));history.hidden=false;
     term.selectedOptions[0]?.remove();form.hidden=!term.length;amount.value=deadline.value='';
     print.textContent='إعادة الطباعة';tip.textContent='صدر الإشعار برقم '+n.reference;
     await new Promise(resolve=>{frame.onload=resolve;frame.srcdoc=buildFeeNotice(result.notice,true);});
    }
    if(!active()||rev!==id){popup.close();return;}
    await printCertificateDocument(frame,null,popup);
   }catch(err){popup.close();if(active()&&rev===id)status.textContent=err.message;}
   finally{if(rev===id)print.disabled=false;}
  };
  query.oninput=file.oninput=search;
  query.onkeydown=file.onkeydown=e=>{
   if(e.key!=='Enter'||e.isComposing)return;
   e.preventDefault();
   if(file.value.trim()){
    const results=new Set(Array.from(student.options,o=>o.value));
    const exact=people.filter(s=>results.has(s.id)&&ahmedFilter(s.file)===ahmedFilter(file.value));
    student.value=exact.length===1?exact[0].id:'';
   }else if(student.options.length===2)student.selectedIndex=1;
   if(student.value)load();else student.focus();
  };
  filter.onsubmit=e=>{e.preventDefault();load();};
  period.onchange=student.onchange=reload.onclick=load;
  form.oninput=records.onchange=clear;
  form.onsubmit=e=>{e.preventDefault();preview(false);};
  history.querySelector('button').onclick=()=>preview(true);
  try{
   const data=await api(url);
   if(!active())return;
   people=data.students;
   period.replaceChildren(...data.periods.map(p=>new Option(p.name,p.id)));
   const current=data.periods.find(p=>p.start_date<=data.today&&p.end_date>=data.today);
   if(current)period.value=current.id;
   search();query.focus();
   if(!data.periods.length)status.textContent='لا توجد فترة مالية مفعّلة ضمن العام الدراسي المحدد.';
  }catch(err){if(active())status.textContent=err.message;}
 };
})();
