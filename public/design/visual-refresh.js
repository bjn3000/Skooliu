'use strict';
(() => {
  // Decoration only: keep the original controls, text, events and permissions.
  // Load the pinned CDN stylesheet after startup. The same local stylesheet is
  // already present, so a delayed or unavailable CDN cannot block the interface.
  window.addEventListener('load',()=>{
    const cdn=document.createElement('link');cdn.rel='stylesheet';cdn.media='screen';
    cdn.href='https://cdn.jsdelivr.net/npm/tailwindcss@2.2.19/dist/utilities.min.css';
    cdn.integrity='sha384-xflhxB2IPPxTDTPXKTTm2IAAa8Uze6D5mODSOe8yxSvxm15SaGLY5zGHzHO/3XhO';
    cdn.crossOrigin='anonymous';cdn.setAttribute('data-interface-optional','');
    document.head.insertBefore(cdn,document.head.querySelector('link[rel="stylesheet"]'));
  },{once:true});
  const names={home:'House',school:'GraduationCap',exams:'ClipboardCheck',finance:'WalletCards',reports:'ChartNoAxesCombined',system:'Settings2',basic:'SlidersHorizontal'};
  const actions={students:'UsersRound',academic:'BookOpenCheck','grade-requests':'ClipboardList','grade-requests-review':'ClipboardList',vouchers:'ReceiptText',applications:'PanelsTopLeft',exams:'DoorOpen'};
  function icon(el,name){
    if(!el||el.querySelector(':scope > .design-icon')||!globalThis.lucide?.icons[name])return;
    const svg=lucide.createElement(lucide.icons[name]);svg.classList.add('design-icon');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');el.prepend(svg);
  }
  const applicationIcons={
    students:'UsersRound',academics:'GraduationCap',exams:'ClipboardCheck',finance:'WalletCards',
    transport:'BusFront',attendance:'CalendarCheck',payroll:'Banknote',fingerprint:'Fingerprint'
  };
  function decorate(){
    document.querySelectorAll('#system-layout #applications-panel .shell-app-card').forEach(card=>{
      icon(card,applicationIcons[card.dataset.appKey]||'LayoutGrid');
    });
    const entryActions={'student-new':'UserRoundPlus','guardian-new':'UserRoundPlus','student-import-open':'FileSpreadsheet','sheet-export':'Download','academic-class':'Table2','academic-edit':'FilePenLine','academic-monthly-student':'CalendarDays','academic-term1':'BookOpenCheck','academic-term-class1':'Table2','academic-report-print':'Printer','grade-requests-open':'ClipboardList','academic-compare':'Columns2','academic-fill':'ListChecks','monthly-save':'Save','monthly-close':'ArrowRight','monthly-load':'Search','monthly-request-open':'ClipboardList','term-save':'Save','term-close':'ArrowRight','grade-request-back':'ArrowRight','grade-requests-close':'ArrowRight','grade-requests-refresh':'RefreshCw','grade-request-save':'Save','grade-request-post':'CircleCheck'};
    for(const [id,name] of Object.entries(entryActions))icon(document.getElementById(id),name);
    const schoolActions={'عرض وتعديل':['school-action-edit','FilePenLine'],'تعديل رابط المدرسة':['school-action-link','Link2'],'مظهر صفحة الدخول':['school-action-link','PanelsTopLeft'],'تطبيقات المدرسة':['school-action-apps','LayoutGrid'],'مسح بيانات العمل':['school-action-reset','Eraser']};
    document.querySelectorAll('#schools .card-footer button').forEach(button=>{const action=schoolActions[button.textContent.trim()];if(action){button.classList.add(action[0]);icon(button,action[1]);}});
    icon(document.querySelector('#platform-nav a.nav-item'),'School');
    for(const [key,name] of Object.entries(names))icon(document.getElementById('workspace-group-'+key),name);
    icon(document.getElementById('school-app-menu-button'),'Download');
    icon(document.getElementById('school-home-nav'),'House');
    icon(document.getElementById('shell-dashboard-refresh'),'RefreshCw');
    document.querySelectorAll('#shell-dashboard-content [data-shell-action]').forEach(el=>icon(el,actions[el.dataset.shellAction]||'ArrowUpRight'));
    icon(document.querySelector('#dashboard-student-distribution > summary'),'UsersRound');
    // Existing icon-only header controls retain their accessible names and handlers.
    for(const [id,name] of [['school-apps-toggle','Grid2X2'],['school-help-toggle','CircleHelp']]){
      const el=document.getElementById(id);if(!el||el.querySelector(':scope > .design-icon'))continue;
      const label=el.getAttribute('aria-label')||el.title||el.textContent.trim();if(!el.getAttribute('aria-label'))el.setAttribute('aria-label',label);
      for(const child of [...el.childNodes]){if(child.nodeType===Node.TEXT_NODE&&child.textContent.trim()){const span=document.createElement('span');span.className='design-sr-only';span.textContent=child.textContent;child.replaceWith(span);}else if(child.nodeType===Node.ELEMENT_NODE&&!child.classList.contains('design-sr-only'))child.classList.add('design-sr-only');}
      icon(el,name);
    }
  }
  const landing=document.body.classList.contains('design-landing');
  // The school workspace scrolls its main pane; the landing page scrolls the document.
  const backToTop=document.createElement('button');
  backToTop.id='back-to-top';backToTop.type='button';backToTop.hidden=true;
  backToTop.title='العودة إلى أعلى الصفحة';backToTop.setAttribute('aria-label',backToTop.title);
  icon(backToTop,'ArrowUp');
  if(!backToTop.firstChild){const arrow=document.createElement('span');arrow.textContent='↑';arrow.setAttribute('aria-hidden','true');backToTop.append(arrow);}
  document.body.append(backToTop);
  function pageScroller(){
    const main=document.querySelector('#workspace>main');
    return main&&main.getClientRects().length&&main.scrollHeight>main.clientHeight+1?main:document.scrollingElement;
  }
  let scrollFrame=0;
  const updateBackToTop=()=>{if(scrollFrame)return;scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;backToTop.hidden=!(pageScroller()?.scrollTop>250);});};
  document.addEventListener('scroll',updateBackToTop,{capture:true,passive:true});
  window.addEventListener('resize',updateBackToTop,{passive:true});
  window.addEventListener('pageshow',updateBackToTop);
  backToTop.onclick=()=>{
    const scroller=pageScroller();
    scroller?.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  };
  updateBackToTop();
  if(landing){
    const features=['UsersRound','CalendarCheck2','BookOpen','ChartNoAxesCombined','BusFront','ShieldCheck','Award','ClipboardList'];
    document.querySelectorAll('.cards article label').forEach((el,i)=>icon(el,features[i]));
    document.querySelectorAll('.strip span').forEach((el,i)=>icon(el,['School','UsersRound','WalletCards','Network'][i]));
    document.querySelectorAll('.contact-actions .whatsapp-link').forEach(el=>icon(el,'MessagesSquare'));
  }else{
    decorate();
    // Observe only navigation and action containers, never grade rows or input values.
    let pending=false;const observer=new MutationObserver(()=>{if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;decorate();});});
    for(const selector of ['#workspace-groups-nav','#applications-panel','#shell-dashboard-content','#school-help-toggle','#school-apps-toggle','#school-apps-menu','#schools','#school-students>.toolbar','#school-students .sheet-heading','#academic-portal .academic-actions','#monthly-dialog>.dialog-header','#term-entry>.dialog-header','#grade-requests-panel>.dialog-header','.grade-request-actions']){const el=document.querySelector(selector);if(el)observer.observe(el,{childList:true,subtree:true});}
  }
})();
