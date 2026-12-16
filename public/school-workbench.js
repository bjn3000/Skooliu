import {readState,updateState} from './school-workbench-store.js';
const $=id=>document.getElementById(id),clone=value=>structuredClone(value),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const labels={nameParts:'الاسم',gender:'الجنس',birth_date:'تاريخ الميلاد',birth_place:'مكان الميلاد',phone:'الهاتف',phone2:'الهاتف الثاني',address:'العنوان',active:'نشط',section_id:'الصف والشعبة',file_number:'رقم الملف',form_number:'الاستمارة'};
let state=null,csrf='',actor=null,workspace=null,online=false,busy=false,owned=false,view='students',serial=Promise.resolve(),editingName=null,pendingWrites=0;
const note=(text,error=false)=>{$('message').textContent=text;$('message').classList.toggle('error',error);};
const root=()=>'/api/schools/'+state.snapshot.scope.schoolId;
const scopeOf=s=>{const {schoolId,branchId,periodId,userId}=s.snapshot.scope;return {schoolId,branchId,periodId,userId};};
const sheetKey=()=>JSON.stringify([$('kind').value,$('period').value,$('section').value,$('subject').value]);
function write(change){if(!owned)return Promise.reject(new Error('هذه البيانات مفتوحة في نافذة أخرى'));pendingWrites++;const next=serial.then(()=>updateState(change));serial=next.catch(()=>{});return next.then(value=>{state=value;status();return value;}).finally(()=>pendingWrites--);}
window.addEventListener('beforeunload',event=>{if(pendingWrites){event.preventDefault();event.returnValue='';}});
async function request(path,{method='GET',body}={}){
 const response=await fetch(path,{method,credentials:'same-origin',cache:'no-store',headers:{...(body?{'Content-Type':'application/json'}:{}),...(csrf?{'X-CSRF-Token':csrf}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
 const data=await response.json();if(!response.ok){const error=new Error(data.error||'تعذر الاتصال بالموقع');error.status=response.status;error.code=data.code;throw error;}return data;
}
function locked(){return !owned||localStorage.getItem('skooliu-offline-locked')==='1'||(state&&Date.now()>Date.parse(state.validUntil));}
function showLock(reason){$('setup').hidden=true;$('workbench').hidden=true;$('locked').hidden=false;$('lock-reason').textContent=reason;}
function status(){
 if(!state)return;
 const ops=state.operations,waiting=ops.filter(o=>o.state==='pending').length,problems=ops.filter(o=>['conflict','rejected'].includes(o.state)).length,drafts=Object.values(state.drafts).filter(d=>!d.queuedId).length,ack=ops.some(o=>o.state==='acknowledged');
 $('counts').textContent=`${waiting} بانتظار المزامنة · ${problems} تحتاج مراجعة · ${drafts} مسودة درجات على الجهاز`;
 $('connection').textContent=busy?'جارٍ المزامنة…':!online?'يعمل على الجهاز دون اتصال':waiting||problems||ack?'متصل — توجد تعديلات محلية':drafts?'متصل — مسودات درجات محفوظة على الجهاز':'متزامن مع الموقع';
 $('sync-now').disabled=busy||!owned;$('review').textContent=problems?'مراجعة التعديلات ('+problems+')':'مراجعة التعديلات';$('remove').disabled=busy||ops.length>0||Object.keys(state.drafts).length>0;
}
async function session(){
 const me=await request('/api/me');actor=me.actor;csrf=me.csrf;
 if(actor.role!=='school_admin'){localStorage.setItem('skooliu-offline-locked','1');throw new Error('العمل دون اتصال متاح حاليًا لحساب مدير النظام');}
 const data=await request('/api/workspace');workspace=data.context;
 if(!workspace)throw new Error('اختر الفرع والعام الدراسي من البرنامج المدرسي أولًا');
 if(state){const scope=state.snapshot.scope;if(actor.id!==scope.userId||actor.schoolId!==scope.schoolId){localStorage.setItem('skooliu-offline-locked','1');throw new Error('بيانات هذا الجهاز تخص حسابًا آخر. سجّل الدخول بالحساب الذي جهّز الجهاز.');}if(workspace.branchId!==scope.branchId||workspace.periodId!==scope.periodId)throw new Error('اختر فرع '+scope.branch.name+' والعام '+scope.period+' في البرنامج المدرسي ثم أعد المزامنة');}
 online=true;return me;
}
async function workerReady(){
 if(!isSecureContext||!navigator.serviceWorker)throw new Error('يلزم فتح رابط المدرسة المشفر في Edge أو Chrome');
 await navigator.serviceWorker.register('/school-app-sw.js',{scope:'/',updateViaCache:'none'});
 await navigator.serviceWorker.ready;
 for(let i=0;i<12;i++){
  const registration=await navigator.serviceWorker.getRegistration('/');
  const ready=await new Promise(resolve=>{const channel=new MessageChannel(),timer=setTimeout(()=>resolve(false),500);channel.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data?.workbench===1);};registration?.active?.postMessage({type:'OFFLINE_CAPABILITIES'},[channel.port2]);});
  if(ready)return;await new Promise(r=>setTimeout(r,400));
 }
 throw new Error('لم يكتمل تجهيز ملفات العمل دون اتصال. أعد المحاولة والإنترنت متصل');
}
async function prepare(){
 $('prepare').disabled=true;note('جارٍ تجهيز بيانات الفرع والسنة على الجهاز…');
 try{await session();await workerReady();const sid=actor.schoolId;const device=await request('/api/schools/'+sid+'/offline-devices',{method:'POST',body:{label:'تطبيق المدرسة على هذا الجهاز'}});const snapshot=await request('/api/schools/'+sid+'/offline-snapshot?deviceId='+encodeURIComponent(device.id));
  await navigator.storage?.persist?.();await write(old=>{if(old)throw new Error('هذا الجهاز مجهز بالفعل؛ لا تُستبدل تعديلاته');return {deviceId:device.id,snapshot:snapshot.data,version:snapshot.version,validUntil:snapshot.validUntil,lastSync:snapshot.checkedAt,operations:[],drafts:{}};});
  localStorage.removeItem('skooliu-offline-locked');show();note('الجهاز جاهز. بيانات الطلاب تحفظ تلقائيًا، والدرجات تبقى مسودة على الجهاز حتى تضغط حفظ واعتماد.');
 }catch(error){note(error.message,true);}finally{$('prepare').disabled=false;}
}
function operationKey(op){return op.type==='student'?JSON.stringify(['student',op.studentId,op.field]):op.sheet;}
function blocked(key){return state?.operations.some(o=>operationKey(o.operation)===key&&['conflict','rejected'].includes(o.state));}
function projectedStudents(){const students=clone(state.snapshot.students);const map=new Map(students.map(s=>[s.id,s]));for(const entry of state.operations){const op=entry.operation;if(op.type==='student'){const s=map.get(op.studentId);if(s){s.values[op.field]=clone(op.value);if(op.field==='nameParts')s.name=op.value.filter(Boolean).join(' ');}}}return students;}
function sectionLabel(id){const s=state.snapshot.sections.find(s=>s.id===id);return s?classLabels.grade(s.grade??'—')+' / '+classLabels.section(s.name):'—';}
function options(select,rows,old=select.value){select.replaceChildren();for(const [value,label] of rows)select.add(new Option(label,value));if(rows.some(r=>r[0]===old))select.value=old;}
function show(){
 if(!state)return;if(locked()){showLock(!owned?'هذه المساحة مفتوحة في نافذة أخرى. أغلقها هناك ثم أعد فتح هذه النافذة.':'يلزم الاتصال وتسجيل الدخول مجددًا لفتح البيانات المحلية؛ تعديلاتك محفوظة.');return;}
 $('locked').hidden=true;$('setup').hidden=true;$('workbench').hidden=false;const s=state.snapshot.scope;$('scope').textContent=s.school+' · الفرع '+s.branch.number+' · '+s.period+' · '+s.actor;
 const sections=[...state.snapshot.sections].sort((a,b)=>(parseInt(a.grade)||0)-(parseInt(b.grade)||0)||String(a.grade).localeCompare(String(b.grade))||a.name.localeCompare(b.name,'ar'));
 options($('section'),[...(view==='students'?[['','جميع الصفوف']]:[]),...sections.map(s=>[s.id,classLabels.grade(s.grade??'—')+' / '+classLabels.section(s.name)])]);filters();render();status();
}
function filters(){
 $('grade-filters').hidden=view!=='grades';$('save-grades').hidden=view!=='grades';$('students-tab').setAttribute('aria-pressed',String(view==='students'));$('grades-tab').setAttribute('aria-pressed',String(view==='grades'));
 if(view!=='grades')return;
 const section=state.snapshot.sections.find(s=>s.id===$('section').value),kind=$('kind').value;
 options($('period'),(kind==='monthly'?(section?.months||[]):['1','2']).map(m=>[m,(kind==='monthly'?'شهر ':'فصل ')+m]));
 const ids=new Set(projectedStudents().filter(s=>s.values.section_id===section?.id&&s.values.active).map(s=>s.enrollmentId));const subjects=new Map();
 for(const subject of state.snapshot.subjects)if(ids.has(subject.enrollmentId)&&(kind!=='term'||subject.kind===1))subjects.set(subject.name,subject);
 for(const doc of Object.values(state.drafts))if(doc.sectionId===section?.id&&doc.kind===kind&&!subjects.has(doc.subject))subjects.set(doc.subject,state.snapshot.subjects.find(s=>s.name===doc.subject)||{name:doc.subject});
 options($('subject'),[...subjects.values()].sort((a,b)=>(a.number??999)-(b.number??999)).map(s=>[s.name,(s.number??'—')+' — '+s.name]));
}
function makeTable(headings){const table=document.createElement('table'),head=table.createTHead().insertRow();for(const label of headings){const th=document.createElement('th');th.textContent=label;head.append(th);}table.createTBody();return table;}
function studentFilter(){
 const q=normalizeStudentName($('search').value);
 return student=>!q||normalizeStudentName(student.name).includes(q)||normalizeStudentName(student.values.file_number).includes(q);
}
function render(){if(!state||locked())return;if(view==='students')renderStudents();else renderGrades();}
async function queueStudent(id,field,value){
 if(locked())throw new Error('افتح بيانات الجهاز قبل التعديل');
 await write(s=>{const students=clone(s.snapshot.students),map=new Map(students.map(r=>[r.id,r]));for(const e of s.operations)if(e.operation.type==='student'&&map.has(e.operation.studentId))map.get(e.operation.studentId).values[e.operation.field]=clone(e.operation.value);const student=map.get(id);if(!student)throw new Error('الطالب غير موجود في نسخة الجهاز');const base=clone(student.values[field]);if(same(base,value))return s;
  const operation={id:crypto.randomUUID(),type:'student',scope:scopeOf(s),studentId:id,enrollmentId:student.enrollmentId,field,base,value:clone(value)};const key=operationKey(operation);
  if(s.operations.some(e=>operationKey(e.operation)===key&&['conflict','rejected'].includes(e.state)))throw new Error('راجع تعارض هذه الخانة أولًا');
  const previous=s.operations.findLast(e=>operationKey(e.operation)===key&&e.state==='pending'&&!e.attempted);
  if(previous)previous.operation.value=clone(value);else s.operations.push({operation,state:'pending',attempted:false});return s;
 });note('حُفظ التعديل على الجهاز؛ سيؤكد الموقع استلامه عند المزامنة.');void synchronize();
}
function renderStudents(){
 const matches=studentFilter();
 const headings=['م','رقم الملف','الاستمارة','الطالب','الصف والشعبة','الجنس','نشط','الهاتف','الهاتف الثاني','تاريخ الميلاد','مكان الميلاد','العنوان'],table=makeTable(headings);
 const rows=projectedStudents().filter(s=>(!$('section').value||s.values.section_id===$('section').value)&&matches(s));
 rows.forEach((student,index)=>{
  const tr=table.tBodies[0].insertRow();tr.dataset.student=student.id;tr.insertCell().textContent=index+1;
  const field=(name,type='text')=>{const td=tr.insertCell(),key=JSON.stringify(['student',student.id,name]),input=type==='select'?document.createElement('select'):document.createElement('input');input.dataset.field=name;
   if(type==='select'){const choices=name==='section_id'?state.snapshot.sections.map(s=>[s.id,sectionLabel(s.id)]):name==='gender'?[['male','ذكر'],['female','أنثى']]:[['true','نشط'],['false','غير نشط']];options(input,choices,String(student.values[name]));}
   else{input.type='text';input.value=student.values[name]??'';input.autocomplete='off';if(name==='file_number'||name==='form_number')input.className='short';if(name==='address')input.className='address';input.onfocus=()=>input.select();}
   input.setAttribute('aria-label',labels[name]+' — '+student.name);input.disabled=blocked(key)||(['section_id','file_number','form_number'].includes(name)&&!student.enrollmentId);
   if(state.operations.some(e=>operationKey(e.operation)===key))input.classList.add('pending');
   input.onchange=async()=>{try{await queueStudent(student.id,name,name==='active'?input.value==='true':input.value.trim());input.classList.add('pending');}catch(error){input.classList.add('cell-error');note('لم يُحفظ: '+error.message,true);}};td.append(input);
  };
  field('file_number');field('form_number');const name=tr.insertCell();name.append(document.createTextNode(student.name));const edit=document.createElement('button');edit.type='button';edit.className='name-button';edit.textContent='تعديل';edit.onclick=()=>openName(student);edit.disabled=blocked(JSON.stringify(['student',student.id,'nameParts']));name.append(edit);
  field('section_id','select');field('gender','select');field('active','select');for(const key of ['phone','phone2','birth_date','birth_place','address'])field(key);
 });$('grid').replaceChildren(table);$('grid-note').textContent=rows.length+' طالب · التعديل يحفظ على الجهاز عند مغادرة الخانة';
}
function openName(student){editingName=student;$('old-name').textContent='الاسم الحالي: '+student.name;$('name-fields').replaceChildren();['اسم الطالب','الأب','الجد','الجد الثاني','اللقب'].forEach((title,i)=>{const label=document.createElement('label');label.textContent=title;const input=document.createElement('input');input.value=student.values.nameParts?.[i]||'';input.required=i<2;input.maxLength=80;label.append(input);$('name-fields').append(label);});$('name-dialog').showModal();}
function gradeData(){
 const kind=$('kind').value,key=$('period').value,sectionId=$('section').value,subject=$('subject').value,section=state.snapshot.sections.find(s=>s.id===sectionId),sheet=sheetKey();
 const subjects=new Set(state.snapshot.subjects.filter(s=>s.name===subject&&(kind!=='term'||s.kind===1)).map(s=>s.enrollmentId));
 const students=projectedStudents().filter(s=>s.values.active&&s.values.section_id===sectionId&&subjects.has(s.enrollmentId)).sort((a,b)=>a.name.localeCompare(b.name,'ar'));
 const existing=state.snapshot.drafts.filter(r=>r.kind===kind&&r.key===key&&r.rows.some(row=>row.subjectName===subject&&students.some(s=>s.enrollmentId===row.enrollmentId)));
 const existingRequest=existing.length===1?existing[0]:null,doc=state.drafts[sheet];
 let problem=!section?.scheme?'رمز الصف أو آلية الدرجات غير متاح':kind==='term'&&section.scheme.maximum===50?'هذا الصف يعتمد المحصلات الشهرية ولا يستخدم اختبار فصل منفصل':existing.length>1?'توجد مسودات متعددة؛ راجعها في البرنامج المدرسي':existingRequest&&(existingRequest.owner!==state.snapshot.scope.userId||existingRequest.submitted)?'توجد مسودة مرسلة أو تخص مستخدمًا آخر؛ راجعها في البرنامج المدرسي':existingRequest&&existingRequest.rows.some(r=>r.subjectName!==subject||!students.some(s=>s.enrollmentId===r.enrollmentId))?'طلب الدرجات مجمّع لعدة مواد أو صفوف؛ استكمله في البرنامج المدرسي':'';
 if(!problem&&doc&&Object.keys(doc.rows).some(id=>!students.some(s=>s.enrollmentId===id)))problem='تغيّرت شعبة أو حالة طالب له درجات في المسودة المحلية. الدرجات محفوظة؛ راجع بيانات الطالب قبل اعتماد المسودة.';
 const queued=state.operations.some(e=>e.operation.type==='marks'&&e.operation.sheet===sheet);
 const source=kind==='monthly'?state.snapshot.monthly:state.snapshot.term;
 const rows=students.map(student=>{const official=source.find(m=>m.enrollmentId===student.enrollmentId&&m.subject===subject&&m.key===key),base=clone(official?.values||(kind==='monthly'?[null,null,null,null]:[null]));const draft=existingRequest?.rows.find(r=>r.enrollmentId===student.enrollmentId&&r.subjectName===subject);const local=doc?.rows?.[student.enrollmentId];return {student,enrollmentId:student.enrollmentId,sectionId,subjectName:subject,base:clone(local?.base||base),values:clone(local?.values||draft?.after||base)};});
 return {kind,key,sectionId,subject,section,sheet,existingRequest,doc,problem,queued,rows,limits:kind==='monthly'?(section?.scheme?.limits||[]):[30],labels:kind==='monthly'?(section?.scheme?.labels||[]):['اختبار الفصل']};
}
function renderGrades(){
 const matches=studentFilter();
 const data=gradeData(),table=makeTable(['م','رقم الملف','الطالب','الصف',...data.labels,'المجموع']);
 $('save-grades').disabled=!!data.problem||data.queued||!data.rows.length;
 $('grid-note').textContent=data.problem||(data.queued?'حُفظ طلب الاعتماد على الجهاز؛ ينتظر تأكيد الموقع. راجع التعديلات إذا ظهر تعارض.':'الكتابة تحفظ مسودة على الجهاز. اضغط «حفظ واعتماد» لإرسالها تلقائيًا عند توفر الاتصال.');
 data.rows.filter(row=>matches(row.student)).forEach((row,index)=>{const tr=table.tBodies[0].insertRow();tr.dataset.enrollment=row.enrollmentId;for(const value of [index+1,row.student.values.file_number,row.student.name,sectionLabel(data.sectionId)])tr.insertCell().textContent=value??'';
  row.values.forEach((value,i)=>{const input=document.createElement('input');input.type='text';input.inputMode='numeric';input.autocomplete='off';input.className='mark';input.value=value??'';input.dataset.index=i;input.setAttribute('aria-label',row.student.name+' — '+data.labels[i]);input.disabled=!!data.problem||data.queued;input.onfocus=()=>input.select();if(data.doc?.rows[row.enrollmentId]||data.existingRequest)input.classList.add('draft');
   input.oninput=async()=>{const text=input.value.replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632));if(text!==''&&(!/^\d+$/.test(text)||Number(text)>data.limits[i])){input.value=row.values[i]??'';note('الدرجة من صفر إلى '+data.limits[i]+' فقط',true);return;}input.value=text;row.values[i]=text===''?null:Number(text);try{await write(s=>{if(s.operations.some(e=>e.operation.sheet===data.sheet))throw new Error('انتظر تأكيد طلب الاعتماد');const doc=s.drafts[data.sheet]??={kind:data.kind,key:data.key,sectionId:data.sectionId,subject:data.subject,requestId:data.existingRequest?.id,requestRevision:data.existingRequest?.revision,rows:{}};doc.rows[row.enrollmentId]={base:clone(doc.rows[row.enrollmentId]?.base||row.base),values:clone(row.values)};return s;});input.classList.add('draft');total();note('حُفظت مسودة الدرجة على الجهاز');}catch(error){input.classList.add('cell-error');note('لم يُحفظ على الجهاز: '+error.message,true);}};
   input.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Enter'].includes(e.key)||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return;e.preventDefault();const fields=[...$('grid').querySelectorAll('input.mark:not(:disabled)')],next=fields[fields.indexOf(input)+(e.key==='ArrowRight'?-1:1)];next?.focus();next?.select();};tr.insertCell().append(input);
  });const cell=tr.insertCell();function total(){cell.textContent=row.values.every(Number.isInteger)?row.values.reduce((a,b)=>a+b,0):'غير مكتمل';}total();
 });$('grid').replaceChildren(table);
}
async function saveGrades(){
 try{if(locked())throw new Error('افتح بيانات الجهاز قبل حفظ الدرجات');await serial;const data=gradeData();if(data.problem||data.queued)throw new Error(data.problem||'طلب الاعتماد محفوظ بالفعل');const changed=data.rows.some(r=>!same(r.base,r.values));if(!changed){note('لا توجد درجات جديدة للاعتماد');return;}
  await write(s=>{const op={id:crypto.randomUUID(),type:'marks',scope:scopeOf(s),kind:data.kind,key:data.key,sheet:data.sheet,sectionId:data.sectionId,subject:data.subject,requestId:data.doc?.requestId||data.existingRequest?.id,requestRevision:data.doc?.requestRevision??data.existingRequest?.revision,rows:data.rows.map(({enrollmentId,sectionId,subjectName,base,values})=>({enrollmentId,sectionId,subjectName,base,values})),reason:'إدخال درجات من تطبيق المدرسة'};s.operations.push({operation:op,state:'pending',attempted:false});const doc=s.drafts[data.sheet]??={kind:data.kind,key:data.key,sectionId:data.sectionId,subject:data.subject,rows:{}};doc.queuedId=op.id;return s;});
  render();note('حُفظ طلب الاعتماد على الجهاز. يصبح مرحّلًا بعد تأكيد الموقع.');void synchronize();
 }catch(error){note(error.message,true);}
}
async function pull(){const response=await request(root()+'/offline-snapshot?'+new URLSearchParams({deviceId:state.deviceId,version:state.version||''}));await write(s=>{if(response.data)s.snapshot=response.data;s.version=response.version;s.validUntil=response.validUntil;s.lastSync=response.checkedAt;for(const e of s.operations.filter(e=>e.state==='acknowledged'))if(e.operation.type==='marks'&&s.drafts[e.operation.sheet]?.queuedId===e.operation.id)delete s.drafts[e.operation.sheet];s.operations=s.operations.filter(e=>e.state!=='acknowledged');return s;});}
async function synchronize(){
 if(busy||!state||!owned||localStorage.getItem('skooliu-offline-locked')==='1')return;busy=true;status();
 try{await serial;await session();localStorage.removeItem('skooliu-offline-locked');
  const blockedKeys=new Set(state.operations.filter(e=>['conflict','rejected'].includes(e.state)).map(e=>operationKey(e.operation)));
  for(const candidate of [...state.operations]){
   if(candidate.state!=='pending'||blockedKeys.has(operationKey(candidate.operation)))continue;
   const failedSections=new Set(state.operations.filter(e=>['conflict','rejected'].includes(e.state)&&e.operation.type==='student'&&e.operation.field==='section_id').map(e=>e.operation.enrollmentId));
   if(candidate.operation.type==='marks'&&candidate.operation.rows.some(r=>failedSections.has(r.enrollmentId)))continue;
   let operation;await write(s=>{const entry=s.operations.find(e=>e.operation.id===candidate.operation.id);if(entry?.state==='pending'){entry.attempted=true;operation=clone(entry.operation);}return s;});if(!operation)continue;
   try{const response=await request(root()+'/offline-sync',{method:'POST',body:{deviceId:state.deviceId,operation}});await write(s=>{const entry=s.operations.find(e=>e.operation.id===operation.id);if(entry){entry.state=response.state==='applied'?'acknowledged':'conflict';entry.result=response;}return s;});if(response.state==='conflict')blockedKeys.add(operationKey(operation));}
   catch(error){if(!error.status)throw error;if(error.status===401||error.status===403)throw error;await write(s=>{const entry=s.operations.find(e=>e.operation.id===operation.id);entry.state='rejected';entry.result={message:error.message};return s;});blockedKeys.add(operationKey(operation));}
  }
  await pull();online=true;if($('message').textContent.startsWith('المزامنة لم تكتمل'))note('اكتملت المزامنة مع الموقع.');
  if($('workbench').hidden)show();else if(!$('grid').contains(document.activeElement)&&!$('name-dialog').open){filters();render();}
 }catch(error){online=false;if(error.status===401||error.status===403||localStorage.getItem('skooliu-offline-locked')==='1'){localStorage.setItem('skooliu-offline-locked','1');showLock(error.message);}else note('المزامنة لم تكتمل؛ التعديلات باقية على الجهاز. '+(error.status?error.message:'سيُعاد الاتصال تلقائيًا عند توفر الإنترنت.'),!!error.status);}
 finally{busy=false;status();}
}
function description(op){if(op.type==='student'){const s=state.snapshot.students.find(s=>s.id===op.studentId);return (s?.name||'طالب')+' — '+labels[op.field];}return sectionLabel(op.sectionId)+' — '+op.subject+' — '+(op.kind==='monthly'?'الشهر ':'الفصل ')+op.key;}
function displayValue(value){if(Array.isArray(value))return value.map(v=>v===null?'فارغ':String(v)).join('، ');if(value===null||value==='')return 'فارغ';if(typeof value==='boolean')return value?'نعم':'لا';return String(value);}
async function resolveOperation(id,keepLocal,reason){
 if(keepLocal){if(!reason||reason.trim().length<5)throw new Error('اكتب سبب الاحتفاظ بالتعديل المحلي');await session();await pull();}
 await write(s=>{const index=s.operations.findIndex(e=>e.operation.id===id);if(index<0)return s;const entry=s.operations[index],op=entry.operation;
  if(keepLocal){const replacement=clone(op);replacement.id=crypto.randomUUID();replacement.reason=reason.trim();if(op.type==='student'){const student=s.snapshot.students.find(r=>r.id===op.studentId);replacement.base=clone(student.values[op.field]);}else{const data=op.kind==='monthly'?s.snapshot.monthly:s.snapshot.term;for(const row of replacement.rows){const mark=data.find(m=>m.enrollmentId===row.enrollmentId&&m.subject===row.subjectName&&m.key===op.key);const current=clone(mark?.values||(op.kind==='monthly'?[null,null,null,null]:[null]));row.values=row.values.map((value,i)=>same(value,row.base[i])?current[i]:value);row.base=current;}if(replacement.requestId){const req=s.snapshot.drafts.find(r=>r.id===replacement.requestId);if(!req)throw new Error('تغيّرت حالة الطلب؛ استخدم بيانات الموقع وراجع الدرجات');replacement.requestRevision=req.revision;}}s.operations[index]={operation:replacement,state:'pending',attempted:false};if(op.type==='marks'&&s.drafts[op.sheet])s.drafts[op.sheet].queuedId=replacement.id;}
  else{s.operations.splice(index,1);if(op.type==='marks'&&s.drafts[op.sheet]?.queuedId===id)delete s.drafts[op.sheet];}
  return s;});renderReview();render();void synchronize();
}
function renderReview(){
 $('review-items').replaceChildren();
 for(const entry of state.operations){const box=document.createElement('section');box.className='review-item';const title=document.createElement('strong');title.textContent=description(entry.operation);box.append(title);const p=document.createElement('p');p.textContent=({pending:'محفوظ على الجهاز — بانتظار المزامنة',acknowledged:'أكّد الموقع الاستلام — جارٍ تحديث البيانات',conflict:'تعارض مع تعديل على الموقع',rejected:'لم يقبل الموقع التعديل'})[entry.state]+(entry.result?.message?'\n'+entry.result.message:'');box.append(p);
  for(const item of entry.result?.conflicts||[]){const text=document.createElement('p');text.textContent=(item.name||'')+(item.subject?' — '+item.subject:'')+'\nقبل التعديل: '+displayValue(item.base)+'\nالموقع: '+displayValue(item.current)+'\nالجهاز: '+displayValue(item.local);box.append(text);}
  if(['conflict','rejected'].includes(entry.state)){const reason=document.createElement('input');reason.placeholder='سبب الاحتفاظ بالتعديل المحلي';box.append(reason);for(const [text,keep] of [['استخدام بيانات الموقع',false],['الاحتفاظ بتعديلي وإعادة الإرسال',true]]){const button=document.createElement('button');button.type='button';button.textContent=text;button.onclick=async()=>{if(!keep&&!confirm('سيُستبعد هذا التعديل المحلي فقط. متابعة؟'))return;button.disabled=true;try{await resolveOperation(entry.operation.id,keep,reason.value);}catch(error){note(error.message,true);}finally{button.disabled=false;}};box.append(button);}}
  $('review-items').append(box);
 }
 for(const [key,doc] of Object.entries(state.drafts).filter(([,d])=>!d.queuedId)){const box=document.createElement('section');box.className='review-item';box.textContent='مسودة على الجهاز — '+sectionLabel(doc.sectionId)+' — '+doc.subject;const open=document.createElement('button');open.textContent='استكمال';open.onclick=()=>{view='grades';show();$('section').value=doc.sectionId;$('kind').value=doc.kind;filters();$('period').value=doc.key;$('subject').value=doc.subject;render();$('review-dialog').close();};box.append(open);const discard=document.createElement('button');discard.textContent='حذف المسودة المحلية';discard.onclick=async()=>{if(!confirm('حذف هذه المسودة من الجهاز فقط؟'))return;await write(s=>{delete s.drafts[key];return s;});renderReview();render();};box.append(discard);$('review-items').append(box);}
 if(!$('review-items').children.length)$('review-items').textContent='لا توجد تعديلات أو مسودات محلية معلقة.';
}
$('prepare').onclick=prepare;$('sync-now').onclick=()=>synchronize();$('unlock').onclick=async()=>{try{if(!owned)throw new Error('أغلق نافذة العمل الأخرى وأعد فتح هذه النافذة');await session();localStorage.removeItem('skooliu-offline-locked');if(state){await pull();show();void synchronize();}else await initialize();}catch(error){note(error.message,true);}};
$('students-tab').onclick=()=>{view='students';show();};$('grades-tab').onclick=()=>{view='grades';show();};$('search').oninput=render;for(const id of ['section','kind','period','subject'])$(id).onchange=()=>{filters();render();};$('save-grades').onclick=saveGrades;
$('review').onclick=()=>{renderReview();$('review-dialog').showModal();};$('close-review').onclick=()=>$('review-dialog').close();$('cancel-name').onclick=()=>$('name-dialog').close();
$('name-form').onsubmit=async event=>{event.preventDefault();try{await queueStudent(editingName.id,'nameParts',[...$('name-fields').querySelectorAll('input')].map(i=>i.value.trim()));$('name-dialog').close();render();}catch(error){note(error.message,true);}};
$('lock').onclick=()=>{localStorage.setItem('skooliu-offline-locked','1');showLock('البيانات مقفلة. سجّل الدخول بالموقع ثم تحقق من تسجيل الدخول.');};
$('remove').onclick=async()=>{if(state.operations.length||Object.keys(state.drafts).length)return;if(!confirm('إزالة نسخة البيانات من هذا الجهاز فقط؟ بيانات الموقع لن تُحذف.'))return;await write(()=>null);$('workbench').hidden=true;await initialize();};
window.addEventListener('online',()=>{if(state)void synchronize();else void initialize();});window.addEventListener('offline',()=>{online=false;status();});window.addEventListener('storage',e=>{if(e.key==='skooliu-offline-locked'&&e.newValue==='1')showLock('تم قفل البيانات أو تسجيل الخروج من نافذة أخرى.');});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&state)void synchronize();});
async function initialize(){
 state=await readState();if(state){show();void synchronize();return;}
 try{await session();$('setup').hidden=false;$('locked').hidden=true;$('setup-context').textContent='الحساب: '+actor.name+' — سيتم تجهيز الفرع والعام المحددين في البرنامج المدرسي';}catch(error){showLock(error.message);}
}
async function main(){
 if(!navigator.locks){showLock('افتح التطبيق في إصدار حديث من Edge أو Chrome لتفعيل الحفظ دون اتصال.');return;}
 await new Promise(resolve=>{navigator.locks.request('skooliu-offline-workbench-editor',{ifAvailable:true},async lock=>{owned=!!lock;resolve();if(lock)await new Promise(done=>window.addEventListener('pagehide',done,{once:true}));}).catch(error=>{note(error.message,true);resolve();});});
 if(!owned){showLock('مساحة العمل مفتوحة في نافذة أخرى. أغلق النافذة الأخرى وأعد فتح هذه النافذة.');return;}
 await initialize();setInterval(()=>{if(state){if(locked())show();else void synchronize();}},30000);
}
main().catch(error=>note('تعذر فتح التخزين المحلي: '+error.message,true));
