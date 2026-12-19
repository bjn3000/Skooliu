'use strict';
// One form per voucher tab. Posting remains an explicit, separately authorized action.
const financeEntryKinds=['receipt','payment','daily'];
let financeEntryDirty=false,financeEntrySaving=false,financeEntryResetting=false,financeActiveKind=null;
const financeWriteKey=kind=>({receipt:'receipts.write',payment:'payments.write',daily:'daily.write'}[kind]);
const financeOpen=kind=>({receipt:openReceipt,payment:openPayment,daily:openDaily}[kind])();
function financeCanLeave(){
 if(financeEntrySaving){message('انتظر اكتمال حفظ السند أو القيد.',true);return false;}
 if(financeEntryDirty&&!confirm('توجد بيانات مالية غير محفوظة. هل تريد مغادرتها دون حفظ؟'))return false;
 financeEntryDirty=false;return true;
}
function financePrepareOpen(kind,row){
 if(!row&&!accessAllowed(financeWriteKey(kind)))return false;
 return financeEntryResetting||financeCanLeave();
}
function financePeriod(kind,date){
 const periods=(kind==='daily'?dailyData:openingData).periods||[];
 return periods.filter(p=>(!workspaceContext?.periodId||(p.start_date>=workspaceContext.startDate&&p.end_date<=workspaceContext.endDate))&&p.start_date<=date&&p.end_date>=date);
}
function financeSetPeriod(kind){
 let date;try{date=storageDate($(kind+'-date').value);}catch{return;}
 const found=financePeriod(kind,date);if(found.length===1)$(kind+'-period').value=found[0].id;else $(kind+'-period').value='';
}
function showFinanceEntry(kind,row){
 const dialog=$(kind+'-dialog'),panel=$('voucher-panel-'+kind),inline=schoolPage==='vouchers';
 if(dialog.open)dialog.close();dialog.classList.toggle('finance-inline',inline);
 if(inline){panel.prepend(dialog);dialog.show();}else{document.body.append(dialog);dialog.showModal();}
 financeActiveKind=kind;financeEntryDirty=false;
 const writable=row?.state!=='posted'&&accessAllowed(financeWriteKey(kind));
 for(const field of $(kind+'-form').querySelectorAll('input,select,textarea'))field.disabled=!writable||field.readOnly;
 $(kind+'-save').hidden=!writable;$(kind+'-save').textContent='حفظ وفتح '+(kind==='daily'?'قيد جديد':'سند جديد');
 $(kind+'-close').textContent=inline?'عرض السجل':'×';$(kind+'-close').setAttribute('aria-label',inline?'عرض السجل':'إغلاق');
 $(kind+'-close').onclick=()=>{if(inline){$(kind+'-history').open=true;$(kind+'-history').scrollIntoView({behavior:'smooth',block:'start'});}else if(financeCanLeave())dialog.close();};
 $(kind+'-period').required=false;
 if(!row)financeSetPeriod(kind);
 if(kind==='receipt')receiptDistribution.open(row,writable);
 if(kind==='daily'){$('daily-number').value=row?.number??'يُمنح تلقائيًا عند الحفظ';$('daily-branch').closest('label').hidden=true;$('daily-add-line').hidden=!writable;if(writable)ensureDailySpare();dailyGridValidity();}
 if(kind!=='daily'){
  $(kind+'-approve').hidden=!accessAllowed(kind==='receipt'?'receipts.post':'payments.post')||row?.state==='posted';
  $(kind+'-print').hidden=!accessAllowed('finance.print');
 }
 if(!row&&!$(kind+'-period').value)$(kind+'-error').textContent='لا توجد فترة مالية مفعّلة لهذا التاريخ ضمن العام المختار. راجع التاريخ أو تفعيل الفترة قبل الحفظ.';
}
function openFinanceDefault(kind){
 if(!financeEntryKinds.includes(kind)||financeEntrySaving)return;
 financeActiveKind=kind;
 if(accessAllowed(financeWriteKey(kind)))financeOpen(kind);else{$(kind+'-dialog').close();$(kind+'-history').open=true;}
}
async function financeSubmit(kind,event){
 event.preventDefault();if(financeEntrySaving||!accessAllowed(financeWriteKey(kind)))return;
 let payload;try{
  const date=storageDate($(kind+'-date').value),periods=financePeriod(kind,date);
  if(periods.length!==1)throw new Error('اختر تاريخًا داخل فترة مالية مفعّلة ضمن العام الحالي.');
  const branch=workspaceContext?.branchId||chartData.branchId;if(!branch)throw new Error('اختر الفرع من مساحة العمل أولًا.');
  if(kind==='daily'){
   const lines=financeDailyLines();payload={id:dailyEditing?.id,periodId:periods[0].id,date,branchId:branch,currency:$('daily-currency').value,exchangeRate:$('daily-rate').value,reference:$('daily-reference').value,lines};
  }else{
   const row=kind==='receipt'?receiptEditing:paymentEditing,treasury=treasuryData.items.find(t=>t.id===$(kind+'-treasury').value);
   if(!treasury||treasury.branch_id!==branch)throw new Error('اختر صندوقًا أو بنكًا تابعًا للفرع الحالي.');
   payload={id:row?.id,periodId:periods[0].id,date,treasuryId:treasury.id,counterId:$(kind+'-counter').value,amount:unformatAmount(ahmedFilter($(kind+'-amount').value)),currency:$(kind+'-currency').value,exchangeRate:$(kind+'-rate').value,payer:$(kind+'-payer').value,memo:$(kind+'-memo').value};
   if(kind==='receipt')receiptDistribution.apply(payload);
  }
 }catch(e){$(kind+'-error').textContent=e.message;return;}
 financeEntrySaving=true;const controls=[...$(kind+'-form').querySelectorAll('input,select,button')].map(el=>[el,el.disabled]);for(const [el]of controls)el.disabled=true;$(kind+'-error').textContent='';let saved=false;
 try{
  const result=await api(({receipt:receiptPath,payment:paymentPath,daily:dailyPath}[kind])(),{method:'POST',body:payload});
  saved=true;financeEntryDirty=false;financeEntryResetting=true;try{financeOpen(kind);}finally{financeEntryResetting=false;}
  const status=$(kind+'-save-status');status.textContent=(kind==='daily'?'تم حفظ القيد رقم '+result.number+' كمسودة دون اعتماد. ':'تم الحفظ كمسودة دون اعتماد. ')+'النموذج جاهز لإدخال '+(kind==='daily'?'قيد جديد.':'سند جديد.');
  try{await ({receipt:loadReceipts,payment:loadPayments,daily:loadDailys}[kind])();}catch{status.textContent+=' تعذر تحديث السجل؛ حدّثه لاحقًا، ولا تعِد إدخال العملية المحفوظة.';}
 }catch(e){$(kind+'-error').textContent=e.message;}
 finally{financeEntrySaving=false;if(!saved)for(const [el,disabled]of controls)el.disabled=disabled;$(kind+'-save').disabled=false;}
}
function dailyRowUsed(row){return ['account-name','debit','credit','memo'].some(k=>row.querySelector('.daily-'+k)?.value.trim());}
function dailyGridValidity(){
 for(const row of $('daily-lines').rows){const used=dailyRowUsed(row),name=row.querySelector('.daily-account-name'),valid=!!row.querySelector('.daily-account').value;name.setCustomValidity(used&&!valid?'اختر حسابًا صحيحًا من دليل الحسابات.':'');name.required=used;}
 [...$('daily-lines').rows].forEach((r,i)=>r.querySelector('.daily-row-number').textContent=dailyEditing?.number?dailyEditing.number+'/'+(i+1):String(i+1));
}
function ensureDailySpare(){
 const rows=[...$('daily-lines').rows];if(rows.length<2000&&(!rows.length||dailyRowUsed(rows.at(-1))))dailyLine();dailyGridValidity();
}
function financeDailyLines(){
 dailyGridValidity();const rows=[...$('daily-lines').rows].filter(dailyRowUsed);
 if(rows.length<2)throw new Error('أدخل سطرين على الأقل للقيد اليومي.');
 return rows.map(row=>{const accountId=row.querySelector('.daily-account').value;if(!accountId)throw new Error('اختر حسابًا صحيحًا لكل سطر مستخدم.');return {accountId,currency:row.querySelector('.daily-currency').value,exchangeRate:row.querySelector('.daily-rate').value,debit:row.querySelector('.daily-debit').value||'0',credit:row.querySelector('.daily-credit').value||'0',memo:row.querySelector('.daily-memo').value};});
}
dailyLine=function(line={}){
 const tr=document.createElement('tr'),cell=(node)=>{const td=tr.insertCell();td.append(node);},n=document.createElement('span');n.className='daily-row-number';cell(n);
 const accounts=chartData.accounts.filter(a=>a.kind==='posting'&&(a.active||a.id===line.account_id)&&(!a.branch_id||a.branch_id===$('daily-branch').value)),id=document.createElement('input'),name=document.createElement('input');id.type='hidden';id.className='daily-account';id.value=line.account_id||'';name.className='daily-account-name';name.placeholder='رقم الحساب أو اسمه';name.setAttribute('aria-label','الحساب');name.setAttribute('list','daily-account-options');name.autocomplete='off';const current=accounts.find(a=>a.id===id.value);name.value=current?current.code+' — '+current.name:'';const td=tr.insertCell();td.append(name,id);
 const list=$('daily-account-options'),optionsKey=accounts.map(a=>a.id+'|'+a.code+'|'+a.name).join('\n');if(list.dataset.key!==optionsKey){list.replaceChildren(...accounts.map(a=>new Option(a.code+' — '+a.name,a.code+' — '+a.name)));list.dataset.key=optionsKey;}
 attachAhmedSuggestions(name,()=>accounts.map(a=>a.code+' — '+a.name));
 const resolveAccount=()=>{const value=name.value.trim(),code=/^[0-9٠-٩۰-۹]+$/.test(value)?ahmedFilter(value):value,match=accounts.find(a=>a.code===code||a.code+' — '+a.name===value);id.value=match?.id||'';};name.addEventListener('input',resolveAccount);name.addEventListener('change',()=>{resolveAccount();const selected=accounts.find(a=>a.id===id.value);if(selected)name.value=selected.code+' — '+selected.name;dailyGridValidity();});
 for(const key of ['debit','credit']){const input=document.createElement('input');input.className='daily-'+key;input.inputMode='decimal';input.placeholder='0.00';input.setAttribute('aria-label',key==='debit'?'مدين':'دائن');input.value=line['original_'+key]??(line[key]?(line[key]/100).toFixed(2):'');cell(input);}
 const cur=document.createElement('select');cur.className='daily-currency';cur.setAttribute('aria-label','العملة');for(const code of ['YER','SAR','USD','OMR','AED'])cur.add(new Option(code,code));cur.value=line.transaction_currency||$('daily-currency').value;cell(cur);
 const rate=document.createElement('input');rate.className='daily-rate';rate.inputMode='decimal';rate.setAttribute('aria-label','سعر الصرف');rate.value=line.exchange_rate||(cur.value===(dailyData.baseCurrency||'YER')?'1':$('daily-rate').value);cell(rate);cur.onchange=()=>{rate.value=cur.value===(dailyData.baseCurrency||'YER')?'1':'';dailyTotals();};
 const memo=document.createElement('input');memo.className='daily-memo';memo.maxLength=500;memo.setAttribute('aria-label','بيان السطر');memo.value=line.memo||'';cell(memo);
 const remove=document.createElement('button');remove.type='button';remove.className='text-button';remove.textContent='×';remove.setAttribute('aria-label','حذف السطر');remove.onclick=()=>{tr.remove();financeEntryDirty=true;ensureDailySpare();dailyTotals();};cell(remove);
 tr.addEventListener('input',()=>{ensureDailySpare();dailyTotals();});tr.addEventListener('change',()=>{ensureDailySpare();dailyTotals();});$('daily-lines').append(tr);dailyGridValidity();
};
function installFinanceHistorySearch(kind,history){
 const list=$(kind+'-list'),input=document.createElement('input'),empty=document.createElement('p');
 input.type='search';input.id=kind+'-history-search';input.autocomplete='off';
 input.placeholder=kind==='daily'?'رقم القيد أو البيان':'رقم السند أو اسم الجهة';
 input.setAttribute('aria-label','بحث في '+history.querySelector('summary').textContent);
 input.setAttribute('aria-controls',list.id);
 empty.setAttribute('role','status');empty.textContent='لا توجد نتائج مطابقة في السجل.';empty.hidden=true;
 history.insertBefore(input,list);history.append(empty);
 const filter=()=>{
  const q=ahmedFilter(input.value);
  let shown=0;
  for(const row of list.children){
   const text=kind==='daily'?row.querySelector('strong')?.textContent:row.firstChild?.textContent;
   row.hidden=!!q&&!ahmedFilter(text).includes(q);
   if(!row.hidden)shown++;
  }
  empty.hidden=!q||!list.children.length||shown>0;
 };
 input.addEventListener('input',filter);
 new MutationObserver(filter).observe(list,{childList:true});
}
function compactFinanceFields(){
 for(const kind of financeEntryKinds){
  const dialog=$(kind+'-dialog'),grid=dialog.querySelector(kind==='daily'?'.form-grid':'.voucher-form-grid');dialog.classList.add('finance-compact');grid.classList.add('finance-fields');
  const order=kind==='daily'?['number','date','currency','rate','reference']:['number-field','date','currency','rate','treasury','counter','amount','words','payer','memo'];
  for(const key of order){
   const control=$(kind+'-'+key),label=control.closest('label'),field=key==='number-field'?'number':key;label.classList.add('finance-field-'+field);
   const textNodes=[...label.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE),original=textNodes.map(n=>n.textContent).join('').trim(),caption=document.createElement('span');caption.className='finance-field-caption';caption.textContent=({date:'التاريخ',currency:'العملة',rate:'سعر الصرف',reference:'بيان القيد'})[key]||original;for(const node of textNodes)node.remove();label.prepend(caption);grid.append(label);
   if(key==='date')control.setAttribute('aria-label','التاريخ');
   if(key==='rate')control.title='سعر تحويل وحدة من العملة المختارة إلى العملة الأساسية';
  }
 }
}
function installFinanceEntry(){
 const context=$('working-period').closest('.financial-context');context.hidden=true;$('school-vouchers').querySelector(':scope > h2').hidden=true;$('school-vouchers').querySelector('.voucher-tabs').hidden=true;
 const numberLabel=document.createElement('label');numberLabel.textContent='رقم القيد';const number=document.createElement('input');number.id='daily-number';number.readOnly=true;number.setAttribute('aria-label','رقم القيد');numberLabel.append(number);$('daily-date').closest('label').before(numberLabel);
 $('daily-reference').placeholder='وصف العملية، مثل: رواتب شهر ديسمبر';
 const datalist=document.createElement('datalist');datalist.id='daily-account-options';document.body.append(datalist);
 const table=$('daily-lines').closest('table');table.classList.add('daily-grid');table.tHead.rows[0].replaceChildren(...['القيد/السطر','الحساب','مدين','دائن','العملة','سعر الصرف','بيان السطر',''].map(t=>{const th=document.createElement('th');th.textContent=t;return th;}));
 for(const kind of financeEntryKinds){
  const panel=$('voucher-panel-'+kind),intro=panel.querySelector(':scope > p');if(intro)intro.hidden=true;
  const history=document.createElement('details');history.id=kind+'-history';history.className='finance-history';const summary=document.createElement('summary');summary.textContent=kind==='daily'?'سجل القيود اليومية':kind==='receipt'?'سجل سندات القبض':'سجل سندات الصرف';history.append(summary,$(kind+'-new'),$(kind+'-list'));panel.append(history);installFinanceHistorySearch(kind,history);
  const status=document.createElement('p');status.id=kind+'-save-status';status.className='finance-save-status';status.setAttribute('role','status');panel.prepend(status);
  const form=$(kind+'-form');form.onsubmit=e=>financeSubmit(kind,e);for(const event of ['input','change'])form.addEventListener(event,()=>{financeEntryDirty=true;status.textContent='';});$(kind+'-date').addEventListener('change',()=>financeSetPeriod(kind));
  $(kind+'-dialog').addEventListener('cancel',e=>{if(!financeCanLeave())e.preventDefault();});
 }
 compactFinanceFields();
 $('daily-add-line').onclick=()=>{ensureDailySpare();$('daily-lines').lastElementChild?.querySelector('.daily-account-name').focus();};
 const updateSpareDefaults=()=>{for(const row of $('daily-lines').rows)if(!dailyRowUsed(row)){row.querySelector('.daily-currency').value=$('daily-currency').value;row.querySelector('.daily-rate').value=$('daily-rate').value;}dailyTotals();};
 $('daily-currency').addEventListener('change',()=>{$('daily-rate').value=$('daily-currency').value===(dailyData.baseCurrency||'YER')?'1':'';updateSpareDefaults();});
 $('daily-rate').addEventListener('input',updateSpareDefaults);
 $('daily-lines').addEventListener('keydown',e=>{if(e.key!=='Enter'||e.isComposing)return;const row=e.target.closest('tr');if(!row)return;e.preventDefault();e.target.dispatchEvent(new Event('change',{bubbles:true}));ensureDailySpare();const fields=[...$('daily-lines').querySelectorAll('input:not([type=hidden]),select')].filter(el=>!el.disabled),i=fields.indexOf(e.target);fields[i+(e.shiftKey?-1:1)]?.focus();});
 window.addEventListener('beforeunload',e=>{if(financeEntryDirty||financeEntrySaving){e.preventDefault();e.returnValue='';}});
}
installFinanceEntry();

