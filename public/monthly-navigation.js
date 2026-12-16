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
  function advance(select){if(select.id==='monthly-month'&&!monthlySectionField.hidden){monthlySectionSummary.focus();return;}const next=ids.slice(ids.indexOf(select.id)+1).map(id=>$(id)).find(el=>!el.disabled&&el.closest('label')&&!el.closest('label').hidden);if(next){next.focus();return;}const first=monthlyEntryFields()[0];if(first){first.focus();first.select?.();}}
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


// Mobile class sheet. Move the existing cells, preserving their inputs, edit
// handlers and unsaved values. Each table retains its own labels and limits.
(()=>{
 const root=$('monthly-table'),panel=$('monthly-dialog');
 const phone=matchMedia('(max-width:700px), (pointer:coarse)');
 const button=columnsButton.cloneNode(true);
 button.id='monthly-columns';button.disabled=true;
 panel.querySelector('.monthly-navigation-row').append(button);
 const keys=['sequence','subject','section','name','attendance','homework','oral','written','total','coursework','rank'];
 const widths={name:135,attendance:52,homework:52,oral:58,written:48,total:68,coursework:111,rank:102,section:84,subject:100,sequence:48};
 function monthLabel(){
  const month=$('monthly-month');
  month.parentElement.dataset.compact=month.value?'الشهر '+month.value:'الشهر';
 }
 monthLabel();$('monthly-month').addEventListener('change',monthLabel);
 new MutationObserver(monthLabel).observe($('monthly-month'),{childList:true});
 const context={
  key:()=>['monthly-class-columns-v1',actor?.schoolId,actor?.id].join(':'),
  button,catalog:[],resize,apply
 };
 let tables=[],currentWidths={},visible=[],columns=[];
 button.onclick=()=>{
  if(columnContext===context){closeStudentColumns(true);return;}
  if(!monthlyStudentMode&&tables.length&&!monthlyBusy)openStudentColumns(undefined,undefined,context);
 };
 function defaultNameWidth(){
  return Math.min(164,Math.max(108,root.clientWidth-widths.attendance-widths.homework-widths.oral-widths.written-2));
 }
 function resize(key,px){
  currentWidths[key]=px;
  const column=columns.find(c=>c[0]===key);if(column)column[2]=px;
  if(key==='name')root.style.setProperty('--monthly-name-offset',visible[0]==='name'&&px<root.clientWidth*.55?px+'px':'0px');
  for(const {table,cols,rows} of tables){
   if(!cols[key])continue;
   cols[key].style.width=px+'px';
   rows[0].cells[key].querySelector('.student-column-resize')?.setAttribute('aria-valuenow',String(px));
   table.style.width=visible.reduce((n,k)=>n+(cols[k]?currentWidths[k]:0),0)+'px';
   table.classList.toggle('pin-monthly-name',visible[0]==='name'&&currentWidths.name<root.clientWidth*.55);
  }
 }
 function apply(){
  const layout=studentColumnLayout(context);
  visible=layout.order.filter(k=>!layout.hidden.includes(k));
  currentWidths={...widths,...layout.widths};
  columns=visible.map(k=>[k,context.catalog.find(c=>c[0]===k)[1],currentWidths[k]]);
  for(const {table,rows,group,cols} of tables){
   table.classList.add('monthly-mobile-grid');
   group.replaceChildren(...visible.map(k=>cols[k]).filter(Boolean));
   for(const {tr,cells} of rows){
    for(const key of layout.order){
     const cell=cells[key];if(!cell)continue;
     cell.hidden=layout.hidden.includes(key);
     tr.append(cell);
    }
   }
   for(const [key,th] of Object.entries(rows[0].cells)){
    th.querySelector('.student-column-resize')?.remove();
    const index=visible.indexOf(key);
    if(index>=0)attachStudentColumnResize(th,index,columns,table,group,context);
   }
  }
  root.scrollLeft=0;
 }
 function clear(){
  if(columnContext===context)closeStudentColumns();
  tables=[];context.catalog=[];button.disabled=true;root.style.removeProperty('--monthly-name-offset');monthLabel();
 }
 function fit(){
  if(tables.length&&root.contains(tables[0].table))return;
  clear();
  if(!phone.matches||monthlyStudentMode)return;
  tables=[...root.querySelectorAll('table.monthly-subject-grid')].map(table=>{
   const group=document.createElement('colgroup'),cols={};
   const rows=[...table.rows].map(tr=>{
    const cells={};
    [...tr.cells].forEach((cell,i)=>{
     const key=keys[i];cells[key]=cell;cell.dataset.monthlyColumn=key;
     if(cell.tagName==='TH')cols[key]=document.createElement('col');
    });
    return {tr,cells};
   });
   table.tHead.before(group);
   return {table,rows,group,cols};
  });
  if(!tables.length)return;
  const labels={sequence:'التسلسل',attendance:'المواظبة',homework:'الواجبات',oral:'الشفهي',written:'التحريري / الكتابي'};
  widths.name=defaultNameWidth();
  for(const [key,w] of Object.entries(widths)){
   const th=tables[0].rows[0].cells[key];if(!th)continue;
   const text=th.firstChild.textContent;
   const mixed=tables.some(t=>t.rows[0].cells[key]?.firstChild.textContent!==text);
   context.catalog.push([key,(mixed||key==='sequence')?labels[key]||text:text,w]);
  }
  apply();button.disabled=false;
 }
 // Only refit the automatic name width on rotation. Keep the active input and draft.
 new ResizeObserver(()=>{
  if(!tables.length||!phone.matches||!root.clientWidth||monthlyStudentMode||panel.hidden)return;
  const w=defaultNameWidth();
  if(widths.name===w)return;
  widths.name=w;context.catalog.find(c=>c[0]==='name')[2]=w;
  if(!visible.includes('name')||studentColumnLayout(context).widths.name)return;
  resize('name',w);
 }).observe(root);
 globalThis.fitMonthlyClassColumns=fit;
 globalThis.clearMonthlyClassColumns=clear;
 phone.addEventListener('change',()=>{
  if(monthlyStudentMode||panel.hidden)return;
  if(phone.matches){fit();return;}
  for(const {table,rows,group} of tables){
   group.remove();table.style.removeProperty('width');table.classList.remove('monthly-mobile-grid','pin-monthly-name');
   for(const {tr,cells} of rows)for(const cell of Object.values(cells)){
    cell.hidden=false;cell.querySelector('.student-column-resize')?.remove();tr.append(cell);
   }
  }
  clear();
 });
})();
