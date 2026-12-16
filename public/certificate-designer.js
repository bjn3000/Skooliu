(async()=>{
 'use strict';
 const make=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
 const openButton=make('button','تصميم الشهادة الشهرية');openButton.type='button';openButton.id='certificate-designer-open';openButton.hidden=true;openButton.disabled=true;$('certificate-teachers-open').after(openButton);
 const designable=kind=>kind==='monthly'||kind==='mid';
 const certificateName=kind=>kind==='mid'?'الشهادة الفصلية':'الشهادة الشهرية';
 let lastData=null,lastSchoolId=null;
 const builder=globalThis.buildCertificatePreview;
 globalThis.buildCertificatePreview=data=>{
  if(designable(data.kind)&&!data.designerSample){
   lastData=structuredClone({...data,groups:[],certificates:data.certificates.slice(0,2)});
   lastSchoolId=actor?.schoolId;
  }
  return builder(data);
 };
 const {parts,fonts,cleanDesign}=await import('/certificate-design-model.mjs');openButton.disabled=false;
 const syncAccess=()=>{
  const kind=$('roster-kind').value;
  openButton.hidden=actor?.role!=='school_admin'||!designable(kind);
  openButton.textContent='تصميم '+certificateName(kind);
  if(lastSchoolId!==actor?.schoolId){lastData=null;lastSchoolId=null;}
 };
 $('roster-kind').addEventListener('change',syncAccess);
 new MutationObserver(syncAccess).observe($('actor-role'),{childList:true,subtree:true,characterData:true});syncAccess();
 const dialog=make('dialog');dialog.id='certificate-designer';dialog.setAttribute('aria-labelledby','certificate-designer-title');
 const top=make('div');top.className='designer-heading';const title=make('h2','مصمم الشهادة الشهرية');title.id='certificate-designer-title';const close=make('button','إغلاق');close.type='button';close.id='certificate-designer-close';top.append(title,close);
 const layout=make('div');layout.className='designer-layout';const panel=make('div');panel.className='designer-settings';const previewPane=make('div');previewPane.className='designer-preview';const frameWrap=make('div'),frame=make('iframe');frame.id='certificate-designer-frame';frame.title='معاينة تصميم الشهادة الشهرية';frameWrap.append(frame);previewPane.append(frameWrap);layout.append(panel,previewPane);dialog.append(top,layout);
 const fields={};function field(key,title,type,options){const label=make('label',title),input=make(type==='select'?'select':'input');input.id='design-'+key;if(type==='select')for(const [value,text]of options)input.append(new Option(text,value));else input.type=type;label.append(input);panel.append(label);fields[key]=input;return input;}
 field('part','العنصر','select',Object.entries(parts).map(([key,p])=>[key,p.label]));field('font','نوع الخط','select',[['','الخط الأصلي'],...fonts.map(f=>[f,f])]);const size=field('size','حجم الخط (بكسل)','number');size.min=6;size.max=32;size.step=.5;
 field('color','لون الخط','color');field('align','المحاذاة','select',[['','الأصلية'],['right','يمين'],['center','وسط'],['left','يسار']]);field('bold','خط عريض','checkbox');
 for(const key of ['x','y']){const input=field(key,key==='x'?'أفقي (ملم)':'عمودي (ملم)','number');input.min=-20;input.max=20;input.step=.5;}
 const width=field('width','حجم الشعار (ملم)','number');width.min=8;width.max=30;width.step=.5;
 const arrows=make('div');arrows.className='designer-arrows';for(const [label,x,y]of [['↑',0,-.5],['→',.5,0],['↓',0,.5],['←',-.5,0]]){const b=make('button',label);b.type='button';b.setAttribute('aria-label','تحريك '+label+' نصف ملم');b.onclick=()=>{const p=state.parts[fields.part.value]||{};change({...p,x:clamp((p.x||0)+x),y:clamp((p.y||0)+y)});};arrows.append(b);}panel.append(arrows);
 const zoom=field('zoom','حجم المعاينة','select',[['0.5','٥٠٪'],['0.65','٦٥٪'],['0.8','٨٠٪'],['1','١٠٠٪']]);zoom.value='.65';zoom.value='0.65';zoom.onchange=()=>scale();
 const hint=make('p','اضغط على العنصر في الشهادة لتحديده، واسحبه أو حرّكه بالأسهم. المعاينة تستخدم بيانات نموذجية إذا لم تعرض شهادة بعد. لا تتغير أسماء الطلاب أو درجاتهم.');hint.className='designer-hint';panel.append(hint);
 const actions=make('div');actions.className='designer-actions';const buttons={};for(const [key,text]of [['undo','تراجع عن تعديل'],['resetPart','إعادة العنصر للأصل'],['reset','التصميم الأصلي'],['draft','حفظ مسودة'],['print','طباعة تجربة'],['publish','اعتماد التصميم'],['restore','استعادة التصميم السابق']]){const b=make('button',text);b.type='button';b.id='design-'+key;buttons[key]=b;actions.append(b);}const message=make('p');message.id='certificate-designer-message';message.setAttribute('role','status');dialog.append(actions,message);document.body.append(dialog);
 let config=null,state={parts:{}},data=null,dirty=false,history=[],busy=false,ready=false,timer=null,renderPromise=Promise.resolve(),sid=null,finishRender=null,renderVersion=0;
 const clamp=n=>Math.round(Math.min(20,Math.max(-20,n))*10)/10;
 function scale(){const z=Number(zoom.value);frame.style.transform='scale('+z+')';frameWrap.style.width=(1123*z)+'px';frameWrap.style.height=(805*z)+'px';}
 function controls(){const key=fields.part.value,p=state.parts[key]||{};fields.font.value=p.font||'';fields.size.value=p.size??parts[key].size;fields.color.value=p.color||'#173e43';fields.align.value=p.align||'';fields.bold.checked=p.bold??false;fields.x.value=p.x||0;fields.y.value=p.y||0;fields.width.value=p.width||18;for(const k of ['font','size','color','align','bold'])fields[k].disabled=key==='logo'||busy;fields.width.disabled=key!=='logo'||busy;buttons.undo.disabled=!history.length||busy;buttons.restore.disabled=!config?.previous||busy;}
 function highlight(){const doc=frame.contentDocument;if(!doc)return;for(const el of doc.querySelectorAll('[data-designer-selected]')){el.style.outline='';el.removeAttribute('data-designer-selected');}for(const el of doc.querySelectorAll('.certificate '+parts[fields.part.value].selector)){el.dataset.designerSelected='1';el.style.outline='none';}}
 fields.part.onchange=()=>{controls();highlight();};
 function change(next){history.push(structuredClone(state));if(history.length>40)history.shift();state.parts[fields.part.value]=next;state=cleanDesign(state);dirty=true;controls();schedule();}
 for(const key of ['font','size','color','align','bold','x','y','width'])fields[key].onchange=()=>{try{const next={...(state.parts[fields.part.value]||{})};if(fields[key].value===''&&['font','align'].includes(key))delete next[key];else next[key]=key==='bold'?fields[key].checked:['size','x','y','width'].includes(key)?Number(fields[key].value):fields[key].value;cleanDesign({parts:{[fields.part.value]:next}});change(next);}catch(e){message.textContent=e.message;controls();}};
 function checkLayout(){const doc=frame.contentDocument;let outside=false;for(const card of doc.querySelectorAll('.certificate')){const page=card.closest('.sheet').getBoundingClientRect(),center=page.left+page.width/2,right=card.getBoundingClientRect().left>=center,leftEdge=right?center:page.left,rightEdge=right?page.right:center;for(const el of [card,...Object.values(parts).flatMap(p=>[...card.querySelectorAll(p.selector)])]){const box=el.getBoundingClientRect();if(box.left<leftEdge-1||box.right>rightEdge+1||box.bottom>page.bottom+1||box.top<page.top-1)outside=true;}}return !outside;}
 function bindCanvas(){const doc=frame.contentDocument;for(const img of doc.images)img.draggable=false;doc.addEventListener('pointerdown',event=>{if(busy||event.button!==0)return;const key=Object.keys(parts).find(k=>event.target.closest?.('.certificate '+parts[k].selector));if(!key)return;event.preventDefault();fields.part.value=key;controls();highlight();const el=event.target.closest(parts[key].selector),startX=event.clientX,startY=event.clientY,original={...(state.parts[key]||{})};let moved=false,x=original.x||0,y=original.y||0;el.setPointerCapture(event.pointerId);
  const move=e=>{x=clamp((original.x||0)+(e.clientX-startX)/3.779527559);y=clamp((original.y||0)+(e.clientY-startY)/3.779527559);moved||=Math.abs(e.clientX-startX)+Math.abs(e.clientY-startY)>2;el.style.transform='translate('+x+'mm,'+y+'mm)';fields.x.value=x;fields.y.value=y;};
  const end=()=>{el.removeEventListener('pointermove',move);el.removeEventListener('pointerup',end);el.removeEventListener('pointercancel',end);if(moved)change({...original,x,y});};el.addEventListener('pointermove',move);el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);
 });highlight();}
 async function render(){clearTimeout(timer);finishRender?.();const version=++renderVersion;ready=false;buttons.publish.disabled=true;buttons.print.disabled=true;renderPromise=new Promise(resolve=>{finishRender=resolve;frame.onload=async()=>{const doc=frame.contentDocument;await doc.fonts.ready;await Promise.allSettled([...doc.images].map(i=>i.decode()));if(version!==renderVersion)return;bindCanvas();ready=true;const fits=checkLayout();buttons.publish.disabled=!fits||busy;buttons.print.disabled=busy;message.textContent=fits?(dirty?'تغييرات غير محفوظة. احفظ مسودة أو اعتمد التصميم.':'المعاينة جاهزة. الحفظ كمسودة لا يغيّر التصميم المستخدم للطباعة.'):'بعض العناصر تتجاوز الورقة؛ قلّل الحجم أو الإزاحة قبل الاعتماد.';finishRender=null;resolve();};frame.srcdoc=platformPrintDocument(builder({...data,designerSample:true,design:state,branding:config.branding,school:config.school}),config.branding);});await renderPromise;}
 function schedule(){ready=false;buttons.publish.disabled=true;buttons.print.disabled=true;clearTimeout(timer);timer=setTimeout(render,120);}
 function demo(kind){const names=['القرآن الكريم','التربية الإسلامية','اللغة العربية','اللغة الإنجليزية','الرياضيات','العلوم','الاجتماعيات','الحاسوب'];const cert={student:{name:'اسم الطالب / الطالبة',grade:'الرابع',section:'أ',number:'1234',fileNumber:'0042'},scheme:{maximum:40,labels:['المواظبة','الواجبات','الشفهي','التحريري'],limits:[5,10,5,20]},rows:names.map(name=>({name,values:[5,10,5,20],total:40,rating:'ممتاز'})),total:320,maximum:320,rating:'ممتاز',result:'ناجح',ranking:'الأول',level:'ممتاز',complete:true};if(kind==='mid'){
  cert.scheme={maximum:50,labels:['المحصلة الأولى','الاختبار الفصلي'],limits:[20,30]};
  cert.rows=names.map(name=>({name,values:[20,30],total:50,rating:'ممتاز'}));
  cert.total=cert.maximum=names.length*50;
  cert.ranking=null;
 }
 return {kind,month:'1',year:'٢٠٢٦–٢٠٢٧',certificates:[cert,structuredClone(cert)]};}
 async function open(){
  const kind=$('roster-kind').value;
  if(actor?.role!=='school_admin'||!designable(kind)||dialog.open||openButton.disabled)return;
  openButton.disabled=true;
  try{
   sid=actor.schoolId;
   const settings=await api('/api/schools/'+sid+'/certificate-design?kind='+kind);
   if(actor?.schoolId!==sid||actor.role!=='school_admin'||$('roster-kind').value!==kind)return;
   if(settings.kind!==kind)throw Error('تعذر تحميل تصميم الشهادة المطلوب. حدّث الصفحة وأعد المحاولة.');
   config=settings;
   title.textContent='مصمم '+certificateName(kind);
   frame.title='معاينة تصميم '+certificateName(kind);
   fields.part.querySelector('[value="period"]').textContent=kind==='mid'?'العام الدراسي':parts.period.label;
   state=structuredClone(config.draft);
   data=rosterReady&&lastData?.kind===kind&&lastSchoolId===sid?lastData:demo(kind);
   history=[];dirty=false;fields.part.value='school';dialog.showModal();scale();controls();await render();
  }catch(e){$('roster-message').textContent=e.message;}finally{openButton.disabled=false;}
 }
 openButton.onclick=open;globalThis.openCertificateDesigner=open;
 function mayClose(){return !busy&&(!dirty||confirm('يوجد تعديل تصميم غير محفوظ. إغلاق دون حفظ؟'));}close.onclick=()=>{if(mayClose())dialog.close();};dialog.addEventListener('cancel',e=>{if(!mayClose())e.preventDefault();});dialog.addEventListener('close',()=>{clearTimeout(timer);openButton.focus();});
 buttons.undo.onclick=()=>{if(history.length){state=history.pop();dirty=true;controls();schedule();}};
 buttons.resetPart.onclick=()=>{history.push(structuredClone(state));delete state.parts[fields.part.value];dirty=true;controls();schedule();};buttons.reset.onclick=()=>{history.push(structuredClone(state));state={parts:{}};dirty=true;controls();schedule();};
 function lock(value){busy=value;for(const b of dialog.querySelectorAll('button,input,select'))b.disabled=value;if(!value){controls();buttons.publish.disabled=!ready||!checkLayout();buttons.print.disabled=!ready;}}
 async function save(action){if(busy)return;if(action==='publish'&&(!ready||!checkLayout())){message.textContent='انتظر المعاينة وتأكد أن العناصر داخل الورقة قبل الاعتماد.';return;}if(action==='restore'&&dirty&&!confirm('استعادة التصميم المعتمد السابق وتجاهل التعديل غير المحفوظ؟'))return;lock(true);try{config=await api('/api/schools/'+sid+'/certificate-design',{method:'POST',body:{kind:config.kind,revision:config.revision,action,design:state}});state=structuredClone(config.draft);dirty=false;history=[];invalidateCertificatePreview();await render();message.textContent=action==='draft'?'حُفظت مسودة التصميم؛ الطباعة تستخدم التصميم المعتمد السابق.':'تم اعتماد التصميم. أعد عرض الشهادات لتظهر بالتنسيق المحفوظ.';}catch(e){message.textContent=e.message;}finally{lock(false);}}
 for(const action of ['draft','publish','restore'])buttons[action].onclick=()=>save(action);
 buttons.print.onclick=async()=>{if(!ready)return;try{await printCertificateDocument(frame);}catch(e){message.textContent=e.message;}};
})();
