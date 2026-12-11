'use strict';
let cashViewRefresh=null,cashDashboardRequest=0,cashSelection=null;
const cashCanView=()=>!!actor&&shellFinance()&&shellEffective('finance')&&(!actor.accessProfile||actor.accessProfile.permissions.includes('finance.reports'));
const cashScopeKey=()=>[actor?.id,actor?.schoolId,workspaceContext?.branchId,workspaceContext?.periodId].join('|');
const cashNode=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
const cashAmount=(value,currency)=>money(value)+' '+currency;
const cashToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Aden',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const cashDate=(period)=>{const today=cashToday();return today<period.start_date?period.start_date:today>period.end_date?period.end_date:today;};
const cashPeriod=options=>options.periods.find(p=>p.start_date<=cashToday()&&p.end_date>=cashToday())||options.periods[0];
const cashDefault=options=>options.treasuries.find(t=>t.id===(cashSelection?.scope===cashScopeKey()?cashSelection.treasuryId:null))||options.treasuries.find(t=>t.is_default&&t.active&&t.account_active)||options.treasuries.find(t=>t.active&&t.account_active)||options.treasuries[0];
function cashOptions(select,rows,value){select.replaceChildren();for(const r of rows)select.add(new Option(r.name,r.id));if(value)select.value=value;}
function cashStamp(text){return cashNode('small',text,'cash-note');}
function cashTable(root,title,headers,rows,empty){
 const section=cashNode('section',undefined,'cash-table-section');section.append(cashNode('h3',title));
 if(!rows.length)section.append(cashNode('p',empty,'cash-note'));
 else{const wrap=cashNode('div',undefined,'cash-table-wrap'),table=reportTable(headers,rows);table.classList.add('cash-table');const head=table.createTHead();head.append(table.querySelector('tr'));const body=table.createTBody();for(const row of [...table.children])if(row.tagName==='TR')body.append(row);wrap.append(table);section.append(wrap);}root.append(section);
}
function drawCashReport(root,data){
 root.replaceChildren();root.dataset.generatedAt=data.generatedAt;
 root.append(cashNode('p',data.treasury.name+' — '+(data.from===data.to?'حركة يوم '+displayDate(data.to):displayDate(data.from)+' إلى '+displayDate(data.to)),'cash-range'));
 const cards=cashNode('div',undefined,'cash-metrics');
 for(const [key,label,tone] of [['postedBalance','الرصيد المرحّل','posted'],['pendingIn','قبض معلّق','pending'],['pendingOut','صرف معلّق','pending'],['expectedBalance','المتوقع بعد اعتماد السندات','expected']]){
  const card=cashNode('article',undefined,'cash-metric '+tone);card.dataset.cashMetric=key;card.dataset.value=String(data[key]);card.append(cashNode('span',label),cashNode('strong',cashAmount(data[key],data.currency)));cards.append(card);
 }
 root.append(cards);
 const flow=cashNode('div',undefined,'cash-flow');for(const [key,label] of [['opening','الرصيد السابق'],['postedIn','داخل مرحّل خلال المدة'],['postedOut','خارج مرحّل خلال المدة']])flow.append(cashNode('p',label+': '+cashAmount(data[key],data.currency)));root.append(flow);
 root.append(cashNode('p','المتوقع = الرصيد المرحّل + القبض المعلّق − الصرف المعلّق. تقدير فقط، لا يغيّر رصيد الصندوق ولا يعتمد أي سند.','cash-explanation'));
 root.append(cashNode('p','المعلّق يشمل سندات الفترة المالية من '+displayDate(data.pendingFrom)+' حتى '+displayDate(data.to)+'، بما فيها المسودات السابقة لبداية المدة المعروضة. المبالغ بالعملة الأساسية؛ الحركة المرحّلة تشمل السندات والقيود والأرصدة الافتتاحية.','cash-note'));
 const warnings=[];
 if(!data.treasury.active)warnings.push('الصندوق أو حسابه موقوف؛ تُعرض البيانات للمراجعة.');
 if(data.excludedJournalCount)warnings.push('يوجد '+data.excludedJournalCount+' قيد يومي أو افتتاحي غير مرحّل يمس هذا الصندوق؛ غير محتسب في الرصيد المتوقع للسندات.');
 if(data.excludedCurrencyCount)warnings.push('يوجد '+data.excludedCurrencyCount+' سند بعملة أساسية مختلفة؛ مستبعد من التقدير ويحتاج مراجعة.');
 if(warnings.length)root.append(cashNode('p',warnings.join(' '),'cash-warning'));
 cashTable(root,'السندات المعلّقة — '+data.pending.length,['رقم السند','النوع','التاريخ','الجهة','البيان','المدخل','الأثر على الصندوق'],data.pending.map(r=>[r.number,r.kind==='payment'?'صرف':'قبض',displayDate(r.date),r.payer,r.memo,r.createdBy,(r.delta>=0?'داخل: ':'خارج: ')+cashAmount(Math.abs(r.delta),r.currency)+(r.included?'':' — مستبعد لاختلاف العملة')]),'لا توجد سندات معلّقة حتى هذا التاريخ.');
 cashTable(root,'حركة الصندوق المرحّلة',['التاريخ','النوع','المرجع','البيان','داخل','خارج','الرصيد'],data.posted.map(r=>[displayDate(r.date),r.kind,r.reference||'—',r.memo||'—',money(r.debit),money(r.credit),money(r.balance)]),'لا توجد حركة مرحّلة خلال المدة المختارة.');
 root.append(cashStamp('آخر تحديث: '+new Date(data.generatedAt).toLocaleTimeString('ar',{timeZone:'Asia/Aden'})+' — يتحدث أثناء فتح الشاشة كل ٣٠ ثانية.'));
}
const cashOriginalSystem=renderSystemOverview;
renderSystemOverview=async function(tab){if(tab==='cash-monitor')return renderCashMonitor();return cashOriginalSystem(tab);};
function drawDailyFinance(root,data){
 root.replaceChildren();root.dataset.generatedAt=data.generatedAt;
 root.append(cashNode('h3','الحركة المالية اليومية — '+displayDate(data.date)),cashNode('p',data.branchName+' · الحركات المعتمدة فقط في الأرصدة. جميع المبالغ بالعملة الأساسية: '+data.currency+'.','cash-note'));
 const cards=cashNode('div',undefined,'cash-metrics');
 for(const [key,label] of [['externalIn','مقبوضات من خارج الحسابات'],['externalOut','مدفوعات إلى خارج الحسابات'],['opening','الرصيد السابق لجميع الحسابات'],['closing','الرصيد الحالي لجميع الحسابات']]){
  const card=cashNode('article',undefined,'cash-metric');card.dataset.dailyMetric=key;card.dataset.value=String(data.totals[key]);card.append(cashNode('span',label),cashNode('strong',cashAmount(data.totals[key],data.currency)));cards.append(card);
 }root.append(cards);
 root.append(cashNode('p','المقبوضات ليست بالضرورة إيرادًا محاسبيًا؛ قد تكون تسديد حساب عميل. التحويل بين الصندوق والبنك أو الصرافة يظهر في حركة الحسابين ولا يُحسب مقبوضًا جديدًا.','cash-explanation'));
 cashTable(root,'ملخص الصناديق والبنوك والصرافة',['الحساب','النوع','الرصيد السابق','داخل اليوم','خارج اليوم','الرصيد الحالي'],[...data.accounts.map(r=>[r.code+' — '+r.name+(r.active?'':' (موقوف)'),r.kind==='cash'?'نقدي':'بنك / صرافة',money(r.opening),money(r.incoming),money(r.outgoing),money(r.closing)]),['الإجمالي','',money(data.totals.opening),money(data.totals.incoming),money(data.totals.outgoing),money(data.totals.closing)]],'لا توجد حسابات متاحة.');
 const flow=cashNode('div',undefined,'cash-flow');
 for(const [key,label] of [['transferIn','تحويلات داخلة بين الحسابات'],['transferOut','تحويلات خارجة بين الحسابات'],['openingChange','صافي قيود افتتاحية اليوم'],['mixedIn','داخل من قيود متعددة الأطراف'],['mixedOut','خارج من قيود متعددة الأطراف']])if(data.totals[key])flow.append(cashNode('p',label+': '+cashAmount(data.totals[key],data.currency)));
 root.append(flow);
 const categories={transfer:'تحويل بين الحسابات',opening:'رصيد افتتاحي',mixed:'قيد متعدد الأطراف',noncash:'قيد غير نقدي',incoming:'مقبوضات',outgoing:'مدفوعات'};
 const rows=items=>items.map(r=>[r.reference||'—',r.kind+(r.category?' — '+categories[r.category]:''),r.payer||'—',r.lines.filter(l=>l.debit).map(l=>(l.reference?l.reference+' · ':'')+l.code+' '+l.name+' · '+money(l.debit)).join('\n'),r.lines.filter(l=>l.credit).map(l=>(l.reference?l.reference+' · ':'')+l.code+' '+l.name+' · '+money(l.credit)).join('\n'),r.memo||'—',r.createdBy]);
 const headers=['رقم السند / المرجع','النوع','العميل / الجهة','الحساب المدين · المبلغ','الحساب الدائن · المبلغ','البيان','المستخدم'];
 cashTable(root,'تفاصيل الحركات المعتمدة — '+data.movements.length,headers,rows(data.movements),'لا توجد حركات مالية معتمدة في هذا اليوم.');
 root.append(cashNode('p','في القبض يُزاد الصندوق أو البنك في الجانب المدين، وفي الصرف يظهر في الجانب الدائن. القيود غير النقدية تظهر أيضًا دون تغيير أرصدة الصناديق.','cash-note'));
 cashTable(root,'مسودات اليوم — غير محتسبة في الأرصدة — '+data.drafts.length,headers,rows(data.drafts),'لا توجد مسودات بتاريخ هذا اليوم.');
 root.append(cashNode('p','المسودات هنا تخص تاريخ اليوم المختار فقط. لعرض الأثر المتوقع لجميع السندات المعلقة السابقة، افتح متابعة صندوق محدد.','cash-note'),cashStamp('آخر تحديث: '+new Date(data.generatedAt).toLocaleTimeString('ar',{timeZone:'Asia/Aden'})+' — تحديث تلقائي كل ٣٠ ثانية.'));
}
async function printDailyFinance(data){
 if(!cashCanView()||!accessAllowed('finance.print'))throw new Error('طباعة التقرير المالي غير مسموحة لحسابك');
 const report=cashNode('main');report.append(cashNode('h2',data.schoolName));
 const contents=cashNode('div');drawDailyFinance(contents,data);contents.querySelector('small.cash-note')?.remove();report.append(contents);
 document.getElementById('daily-finance-print-frame')?.remove();const frame=document.createElement('iframe');frame.id='daily-finance-print-frame';frame.title='طباعة الحركة المالية اليومية';frame.style.cssText='position:fixed;width:1px;height:1px;bottom:0;left:0;border:0';document.body.append(frame);
 await new Promise(resolve=>{frame.onload=resolve;frame.srcdoc=platformPrintDocument('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>الحركة المالية اليومية</title><link rel="stylesheet" href="/design/fonts.css"><style>@page{size:A4 landscape;margin:12mm 14mm}body{font-family:"IBM Plex Sans Arabic",Arial,sans-serif;color:#111;font-size:10pt}h2,h3{margin:6px 0}p{line-height:1.5;margin:5px 0}.cash-metrics{display:flex;gap:10px;flex-wrap:wrap}.cash-metric{border:1px solid #777;padding:6px;flex:1}.cash-metric span,.cash-metric strong{display:block}.cash-metric strong{font-size:13pt}.cash-flow{display:flex;gap:20px;flex-wrap:wrap}.cash-note{font-size:9pt}.cash-table-section{margin-top:10px}.cash-table{width:100%;border-collapse:collapse;table-layout:auto}.cash-table th,.cash-table td{padding:6px;border:1px solid #888;text-align:right;white-space:pre-line;overflow-wrap:anywhere;font-size:9pt}.cash-table thead{display:table-header-group}.cash-table tr{break-inside:avoid}.cash-table th{background:#eee}h3{break-after:avoid}.cash-table-wrap{overflow:visible}</style></head><body>'+report.outerHTML+'</body></html>');});
 await frame.contentDocument.fonts.ready;frame.contentWindow.focus();frame.contentWindow.print();
}
async function renderCashMonitor(){
 const request=++systemGroupRequest,root=$('system-overview'),scope=cashScopeKey(),sid=actor?.schoolId;root.replaceChildren();cashViewRefresh=null;
 if(!cashCanView()){root.textContent='متابعة الصندوق غير متاحة لصلاحيات حسابك.';return;}
 const alive=()=>request===systemGroupRequest&&cashScopeKey()===scope&&cashCanView()&&schoolPage==='system-overview';
 root.append(cashNode('h2','متابعة الصندوق والحركة اليومية'),cashNode('p','الأرصدة والحركات المالية داخل الفرع والعام المختارين.','cash-note'));
 const status=cashNode('p','جارٍ تحميل الصناديق…','cash-status');status.setAttribute('role','status');root.append(status);
 try{
  const options=await api('/api/schools/'+sid+'/cash-monitor');if(!alive())return;
  if(!options.periods.length){status.textContent='لا توجد فترة مالية ضمن العام المختار.';return;}
  let mode=options.treasuries.length?'cash':'daily';
  const modes=cashNode('div',undefined,'cash-view-switch'),cashButton=cashNode('button','متابعة صندوق محدد','secondary'),dailyButton=cashNode('button','الحركة المالية اليومية — جميع الحسابات','secondary');
  cashButton.type=dailyButton.type='button';cashButton.disabled=!options.treasuries.length;dailyButton.id='cash-daily-view';cashButton.id='cash-single-view';modes.append(cashButton,dailyButton);root.insertBefore(modes,status);
  const form=cashNode('form',undefined,'cash-filters'),treasury=document.createElement('select'),date=document.createElement('input');
  treasury.id='cash-monitor-treasury';date.id='cash-monitor-date';date.type='date';date.required=true;
  date.min=options.periods.map(p=>p.start_date).sort()[0];date.max=options.periods.map(p=>p.end_date).sort().at(-1);date.value=cashDate(cashPeriod(options));
  cashOptions(treasury,options.treasuries.map(t=>({id:t.id,name:t.code+' — '+t.name+(!t.active||!t.account_active?' (موقوف)':'')})),cashDefault(options)?.id);
  for(const [name,control] of [['الصندوق',treasury],['التاريخ',date]]){const label=cashNode('label',name);label.append(control);form.append(label);}
  const today=cashNode('button','اليوم','secondary'),refresh=cashNode('button','عرض / تحديث');today.type='button';refresh.type='submit';refresh.id='cash-monitor-refresh';form.append(today,refresh);root.insertBefore(form,status);
  const result=cashNode('div');result.id='cash-monitor-result';root.append(result);let sequence=0,loadedDaily=null;
  const print=cashNode('button','طباعة / حفظ PDF','secondary');print.type='button';print.id='cash-daily-print';print.hidden=true;print.disabled=true;form.append(print);
  print.onclick=()=>{if(loadedDaily)void printDailyFinance(loadedDaily).catch(e=>{status.textContent=e.message;});};
  const update=async()=>{
   if(!alive())return;const seq=++sequence;loadedDaily=null;print.disabled=true;print.hidden=mode!=='daily'||!accessAllowed('finance.print');
   if(!form.checkValidity()){result.replaceChildren();status.textContent='اختر تاريخًا داخل العام الحالي.';return;}
   const period=options.periods.find(p=>p.start_date<=date.value&&p.end_date>=date.value);
   if(!period){result.replaceChildren();status.textContent='لا توجد فترة مالية متاحة لهذا التاريخ ضمن العام الحالي.';return;}
   status.textContent='جارٍ تحديث الحركة المالية…';
   try{const data=await api('/api/schools/'+sid+'/cash-monitor',{method:'POST',body:{mode,treasuryId:treasury.value,periodId:period.id,from:date.value,to:date.value}});if(!alive()||seq!==sequence)return;(mode==='daily'?drawDailyFinance:drawCashReport)(result,data);if(mode==='daily'){loadedDaily=data;print.disabled=false;}status.textContent='';}
   catch(e){if(alive()&&seq===sequence){result.replaceChildren();status.textContent='لم يكتمل تحديث الصندوق: '+e.message;}}
  };
  const changed=()=>{++sequence;result.replaceChildren();void update();};
  const setMode=value=>{mode=value;treasury.parentElement.hidden=mode==='daily';cashButton.setAttribute('aria-pressed',String(mode==='cash'));dailyButton.setAttribute('aria-pressed',String(mode==='daily'));changed();};
  cashButton.onclick=()=>setMode('cash');dailyButton.onclick=()=>setMode('daily');
  treasury.parentElement.hidden=mode==='daily';cashButton.setAttribute('aria-pressed',String(mode==='cash'));dailyButton.setAttribute('aria-pressed',String(mode==='daily'));
  form.onsubmit=e=>{e.preventDefault();void update();};treasury.onchange=()=>{cashSelection={scope,treasuryId:treasury.value};changed();};date.onchange=changed;today.onclick=()=>{date.value=cashDate(cashPeriod(options));changed();};
  cashViewRefresh=()=>{if(alive())void update();};await update();
 }catch(e){if(alive())status.textContent=e.message;}
}
async function refreshCashDashboard(){
 const root=$('dashboard-cash-monitor');if(!root||schoolPage!=='home'||!cashCanView())return;
 const scope=cashScopeKey(),sid=actor.schoolId,request=++cashDashboardRequest;
 const alive=()=>request===cashDashboardRequest&&root===$('dashboard-cash-monitor')&&root.isConnected&&schoolPage==='home'&&cashScopeKey()===scope&&cashCanView();
 try{
  const options=await api('/api/schools/'+sid+'/cash-monitor');if(!alive())return;
  const treasury=cashDefault(options),period=cashPeriod(options);
  if(!treasury||!period){root.replaceChildren(cashNode('span','الصندوق'),cashStamp(!treasury?'لا يوجد صندوق في هذا الفرع':'لا توجد فترة مالية متاحة'));return;}
  const date=cashDate(period),data=await api('/api/schools/'+sid+'/cash-monitor',{method:'POST',body:{treasuryId:treasury.id,periodId:period.id,from:date,to:date}});if(!alive())return;
  root.replaceChildren();const select=document.createElement('select');select.setAttribute('aria-label','صندوق لوحة المدرسة');select.id='dashboard-cash-select';cashOptions(select,options.treasuries.map(t=>({id:t.id,name:t.name})),treasury.id);root.append(select);
  select.onchange=()=>{cashSelection={scope,treasuryId:select.value};void refreshCashDashboard();};
  const open=cashNode('button',undefined,'cash-balance-link');open.type='button';open.setAttribute('aria-label','متابعة الصندوق والحركة اليومية');
  open.title='عرض حركة '+treasury.name+' حتى '+displayDate(date)+(data.excludedJournalCount||data.excludedCurrencyCount?' — توجد مبالغ مستبعدة من التقدير؛ راجع التفاصيل.':'');
  const current=cashNode('span',undefined,'cash-card-value'),balance=cashNode('strong',cashAmount(data.postedBalance,data.currency));balance.dataset.cashBalance=String(data.postedBalance);current.append(cashNode('span','الرصيد الحالي'),balance);
  const expected=cashNode('span',undefined,'cash-card-value cash-card-expected'),forecast=cashNode('strong',cashAmount(data.expectedBalance,data.currency));forecast.dataset.cashExpected=String(data.expectedBalance);expected.append(cashNode('span','المتوقع بعد اعتماد السندات'),forecast);
  open.append(current,expected);open.onclick=()=>{cashSelection={scope,treasuryId:select.value};openWorkspaceTab('finance','cash-monitor').catch(e=>message(e.message,true));};root.append(open);
 }catch(e){if(alive()){root.replaceChildren(cashNode('span','الصندوق'),cashStamp('تعذّر تحديث الرصيد؛ لا تتوفر قراءة حديثة.'));const retry=cashNode('button','إعادة المحاولة');retry.type='button';retry.onclick=()=>void refreshCashDashboard();root.append(retry);}}
}
setInterval(()=>{if(document.hidden)return;if(schoolPage==='home'){if(!document.querySelector('#dashboard-cash-monitor :focus'))void refreshCashDashboard();}else cashViewRefresh?.();},30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(schoolPage==='home')void refreshCashDashboard();else cashViewRefresh?.();}});
