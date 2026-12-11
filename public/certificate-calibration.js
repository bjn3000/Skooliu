'use strict';
const certificatePrintTemplates={'preparatory':'التمهيدي','1-6':'الأول إلى السادس','7-8':'السابع والثامن','10':'الأول الثانوي','12S':'الثاني الثانوي العلمي'};
function printCalibrationKey(){return 'skooliu.certificate-print.v1.'+actor.schoolId+'.'+actor.id;}
function cleanPrintCalibration(value){const result={};for(const template of Object.keys(certificatePrintTemplates)){result[template]={};for(const side of ['front','back']){const p=value?.[template]?.[side];result[template][side]={x:Number.isInteger(p?.x)&&Math.abs(p.x)<=20?p.x:0,y:Number.isInteger(p?.y)&&Math.abs(p.y)<=20?p.y:0,mode:template==='preparatory'||p?.mode==='page'?'page':'data'};}}return result;}
function readPrintCalibration(){try{return cleanPrintCalibration(JSON.parse(localStorage.getItem(printCalibrationKey())||'{}'));}catch{return cleanPrintCalibration({});}}
function applyPrintCalibration(doc,settings){for(const page of doc.querySelectorAll('.year-end-page')){const p=settings[page.dataset.template]?.[page.dataset.side]||{x:0,y:0,mode:'data'};for(const name of [...page.classList])if(name.startsWith('print-shift-'))page.classList.remove(name);const token=n=>(n<0?'m':'p')+Math.abs(n);page.classList.add('print-shift-'+p.mode,'print-shift-x-'+token(p.x),'print-shift-y-'+token(p.y));}}
globalThis.mountCertificateCalibration=function(frame){
 const doc=frame?.contentDocument;if(!doc?.querySelector('.year-end-page'))return;
 const old=frame.previousElementSibling;if(old?.classList.contains('certificate-calibration'))old.remove();
 let draft=readPrintCalibration();applyPrintCalibration(doc,draft);const templates=[...new Set([...doc.querySelectorAll('.year-end-page')].map(p=>p.dataset.template))];
 const panel=document.createElement('details');panel.className='certificate-calibration';panel.innerHTML='<summary>خيارات الطباعة وضبط الموضع</summary><div class="calibration-toolbar"><div class="calibration-controls"><label class="calibration-template">القالب<select data-print-template>'+templates.map(t=>'<option value="'+t+'">'+certificatePrintTemplates[t]+'</option>').join('')+'</select></label><label class="calibration-side">الجهة<select data-print-side><option value="front">الوجه</option><option value="back">الخلف</option><option value="both">الوجهان</option></select><span class="calibration-fixed" data-fixed-side hidden>وجه واحد</span></label><label class="calibration-mode">التحريك<select data-print-mode><option value="data">البيانات فقط</option><option value="page">القالب والبيانات</option></select><span class="calibration-fixed" data-fixed-mode hidden>القالب والبيانات</span></label><label class="calibration-axis" title="بالملليمتر: موجب لليمين، سالب لليسار">أفقي<input data-print-x type="text" dir="ltr" readonly aria-readonly="true" aria-label="الإزاحة الأفقية بالملليمتر"></label><label class="calibration-axis" title="بالملليمتر: موجب للأسفل، سالب للأعلى">رأسي<input data-print-y type="text" dir="ltr" readonly aria-readonly="true" aria-label="الإزاحة الرأسية بالملليمتر"></label></div><div class="calibration-buttons"><button type="button" data-print-reset title="إعادة موضع القالب المختار إلى الصفر">إعادة الوضع الأصلي</button><button type="button" data-print-save>حفظ ضبط الطباعة</button></div><div class="calibration-keypad" role="group" aria-label="تحريك الطباعة بنصف ملليمتر"><button type="button" data-nudge="up" aria-label="أعلى نصف ملليمتر" title="أعلى ٠٫٥ مم">↑</button><button type="button" data-nudge="left" aria-label="يسار نصف ملليمتر" title="يسار ٠٫٥ مم">←</button><button type="button" data-nudge="down" aria-label="أسفل نصف ملليمتر" title="أسفل ٠٫٥ مم">↓</button><button type="button" data-nudge="right" aria-label="يمين نصف ملليمتر" title="يمين ٠٫٥ مم">→</button></div></div><p data-print-status role="status"></p>';
 const toolbar=panel.querySelector('.calibration-toolbar'),buttons=panel.querySelector('.calibration-buttons');toolbar.append(panel.querySelector('.calibration-keypad'),buttons);buttons.append(panel.querySelector('[data-print-save]'),panel.querySelector('[data-print-reset]'));
 frame.before(panel);const get=q=>panel.querySelector(q),template=get('[data-print-template]'),side=get('[data-print-side]'),mode=get('[data-print-mode]'),x=get('[data-print-x]'),y=get('[data-print-y]'),status=get('[data-print-status]');
 panel.open=true;
 panel.querySelector('summary').textContent='خيارات الطباعة وضبط الموضع — ٠٫٥ مم';
 const outputLabel=document.createElement('label');outputLabel.className='calibration-content';outputLabel.textContent='محتوى الطباعة';
 const output=document.createElement('select');output.dataset.printContent='';
 output.add(new Option('البيانات فقط','data'));
 output.add(new Option('القالب والبيانات','full'));
 const outputKey=printCalibrationKey()+'.content';
 try{output.value=localStorage.getItem(outputKey)==='full'?'full':'data';}catch{output.value='data';}
 const onlyPreparatory=templates.every(t=>t==='preparatory');if(onlyPreparatory){output.value='full';output.disabled=true;const sideSelect=panel.querySelector('[data-print-side]');sideSelect.value='front';sideSelect.disabled=true;}
 const applyOutput=()=>doc.body.classList.toggle('certificate-data-only',output.value==='data');
 applyOutput();outputLabel.append(output);if(onlyPreparatory){output.hidden=true;const fixed=document.createElement('span');fixed.className='calibration-fixed';fixed.textContent='القالب والبيانات';fixed.title='شهادة التمهيدي تطبع القالب مع البيانات دائمًا';outputLabel.append(fixed);}panel.querySelector('.calibration-controls').prepend(outputLabel);
 output.onchange=()=>{applyOutput();try{localStorage.setItem(outputKey,output.value);status.textContent='تم حفظ محتوى الطباعة. المعاينة تطابق ما سيُطبع.';}catch{status.textContent='المعاينة محدّثة؛ تعذر حفظ الخيار لهذا المتصفح.';}};
 const sync=()=>{const prep=template.value==='preparatory';if(prep)side.value='front';side.disabled=prep;side.hidden=prep;get('[data-fixed-side]').hidden=!prep;mode.disabled=prep;mode.hidden=prep;get('[data-fixed-mode]').hidden=!prep;const p=draft[template.value][side.value==='both'?'front':side.value];x.value=p.x/2;y.value=p.y/2;mode.value=prep?'page':p.mode;};
 const update=()=>{const xx=Number(x.value),yy=Number(y.value);if(x.value===''||y.value===''||!Number.isFinite(xx)||!Number.isFinite(yy)||Math.abs(xx)>10||Math.abs(yy)>10||!Number.isInteger(xx*2)||!Number.isInteger(yy*2)){status.textContent='أدخل إزاحة بين −١٠ و١٠ مم بخطوة نصف ملليمتر.';return false;}for(const s of side.value==='both'?['front','back']:[side.value])draft[template.value][s]={x:xx*2,y:yy*2,mode:mode.value};applyPrintCalibration(doc,draft);status.textContent='المعاينة محدّثة؛ احفظ للاحتفاظ بالموضع.';return true;};
 template.onchange=sync;side.onchange=sync;x.onchange=update;y.onchange=update;mode.onchange=update;
 for(const b of panel.querySelectorAll('[data-nudge]'))b.onclick=()=>{const direction=b.dataset.nudge,field=['right','left'].includes(direction)?x:y,delta=['right','down'].includes(direction)?.5:-.5;field.value=Math.max(-10,Math.min(10,(Number(field.value)||0)+delta));update();};
 get('[data-print-reset]').onclick=()=>{x.value=0;y.value=0;mode.value=template.value==='preparatory'?'page':'data';update();};get('[data-print-save]').onclick=()=>{if(!update())return;try{localStorage.setItem(printCalibrationKey(),JSON.stringify(draft));status.textContent='تم حفظ ضبط الطباعة.';}catch{status.textContent='تعذر الحفظ في المتصفح؛ الضبط الحالي يعمل لهذه المعاينة فقط.';}};sync();
};
const originalShowCalibratedCertificates=showCertificates;showCertificates=async function(){await originalShowCalibratedCertificates();if(rosterReady&&$('roster-kind').value==='final')mountCertificateCalibration($('roster-preview'));};

