'use strict';
// Keep every action bound to its own school even after filtering or reordering.
const schoolDirectory = (() => {
  const states = [
    ['all','كل المدارس','School'], ['active','مفعّلة','CircleCheck'],
    ['trial','تجريبية','Clock3'], ['expired','منتهية','CalendarX2'], ['suspended','موقوفة','CirclePause']
  ];
  const number = value => value == null ? '—' : value.toLocaleString('ar-EG');
  const el = (tag, cls, text) => {
    const item = document.createElement(tag);
    if (cls) item.className = cls;
    if (text != null) item.textContent = text;
    return item;
  };
  function symbol(name) {
    const icon = globalThis.lucide?.icons[name];
    if (!icon) return el('span');
    const svg = lucide.createElement(icon);
    svg.setAttribute('aria-hidden','true');
    svg.classList.add('design-icon');
    return svg;
  }
  function button(title, icon, action, cls, compact=false) {
    const b = el('button',cls);
    b.type='button';
    b.title = title;
    b.setAttribute('aria-label',title);
    b.append(symbol(icon));
    if (!compact) b.append(title);
    b.onclick=action;
    return b;
  }
  const summary=$('platform-summary'), bar=$('platform-toolbar'), grid=$('schools');
  const filter=el('select','directory-filter');
  filter.setAttribute('aria-label','حالة الاشتراك');
  for(const [key,label] of states) filter.add(new Option(key==='all'?'جميع الحالات':label,key));
  filter.add(new Option('تنتهي خلال أسبوع','soon'));
  const result=el('span','directory-total');
  result.setAttribute('role','status');
  const controls=el('div','directory-controls');
  const refresh=button('تحديث المدارس','RefreshCw',async()=>{
    refresh.disabled=true;
    try {await reloadSchools();await refreshBranchAlerts();}
    catch(e){message(e.message,true);}
    finally{refresh.disabled=false;}
  },'directory-refresh',true);
  let ready=false;
  function setup(){
    if(ready)return;
    ready=true;
    const nav=$('platform-nav');
    const link=nav.querySelector('a');
    link.textContent='المدارس';
    link.prepend(symbol('School'));
    $('platform-subscriptions-nav').prepend(symbol('CreditCard'));
    const search=$('search');
    search.placeholder='ابحث بالاسم أو الرمز أو الرابط';
    search.setAttribute('aria-label','البحث عن مدرسة بالاسم أو الرمز أو الرابط');
    search.parentElement.replaceChildren(symbol('Search'),search);
    bar.classList.add('ahmed-tools');
    $('add-school').replaceChildren(symbol('Plus'),'إضافة مدرسة');
    controls.append(refresh,$('add-school'));
    bar.append(filter,result,controls);
    filter.onchange=()=>render();
    const help=el('details','directory-help');
    const title=el('summary',null,'دليل إدارة المدارس');
    help.append(title,summary.querySelector('p'),el('p',null,'الأعداد تخص الفروع والطلاب والمستخدمين النشطين. اضغط على بطاقة الحالة لتصفية المدارس، وافتح خيارات المدرسة لنسخ رابطها أو مراجعة آخر نشاط مسجّل.'));
    $('workspace-footer').before(help);
    const choices=states.map(([key,label,name])=>{
      const b=button(label,name,()=>{filter.value=key; render();},'dir-stat',true);
      b.dataset.status=key;
      const value=el('strong');
      if(key==='all')value.id='school-count';
      b.append(el('span',null,label),value);
      return b;
    });
    summary.replaceChildren(...choices);
    document.addEventListener('click',e=>{
      for(const menu of grid.querySelectorAll('details[open]')) if(!menu.contains(e.target))menu.open=false;
    });
  }
  function row(s){
    const card=el('article','school-card'), top=el('div','school-top'), logo=el('div','school-logo');
    card.dataset.schoolId=s.id;
    if(s.logo)schoolLogo(s.logo,logo);else logo.append(symbol('School'));
    const identity=el('div'), title=el('h2',null,s.name);
    const locationText=[s.profile.country,s.profile.district].filter(Boolean).join(' · ')||'لم تُستكمل بيانات الموقع';
    identity.append(title);
    if(s.nameEn){const en=el('p',null,s.nameEn);en.dir='ltr';identity.append(en);}
    identity.append(el('small',null,'رمز المدرسة '+(s.loginCode??'—')+'  ·  '+locationText));
    top.append(logo,identity);
    const info=s.overview||{}, state=info.effectiveState;
    const sub=el('div','dir-sub'), badge=el('span','dir-badge',subLabels[state]||'غير متاح');
    badge.dataset.status=state||'';
    sub.append(badge);
    if(state==='trial'||state==='active'){
      const days=info.daysRemaining;
      sub.append(el('small',days!=null&&days<=7?'dir-soon':'',days==null?'دون تاريخ انتهاء':days===1?'ينتهي خلال يوم':days===2?'متبقي يومان':'متبقي '+number(days)+(days<=10?' أيام':' يومًا')));
    }
    const stats=el('div','dir-counts');
    for(const [key,label] of [['branches','الفروع'],['students','الطلاب'],['users','المستخدمون']]){
      const unit=el('span');unit.append(el('b',null,number(info[key])),el('small',null,label));stats.append(unit);
    }
    stats.title='أعداد الفروع والطلاب والمستخدمين النشطين';
    const foot=el('div','card-footer'),more=el('details','dir-more'),toggle=el('summary');
    toggle.setAttribute('aria-label','خيارات '+s.name);
    toggle.append(symbol('Ellipsis'));
    const actions=el('div','dir-menu');
    const date=new Date(info.lastActivity);
    actions.append(el('small',null,'آخر نشاط مسجّل · '+(info.lastActivity&&Number.isFinite(+date)?date.toLocaleDateString('ar-EG'):'—')));
    if(s.tenantSlug){
      const address=s.tenantSlug+'.'+(tenantContext?.baseDomain||location.hostname.replace(/^admin\./,''));
      const domain=el('bdi','dir-domain',address);
      domain.dir='ltr';
      actions.append(domain,button('نسخ الرابط','Copy',async()=>{
        try {await navigator.clipboard.writeText(location.protocol+'//'+address+(location.port?':'+location.port:'')+'/');message('تم نسخ الرابط');}
        catch{message('تعذّر النسخ التلقائي. انسخ الرابط الظاهر من قائمة المدرسة.',true);}
      },'dir-action'));
    }
    actions.append(button('تعديل رابط المدرسة','Link2',()=>openTenantSettings(s.id),'dir-action'),
      button('مسح بيانات العمل','Eraser',()=>openSchoolReset(s),'dir-action dir-danger'));
    actions.addEventListener('click',e=>{if(e.target.closest('button')&&!e.target.closest('[aria-label="نسخ الرابط"]'))more.open=false;});
    more.append(toggle,actions);
    more.addEventListener('keydown',e=>{if(e.key==='Escape'){more.open=false;toggle.focus();}});
    more.ontoggle=()=>{if(more.open)actions.scrollIntoView({block:'nearest'});};
    foot.append(button('عرض وتعديل','FilePenLine',()=>openSchool(s),'dir-edit'),
      button('تطبيقات المدرسة','LayoutGrid',()=>openApplications(s.id),'dir-apps',true),more);
    card.append(top,stats,sub,foot);
    return card;
  }
  function renderList(items){
    setup();
    const query=ahmedMatcher($('search').value);
    const key=filter.value;
    const shown=items.filter(s=>{
      const o=s.overview||{};
      const matches=key==='all'||(key==='soon'?
        ['trial','active'].includes(o.effectiveState)&&o.daysRemaining!=null&&o.daysRemaining<=7:
        o.effectiveState===key);
      return matches&&query([s.name,s.nameEn,s.loginCode,s.tenantSlug,s.profile.district].join(' '),
        s.tenantSlug ? s.tenantSlug+'.'+(tenantContext?.baseDomain||location.hostname.replace(/^admin\./,'')) : '');
    });
    for(const b of summary.querySelectorAll('.dir-stat')){
      const state=b.dataset.status;
      const count=state==='all'?items.length:items.filter(s=>s.overview?.effectiveState===state).length;
      b.querySelector('strong').textContent=number(count);
      b.setAttribute('aria-label',b.title+' '+number(count));
      b.setAttribute('aria-pressed',String(key===state));
    }
    result.textContent=number(shown.length)+' من '+number(items.length);
    $('empty').hidden=items.length!==0;
    $('no-results').hidden=!items.length||!!shown.length;
    grid.replaceChildren(...shown.map(row));
  }
  return {renderList,reset(){filter.value='all';$('search').value='';}};
})();
function renderPlatformDirectory(items){schoolDirectory.renderList(items);}
function resetDirectoryFilters(){schoolDirectory.reset();}
