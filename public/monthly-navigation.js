'use strict';
// Keep the existing select values and asynchronous change/save guards authoritative.
(() => {
  const ids=['monthly-month','monthly-subject'];
  const normalize=s=>String(s).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776));
  const panel=document.createElement('div');panel.id='monthly-number-picker';panel.hidden=true;panel.dir='rtl';
  const hint=document.createElement('p');hint.className='monthly-picker-hint';hint.setAttribute('aria-live','polite');
  const list=document.createElement('div');list.id='monthly-number-options';list.setAttribute('role','listbox');panel.append(hint,list);document.body.append(panel);
  let active=null,items=[],highlight=-1,digits='',lastDigit=0,committing=false;
  function close(){if(active){active.setAttribute('aria-expanded','false');active.removeAttribute('aria-activedescendant');}panel.hidden=true;active=null;digits='';items=[];}
  function position(){if(!active)return;const r=active.getBoundingClientRect(),width=Math.min(Math.max(r.width,270),innerWidth-16),space=innerHeight-r.bottom-12;panel.style.width=width+'px';panel.style.left=Math.max(8,Math.min(r.right-width,innerWidth-width-8))+'px';panel.style.top=space>=180?(r.bottom+4)+'px':'auto';panel.style.bottom=space>=180?'auto':(innerHeight-r.top+4)+'px';list.style.maxHeight=Math.max(100,Math.min(300,space>=180?space-48:r.top-60))+'px';}
  function paint(){
    list.replaceChildren();hint.textContent=digits?'الرقم '+digits+' · ↑ ↓ للشعبة أو الاختيار · Enter للتأكيد':'اكتب الرقم، ثم Enter للانتقال · ↑ ↓ للاختيار';
    items.forEach((option,i)=>{const row=document.createElement('div');row.id='monthly-number-option-'+i;row.setAttribute('role','option');row.setAttribute('aria-selected',String(i===highlight));row.textContent=option.textContent;row.onpointerdown=e=>e.preventDefault();row.onclick=()=>commit(i);list.append(row);});
    if(highlight>=0){active.setAttribute('aria-activedescendant','monthly-number-option-'+highlight);list.children[highlight]?.scrollIntoView({block:'nearest'});}else{active.removeAttribute('aria-activedescendant');const empty=document.createElement('p');empty.textContent='لا يوجد اختيار بهذا الرقم';list.append(empty);}position();
  }
  function filter(){const all=[...active.options].filter(o=>o.value&&!o.disabled);const number=o=>normalize(o.textContent).match(/^\s*(\d+)/)?.[1];items=digits?all.filter(o=>number(o)?.startsWith(digits)):all;const exact=items.findIndex(o=>number(o)===digits);highlight=digits?(exact>=0?exact:items.length?0:-1):Math.max(0,items.findIndex(o=>o.value===active.value));if(!items.length)highlight=-1;paint();}
  function open(select){if(committing||select.disabled)return false;if(active!==select){close();active=select;digits='';lastDigit=0;panel.hidden=false;select.setAttribute('aria-expanded','true');list.setAttribute('aria-label',select.getAttribute('aria-label')||select.closest('label')?.firstChild?.textContent||'الاختيارات');filter();}return true;}
  function advance(select){if(select.id==='monthly-month'&&!monthlySectionField.hidden){monthlySectionSummary.focus();return;}const next=ids.slice(ids.indexOf(select.id)+1).map(id=>$(id)).find(el=>!el.disabled&&el.closest('label')&&!el.closest('label').hidden);if(next){next.focus();return;}const first=$('monthly-table').querySelector('input:not(:disabled):not([readonly])');if(first){first.focus();first.select?.();}}
  async function commit(index=highlight){
    if(committing||!active||index<0||!items[index])return;const select=active,value=items[index].value,old=select.value;close();committing=true;
    try{if(value!==old){select.dataset.previous=old;select.value=value;await select.onchange?.(new Event('change'));}if(select.value===value&&!select.disabled&&!$('monthly-dialog').hidden)advance(select);}catch(e){monthlyMessage(e.message,true);}finally{committing=false;}
  }
  for(const id of ids){const select=$(id);select.setAttribute('aria-controls',list.id);select.setAttribute('aria-expanded','false');select.title='اكتب الرقم ثم Enter؛ الأسهم لاختيار الصف والشعبة، وEscape للإلغاء';
    select.addEventListener('pointerdown',e=>{if(e.button!==0||select.disabled)return;e.preventDefault();select.focus();if(active===select)close();else open(select);});
    select.addEventListener('keydown',e=>{
      if(e.ctrlKey||e.metaKey||e.altKey||select.disabled||committing)return;
      const key=normalize(e.key);
      if(/^\d$/.test(key)){e.preventDefault();open(select);const now=Date.now();digits=now-lastDigit>1500?key:digits+key;lastDigit=now;filter();}
      else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const wasOpen=active===select;open(select);if(wasOpen){highlight=Math.max(0,Math.min(items.length-1,highlight+(e.key==='ArrowDown'?1:-1)));paint();}}
      else if(e.key==='Enter'){e.preventDefault();if(active===select)void commit();else if(select.value)advance(select);else open(select);}
      else if(e.key===' '){e.preventDefault();open(select);}
      else if(e.key==='Backspace'&&active===select){e.preventDefault();digits=digits.slice(0,-1);filter();}
      else if(e.key==='Escape'&&active){e.preventDefault();e.stopPropagation();close();}
      else if(e.key==='Tab')close();
    });
    select.addEventListener('blur',()=>{if(active===select)close();});
  }
  document.addEventListener('pointerdown',e=>{if(active&&e.target!==active&&!panel.contains(e.target))close();});
  window.addEventListener('resize',position);document.addEventListener('scroll',e=>{if(active&&!panel.contains(e.target))position();},true);
  const observer=new MutationObserver(()=>{if(active&&(active.disabled||$('monthly-dialog').hidden))close();});
  observer.observe($('monthly-dialog'),{attributes:true,attributeFilter:['hidden']});
  for(const id of ids)observer.observe($(id),{attributes:true,attributeFilter:['disabled','hidden']});
})();

