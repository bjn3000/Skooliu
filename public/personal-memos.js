'use strict';
(() => {
 const anchor=$('school-help-toggle')?.parentElement;if(!anchor)return;
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const btn=(text,fn,cls='secondary')=>{const b=node('button',text,cls);b.type='button';b.onclick=fn;return b;};
 const host=node('div',undefined,'memo-host'),toggle=btn(undefined,()=>open(),'header-icon');toggle.id='personal-memos-toggle';toggle.hidden=true;
 toggle.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M3 7h5M3 12h5M3 17h5M11 8h6M11 12h6M11 16h3"/></svg>';
 const badge=node('span','','memo-badge');badge.hidden=true;toggle.append(badge);host.append(toggle);anchor.after(host);
 const dialog=node('dialog',undefined,'memo-dialog');dialog.id='personal-memos-dialog';dialog.dir='rtl';dialog.setAttribute('aria-labelledby','memo-heading');toggle.setAttribute('aria-controls',dialog.id);
 const head=node('div',undefined,'memo-heading'),title=node('h2','مذكرتي');title.id='memo-heading';const close=btn('إغلاق',()=>dialog.close());head.append(title,close);
 const intro=node('p','المذكرات خاصة بحسابك في الفرع الحالي. المذكرة الموجّهة يراها المرسل والمستلم فقط.','memo-intro');
 const tools=node('div',undefined,'memo-tools'),add=btn('＋ مذكرة جديدة',()=>edit(null),'primary'),reload=btn('تحديث',()=>refresh(true));
 const permission=btn('تفعيل إشعارات الجهاز',async()=>{if(!('Notification' in window)){status.textContent='استخدم التنبيه داخل المنصة؛ إشعارات الجهاز غير مدعومة في هذا المتصفح.';return;}const p=await Notification.requestPermission();status.textContent=p==='granted'?'تم تفعيل إشعارات هذا المتصفح أثناء فتح المنصة.':'يبقى التنبيه داخل المنصة متاحًا؛ يمكنك السماح بالإشعارات من إعدادات المتصفح.';});tools.append(add,reload,permission);
 const timing=node('p','التنبيه يعمل أثناء فتح المنصة. المواعيد الفائتة تظهر عند الدخول مجددًا. الوقت حسب جهازك: '+Intl.DateTimeFormat().resolvedOptions().timeZone,'memo-hint');
 const tabs=node('nav',undefined,'memo-tabs');tabs.setAttribute('aria-label','أقسام المذكرة');
 const tabButtons=new Map();for(const [value,label] of [['personal','الشخصية'],['inbox','الواردة'],['sent','المرسلة'],['done','المنجزة']]){const b=btn(label,()=>{tab=value;status.textContent='';render();});b.dataset.memoTab=value;tabs.append(b);tabButtons.set(value,b);}
 const status=node('p','','memo-status');status.id='memo-status';status.setAttribute('role','status');
 const list=node('div',undefined,'memo-list');list.id='memo-list';
 const form=node('form',undefined,'memo-form');form.id='memo-form';form.hidden=true;
 const editorTitle=node('h3','مذكرة جديدة');
 function field(label,input){const l=node('label',label);l.append(input);return l;}
 const recipient=node('select');recipient.id='memo-recipient';
 const subject=node('input');subject.id='memo-title';subject.required=true;subject.maxLength=160;
 const body=node('textarea');body.id='memo-body';body.rows=4;body.maxLength=4000;
 const due=node('input');due.type='datetime-local';due.id='memo-due';
 const formActions=node('div',undefined,'memo-actions'),save=node('button','حفظ المذكرة','primary'),cancel=btn('إلغاء',()=>{form.hidden=true;editId=null;});save.type='submit';save.id='memo-save';formActions.append(save,cancel);
 const recipientHint=node('small','الإرسال موجّه لموظف واحد في الفرع الحالي؛ لا يغيّر درجات الطالب أو أي سجل.');
 form.append(editorTitle,field('لمن؟',recipient),recipientHint,field('عنوان المذكرة',subject),field('التفاصيل',body),field('موعد التذكير (اختياري)',due),formActions);
 dialog.append(head,intro,tools,timing,tabs,status,form,list);document.body.append(dialog);
 const alert=node('aside',undefined,'memo-alert');alert.hidden=true;alert.setAttribute('role','status');const alertText=node('span');alert.append(alertText,btn('فتح المذكرة',()=>open()));document.body.append(alert);
 let key='',rows=[],people=[],tab='personal',editId=null,editRevision=null,createId='',busy=false,loading=false,lastFetch=0,sequence=0,serverOffset=0;
 const announced=new Set(),notifications=new Set();
 const scope=()=>actor?.schoolId&&actor.role!=='parent'&&workspaceContext?.branchId&&!$('workspace').hidden?[actor.id,actor.schoolId,workspaceContext.branchId].join('|'):'';
 const date=value=>value?new Date(value).toLocaleString('ar',{dateStyle:'medium',timeStyle:'short'}):'';
 const my=row=>row.recipient_id===actor?.id;
 const isDue=row=>my(row)&&!row.completed_at&&row.remind_at&&Date.parse(row.remind_at)<=Date.now()+serverOffset;
 function reset(){sequence++;rows=[];people=[];announced.clear();for(const n of notifications)n.close();notifications.clear();lastFetch=0;loading=false;busy=false;list.replaceChildren();status.textContent='';form.reset();form.hidden=true;editId=null;alert.hidden=true;badge.hidden=true;dialog.close();}
 function sync(){const next=scope();if(next!==key){reset();key=next;}toggle.hidden=!next;if(!next)return false;return true;}
 function updateBadge(){
  if(!key)return;
  const pending=rows.filter(r=>my(r)&&!r.completed_at),overdue=pending.filter(isDue),unread=pending.filter(r=>r.sender_id!==actor.id&&!r.read_at);
  badge.hidden=!pending.length;badge.textContent=pending.length>99?'99+':String(pending.length);toggle.title='مذكرتي — '+pending.length+' غير منجزة'+(overdue.length?' · '+overdue.length+' حان موعدها':'');toggle.setAttribute('aria-label',toggle.title);toggle.classList.toggle('memo-has-due',!!overdue.length);
  alert.hidden=!overdue.length&&!unread.length;alertText.textContent=overdue.length?'لديك '+overdue.length+' مذكرة حان موعدها.':'وصلتك '+unread.length+' مذكرة جديدة من زملائك.';
  for(const row of [...overdue,...unread]){
   const id=row.id+'|'+(isDue(row)?row.remind_at:'unread');if(announced.has(id))continue;announced.add(id);
   if(document.hidden&&'Notification' in window&&Notification.permission==='granted')try{const n=new Notification('سكوليو — تذكير بالمذكرة',{body:'لديك مذكرة تحتاج إلى الاطلاع. افتح المنصة لعرضها.',tag:'skooliu-memo-'+row.id});notifications.add(n);const target=key;n.onclick=()=>{n.close();window.focus();if(scope()===target){tab=row.sender_id===actor.id?'personal':'inbox';open();}};n.onclose=()=>notifications.delete(n);}catch{}
  }
 }
 function filtered(){return rows.filter(r=>tab==='personal'?r.sender_id===actor.id&&my(r)&&!r.completed_at:tab==='inbox'?r.sender_id!==actor.id&&my(r)&&!r.completed_at:tab==='sent'?r.sender_id===actor.id&&!my(r):!!r.completed_at&&my(r)).sort((a,b)=>(a.completed_at?1:0)-(b.completed_at?1:0)||(a.remind_at||'9999').localeCompare(b.remind_at||'9999')||b.created_at.localeCompare(a.created_at));}
 function render(){
  updateBadge();if(!dialog.open||!key)return;
  for(const [t,b] of tabButtons)b.setAttribute('aria-pressed',String(tab===t));
  add.disabled=busy;reload.disabled=busy||loading;save.disabled=busy;cancel.disabled=busy;recipient.disabled=busy||!!editId;subject.disabled=body.disabled=due.disabled=busy;
  const expanded=new Set([...list.querySelectorAll('article:has(details[open])')].map(el=>el.dataset.memoId));
  const items=filtered();list.replaceChildren();if(!items.length){list.append(node('p',loading?'جارٍ تحميل المذكرات…':'لا توجد مذكرات في هذا القسم.','memo-empty'));return;}
  for(const r of items){
   const card=node('article',undefined,'memo-card');card.dataset.memoId=r.id;card.classList.toggle('memo-completed',!!r.completed_at);card.classList.toggle('memo-overdue',!!isDue(r));
   const top=node('div',undefined,'memo-card-top');
   if(my(r)){const label=node('label',undefined,'memo-check'),check=node('input');check.type='checkbox';check.checked=!!r.completed_at;check.disabled=busy;check.setAttribute('aria-label','إنجاز: '+r.title);check.onchange=()=>change(r,check.checked?'complete':'reopen');label.append(check,node('span',r.completed_at?'منجزة':'تم الإنجاز'));top.append(label);}
   else top.append(node('span',r.completed_at?'تم الإنجاز':'بانتظار الإنجاز','memo-state'));
   if(r.sender_id!==r.recipient_id)top.append(node('small',(my(r)?'من: '+r.sender_name:'إلى: '+r.recipient_name)+(r.read_at?' · تم الاطلاع':' · لم يُطّلع عليها بعد')));
   const details=node('details'),summary=node('summary',r.title);details.append(summary);details.open=expanded.has(r.id);const content=node('p',r.body||'لا توجد تفاصيل إضافية.','memo-body');details.append(content);
   details.ontoggle=()=>{if(details.open&&my(r)&&r.sender_id!==actor.id&&!r.read_at)markRead(r);};
   const meta=node('div',undefined,'memo-meta');meta.append(node('span','أُنشئت: '+date(r.created_at)));if(r.remind_at)meta.append(node('span',(isDue(r)?'حان الموعد: ':'التذكير: ')+date(r.remind_at)));if(r.completed_at)meta.append(node('strong','أُنجزت: '+date(r.completed_at)));
   const actions=node('div',undefined,'memo-actions');if(my(r)&&r.sender_id===actor.id){actions.append(btn('تعديل',()=>edit(r)),btn('حذف',()=>{if(confirm('حذف هذه المذكرة الشخصية نهائيًا؟'))change(r,'delete');}));}
   if(isDue(r))actions.append(btn('تذكير بعد ١٠ دقائق',()=>change(r,'snooze')));for(const b of actions.children)b.disabled=busy;
   card.append(top,details,meta,actions);list.append(card);
  }
 }
 async function refresh(force=false){
  if(!sync()||busy||loading||(!force&&Date.now()-lastFetch<30000))return;
  const target=key,token=sequence;loading=true;lastFetch=Date.now();
  try{const data=await api('/api/personal-memos');if(target!==scope()||token!==sequence)return;rows=data.rows;people=data.recipients;serverOffset=Date.parse(data.serverTime)-Date.now();if(!form.hidden&&!editId)fillRecipients(recipient.value);if(status.dataset.error){status.textContent='';delete status.dataset.error;}render();}
  catch(e){if(target!==scope()||token!==sequence)return;if(e.status===401||e.status===403){reset();toggle.hidden=true;return;}status.textContent='تعذر تحديث المذكرات؛ اضغط تحديث لإعادة المحاولة.';status.dataset.error='true';badge.hidden=false;badge.textContent='!';}
  finally{if(token===sequence){loading=false;reload.disabled=busy;}}
 }
 function fillRecipients(selected=''){recipient.replaceChildren(new Option('مذكرة شخصية — لي فقط',''));for(const p of people)recipient.append(new Option(p.name+(p.number?' · رقم '+p.number:'')+' · '+(roleNames[p.role]||''),p.id));if(selected&&!people.some(p=>p.id===selected)){const missing=new Option('المستلم لم يعد متاحًا في هذا الفرع',selected);missing.disabled=true;recipient.append(missing);}recipient.value=selected;}
 function edit(row){
  if(busy)return;editId=row?.id||null;editRevision=row?.revision||null;createId=crypto.randomUUID();fillRecipients();recipient.disabled=!!row;
  subject.value=row?.title||'';body.value=row?.body||'';due.value='';if(row?.remind_at){const d=new Date(row.remind_at);due.value=new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
  editorTitle.textContent=row?'تعديل المذكرة الشخصية':'مذكرة جديدة';save.textContent='حفظ المذكرة';status.textContent='';form.hidden=false;subject.focus();
 }
 recipient.onchange=()=>{save.textContent=recipient.value?'إرسال المذكرة':'حفظ المذكرة';};
 form.onsubmit=async event=>{
  event.preventDefault();if(busy||!sync()||!form.reportValidity())return;const target=key,token=sequence;
  if(recipient.value&&!people.some(p=>p.id===recipient.value)){status.textContent='اختر مستلمًا متاحًا في الفرع الحالي.';return;}
  let remindAt=null;if(due.value){const d=new Date(due.value);if(!Number.isFinite(d.getTime())){status.textContent='اختر موعدًا صحيحًا.';return;}remindAt=d.toISOString();}
  const input={title:subject.value,body:body.value,remindAt,...(editId?{action:'edit',revision:editRevision}:{id:createId,recipientId:recipient.value||actor.id})};const sent=!!recipient.value;
  busy=true;render();try{await api('/api/personal-memos'+(editId?'/'+editId:''),{method:'POST',body:input});if(target!==scope()||token!==sequence)return;form.hidden=true;editId=null;tab=sent?'sent':'personal';status.textContent=sent?'تم إرسال المذكرة إلى الموظف المحدد.':'تم حفظ المذكرة.';}
  catch(e){if(target===scope()&&token===sequence)status.textContent=e.message;}
  finally{if(token===sequence){busy=false;render();await refresh(true);}}
 };
 async function change(row,action){
  if(busy||!sync())return;const target=key,token=sequence;busy=true;render();
  try{await api('/api/personal-memos/'+row.id,{method:'POST',body:{action,revision:row.revision}});if(target!==scope()||token!==sequence)return;status.textContent=action==='complete'?'تم تسجيل الإنجاز وتاريخه.':action==='snooze'?'سيُذكّرك بعد عشر دقائق.':'تم تحديث المذكرة.';}
  catch(e){if(target===scope()&&token===sequence)status.textContent=e.message;}
  finally{if(token===sequence){busy=false;await refresh(true);render();}}
 }
 async function markRead(row){const target=key,token=sequence;try{const r=await api('/api/personal-memos/'+row.id,{method:'POST',body:{action:'read'}});if(target===scope()&&token===sequence){row.read_at=r.read_at;updateBadge();}}catch{}}
 async function open(){if(!sync())return;if(!dialog.open)dialog.showModal();if(rows.some(r=>my(r)&&r.sender_id!==actor.id&&!r.completed_at&&(isDue(r)||!r.read_at)))tab='inbox';render();await refresh(true);}
 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});dialog.addEventListener('close',()=>{if(!busy){form.hidden=true;editId=null;}});close.onclick=()=>{if(!busy)dialog.close();};
 const observer=new MutationObserver(()=>{if(!sync())return;refresh();});observer.observe($('workspace'),{attributes:true,attributeFilter:['hidden']});
 setInterval(()=>{if(sync()){updateBadge();refresh();}},1000);
 document.addEventListener('visibilitychange',()=>refresh(true));window.addEventListener('online',()=>refresh(true));refresh(true);
})();
