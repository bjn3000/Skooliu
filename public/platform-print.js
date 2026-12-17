'use strict';
(() => {
 const defaults={ar:'سكوليو — منصة إدارة المدارس السحابية',en:'Skooliu — Cloud School Management Platform'};
 const branding=value=>value||globalThis.schoolPlatformBranding||defaults;
 function footer(doc,value){const el=doc.createElement('div');el.className='platform-print-footer';for(const key of ['ar','en']){const span=doc.createElement('span');span.dir=key==='ar'?'rtl':'ltr';span.textContent=branding(value)[key]||'';el.append(span);}return el;}
 globalThis.platformPrintDocument=(html,value)=>{
  const doc=new DOMParser().parseFromString(html,'text/html');
  // Final certificates, including preparatory and archive reprints, are excluded.
  if(doc.querySelector('.year-end-page')||doc.querySelector('[data-platform-print]'))return html;
  const link=doc.createElement('link');link.rel='stylesheet';link.href='/platform-print.css';link.dataset.platformPrint='true';doc.head.append(link);
  const sheets=[...doc.querySelectorAll('.sheet,.seat-card-sheet,.control-sheet')];
  if(sheets.length){
   for(const sheet of sheets){
    if(sheet.querySelector('.certificate')){
     sheet.classList.add('platform-certificate-sheet');
     for(const card of sheet.querySelectorAll('.certificate')){
      let old=card.querySelector('.platform-certificate-footer');
      if(old){const replacement=footer(doc,value);old.replaceChildren(...replacement.childNodes);}
      else{old=footer(doc,value);old.classList.add('platform-certificate-footer');card.append(old);}
     }
    }else{sheet.classList.add('platform-branded-sheet');for(const old of sheet.querySelectorAll(':scope>footer>span'))if(/^Skooli[uo]$/.test(old.textContent.trim()))old.remove();sheet.append(footer(doc,value));}
   }
  }else{doc.body.classList.add('platform-print-flow');const f=footer(doc,value);f.classList.add('platform-flow-footer');doc.body.prepend(f);}
  return '<!doctype html>'+doc.documentElement.outerHTML;
 };
 globalThis.preparePlatformWindowPrint=()=>{
  document.getElementById('platform-window-print-footer')?.remove();
  const f=footer(document);f.id='platform-window-print-footer';document.body.prepend(f);document.body.classList.add('platform-print-flow');
  window.addEventListener('afterprint',()=>{f.remove();document.body.classList.remove('platform-print-flow');},{once:true});
 };
})();
