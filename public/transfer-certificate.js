// The transfer report is rendered in an isolated document, using the same page for preview and print.
globalThis.buildTransferCertificate=function(data){
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const digits=n=>esc(n).replace(/[0-9]/g,d=>'٠١٢٣٤٥٦٧٨٩'[Number(d)]);
 const {early,rows}=data;
 // Early transfers retain the second average and annual total as empty paper fields.
 const blank=i=>data.columns[i]?.included===false||(early&&i>=6);
 if(!rows?.length||data.columns?.length!==(early?7:9)||rows.some(r=>
  r.scores.length!==data.columns.length+1||!r.scores.every((v,i)=>blank(i)?v===null:Number.isFinite(v))
 ))throw Error('استكمل درجات الشهادة قبل الطباعة.');
 const columns=['index','name',...data.columns.map(col=>col.type),'number','words'];
 const totals=rows[0].scores.map((_,i)=>blank(i)?null:rows.reduce((s,row)=>s+row.scores[i],0));
 function row(n,name,scores){
  const total=scores.at(-1);
  return `<tr><td>${digits(n)}</td><td>${esc(name)}</td>${scores.map((v,i)=>'<td class="'+(data.columns[i]?.type||'total')+'">'+digits(v)+'</td>').join('')}<td>${total==null?'':certificateScoreWords(total)}</td></tr>`;
 }
 const shift=({morning:'الصباحية',evening:'المسائية'})[data.shift]||'';
 const level=Number.parseInt(data.gradeCode,10)>9?'الثانوي':'الأساسي';
 const office=data.office;
 const gov=data.governorate&&!/^محافظة/.test(data.governorate)?'محافظة '+data.governorate:data.governorate;
 const date=digits(data.date).replaceAll('/',' / ');
 const sheets=[];
 const count=Math.ceil(rows.length/12);
 const perPage=Math.ceil(rows.length/count);
 for(let start=0;start<rows.length;start+=perPage){
  const page=rows.slice(start,start+perPage);
  sheets.push(`<main class="certificate-sheet transfer-sheet ${early?'early':''} ${page.length>9?'dense':''}">
<header>
<div class="gov"><b>${esc(data.country)}</b>${esc(office)}<br>${esc([gov,data.district&&!office.includes(data.district)?data.district:''].filter(Boolean).join(' · '))}</div>
<div class="emblem"><span>بسم الله الرحمن الرحيم</span><img src="/transfer-emblem.jpg" alt="شعار الجمهورية اليمنية"></div>
<div class="meta"><div><b>الرقم</b><bdi class="date" dir="ltr">${esc(data.reference)}</bdi></div><div><b>التاريخ</b><span class="date">${date}</span></div></div>
</header>
<div class="hero"><h1>استمارة درجات أعمال السنة للعام الدراسي <span class="year"><bdi dir="ltr">${digits(data.period)}</bdi>${/م\s*$/.test(data.period)?'':' م'}</span></h1>
<div>يتم تعبئة هذه الاستمارة للتلميذ / للتلميذة الراغب في الانتقال من المدرسة خلال العام الدراسي</div></div>
<div class="info">${[['المدرسة',data.school],['اسم التلميذ',data.student],['التعليم',level],['الصف',classLabels.grade(data.gradeCode)],['الفترة',shift]].map(([label,value],i)=>`<div><span>${label}</span><b class="${i===1?'student':''}">${esc(value)}</b></div>`).join('')}</div>
<table><colgroup>${columns.map(key=>'<col class="col-'+key+'">').join('')}</colgroup>
<thead><tr><th rowspan="2" class="main">م</th><th rowspan="2" class="main">المواد الدراسية</th>
${data.columns.map(c=>'<th class="'+(c.type==='avg'?'accent':'')+'">'+esc(c.label).replace(' ','<br>')+'</th>').join('')}
<th class="main accent grand" colspan="2">الإجمالي للمادة الدراسية من ${digits(data.maximum)}</th></tr>
<tr>${data.columns.map(c=>'<th class="'+c.type+'">'+digits(c.max)+'</th>').join('')}<th>رقمًا</th><th>حرفيًا</th></tr></thead>
<tbody>${page.map((r,i)=>row(start+i+1,r.name,r.scores)).join('')}</tbody>
${start+page.length===rows.length?'<tfoot>'+row('','الإجماليات',totals)+'</tfoot>':''}
</table>
<div class="lower"><div class="notes"><div class="write"><b>ملاحظات مرشد الصف / الشعبة</b></div><div class="note-text">${esc(data.remarks)}</div></div>
<div class="attend"><div><b>عدد أيام الدراسة<br>إلى تاريخه</b>${digits(data.days)}</div><div><b>عدد أيام<br>الحضور</b>${digits(data.present)}</div><div><b>عدد أيام<br>الغياب</b>${digits(data.absent)}</div><div><b>منها غياب<br>بعذر</b>${digits(data.excused)}</div></div></div>
<div class="cert"><b>نؤكد صحة ما جاء أعلاه من درجات وملاحظات وعليه نوقّع</b>
<div class="signatures">
<div class="sign"><div class="write"><b>اسم المرشد</b><strong>${esc(data.teacher)}</strong></div><div class="write">توقيعه<span class="line"></span></div><div class="write">التاريخ<span class="date">${date}</span></div></div>
<div class="sign"><div class="write"><b>اسم مدير المدرسة</b><strong>${esc(data.principal)}</strong></div><div class="write">توقيعه<span class="line"></span></div><div class="write">التاريخ<span class="date">${date}</span></div></div>
<div class="stamp">ختم المدرسة</div>
<div class="auth"><div class="write"><b>تعميد المديرية</b><span class="line"></span></div><div class="stamp">ختم المديرية</div></div>
<div class="auth"><div class="write"><b>تعميد المحافظة</b><span class="line"></span></div><div class="stamp">ختم المحافظة</div></div>
</div></div>
</main>`);
 }
 return '<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>شهادة نقل طالب</title><link rel="stylesheet" href="/transfer-certificate.css"></head><body>'+sheets.join('')+'</body></html>';
};

