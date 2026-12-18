'use strict';
const subLabels={trial:'تجربة مجانية',active:'مفعّل',expired:'منتهي',suspended:'موقوف'};
let subscriptionRows=[],subscriptionEditing=null,subscriptionTimer=null;
const subText=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const subDate=v=>v?new Date(v).toLocaleString('ar'):'—';
const subscriptionPanel=document.createElement('section');subscriptionPanel.id='subscriptions-panel';subscriptionPanel.hidden=true;subscriptionPanel.className='shell-page';$('workspace-footer').before(subscriptionPanel);
subscriptionPanel.setAttribute('aria-labelledby','workspace-title');
subscriptionPanel.innerHTML=`
  <div class="subscription-heading">
    <p class="muted">راجع السداد خارجيًا، ثم فعّل المدرسة مع تسجيل مرجع العملية.</p>
    <details class="subscription-contact">
      <summary data-sub-icon="MessageCircle">واتساب التفعيل</summary>
      <form id="platform-contact-form" class="ahmed-tools">
        <label>واتساب التفعيل<input id="subscription-whatsapp" type="tel" dir="ltr" required></label>
        <button type="submit">حفظ رقم التواصل</button>
      </form>
    </details>
  </div>
  <div class="subscription-filters ahmed-tools">
    <label class="sub-query">بحث<input type="search" id="subscriptions-search" placeholder="المدرسة أو البريد أو الرابط"></label>
    <label>الحالة<select id="subscriptions-filter">
      <option value="">الكل</option><option value="trial">تجربة مجانية</option><option value="active">مفعّل</option>
      <option value="expired">منتهي</option><option value="suspended">موقوف</option>
    </select></label>
    <button id="subscriptions-refresh" type="button" data-sub-icon="RefreshCw">تحديث</button>
    <output id="subscriptions-count" aria-label="عدد النتائج"></output>
  </div>
  <form id="subscription-editor" class="subscription-editor ahmed-tools" aria-labelledby="subscription-school-title" hidden>
    <h3 id="subscription-school-title"></h3>
    <label>حالة الاشتراك<select id="subscription-state"><option value="active">تفعيل بعد السداد</option><option value="suspended">إيقاف الاشتراك</option></select></label>
    <label>انتهاء التفعيل<input id="subscription-until" type="datetime-local"></label>
    <label class="subscription-check"><input id="subscription-unlimited" type="checkbox"> تفعيل دون تاريخ انتهاء</label>
    <label class="sub-reason">مرجع السداد أو سبب التغيير<textarea id="subscription-note" required minlength="3" maxlength="500" rows="2"></textarea></label>
    <p class="muted">التفعيل لا يسجل سند قبض محاسبيًا. أضف مرجع السداد الذي راجعته.</p>
    <div class="sub-actions">
      <button id="subscription-save" type="submit">حفظ حالة الاشتراك</button>
      <button id="subscription-cancel" type="button">إلغاء</button>
    </div>
    <p id="subscription-editor-error" role="status"></p>
  </form>
  <div id="subscriptions-list" class="accounts-table-wrap ahmed-table"></div>`;
