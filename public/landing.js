'use strict';
const menu=document.querySelector('.landing-menu');
const nav=document.querySelector('#landing-nav');
function menuOpen(open){
  menu.setAttribute('aria-expanded',String(open));
  menu.setAttribute('aria-label',open?'إغلاق القائمة':'فتح القائمة');
  nav.classList.toggle('open',open);
}
menu.onclick=()=>menuOpen(menu.getAttribute('aria-expanded')!=='true');
document.addEventListener('click',e=>{if(!menu.contains(e.target))menuOpen(false);});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&nav.classList.contains('open')){menuOpen(false);menu.focus();}
});
const tabs=document.querySelectorAll('.demo-switch button');
for(const tab of tabs){
  tab.setAttribute('aria-controls',tab.dataset.panel);
  tab.onclick=()=>{
    for(const b of tabs){
      b.setAttribute('aria-pressed',String(b===tab));
      document.getElementById(b.dataset.panel).hidden=b!==tab;
    }
  };
}
document.addEventListener('DOMContentLoaded',()=>{
  const icons=globalThis.lucide?.icons;
  if(!icons)return;
  for(const [el,name] of [[menu,'Menu'],...[...tabs].map((b,i)=>[b,['UsersRound','Award','WalletCards'][i]])]){
    if(!icons[name])continue;
    const svg=lucide.createElement(icons[name]);svg.setAttribute('aria-hidden','true');
    if(el===menu)el.replaceChildren(svg);else el.prepend(svg);
  }
});
fetch('/api/public-config').then(r=>r.json()).then(c=>{
  if(!c.whatsapp)throw Error('contact unavailable');
  for(const a of document.querySelectorAll('.whatsapp-link')){
    const text=a.dataset.request==='demo'?'مرحبًا، أرغب في عرض توضيحي لمنصة سكوليو.':'مرحبًا، أرغب في الاستفسار عن اشتراك مدرستي في سكوليو';
    a.href='https://wa.me/'+c.whatsapp+'?text='+encodeURIComponent(text);
    a.target='_blank';a.rel='noopener';
  }
}).catch(()=>{
  document.querySelectorAll('.whatsapp-link').forEach(a=>a.hidden=true);
  const p=document.createElement('p');p.textContent='التواصل عبر واتساب غير متاح حاليًا.';
  document.querySelector('.contact-actions').prepend(p);
});
