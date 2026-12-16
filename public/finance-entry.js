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
   payload={id:row?.id,periodId:periods[0].id,date,treasuryId:treasury.id,counterId:$(kind+'-counter').value,amount:unformatAmount($(kind+'-amount').value),currency:$(kind+'-currency').value,exchangeRate:$(kind+'-rate').value,payer:$(kind+'-payer').value,memo:$(kind+'-memo').value};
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