// Fine adjustments are presentation-only, scoped to this user/school/browser.
// They never call a student, mark or archive write endpoint.
function printPartKey(){return printCalibrationKey()+'.parts.v2';}
function defaultPrintParts(){return {'10':{front:{'row:11':{x:0,y:6}}}};}
function cleanPrintParts(value){
 const result=defaultPrintParts();
 for(const template of Object.keys(certificatePrintTemplates))for(const side of ['front','back']){
  const source=value?.[template]?.[side];if(!source||typeof source!=='object')continue;
  const target=(result[template]??={})[side]??={};
  for(const [key,p]of Object.entries(source).slice(0,400)){
   if(!/^(group:(header|identity|marks|summary|official)|row:\d{1,2}|column:\d{1,2}|cell:[\w.-]{1,100}|spacing:(row|column))$/.test(key))continue;
   const limit=key.startsWith('spacing:')?4:20;
   if(p&&Number.isInteger(p.x)&&Number.isInteger(p.y)&&Math.abs(p.x)<=limit&&Math.abs(p.y)<=limit)target[key]={x:p.x,y:p.y};
  }
 }
 return result;
}
function readPrintParts(){try{return cleanPrintParts(JSON.parse(localStorage.getItem(printPartKey())||'{}'));}catch{return defaultPrintParts();}}
function applyPrintParts(doc,settings){
 for(const page of doc.querySelectorAll('.year-end-page')){
  const saved=settings[page.dataset.template]?.[page.dataset.side]||{};
  for(const field of page.querySelectorAll('[data-cal-key]')){
   let x=0,y=0;const keys=['group:'+field.dataset.calGroup,'cell:'+field.dataset.calKey];
   if(field.hasAttribute('data-cal-row'))keys.push('row:'+field.dataset.calRow);
   if(field.hasAttribute('data-cal-col'))keys.push('column:'+field.dataset.calCol);
   for(const key of keys){x+=saved[key]?.x||0;y+=saved[key]?.y||0;}
   if(field.hasAttribute('data-cal-row'))y+=(saved['spacing:row']?.y||0)*Number(field.dataset.calRow);
   if(field.hasAttribute('data-cal-col'))x+=(saved['spacing:column']?.x||0)*Number(field.dataset.calCol);
   for(const c of [...field.classList])if(c.startsWith('part-x-')||c.startsWith('part-y-'))field.classList.remove(c);
   const token=n=>(n<0?'m':'p')+Math.abs(n);
   field.classList.add('part-x-'+token(x),'part-y-'+token(y));
  }
 }
}
const mountWholeCertificateCalibration=globalThis.mountCertificateCalibration;
globalThis.mountCertificateCalibration=function(frame){
 mountWholeCertificateCalibration(frame);
 const doc=frame?.contentDocument,panel=frame?.previousElementSibling;
 if(!panel?.classList.contains('certificate-calibration')||!doc?.querySelector('[data-cal-key]'))return;
 let draft=readPrintParts();applyPrintParts(doc,draft);
 const get=q=>panel.querySelector(q),template=get('[data-print-template]'),side=get('[data-print-side]'),mode=get('[data-print-mode]'),x=get('[data-print-x]'),y=get('[data-print-y]'),status=get('[data-print-status]');
 const label=document.createElement('label');label.className='calibration-scope';label.append('نطاق التحريك');
 const scope=document.createElement('select');scope.dataset.printScope='';
 for(const [value,title]of [['whole','كل البيانات / القالب'],['group','جزء من الشهادة'],['row','صف مادة'],['column','عمود'],['cell','خانة واحدة'],['row-spacing','تباعد الصفوف'],['column-spacing','تباعد الأعمدة']])scope.add(new Option(title,value));
 label.append(scope);
 const targetLabel=document.createElement('label');targetLabel.className='calibration-target';targetLabel.append('المحدد');
 const target=document.createElement('select');target.dataset.printTarget='';targetLabel.append(target);
 get('.calibration-controls').prepend(label,targetLabel);
 const hint=document.createElement('p');hint.className='calibration-scope-hint';hint.textContent='ضبط الطباعة فقط؛ يحفظ لهذا القالب في هذا المتصفح والحساب. لا يغيّر البيانات.';panel.append(hint);
 const groupNames={header:'بيانات المدرسة والسنة',identity:'بيانات الطالب',marks:'درجات المواد',summary:'المجموع والنتيجة',official:'المربون والتصديقات والملاحظات'};
 const selectedSides=()=>side.value==='both'?['front','back']:[side.value];
 const fields=()=>[...doc.querySelectorAll('.year-end-page')].filter(p=>p.dataset.template===template.value&&selectedSides().includes(p.dataset.side)).flatMap(p=>[...p.querySelectorAll('[data-cal-key]')]);
 const key=()=>scope.value==='row-spacing'?'spacing:row':scope.value==='column-spacing'?'spacing:column':scope.value+':'+target.value;
 function selected(f){return scope.value==='whole'||scope.value==='group'&&f.dataset.calGroup===target.value||scope.value==='row'&&f.dataset.calRow===target.value||scope.value==='column'&&f.dataset.calCol===target.value||scope.value==='cell'&&f.dataset.calKey===target.value||(scope.value.endsWith('-spacing')&&f.dataset.calGroup==='marks');}
 function highlight(){for(const f of doc.querySelectorAll('.calibration-selected'))f.classList.remove('calibration-selected');if(scope.value!=='whole')for(const f of fields().filter(selected))f.classList.add('calibration-selected');}
 function readValues(){
  if(scope.value==='whole')return;
  const p=draft[template.value]?.[selectedSides()[0]]?.[key()]||{x:0,y:0};x.value=p.x/2;y.value=p.y/2;highlight();
 }
 const oldSide=side.onchange,oldTemplate=template.onchange,oldSave=get('[data-print-save]').onclick,oldReset=get('[data-print-reset]').onclick;
 function refresh(){
  const keep=target.value,options=new Map();
  for(const f of fields()){
   if(scope.value==='group')options.set(f.dataset.calGroup,groupNames[f.dataset.calGroup]||f.dataset.calGroup);
   if(scope.value==='row'&&f.hasAttribute('data-cal-row'))options.set(f.dataset.calRow,(Number(f.dataset.calRow)+1)+' — '+f.dataset.calSubject);
   if(scope.value==='column'&&f.hasAttribute('data-cal-col'))options.set(f.dataset.calCol,f.dataset.calColumn);
   if(scope.value==='cell')options.set(f.dataset.calKey,f.dataset.calLabel);
  }
  target.replaceChildren();for(const [value,title]of options)target.add(new Option(title,value));if(options.has(keep))target.value=keep;
  const whole=scope.value==='whole',spacing=scope.value.endsWith('-spacing');targetLabel.hidden=whole||spacing;
  mode.closest('label').hidden=!whole;
  get('[data-print-reset]').textContent=whole?'إعادة الوضع الأصلي':'إعادة المحدد للأصل';
  const unavailable=!whole&&(spacing?!fields().some(f=>f.hasAttribute('data-cal-row')):!options.size);
  for(const b of panel.querySelectorAll('[data-nudge]'))b.disabled=unavailable||(scope.value==='row-spacing'&&['left','right'].includes(b.dataset.nudge))||(scope.value==='column-spacing'&&['up','down'].includes(b.dataset.nudge));
  if(whole)oldSide();else readValues();highlight();
  status.textContent=unavailable?'لا توجد خانات من هذا النوع في الجهة المختارة.':spacing?'غيّر المسافة بين السطور أو الأعمدة بنصف ملليمتر؛ أول سطر أو عمود يبقى ثابتًا.':'حدّد الجزء ثم حرّكه بالأسهم؛ احفظ عند الانتهاء.';
 }
 scope.onchange=refresh;target.onchange=readValues;side.onchange=()=>{oldSide();refresh();};template.onchange=()=>{oldTemplate();refresh();};
 function savePart(xx,yy){
  for(const s of selectedSides())((draft[template.value]??={})[s]??={})[key()]={x:xx,y:yy};
  applyPrintParts(doc,draft);readValues();status.textContent='المعاينة محدّثة؛ احفظ للاحتفاظ بضبط المحدد.';
 }
 for(const b of panel.querySelectorAll('[data-nudge]')){
  const old=b.onclick;b.onclick=()=>{
   if(scope.value==='whole'){old();return;}
   if(b.disabled)return;const limit=scope.value.endsWith('-spacing')?4:20;
   let xx=Math.round(Number(x.value)*2)||0,yy=Math.round(Number(y.value)*2)||0;
   if(b.dataset.nudge==='right')xx++;if(b.dataset.nudge==='left')xx--;if(b.dataset.nudge==='down')yy++;if(b.dataset.nudge==='up')yy--;
   savePart(Math.max(-limit,Math.min(limit,xx)),Math.max(-limit,Math.min(limit,yy)));
  };
 }
 get('[data-print-save]').onclick=()=>{
  if(scope.value!=='whole')oldSide();oldSave();if(scope.value!=='whole')readValues();
  try{localStorage.setItem(printPartKey(),JSON.stringify(draft));status.textContent='تم حفظ ضبط الطباعة لهذا القالب في المتصفح الحالي؛ بيانات الشهادة لم تتغير.';}catch{status.textContent='تعمل المعاينة الحالية، لكن تعذر حفظ ضبط الأجزاء في المتصفح.';}
 };
 get('[data-print-reset]').onclick=()=>{
  if(scope.value==='whole'){oldReset();for(const s of selectedSides())(draft[template.value]??={})[s]=structuredClone(defaultPrintParts()[template.value]?.[s]||{});applyPrintParts(doc,draft);return;}
  const p=defaultPrintParts()[template.value]?.[selectedSides()[0]]?.[key()]||{x:0,y:0};savePart(p.x,p.y);
 };
 // Clicking printed content selects it without changing its value.
 doc.addEventListener('click',event=>{const f=event.target.closest?.('[data-cal-key]');if(!f)return;const page=f.closest('.year-end-page');template.value=page.dataset.template;side.value=page.dataset.side;oldTemplate();scope.value='cell';refresh();target.value=f.dataset.calKey;readValues();});
 refresh();
};
