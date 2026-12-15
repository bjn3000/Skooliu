'use strict';
(() => {
 const help=$('school-help-toggle')?.parentElement;if(!help)return;
 const make=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
 const host=make('div',undefined,'grade-updates-host'),button=make('button',undefined,'header-icon');button.id='grade-request-alert';button.type='button';button.hidden=true;
 button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg><span class="grade-alert-count" hidden></span>';
 const badge=button.querySelector('span'),status=make('span',undefined,'grade-alert-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const panel=make('section',undefined,'grade-updates-menu');panel.id='grade-updates-menu';panel.hidden=true;panel.dir='rtl';panel.setAttribute('aria-label','مستجدات طلبات الدرجات');button.setAttribute('aria-controls',panel.id);button.setAttribute('aria-expanded','false');
 const heading=make('strong','مستجدات طلبات الدرجات'),note=make('p','يشمل الجديد والتعديلات في جميع الحالات. الاطلاع لا يعتمد الطلب.','grade-updates-note');
 const actions=make('div',undefined,'grade-updates-actions'),readAll=make('button','تحديد المعروض كمقروء'),unposted=make('button','عرض غير المرحّل'),retry=make('button','تحديث');for(const b of [readAll,unposted,retry])b.type='button';readAll.id='grade-updates-read';unposted.id='grade-updates-all';actions.append(readAll,unposted,retry);
 const list=make('div',undefined,'grade-updates-list');list.id='grade-updates-list';panel.append(heading,note,list,actions);host.append(button,panel);help.after(host,status);
 let key='',generation=0,inFlight='',lastCheck=0,snapshot=null,error='',working=false;
 const scope=()=>actor&&['school_admin','branch_manager'].includes(actor.role)&&accessAllowed('grades.read')&&accessAllowed('grades.approve')&&shellEffective('academics')&&workspaceContext?.branchId&&workspaceContext?.periodId?[actor.id,actor.schoolId,workspaceContext.branchId,workspaceContext.periodId].join('|'):'';
 const path=()=>'/api/schools/'+actor.schoolId+'/grade-requests/notifications';
 function close(focus=false){panel.hidden=true;button.setAttribute('aria-expanded','false');if(focus)button.focus();}
 function position(){if(panel.hidden)return;const rect=button.getBoundingClientRect(),width=Math.min(410,innerWidth-24);panel.style.width=width+'px';panel.style.left=Math.max(12,Math.min(rect.right-width,innerWidth-width-12))+'px';panel.style.top=Math.min(rect.bottom+8,innerHeight-160)+'px';panel.style.maxHeight=Math.max(140,innerHeight-rect.bottom-20)+'px';}
 function label(text){button.title=text;button.setAttribute('aria-label',text);if(status.textContent!==text)status.textContent=text;}
 function clear(){badge.hidden=true;badge.textContent='';button.removeAttribute('data-count');snapshot=null;error='';list.replaceChildren();}
 function render(){
  if(panel.hidden)return;list.replaceChildren();readAll.disabled=working||!snapshot?.rows.length;unposted.disabled=working;retry.disabled=working;
  if(error){list.append(make('p',error));return;}
  if(!snapshot){list.append(make('p','جارٍ تحميل المستجدات…'));return;}
  if(!snapshot.rows.length){list.append(make('p','لا توجد مستجدات غير مقروءة. يمكنك عرض الطلبات غير المرحّلة من الزر أدناه.'));return;}
  for(const row of snapshot.rows){
   const item=make('button',undefined,'grade-update-item');item.type='button';item.dataset.requestId=row.id;item.disabled=working;
   const line=make('span',undefined,'grade-update-title');line.append(make('strong','طلب رقم '+row.number),make('span',row.createdByName||'—','grade-update-user'));
   const period=make('span',undefined,'grade-update-period'),state=make('span',gradeRequestStatusLabel(row),'grade-update-state');state.dataset.state=row.status;
   period.append(make('span',(row.kind==='monthly'?'درجات شهرية · الشهر ':'درجات فصلية · الفصل ')+row.period_key),state);
   const details=[(row.subjects||[]).join('، '),(row.sections||[]).map(classLabels.group).join('، ')].filter(Boolean).join(' · ');
   const date=make('time',new Date(row.updated_at).toLocaleString('ar'));date.dateTime=row.updated_at;
   item.append(line,period);if(details)item.append(make('small',details));item.append(date);
   item.onclick=async()=>{if(working)return;const expected=scope();close();await openGradeRequests(row.id,'');if(expected!==scope()||gradeRequestCurrent?.id!==row.id||$('grade-request-detail').hidden)return;await mark([{id:row.id,revision:gradeRequestCurrent.revision}],expected);};list.append(item);
  }position();
 }
 async function refresh(force=false){
  const current=scope();if(current!==key){key=current;generation++;inFlight='';lastCheck=0;clear();close();label('جارٍ التحقق من مستجدات الدرجات');}button.hidden=!current;if(!current){status.textContent='';return;}
  if(document.hidden||inFlight===current||(!force&&Date.now()-lastCheck<30000))return;
  const token=generation;inFlight=current;lastCheck=Date.now();
  try{const data=await api(path());if(token!==generation||current!==scope())return;snapshot=data;error='';button.dataset.count=String(data.count);badge.hidden=data.count===0;badge.textContent=String(data.count);label(data.count?'مستجدات طلبات الدرجات غير المقروءة: '+data.count:'لا توجد مستجدات درجات غير مقروءة');render();}
  catch{if(token!==generation||current!==scope())return;clear();error='تعذر تحميل المستجدات. اضغط تحديث لإعادة المحاولة.';badge.hidden=false;badge.textContent='!';label(error);render();}
  finally{if(token===generation)inFlight='';}
 }
 async function mark(rows,expected=scope()){
  if(!rows.length||!expected||expected!==scope())return;working=true;render();
  try{for(let i=0;i<rows.length;i+=5000){if(scope()!==expected)return;await api(path()+'/read',{method:'POST',body:{rows:rows.slice(i,i+5000)}});}if(scope()===expected){generation++;inFlight='';await refresh(true);}}
  catch(e){if(scope()===expected){error='لم يُحفظ الاطلاع: '+e.message;label(error);badge.hidden=false;badge.textContent='!';}}
  finally{working=false;render();}
 }
 button.onclick=async()=>{if(!scope())return;if(!panel.hidden){close();return;}await refresh(true);if(!scope())return;panel.hidden=false;button.setAttribute('aria-expanded','true');render();position();};
 readAll.onclick=()=>mark((snapshot?.rows||[]).map(({id,revision})=>({id,revision})));
 unposted.onclick=async()=>{close();await openGradeRequests(null,'draft');};retry.onclick=()=>refresh(true);
 document.addEventListener('pointerdown',e=>{if(!host.contains(e.target))close();});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){e.preventDefault();close(true);}});window.addEventListener('resize',position);
 const originalApi=api;api=async function(url,options={}){const data=await originalApi(url,options);if(options.method&&options.method!=='GET'&&/\/grade-requests(?:\/|$)/.test(url)&&!url.endsWith('/notifications/read'))setTimeout(()=>{generation++;inFlight='';void refresh(true);},0);return data;};
 const originalIdentity=renderSchoolIdentity;renderSchoolIdentity=function(...args){const result=originalIdentity.apply(this,args);queueMicrotask(()=>refresh());return result;};
 const originalAuth=showAuth;showAuth=function(...args){generation++;key='';inFlight='';clear();close();button.hidden=true;status.textContent='';return originalAuth.apply(this,args);};
 window.addEventListener('focus',()=>refresh(true));window.addEventListener('online',()=>refresh(true));document.addEventListener('visibilitychange',()=>refresh(true));setInterval(()=>refresh(),5000);void refresh();
})();