// The voucher remains a single accounting entry. These rows describe its recipients.
function installReceiptDistribution(){
 const panel=document.createElement('section');
 panel.id='receipt-distribution';panel.hidden=true;panel.setAttribute('aria-label','توزيع سند القبض على الأبناء');
 $('receipt-journal').before(panel);
 panel.innerHTML=`<div class="distribution-head ahmed-tools">
  <strong>توزيع المبلغ على الأبناء</strong>
  <span id="distribution-count"></span>
  <label>طريقة التوزيع <select id="distribution-mode"><option value="equal">بالتساوي</option><option value="manual">يدوي</option></select></label>
 </div>
 <div id="distribution-info"></div>
 <div class="distribution-scroll" tabindex="0"><table class="ahmed-table" aria-label="أبناء ولي الأمر">
 <thead><tr><th><input type="checkbox" id="distribution-all" aria-label="تحديد جميع الأبناء" title="تحديد الكل"></th><th>رقم الملف</th><th>اسم الطالب</th><th>الصف والشعبة</th><th>مسدّد سابقًا</th><th>نصيب الطالب</th></tr></thead>
 <tbody></tbody></table></div>
 <div id="distribution-summary" role="status"></div>
 <div id="distribution-note" role="status"></div>`;
 const all=$('distribution-all'),mode=$('distribution-mode'),amount=$('receipt-amount'),counter=$('receipt-counter');
 const info=$('distribution-info'),summary=$('distribution-summary'),note=$('distribution-note');
 const grid=panel.querySelector('.distribution-scroll'),body=panel.querySelector('tbody'),header=panel.querySelector('thead tr');
 const base=()=>openingData.baseCurrency||'YER',currency=()=>$('receipt-currency').value;
 const moneyText=n=>(n<0?'−':'')+formatAmount((Math.abs(n)/100).toFixed(2));
 const cents=text=>{
  const value=unformatAmount(ahmedFilter(text));
  if(!/^\d{1,12}(?:\.\d{0,2})?$/.test(value))return 0;
  const [whole,fraction='']=value.split('.');
  return Number(whole)*100+Number(fraction.padEnd(2,'0'));
 };
 let familyBalance=null,autoName='',revision=0,items=[],account='',loadedDate='',state='idle',editable=false;
 const selected=()=>items.filter(r=>r.check.checked);
 function setMessage(text){
  panel.hidden=!text;grid.hidden=summary.hidden=info.hidden=mode.parentElement.hidden=true;
  $('distribution-count').textContent='';note.textContent=text;
 }
 function metric(parent,label,number,unit){
  const item=document.createElement('span'),value=document.createElement('bdi');
  value.textContent=moneyText(number)+' '+unit;
  item.append(label+' ',value);parent.append(item);
 }
 function update(){
  if(state!=='ready')return;
  const chosen=selected(),count=chosen.length,total=cents(amount.value);
  const split=mode.value==='equal',unit=currency();
  header.cells[5].textContent='نصيب الطالب ('+unit+')';
  all.checked=count>0&&count===items.length;
  all.indeterminate=count>0&&!all.checked;
  $('distribution-count').textContent=count+' من '+items.length;
  let sum=0,index=0,invalid=false;
  for(const item of items){
   const {check,input}=item;
   input.disabled=!editable||!check.checked||split;
   input.closest('tr').classList.toggle('chosen',check.checked);
   if(!check.checked){input.value='';continue;}
   if(split&&editable)input.value=moneyText(Math.floor(total/count)+(index++<total%count?1:0));
   const part=cents(input.value);
   invalid ||= !part;sum+=part;
  }
  summary.replaceChildren();
  metric(summary,'الموزّع',sum,unit);
  if(editable)metric(summary,sum>total?'الزيادة':'المتبقي للتوزيع',Math.abs(total-sum),unit);
  const valid=!!count&&sum===total&&!invalid;
  summary.classList.toggle('balanced',valid);
  note.textContent=!editable?'':!count?'حدّد طالبًا واحدًا أو أكثر.':!total?'أدخل مبلغ السند.':
   invalid?'يلزم مبلغ موجب لكل طالب محدد.':sum!==total?'طابق مجموع الحصص مع مبلغ السند قبل الحفظ.':
   familyBalance!==null&&unit===base()&&total>familyBalance?'تنبيه: مبلغ القبض يتجاوز الدين المرحّل. راجع المبلغ قبل الحفظ.':
   split&&total%count?'وُزّع فرق التقريب على أول الأسماء المحددة.':'';
 }
 function render(students,saved,hasPaid){
  body.replaceChildren();items=[];
  grid.hidden=summary.hidden=mode.parentElement.hidden=false;
  mode.disabled=all.disabled=!editable;
  mode.value=saved[0]?.mode||'equal';
  header.cells[4].hidden=!hasPaid;
  header.cells[4].textContent='مسدّد سابقًا ('+base()+')';
  for(const child of students){
   const tr=body.insertRow(),check=document.createElement('input'),input=document.createElement('input');
   const old=saved.find(r=>r.enrollmentId===child.enrollmentId);
   check.type='checkbox';check.checked=!!old;check.disabled=!editable;
   check.setAttribute('aria-label','تحديد '+child.name);tr.insertCell().append(check);
   tr.insertCell().textContent=child.file||'—';
   const label=document.createElement('label');check.id='receipt-child-'+items.length;label.htmlFor=check.id;
   label.textContent=child.name+(child.active===0?' (غير نشط)':'');tr.insertCell().append(label);
   tr.insertCell().textContent=[classLabels.grade(child.grade),classLabels.section(child.section)].filter(Boolean).join(' ');
   const paid=tr.insertCell();paid.hidden=!hasPaid;
   if(hasPaid)paid.textContent=moneyText(child.paid);
   input.type='text';input.dir='ltr';input.inputMode='decimal';input.autocomplete='off';input.placeholder='—';
   input.setAttribute('aria-label','نصيب '+child.name);
   if(old)input.value=moneyText(old.cents);
   tr.insertCell().append(input);
   items.push({child,check,input});
   check.onchange=update;input.oninput=update;
   const detail=document.createElement('small');
   detail.textContent='ملف '+(child.file||'—')+' · '+tr.cells[3].textContent+(hasPaid?' · مسدّد '+moneyText(child.paid)+' '+base():'');
   tr.cells[2].append(detail);
   input.onblur=()=>{if(cents(input.value))input.value=moneyText(cents(input.value));};
   input.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();const fields=selected().map(r=>r.input);
     (fields[fields.indexOf(input)+1]||$('receipt-save')).focus();}
   };
  }
  state='ready';update();
 }
 async function load(row=null,preserve=false){
  const request=++revision,id=counter.value,date=storageDate($('receipt-date').value);
  const payer=$('receipt-payer');
  if(account!==id&&payer.value===autoName)payer.value='';
  if(account!==id)autoName='';
  const saved=preserve&&id===account&&state==='ready'?selected().map(r=>({enrollmentId:r.child.enrollmentId,cents:cents(r.input.value),mode:mode.value})):row?.allocations||[];
  familyBalance=null;account=id;loadedDate=date;items=[];state='idle';setMessage('');body.replaceChildren();
  if(!accessAllowed('students.read'))return;
  if(!editable){
   if(saved.length){setMessage('تفاصيل');render(saved,saved,false);}
   return;
  }
  if(!id)return;
  const periods=financePeriod('receipt',date);
  if(periods.length!==1){state='invalid';setMessage('راجع تاريخ السند لعرض توزيع الأبناء.');return;}
  state='loading';setMessage('جارٍ التحقق من الحساب…');
  try{
   const params=new URLSearchParams({accountId:id,periodId:periods[0].id,date});
   const result=await api(receiptPath()+'/family?'+params);
   if(revision!==request||id!==counter.value)return;
   if(!result.linked){state='idle';setMessage('');return;}
   if(!result.students.length){state='empty';setMessage('لا يوجد أبناء مسجلون لهذا الحساب في العام الحالي. يبقى السند على حساب ولي الأمر.');return;}
   if(!payer.value.trim())payer.value=autoName=result.name;
   info.replaceChildren();info.hidden=result.balance===undefined;
   if(!info.hidden){
    familyBalance=result.balance;
    metric(info,'الرصيد السابق غير الموزّع',result.unallocated,base());
    if(result.unallocated!==result.balance)metric(info,result.balance<0?'رصيد دائن للأسرة':'رصيد الحساب المرحّل',Math.abs(result.balance),base());
   }
   render(result.students,saved,!info.hidden);
   if(saved.some(s=>!items.some(r=>r.child.enrollmentId===s.enrollmentId))){
    items.forEach(r=>r.check.checked=false);update();
    note.textContent='تغيّر ارتباط أحد الأبناء. أعد اختيار الطلاب والتوزيع.';
   }
  }catch(e){
   if(revision===request){state='invalid';setMessage(e.message+' أعد اختيار الحساب للمحاولة مجددًا.');}
  }
 }
 all.onchange=()=>{for(const item of items)item.check.checked=all.checked;update();};
 mode.onchange=update;amount.addEventListener('input',update);$('receipt-currency').addEventListener('change',update);
 counter.addEventListener('change',()=>load());
 $('receipt-treasury').addEventListener('change',()=>load(null,true));
 $('receipt-date').addEventListener('change',()=>load(null,true));
 return {
  open(row,write){autoName='';editable=write;load(row);},
  apply(payload){
   if(!accessAllowed('students.read'))return;
   if(state==='loading')throw Error('انتظر اكتمال تحميل الأبناء.');
   if(account!==payload.counterId||loadedDate!==payload.date||state==='invalid'){
    load(null,true);throw Error('تحقق من الحساب والتاريخ ثم راجع التوزيع.');
   }
   if(state!=='ready'){
    if(receiptEditing?.allocations?.length){
     if(!confirm('هل تريد حفظ السند دون توزيعه السابق على الأبناء؟'))throw Error('راجع الحساب والتوزيع.');
     payload.distribution=null;
    }
    return;
   }
   update();
   const rows=selected().map(({child,input})=>({enrollmentId:child.enrollmentId,cents:cents(input.value)}));
   if(!rows.length||rows.some(r=>!r.cents)||rows.reduce((n,r)=>n+r.cents,0)!==cents(payload.amount))
    throw Error('حدّد الأبناء ووزّع مبلغ السند كاملًا قبل الحفظ.');
   payload.distribution={mode:mode.value,rows};
  }
 };
}
const receiptDistribution=installReceiptDistribution();