document.addEventListener('DOMContentLoaded',()=>{
  for(const control of subscriptionPanel.querySelectorAll('[data-sub-icon]')){
    const icon=globalThis.lucide?.icons[control.dataset.subIcon];
    if(!icon)continue;
    const svg=lucide.createElement(icon);
    svg.setAttribute('aria-hidden','true');
    control.prepend(svg);
  }
});
const oldSubscriptionNav=[...$('platform-nav').querySelectorAll('span')].find(e=>e.textContent.trim()==='الاشتراكات');
const subscriptionNav=document.createElement('button');subscriptionNav.id='platform-subscriptions-nav';subscriptionNav.type='button';subscriptionNav.className='nav-item';subscriptionNav.textContent='الاشتراكات';if(oldSubscriptionNav)oldSubscriptionNav.replaceWith(subscriptionNav);else $('platform-nav').append(subscriptionNav);
const originalSubscriptionView=applyWorkspaceView;
applyWorkspaceView=function(){originalSubscriptionView();const on=actor?.role==='platform_owner'&&schoolPage==='subscriptions';subscriptionPanel.hidden=!on;subscriptionNav.classList.toggle('selected',on);const schoolLink=$('platform-nav').querySelector('a');schoolLink?.classList.toggle('selected',!on&&schoolPage==='home');schoolLink?.setAttribute('aria-current',!on&&schoolPage==='home'?'page':'false');subscriptionNav.setAttribute('aria-current',on?'page':'false');if(on){for(const id of ['platform-summary','platform-toolbar','schools','empty','no-results','school-home','applications-panel'])$(id).hidden=true;$('workspace-title').textContent='اشتراكات المدارس';}};
$('platform-nav').querySelector('a')?.addEventListener('click',e=>{e.preventDefault();schoolPage='home';$('workspace-title').textContent='المدارس';applyWorkspaceView();render();if(actor?.role==='platform_owner')reloadSchools().catch(e=>message(e.message,true));});
let subscriptionRequest=0;
async function openSubscriptions(){
  if(actor?.role!=='platform_owner')return;
  const request=++subscriptionRequest;
  schoolPage='subscriptions';
  applyWorkspaceView();
  $('subscription-editor').hidden=true;
  $('subscriptions-count').textContent='';
  subscriptionRows=null;
  $('subscriptions-list').textContent='جارٍ تحميل الاشتراكات…';
  try{
    const [d,c]=await Promise.all([api('/api/platform/subscriptions'),api('/api/public-config')]);
    if(request!==subscriptionRequest||actor?.role!=='platform_owner')return;
    subscriptionRows=d.schools;
    $('subscription-whatsapp').value=c.whatsapp;
    renderSubscriptions();
  }catch(e){
    if(request===subscriptionRequest)$('subscriptions-list').textContent=e.message;
  }
}
subscriptionNav.onclick=openSubscriptions;$('subscriptions-refresh').onclick=openSubscriptions;
function matchingSubscriptions(items,query,state){
  const matches=ahmedMatcher(query);
  return items.filter(s=>(!state||s.effectiveState===state)&&
    matches([s.name,s.email,s.tenant_slug].join(' '),s.contact_name,s.phone));
}
function renderSubscriptions(){
  if(!subscriptionRows)return;
  const rows=matchingSubscriptions(subscriptionRows,$('subscriptions-search').value,$('subscriptions-filter').value);
  const list=$('subscriptions-list');
  $('subscriptions-count').textContent=rows.length.toLocaleString('ar-EG')+' من '+subscriptionRows.length.toLocaleString('ar-EG');
  if(!rows.length){
    list.textContent='لا توجد مدارس تطابق الاختيار.';
    return;
  }
  const headings=['المدرسة / الرابط','المسؤول والتواصل','الحالة','انتهاء التجربة','انتهاء التفعيل','الإجراء'];
  const cell=(i,content)=>`<td data-label="${headings[i]}">${content}</td>`;
  const detail=value=>value?`<small dir="ltr">${subText(value)}</small>`:'';
  list.innerHTML=`<table class="subscriptions-table" aria-label="اشتراكات المدارس">
    <thead><tr>${headings.map(label=>'<th scope="col">'+label+'</th>').join('')}</tr></thead>
    <tbody>${rows.map(s=>`<tr>
      ${cell(0,'<strong>'+subText(s.name)+'</strong>'+detail(s.tenant_slug))}
      ${cell(1,subText(s.contact_name||'—')+detail(s.email)+detail(s.phone))}
      ${cell(2,'<span class="sub-state '+subText(s.effectiveState)+'">'+subLabels[s.effectiveState]+'</span>')}
      ${cell(3,subDate(s.trialEndsAt))}
      ${cell(4,s.state==='active'?(s.paidUntil?subDate(s.paidUntil):'دون تاريخ انتهاء'):'—')}
      ${cell(5,'<button type="button" data-sub-id="'+subText(s.id)+'" aria-label="مراجعة وتفعيل '+subText(s.name)+'">مراجعة وتفعيل</button>')}
    </tr>`).join('')}</tbody></table>`;
}
$('subscriptions-search').oninput=renderSubscriptions;$('subscriptions-filter').onchange=renderSubscriptions;
let subscriptionTrigger;
$('subscriptions-list').onclick=e=>{
  const b=e.target.closest('[data-sub-id]');
  if(!b)return;
  subscriptionTrigger=b;
  subscriptionEditing=subscriptionRows.find(s=>s.id===b.dataset.subId);
  $('subscription-editor').hidden=false;
  $('subscription-school-title').textContent=subscriptionEditing.name;
  $('subscription-state').value='active';
  $('subscription-unlimited').checked=false;
  $('subscription-until').value='';
  $('subscription-note').value='';
  $('subscription-editor-error').textContent='';
  syncSubscriptionEnd();
  $('subscription-state').focus({preventScroll:true});
  $('subscription-editor').scrollIntoView({block:'nearest'});
};
function syncSubscriptionEnd(){const suspended=$('subscription-state').value==='suspended',unlimited=$('subscription-unlimited').checked;$('subscription-until').disabled=suspended||unlimited;$('subscription-until').required=!suspended&&!unlimited;$('subscription-unlimited').disabled=suspended;}
$('subscription-state').onchange=syncSubscriptionEnd;$('subscription-unlimited').onchange=syncSubscriptionEnd;
$('subscription-cancel').onclick=()=>{
  $('subscription-editor').hidden=true;
  (subscriptionTrigger?.isConnected?subscriptionTrigger:$('subscriptions-search')).focus();
};
$('subscription-editor').onsubmit=async e=>{e.preventDefault();if(!subscriptionEditing)return;const b=$('subscription-save');b.disabled=true;$('subscription-editor-error').textContent='';try{const state=$('subscription-state').value,paidUntil=state==='active'&&!$('subscription-unlimited').checked?new Date($('subscription-until').value).getTime():null;await api('/api/platform/subscriptions/'+subscriptionEditing.id,{method:'POST',body:{state,paidUntil,note:$('subscription-note').value,revision:subscriptionEditing.revision}});message('تم حفظ حالة الاشتراك');await openSubscriptions();}catch(err){$('subscription-editor-error').textContent=err.message;}finally{b.disabled=false;}};
$('platform-contact-form').onsubmit=async e=>{e.preventDefault();try{const d=await api('/api/platform/contact',{method:'POST',body:{whatsapp:$('subscription-whatsapp').value}});$('subscription-whatsapp').value=d.whatsapp;message('تم حفظ رقم واتساب');}catch(err){message(err.message,true);}};
const subscriptionLock=document.createElement('section');subscriptionLock.id='subscription-lock';subscriptionLock.hidden=true;subscriptionLock.innerHTML='<img src="/platform-skooliu.jpg" alt="Skooliu"><h1>يلزم تفعيل اشتراك المدرسة</h1><p>انتهت التجربة المجانية أو توقف الاشتراك. بيانات المدرسة محفوظة، ويمكنك استكمال العمل بعد التفعيل من الإدارة.</p><a id="subscription-contact" class="primary" target="_blank" rel="noopener">التواصل عبر واتساب للتفعيل</a><button id="subscription-recheck" type="button">تم التفعيل؟ تحقق الآن</button><button id="subscription-logout" type="button">تسجيل الخروج</button><p id="subscription-lock-message" role="status"></p>';document.body.append(subscriptionLock);
window.showSubscriptionLocked=function(){clearInterval(subscriptionTimer);subscriptionLock.hidden=false;$('auth').hidden=true;$('workspace').hidden=true;$('first-login').hidden=true;for(const d of document.querySelectorAll('dialog[open]'))d.close();fetch('/api/public-config').then(r=>r.json()).then(c=>{$('subscription-contact').href='https://wa.me/'+c.whatsapp+'?text='+encodeURIComponent('مرحبًا، أرغب بتفعيل اشتراك مدرستي على سكوليو. رابط المدرسة: '+location.hostname);}).catch(()=>{});};
$('subscription-recheck').onclick=async()=>{try{const s=await api('/api/subscription');if(!s.allowed){$('subscription-lock-message').textContent='الاشتراك لم يُفعّل بعد.';return;}subscriptionLock.hidden=true;await showWorkspace(await api('/api/me'));}catch(e){$('subscription-lock-message').textContent=e.message;}};
$('subscription-logout').onclick=async()=>{try{await api('/api/logout',{method:'POST',body:{}});}finally{subscriptionLock.hidden=true;showAuth();}};
const subBanner=document.createElement('div');subBanner.id='subscription-banner';subBanner.hidden=true;$('workspace').querySelector('main>header').after(subBanner);
function displaySubscription(s){if(!s.allowed){window.showSubscriptionLocked();return;}subBanner.hidden=s.state!=='trial';subBanner.textContent=s.state==='trial'?'التجربة المجانية: متبقي '+s.daysRemaining+' يومًا · تنتهي '+subDate(s.trialEndsAt):'';}
const originalSubscriptionWorkspace=showWorkspace;
showWorkspace=async function(session){clearInterval(subscriptionTimer);subscriptionLock.hidden=true;csrf=session.csrf;actor=session.actor;if(session.mustChangePassword){subBanner.hidden=true;return originalSubscriptionWorkspace(session);}let status=null;if(actor.schoolId){status=await api('/api/subscription');if(!status.allowed){window.showSubscriptionLocked();return;}}await originalSubscriptionWorkspace(session);if(status){displaySubscription(status);subscriptionTimer=setInterval(async()=>{try{displaySubscription(await api('/api/subscription'));}catch{}},60000);}else subBanner.hidden=true;};
const originalSubscriptionAuth=showAuth;showAuth=function(){clearInterval(subscriptionTimer);subscriptionLock.hidden=true;subBanner.hidden=true;originalSubscriptionAuth();};