// Reuse the academic portal search without changing the regular student grade summary.
async function loadTransferForm(student,request){
 const host=$('academic-subjects'),print=$('academic-report-print');
 print.onclick=null;
 print.disabled=true;
 const current=()=>request===academicReportRequest&&$('academic-portal').dataset.reportView==='student-summary'&&!$('academic-portal').hidden;
 const endpoint=directoryPath('student-transfer-certificate');
 const enrollmentId=student.enrollment_id;
 const config=await api(endpoint+'?'+new URLSearchParams({enrollmentId}));
 if(!current())return;
 const form=document.createElement('form');
 form.className='transfer-controls';
 const add=(parent,tag,text)=>{const el=document.createElement(tag);el.textContent=text||'';parent.append(el);return el;};
 const options=add(form,'div');options.className='ahmed-tools';options.setAttribute('role','group');options.setAttribute('aria-label','الفترات المعتمدة لشهادة النقل');
 add(options,'strong','اعتماد');
 for(const key of config.available){
  const label=add(options,'label');label.className='transfer-check';
  const box=add(label,'input');box.type='checkbox';box.name='period';box.value=key;
  label.append(key==='mid'?'الفصلي':'الشهر '+['','الأول','الثاني','الثالث','الرابع','الخامس','السادس'][key]);
 }
 const view=add(options,'button','عرض الشهادة');view.type='submit';
 const guidance=config.early
  ?'تظهر المحصلة الأولى عند اختيار الأشهر الثلاثة الأولى واكتمال درجاتها. تبقى المحصلة الثانية والإجمالي فارغين حتى إصدار الشهادة النهائية.'
  :'تُحسب محصلة كل فصل من متوسط الأشهر المحددة فيه.'+(config.available.includes('3')?'':' الشهران الثالث والسادس غير مفعّلين في إعدادات المحصلة.');
 add(form,'small',guidance+' يُثبّت رقم الصادر تلقائيًا عند أول طلب طباعة. تُستخدم البيانات التالية لهذه الطباعة فقط.');
 const fields=add(form,'div');
 const inputs={};
 for(const [key,title] of Object.entries({teacher:'اسم المرشد',principal:'اسم المدير',office:'مكتب التربية والتعليم',governorate:'المحافظة',days:'أيام الدراسة',present:'الحضور',excused:'الغياب بعذر',remarks:'ملاحظات المرشد'})){
  const preset=config.defaults[key]?.trim();
  if(preset)continue;
  const label=add(fields,'label',title);
  const input=inputs[key]=add(label,'input');
  input.name=key;input.autocomplete='off';input.type='text';input.maxLength=key==='remarks'?100:60;
  if(['days','present','excused'].includes(key)){input.inputMode='numeric';input.maxLength=3;label.className='short';}
  if(key==='remarks')label.className='remarks';
 }
 const status=add(form,'p');status.setAttribute('role','status');
 const frame=add(form,'iframe');frame.title='معاينة شهادة نقل الطالب';frame.hidden=true;
 host.replaceChildren(form);
 let revision=0,ready='';
 function clear(){revision++;frame.hidden=true;frame.removeAttribute('srcdoc');ready='';print.disabled=true;status.textContent='';}
 form.oninput=clear;
 async function issue(printing){
  const id=++revision;
  const periods=[...form.querySelectorAll('input:checked')].map(el=>el.value);
  if(!periods.length){status.textContent='اختر شهرًا أو اختبارًا للاعتماد.';return;}
  const details={};
  for(const [key,el] of Object.entries(inputs)){
   const raw=el.value.trim();
   const numeric=ahmedFilter(raw);
   details[key]=el.inputMode==='numeric'?(/^\d+$/.test(numeric)?Number(numeric):null):raw;
  }
  const popup=printing?window.open('','_blank'):null;
  if(printing&&!popup){status.textContent='اسمح بفتح نافذة الطباعة ثم أعد المحاولة.';return;}
  print.disabled=true;view.disabled=true;status.textContent='جارٍ التحقق من البيانات والدرجات…';
  try{
   const result=await api(endpoint,{method:'POST',body:{enrollmentId,periods,details,issue:printing}});
   if(!current()||id!==revision){popup?.close();return;}
   const html=buildTransferCertificate(result);
   if(printing&&ready===html){
    await printCertificateDocument(frame,null,popup);
    status.textContent='';
    return;
   }
   popup?.close();
   frame.hidden=false;
   frame.onload=()=>{
    if(!current()||id!==revision||!frame.contentDocument?.querySelector('.transfer-sheet'))return;
    frame.onload=null;ready=html;print.disabled=false;
    status.textContent=printing?'تغيّرت البيانات. راجع المعاينة الجديدة ثم اضغط طباعة مجددًا.':'';
   };
   frame.srcdoc=html;
  }catch(error){
   if(popup&&!popup.closed)popup.close();
   if(current()&&id===revision){clear();status.textContent=error.message;}
  }finally{view.disabled=false;if(current()&&id===revision&&ready)print.disabled=false;}
 }
 form.onsubmit=e=>{e.preventDefault();issue(false);};
 print.onclick=()=>{if(current()&&ready&&!print.disabled)issue(true);};
}