// Read-only annual statement. Never submit or change a guardian form from here.
function canViewStudentStatements(){
 return shellFinance()&&shellEffective('finance')&&accessAllowed('finance.reports')&&accessAllowed('students.read')&&!!workspaceContext?.periodId;
}
function studentStatementButton(accountId,studentId,name){
 const button=document.createElement('button');
 button.type='button';button.className='student-statement-open';
 button.textContent=studentId?'كشف الطالب':'كشوف الطلاب';
 button.setAttribute('aria-haspopup','dialog');
 if(name)button.setAttribute('aria-label','كشف الطالب '+name);
 button.onclick=event=>{event.stopPropagation();openStudentStatement(accountId,studentId);};
 return button;
}
async function openStudentStatement(accountId,studentId){
 const dialog=document.createElement('dialog');
 dialog.className='student-statement';dialog.dir='rtl';
 dialog.setAttribute('aria-label','كشف حساب الطالب');
 dialog.innerHTML=`<header><div><h2>كشف حساب الطالب</h2><p></p></div><button type="button" autofocus>إغلاق</button></header>
  <div class="statement-body"><p role="status">جارٍ تحميل الكشف…</p></div>`;
 dialog.querySelector('button').onclick=()=>dialog.close();
 dialog.onclose=()=>dialog.remove();
 document.body.append(dialog);dialog.showModal();
 const root=dialog.querySelector('.statement-body');
 function add(parent,tag,text,cls){
  const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;parent.append(el);return el;
 }
 try{
  const data=await api(directoryPath('financial-report/students')+'?'+new URLSearchParams({accountId}));
  if(!dialog.open)return;
  const {students,guardian,code,year,currency,family}=data;
  const amount=n=>{
   if(n==null)return '—';
   const whole=(BigInt(n)/100n).toLocaleString('en'),fraction=n%100;
   return fraction?whole+'.'+String(fraction).padStart(2,'0'):whole;
  };
  const signed=n=>amount(Math.abs(n))+(n>0?' مدين':n<0?' دائن':'');
  const metric=(parent,title,value,cls)=>{
   const item=add(parent,'div','',cls);add(item,'span',title);add(item,'strong',value);
  };
  const note=(parent,text)=>add(parent,'p',text,'statement-note');
  const subtitle=dialog.querySelector('header p');
  subtitle.append('ولي الأمر · '+guardian+'   |   حساب ');add(subtitle,'bdi',code);
  subtitle.append('   |   العام الدراسي ');add(subtitle,'bdi',year).dir='ltr';
  root.replaceChildren();
  if(!students.length){note(root,'لا يوجد طلاب مقيدون لهذا الحساب في العام الدراسي المحدد.');return;}
  const tools=add(root,'div','','ahmed-tools');
  const label=add(tools,'label','الطالب'),select=add(label,'select','');
  for(const s of students)select.add(new Option(s.name+' · ملف '+(s.file||'—'),s.id));
  if(studentId)select.value=studentId;
  const meta=add(tools,'span','','student-meta');
  add(tools,'bdi',currency,'statement-unit');
  const detail=add(root,'div','');
  detail.setAttribute('aria-live','polite');
  function render(){
   detail.replaceChildren();meta.textContent='';
   const s=students.find(item=>item.id===select.value);
   if(!s){note(detail,'تغيّر ارتباط الطالب. حدّث القائمة قبل عرض كشفه.');return;}
   meta.textContent=[classLabels.grade(s.gradeName)||gradeOptionLabel(s.grade),studentSectionLabel(s.section||'')].filter(Boolean).join(' · ');
   select.title=s.name;
   const expanded=detail.dataset.expanded==='yes';
   if(!data.hasPeriod){note(detail,'لا توجد فترة مالية معتمدة ضمن هذا العام الدراسي.');return;}
   if(select.scrollWidth>select.clientWidth||s.name.length>32)add(detail,'h3',s.name,'statement-name');
   const metrics=add(detail,'div','','statement-metrics');
   metric(metrics,'إجمالي تقديري',amount(s.total));
   metric(metrics,'المسدّد',amount(s.paid),'statement-paid');
   metric(metrics,s.difference<0?'زيادة تقديرية':'متبقٍ تقديري',amount(s.difference==null?null:Math.abs(s.difference)));
   const fees=add(detail,'details','','statement-fees');
   fees.open=expanded;
   fees.ontoggle=()=>{if(fees.isConnected)detail.dataset.expanded=fees.open?'yes':'no';};
   add(fees,'summary','رسوم الصف والمواصلات');
   const parts=add(fees,'div','','statement-parts');
   const feeValue=(n,unit)=>n==null?'غير محدد':amount(n)+(unit&&unit!==currency?' '+unit:'');
   for(const [k,title] of Object.entries({tuition:'الدراسة',registration:'التسجيل',books:'الكتب',uniform:'الزي',activities:'الأنشطة'})){
    metric(parts,title,feeValue(s.fees[k],s.feeCurrency));
   }
   metric(parts,'المواصلات',s.bus?feeValue(s.bus.amount,s.bus.currency):s.hasBus?'غير متاح':'لا اشتراك');
   note(detail,s.total==null?'تعذّر احتساب التقدير. راجع اكتمال رسوم الصف والنقل وعملتها.':'التقدير من لائحة الصف واشتراك النقل. لم تُثبّت رسوم الطالب بعد.');
   const title=add(detail,'h3','دفعات الطالب المرحّلة');
   add(title,'span',String(s.rows.length),'statement-count');
   if(s.rows.length){
    const wrap=add(detail,'div','','ahmed-table');
    wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','تفاصيل دفعات الطالب');
    const table=add(wrap,'table',''),head=table.createTHead().insertRow(),body=table.createTBody();
    for(const text of ['التاريخ','سند القبض','حساب السداد','حصة الطالب','المسدّد التراكمي'])add(head,'th',text).scope='col';
    for(const r of s.rows){
     const tr=body.insertRow();
     tr.insertCell().textContent=displayDate(r.date);
     tr.insertCell().textContent=r.number;
     const account=tr.insertCell();account.textContent=r.account;
     if(r.previous)add(account,'small','حساب سابق');
     const paid=tr.insertCell();paid.textContent=amount(r.amount);
     if(r.unit!==currency)add(paid,'small',amount(r.original)+' '+r.unit).dir='ltr';
     tr.insertCell().textContent=amount(r.cumulative);
    }
   }else note(detail,'لا توجد حصص من سندات قبض مرحّلة لهذا الطالب خلال العام.');
   if(s.rows.some(r=>r.previous))note(detail,'تشمل دفعات الطالب ما سُدّد من حساب سابق. بقيت القيود في حساباتها الأصلية.');
   const footer=add(detail,'section','','statement-family');
   add(footer,'h3','حساب ولي الأمر الحالي');
   const totals=add(footer,'div','','statement-metrics');
   metric(totals,'رصيد افتتاحي',signed(family.opening));
   metric(totals,'قبض موزّع',amount(family.allocated));
   metric(totals,'قبض غير موزّع',amount(family.unassignedReceipts));
   metric(totals,'الرصيد المرحّل',signed(family.balance));
   note(footer,'الرصيد يخص الأسرة كاملة. يبقى الافتتاحي وأي مبلغ غير موزّع على حساب ولي الأمر.');
  }
  select.onchange=render;render();
 }catch(e){
  root.replaceChildren();add(root,'p',e.message).setAttribute('role','alert');
 }
}
