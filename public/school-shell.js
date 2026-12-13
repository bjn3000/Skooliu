'use strict';
// Navigation and application preferences wrap the existing entry forms; their
// validation, draft saving and posting remain owned by their original modules.
let schoolApplicationsData=null,shellApplicationSchool=null,shellSettingsGroup='academic',shellAccountId=null,shellDashboardRequest=0,shellLoadingApps=null;
const shellEscape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shellNumber=value=>Number(value||0).toLocaleString('ar');
const shellEffective=key=>schoolApplicationsData?.apps.some(a=>a.key===key&&a.effective)??false;
const shellStudy=()=>['school_admin','branch_manager','deputy','student_affairs','administrative','general_accountant','branch_accountant'].includes(actor?.role);
const shellGrade=()=>['school_admin','branch_manager','student_affairs'].includes(actor?.role);
const shellFinance=()=>['school_admin','general_accountant','branch_accountant'].includes(actor?.role)||(actor?.role==='branch_manager'&&actor.accessProfile?.permissions.includes('finance.read'));
const shellButton=(label,action,extra='')=>`<button type="button" class="secondary" data-shell-action="${action}" ${extra}>${shellEscape(label)}</button>`;

function installSchoolShell(){
 const nav=$('school-nav'),old={};for(const b of nav.querySelectorAll('button'))old[b.id]=b;nav.replaceChildren();
 const menu=document.createElement('button');menu.id='shell-menu-toggle';menu.type='button';menu.textContent='عرض قائمة المدرسة';menu.setAttribute('aria-controls','school-nav');menu.setAttribute('aria-expanded','false');nav.before(menu);menu.onclick=()=>{const open=menu.getAttribute('aria-expanded')!=='true';menu.setAttribute('aria-expanded',String(open));menu.textContent=open?'إغلاق القائمة':'عرض قائمة المدرسة';nav.classList.toggle('shell-mobile-open',open);};
 const group=(key,title,items)=>{const d=document.createElement('details');d.className='shell-nav-group';d.id='shell-nav-'+key;d.open=true;const summary=document.createElement('summary');summary.textContent=title;d.append(summary);for(const item of items){const b=typeof item==='string'?old[item]:document.createElement('button');if(!b)continue;if(typeof item!=='string'){b.type='button';b.className='nav-item';b.textContent=item.label;b.dataset.shellAction=item.action;if(item.id)b.id=item.id;}d.append(b);}nav.append(d);return d;};
 old['school-home-nav'].textContent='لوحة المدرسة';nav.append(old['school-home-nav']);
 group('students','الطلاب وأولياء الأمور',['school-students-nav',{label:'وثائق الطلاب وتسليم الكتب',action:'student-records',id:'student-records-nav'},{label:'إعدادات الطلاب والشعب',action:'settings:students'}]);
 group('academic','الدرجات والشهادات',['monthly-nav','grade-requests-nav',{label:'كشوف الرصد والشهادات',action:'academic-reports',id:'shell-certificates-nav'},{label:'طباعة الشهادات — الأرشيف',action:'certificate-archive',id:'certificate-archive-nav'},{label:'إعدادات الدرجات',action:'settings:academic'}]);
 group('exams','كنترول الاختبارات',[{label:'أرقام الجلوس والقاعات',action:'exams',id:'shell-exams-nav'},{label:'الأرقام السرية وكشوف الكنترول',action:'exam-secrets',id:'exam-secrets-nav'},{label:'إعدادات الكنترول',action:'settings:exams'}]);
 group('finance','المالية والحسابات',['school-finance-nav','school-vouchers-nav','school-reports-nav',{label:'إعدادات المالية',action:'settings:finance'}]);
 old['school-finance-nav'].textContent='دليل الحسابات';old['school-vouchers-nav'].textContent='السندات والقيود';old['school-reports-nav'].textContent='التقارير المالية';
 group('transport','النقل المدرسي',[{label:'الخطوط واشتراكات الطلاب',action:'transport',id:'shell-transport-nav'},{label:'إعدادات النقل',action:'settings:transport'}]);
 group('reports','التقارير',[{label:'مركز التقارير',action:'report-center',id:'shell-reports-nav'}]);
 group('settings','إعدادات المدرسة',[old['school-settings-nav']? 'school-settings-nav':null,{label:'إدارة التطبيقات',action:'applications',id:'shell-applications-nav'},{label:'الهوية والمستخدمون',action:'settings:school'}].filter(Boolean));
 old['school-settings-nav'].textContent='المدخلات الأساسية والهوية';
 const host=document.querySelector('#workspace > main');
 for(const [id,title] of [['applications-panel','إدارة التطبيقات'],['shell-settings-panel','إعدادات القسم'],['shell-reports-panel','مركز التقارير'],['shell-transport-panel','النقل المدرسي'],['certificate-archive-panel','أرشيف الشهادات'],['student-records-panel','وثائق الطلاب وتسليم الكتب'],['exam-secrets-panel','الأرقام السرية وكشوف الكنترول']]){const panel=document.createElement('section');panel.id=id;panel.hidden=true;panel.className='shell-page';panel.setAttribute('aria-label',title);host.insertBefore(panel,$('workspace-footer'));}
 $('school-home').innerHTML='<h2>نظرة عامة على المدرسة</h2><div class="shell-toolbar dashboard-filters"><label>الفرع<select id="shell-dashboard-branch" disabled></select></label><label>العام الدراسي<select id="shell-dashboard-year" disabled></select></label><label>قسم الطلاب<select id="shell-dashboard-department"><option value="">بنين/بنات</option><option value="boys">البنين</option><option value="girls">البنات</option></select></label><button id="shell-dashboard-refresh" type="button" class="secondary">تحديث المؤشرات</button></div><p id="shell-dashboard-error" role="status"></p><div id="shell-dashboard-content"></div>';
 $('shell-dashboard-branch').onchange=()=>changeDashboardScope();$('shell-dashboard-year').onchange=()=>changeDashboardScope();
 document.addEventListener('click',e=>{const d=$('dashboard-student-distribution');if(d?.open&&!d.contains(e.target))d.open=false;});
 $('school-home').addEventListener('keydown',e=>{if(e.key==='Escape'){const d=$('dashboard-student-distribution');if(d?.open){d.open=false;d.querySelector('summary').focus();}}});
 $('shell-dashboard-refresh').onclick=()=>loadSchoolDashboard();$('shell-dashboard-department').onchange=()=>loadSchoolDashboard();
 const quick=document.createElement('button');quick.id='shell-applications-quick';quick.type='button';quick.textContent='إدارة التطبيقات';quick.dataset.shellAction='applications';$('school-apps-menu').append(quick);
 nav.addEventListener('click',shellActionEvent);quick.addEventListener('click',shellActionEvent);
 for(const id of ['school-home','applications-panel','shell-settings-panel','shell-reports-panel','shell-transport-panel'])$(id).addEventListener('click',shellActionEvent);
 const finance=$('school-finance'),table=$('accounts-body').closest('.accounts-table-wrap');
 const layout=document.createElement('div');layout.className='shell-account-layout';const tree=document.createElement('nav');tree.id='shell-account-tree';tree.setAttribute('aria-label','شجرة الحسابات');const detail=document.createElement('section');detail.id='shell-account-detail';layout.append(tree,detail);finance.insertBefore(layout,table);const all=document.createElement('details');all.className='shell-all-accounts';const summary=document.createElement('summary');summary.textContent='عرض جدول الحسابات كاملًا';all.append(summary,table);finance.append(all);
}

async function loadSchoolApplications(sid=actor?.schoolId){
 if(!sid)return null;const targetActor=actor?.id;
 const data=await api('/api/schools/'+sid+'/applications');
 if(targetActor!==actor?.id)return null;
 if(sid===actor.schoolId)schoolApplicationsData=data;
 return data;
}
function applyShellNavigation(){if(!actor||actor.role==='platform_owner')return;
 const visibility={students:shellStudy(),academic:shellGrade()&&shellEffective('academics'),exams:shellGrade()&&shellEffective('exams'),finance:shellFinance()&&shellEffective('finance'),transport:shellStudy()&&shellEffective('transport'),reports:(shellGrade()&&shellEffective('academics'))||(shellFinance()&&shellEffective('finance')),settings:actor.role==='school_admin'};
 for(const [key,on] of Object.entries(visibility))$('shell-nav-'+key).hidden=!on;
 $('exam-secrets-nav').hidden=!['school_admin','branch_manager'].includes(actor.role);
 $('student-records-nav').hidden=!['school_admin','branch_manager','deputy','student_affairs'].includes(actor.role);
 const appsButton=$('shell-applications-quick');appsButton.hidden=actor.role!=='school_admin';
 $('apps-currency').hidden=!shellFinance()||!shellEffective('finance');
 for(const [id,on] of [['basic-buses-tab',shellEffective('transport')],['basic-ratings-tab',shellEffective('academics')],['exam-control-open',shellEffective('exams')]])$(id).hidden=!on;
 for(const b of document.querySelectorAll('#school-nav [data-shell-action]')){const on=b.dataset.shellAction===schoolPage||(schoolPage==='settings-hub'&&b.dataset.shellAction==='settings:'+shellSettingsGroup);b.classList.toggle('selected',on);if(on){b.setAttribute('aria-current','page');b.closest('details').open=true;}else b.removeAttribute('aria-current');}
 for(const b of document.querySelectorAll('#school-nav button[aria-current]'))b.closest('details')?.setAttribute('open','');
}
const shellOriginalView=applyWorkspaceView;
applyWorkspaceView=function(){shellOriginalView();$('shell-menu-toggle').hidden=actor?.role==='platform_owner';const extra={'exam-secrets':'exam-secrets-panel','student-records':'student-records-panel',applications:'applications-panel','settings-hub':'shell-settings-panel','report-center':'shell-reports-panel',transport:'shell-transport-panel','certificate-archive':'certificate-archive-panel'};for(const id of Object.values(extra))$(id).hidden=true;
 if(extra[schoolPage]){$(extra[schoolPage]).hidden=false;$('school-home').hidden=true;$('schools').hidden=true;$('platform-summary').hidden=true;$('platform-toolbar').hidden=true;$('empty').hidden=true;$('no-results').hidden=true;$('workspace-title').textContent={'exam-secrets':'الأرقام السرية وكشوف الكنترول','student-records':'وثائق الطلاب وتسليم الكتب',applications:'إدارة التطبيقات','settings-hub':'إعدادات القسم','report-center':'مركز التقارير',transport:'النقل المدرسي','certificate-archive':'أرشيف الشهادات'}[schoolPage];}
 document.querySelector('#workspace > main > header').after($('workspace-footer'));
 if(actor?.role!=='platform_owner')$('workspace-footer').textContent='';applyShellNavigation();};
const shellOriginalRoles=applyRoleNavigation;applyRoleNavigation=function(){shellOriginalRoles();applyShellNavigation();};
const shellOriginalReload=reloadSchools;reloadSchools=async function(){await shellOriginalReload();if(actor?.role!=='platform_owner'){schoolApplicationsData=null;applyShellNavigation();try{await loadSchoolApplications();applyShellNavigation();if(schoolPage==='home')await loadSchoolDashboard();}catch(e){$('shell-dashboard-error').textContent=e.message;}}};
const shellOriginalAuth=showAuth;showAuth=function(){schoolApplicationsData=null;shellApplicationSchool=null;++shellDashboardRequest;shellOriginalAuth();};
const shellOriginalNavigate=navigateSchool;navigateSchool=async function(page){const app={finance:'finance',vouchers:'finance',reports:'finance',academic:'academics','grade-requests':'academics',transport:'transport','certificate-archive':'academics'}[page];if(app&&!shellEffective(app)){message('التطبيق غير مفعّل لهذه المدرسة',true);return;}await shellOriginalNavigate(page);if(schoolPage!==page)return;if(page==='home')await loadSchoolDashboard();};
const shellOriginalRender=render;render=function(){shellOriginalRender();if(actor?.role!=='platform_owner')return;const q=$('search').value.trim().toLowerCase(),shown=schools.filter(s=>(s.name+' '+s.nameEn).toLowerCase().includes(q));[...$('schools').children].forEach((card,i)=>{const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent='تطبيقات المدرسة';b.onclick=()=>openApplications(shown[i].id);card.querySelector('.card-footer').append(b);});};

async function shellActionEvent(event){const b=event.target.closest('[data-shell-action]');if(!b||b.disabled)return;event.preventDefault();try{await shellAction(b.dataset.shellAction,b);}catch(e){message(e.message,true);}}
async function shellAction(action,button){
 closeSchoolApps();
 if(action==='exam-secrets')return openExamSecrets();
 if(action==='student-records')return openStudentRecords();
 if(action==='certificate-archive')return openCertificateArchive();
 if(action==='applications')return openApplications(actor.schoolId);
 if(action==='save-application')return saveApplicationCard(button);
 if(action==='refresh-applications')return openApplications(shellApplicationSchool);
 if(action==='platform-back'){schoolPage='home';applyWorkspaceView();return;}
 if(action.startsWith('settings:')){shellSettingsGroup=action.split(':')[1];await navigateSchool('settings-hub');if(schoolPage==='settings-hub')renderSettingsHub();return;}
 if(action.startsWith('basic:')){await navigateSchool('basic');if(schoolPage!=='basic')return;await selectBasicTab(action.split(':')[1]);return;}
 if(action==='report-center')return openWorkspaceTab('reports',workspaceGroups.find(g=>g.key==='reports').tabs.find(t=>t.reportHub&&t.allowed())?.key);
 if(action.startsWith('report-center:')){await navigateSchool('report-center');if(schoolPage==='report-center')renderReportCenter(action.split(':')[1]);return;}
 if(action==='report-doors'||action==='report-labels'){
  if(!accessAllowed('exams.print'))return;
  await shellAction('exams');
  if(schoolPage!=='academic'||$('exam-control-panel').hidden)return;
  if(action==='report-doors')await $('room-door-tab').onclick();
  else{$('seat-format').value='label';updateSeatFormat();}
  return;
 }
 if(action==='report-rooms'){await shellAction('exams');if(schoolPage==='academic'&&!$('exam-control-panel').hidden)await $('room-report-tab').onclick();return;}
 if(action==='report-account-statement'||action==='report-trial-balance')return navigateSchool('reports');
 if(action==='transport'){await navigateSchool('transport');if(schoolPage==='transport')await renderTransportPage();return;}
 if(['academic','exams','academic-reports','certificates'].includes(action)){
  if(!shellGrade()||!shellEffective(action==='exams'?'exams':'academics'))throw Error('التطبيق غير متاح لحسابك');
  await $('monthly-nav').onclick();if(schoolPage!=='academic')return;
  if(action==='exams')await $('exam-control-open').onclick();
  if(action==='academic-reports')await $('academic-reports-open').onclick();
  if(action==='certificates')await $('academic-certificates-open').onclick();return;
 }
 if(action==='grade-requests-review'){await openGradeRequests(null,'review');return;}
 if(action==='grade-requests'){await openGradeRequests();return;}
 if(action==='tenant')return openTenantSettings(actor.schoolId);
 if(action==='currency'){if(!shellEffective('finance'))throw Error('تطبيق المالية غير مفعّل');$('apps-currency').click();return;}
 if(action==='school-users'){openSchool(schools.find(s=>s.id===actor.schoolId));$('tab-staff').click();return;}
 if(action==='treasury'||action==='opening'){await navigateSchool('finance');if(schoolPage!=='finance')return;const el=$(action==='treasury'?'treasury-list':'opening-list').closest('details');el.open=true;el.scrollIntoView({block:'center',behavior:'smooth'});return;}
 if(action==='financial-report')return navigateSchool('reports');
 if(['home','students','finance','vouchers','settings'].includes(action))return navigateSchool(action);
}

async function openApplications(sid){if(!sid)return;await navigateSchool('applications');if(schoolPage!=='applications')return;shellApplicationSchool=sid;$('applications-panel').innerHTML='<p role="status">جارٍ تحميل التطبيقات…</p>';try{const data=await loadSchoolApplications(sid);if(!data||schoolPage!=='applications'||shellApplicationSchool!==sid)return;renderApplications(data);applyShellNavigation();}catch(e){$('applications-panel').replaceChildren(document.createTextNode(e.message));}}
function renderApplications(data){const school=schools.find(s=>s.id===data.schoolId);let html=`<div class="shell-toolbar"><div><h2>${shellEscape(school?.name||'تطبيقات المدرسة')}</h2><p class="muted">التطبيقات المفعّلة تظهر حسب صلاحيات كل مستخدم. تعطيل التطبيق يحتفظ ببياناته السابقة.</p></div>${shellButton('تحديث القائمة','refresh-applications')}${actor.role==='platform_owner'?shellButton('العودة للمدارس','platform-back'):''}</div><p id="shell-application-message" role="status"></p>`;
 for(const group of [...new Set(data.apps.map(a=>a.group))]){html+=`<h3>${shellEscape(group)}</h3><div class="shell-app-grid">`;for(const app of data.apps.filter(a=>a.group===group)){const blocked=!data.canManage||!app.ready||app.essential;html+=`<article class="shell-app-card" data-app-key="${app.key}" data-revision="${app.revision}"><div class="shell-card-heading"><h3>${shellEscape(app.name)}</h3><span class="shell-badge ${app.effective?'on':''}">${app.essential?'أساسي':!app.ready?'قيد التجهيز':!app.allowed?'غير متاح للمدرسة':app.effective?'مفعّل':'معطّل'}</span></div><p>${shellEscape(app.description)}</p>${app.dependencies.length?`<small>يرتبط بـ: ${app.dependencies.map(k=>shellEscape(data.apps.find(a=>a.key===k)?.name)).join('، ')}</small>`:''}<div class="shell-app-controls">${data.canEntitle&&app.ready&&!app.essential?`<label class="shell-switch"><input type="checkbox" data-app-allowed ${app.allowed?'checked':''}> متاح للمدرسة</label>`:''}${app.ready?`<label class="shell-switch"><input type="checkbox" data-app-enabled ${app.enabled?'checked':''} ${blocked||(!app.allowed&&!data.canEntitle)?'disabled':''}> تفعيل المدرسة</label>`:'<span class="muted">لا يظهر في قائمة العمل حتى يجهز</span>'}${!blocked?shellButton('حفظ','save-application'):''}</div></article>`;}html+='</div>';}
 html+='<p class="shell-note">إتاحة التطبيق من إدارة المنصة مستقلة عن تفعيله في المدرسة. الأسعار والدفع الإلكتروني غير مفعّلين حاليًا.</p>';$('applications-panel').innerHTML=html;
}
async function saveApplicationCard(button){const card=button.closest('[data-app-key]'),sid=shellApplicationSchool,key=card.dataset.appKey;const enabled=card.querySelector('[data-app-enabled]').checked,allowed=card.querySelector('[data-app-allowed]');if((!enabled||(allowed&&!allowed.checked))&&!confirm('تعطيل التطبيق يمنع استخدامه ويخفي قوائمه. التطبيقات المرتبطة به ستتعطل أيضًا، والبيانات السابقة تبقى محفوظة. هل تريد الحفظ؟'))return;
 button.disabled=true;try{const data=await api('/api/schools/'+sid+'/applications/'+key,{method:'POST',body:{revision:Number(card.dataset.revision),enabled,...(allowed?{allowed:allowed.checked}:{})}});if(sid===actor.schoolId)schoolApplicationsData=data;renderApplications(data);applyShellNavigation();$('shell-application-message').textContent='تم حفظ إعدادات التطبيق. البيانات السابقة محفوظة.';}catch(e){$('shell-application-message').textContent=e.message;button.disabled=false;}}

function dashboardScopeControls(options){
 const allowed=['school_admin','branch_manager'].includes(actor?.role);
 for(const [id,rows,value] of [['shell-dashboard-branch',options.branches.map(b=>({id:b.id,name:String(b.number)})),workspaceContext?.branchId],['shell-dashboard-year',options.periods,workspaceContext?.periodId]]){
  const select=$(id);select.replaceChildren(...rows.map(r=>{const o=document.createElement('option');o.value=r.id;o.textContent=r.name;return o;}));select.value=value||'';select.disabled=!allowed||rows.length<2;
 }
}
async function changeDashboardScope(){
 if(!['school_admin','branch_manager'].includes(actor?.role))return;
 const branch=$('shell-dashboard-branch'),year=$('shell-dashboard-year');branch.disabled=year.disabled=true;
 try{const saved=await api('/api/workspace',{method:'POST',body:{branchId:branch.value,periodId:year.value||null}});workspaceContext=saved.context;actor.branchId=workspaceContext.branchId;renderSchoolIdentity();await loadSchoolDashboard();}
 catch(e){await loadSchoolDashboard();$('shell-dashboard-error').textContent=e.message;}
}
function dashboardDistribution(rows){
 if(!rows.length)return '<p>لا يوجد طلاب نشطون مقيدون.</p>';
 const grade=r=>/^\d+(S|L)$/.test(r.grade_code)?r.grade_code.replace('S',' علمي').replace('L',' أدبي'):r.grade_code||r.grade;
 return '<div class="dashboard-distribution-head"><span>الصف</span><span>الشعبة</span><span>الطلاب</span></div>'+rows.map(r=>'<div class="dashboard-distribution-row"><span>'+shellEscape(grade(r))+'</span><span>'+shellEscape(r.section)+'</span><strong>'+shellNumber(r.count)+'</strong></div>').join('');
}
async function loadSchoolDashboard(){if(!actor?.schoolId||schoolPage!=='home')return;const request=++shellDashboardRequest;const sid=actor.schoolId;const department=$('shell-dashboard-department').value;$('shell-dashboard-error').textContent='جارٍ تحديث المؤشرات…';try{const [data,options]=await Promise.all([api('/api/schools/'+sid+'/dashboard?department='+encodeURIComponent(department)),api('/api/workspace')]);if(request!==shellDashboardRequest||sid!==actor?.schoolId||schoolPage!=='home')return;dashboardScopeControls(options);$('shell-dashboard-error').textContent=data.periodId?'':'اختر عامًا دراسيًا لعرض المؤشرات.';const metrics=data.metrics,cards=[];
 const stat=(label,value,action,note)=>cards.push(`<button class="shell-stat" type="button" data-shell-action="${action}"><span>${label}</span><strong>${shellNumber(value)}</strong><small>${note}</small></button>`);
 if('students'in metrics)cards.push('<details id="dashboard-student-distribution" class="dashboard-distribution"><summary class="shell-stat"><span>الطلاب النشطون المقيدون <span aria-hidden="true">▾</span></span><strong>'+shellNumber(metrics.students)+'</strong><small>التوزيع حسب الصف والشعبة</small></summary><div class="dashboard-distribution-menu" role="region" aria-label="توزيع الطلاب حسب الصف والشعبة">'+dashboardDistribution(data.sections)+'</div></details>');
 if('pendingGradeRequests'in metrics)stat('طلبات درجات بانتظار الاعتماد',metrics.pendingGradeRequests,'grade-requests-review','المتبقي للاعتماد · لا ينقص بمجرد الاطلاع');
 if('draftRequests'in metrics)stat('مسودات درجات غير مرحّلة',metrics.draftRequests,'grade-requests','جميع أقسام الفرع في العام الحالي');
 if(shellFinance()&&shellEffective('finance')&&(!actor.accessProfile||actor.accessProfile.permissions.includes('finance.reports')))cards.push('<article id="dashboard-cash-monitor" class="shell-stat cash-dashboard" aria-label="متابعة الصندوق"><span>الصندوق</span><small>جارٍ تحميل الرصيد…</small></article>');
 if('draftVouchers'in metrics)stat('سندات غير معتمدة',metrics.draftVouchers,'vouchers','الفرع خلال العام الدراسي');
 let html='<div class="shell-stats">'+cards.join('')+'</div>';
 if(!cards.length)html+='<p class="shell-note">لا توجد مؤشرات متاحة ضمن صلاحياتك والتطبيقات المفعّلة.</p>';
 if(data.canFinance&&data.applications.includes('finance'))html+='<section class="shell-surface"><h3>القبض والصرف المعتمدان</h3><p class="muted">جميع أقسام الفرع خلال العام الدراسي؛ لا تشمل المسودات. هذه حركة سندات وليست نسبة سداد الرسوم.</p>'+ (data.collections.length?'<div class="shell-collections">'+data.collections.map(r=>`<div><span>${r.voucher_kind==='receipt'?'سندات القبض':'سندات الصرف'} — ${shellEscape(r.currency)}</span><strong>${shellEscape(money(r.amount))}</strong><small>${shellNumber(r.count)} سندًا</small></div>`).join('')+'</div>':'<p>لا توجد سندات معتمدة في هذا النطاق.</p>')+'</section>';
 const links=[];if(shellStudy())links.push(shellButton('ملفات الطلاب','students'));if(shellGrade()&&shellEffective('academics'))links.push(shellButton('الرصد والدرجات','academic'),shellButton('طلبات تعديل الدرجات','grade-requests'));if(shellFinance()&&shellEffective('finance'))links.push(shellButton('السندات والقيود','vouchers'));if(actor.role==='school_admin')links.push(shellButton('إدارة التطبيقات','applications'));html+='<section class="shell-surface"><h3>وصول سريع</h3><div class="shell-links">'+links.join('')+'</div></section>';$('shell-dashboard-content').innerHTML=html;if(typeof refreshCashDashboard==='function')void refreshCashDashboard();
 }catch(e){if(request===shellDashboardRequest){$('shell-dashboard-content').replaceChildren();$('shell-dashboard-error').textContent=e.message;}}}

function renderSettingsHub(){const group=shellSettingsGroup,admin=actor.role==='school_admin';let title='',items=[];
 if(group==='students'){title='إعدادات الطلاب وأولياء الأمور';if(admin)items=[['الصفوف والشعب والأقسام','basic:sections'],['المواد الدراسية','basic:subjects'],['لوائح الرسوم','basic:fees']];}
 if(group==='academic'){title='إعدادات الدرجات والشهادات';if(admin)items=[['المواد وتوزيعها','basic:subjects'],['التقديرات والمستويات','basic:ratings']];items.push(['كشوف الرصد','academic-reports'],['الشهادات','certificates']);}
 if(group==='exams'){title='إعدادات الكنترول';items=[['تعريف القاعات وتوزيع الأرقام','exams']];if(admin)items.push(['ربط الشعب بقسم البنين والبنات','basic:sections']);}
 if(group==='finance'){title='إعدادات المالية والحسابات';items=[['دليل الحسابات','finance'],['الصناديق والبنوك','treasury'],['الأرصدة الافتتاحية','opening'],['العملات وأسعار الصرف','currency']];if(admin)items.push(['لوائح رسوم الطلاب','basic:fees']);}
 if(group==='transport'){title='إعدادات النقل المدرسي';if(admin)items=[['الخطوط والرسوم وأصحاب الباصات','basic:buses']];items.push(['اشتراكات الطلاب','transport']);}
 if(group==='school'){title='هوية المدرسة وصلاحياتها';if(admin)items=[['الشعار وخلفية الدخول','tenant'],['المستخدمون والصلاحيات','school-users'],['بيانات المدرسة والفترات','settings'],['إدارة التطبيقات','applications']];}
 $('shell-settings-panel').innerHTML=`<h2>${title}</h2><div class="shell-settings-grid">${items.map(([label,action])=>shellButton(label,action)).join('')}</div>${!items.length?'<p>إعدادات هذا القسم من صلاحية مدير المدرسة.</p>':''}`;
}
function renderReportCenter(category='academic'){
 const root=$('shell-reports-panel'),title=category==='financial'?'تقارير مالية':'تقارير أكاديمية',items=workspaceReportEntries(category).filter(t=>t.allowed());
 root.replaceChildren();const heading=document.createElement('h2');heading.textContent=title;const note=document.createElement('p');note.className='muted';note.textContent='اختر التقرير؛ تُعرض البيانات حسب الفرع والعام الدراسي وصلاحيات حسابك.';const list=document.createElement('div');list.className='report-center-list';root.append(heading,note,list);
 const icons={'academic-reports':'Table2',certificates:'Award',archive:'Archive','student-summary':'BookOpenCheck','student-contacts':'Contact','student-list':'UsersRound',documents:'Files',rooms:'DoorOpen','door-lists':'ClipboardList',seats:'IdCard','seat-labels':'Tag',secrets:'KeyRound',transport:'BusFront','account-statement':'ReceiptText','trial-balance':'Scale'};
 for(const item of items){const button=document.createElement('button');button.type='button';button.className='report-center-item';button.dataset.reportKey=item.key;const icon=document.createElement('span');icon.className='report-center-icon';icon.setAttribute('aria-hidden','true');if(globalThis.lucide?.icons[icons[item.key]])icon.append(lucide.createElement(lucide.icons[icons[item.key]]));const text=document.createElement('span');text.className='report-center-text';const name=document.createElement('strong');name.textContent=item.label;const description=document.createElement('small');description.textContent=item.description;text.append(name,description);const arrow=document.createElement('span');arrow.className='report-center-arrow';arrow.setAttribute('aria-hidden','true');arrow.textContent='‹';button.append(icon,text,arrow);button.onclick=()=>openWorkspaceTab('reports',item.key).catch(e=>message(e.message,true));list.append(button);}
 if(!items.length){const empty=document.createElement('p');empty.textContent='لا توجد تقارير متاحة لهذا الحساب في هذا القسم.';root.append(empty);}
}
async function renderTransportPage(){const root=$('shell-transport-panel');root.textContent='جارٍ تحميل اشتراكات النقل…';const data=await api(directoryPath('student-directory'));if(schoolPage!=='transport')return;const periodId=workspaceContext?.periodId,rows=data.enrollments.filter(e=>e.period_id===periodId&&e.bus_id);root.innerHTML='<div class="shell-toolbar"><div><h2>اشتراكات نقل الطلاب</h2><p class="muted">رسوم نقل الطالب في العام الدراسي المحدد.</p></div>'+(actor.role==='school_admin'?shellButton('إعداد الخطوط والرسوم','basic:buses'):'')+shellButton('تعديل قيد طالب','students')+'</div>';const table=reportTable(['رقم الملف','الطالب','الخط','رسوم النقل','العملة'],rows.map(e=>[e.file_number,data.students.find(s=>s.id===e.student_id)?.name||'',e.bus_label||data.buses.find(b=>b.id===e.bus_id)?.route_name||'',e.bus_fee==null?'—':money(e.bus_fee),e.bus_currency||'']));const wrap=document.createElement('div');wrap.className='accounts-table-wrap';wrap.append(table);root.append(wrap);if(!rows.length){const p=document.createElement('p');p.textContent='لا توجد اشتراكات نقل في هذا العام والفرع.';root.append(p);}}

const shellOriginalChart=renderChart;renderChart=function(){shellOriginalChart();renderAccountExplorer();};
function renderAccountExplorer(){const tree=$('shell-account-tree'),detail=$('shell-account-detail');if(!tree)return;tree.replaceChildren();const all=chartData.accounts,q=$('account-search').value.trim().toLowerCase();if(!all.some(a=>a.id===shellAccountId))shellAccountId=all[0]?.id||null;const children=new Map();for(const a of all){const key=a.parent_id||'';if(!children.has(key))children.set(key,[]);children.get(key).push(a);}const visible=new Set();if(q){for(const a of all)if((a.code+' '+a.name+' '+a.name_en).toLowerCase().includes(q)){let x=a;while(x&&!visible.has(x.id)){visible.add(x.id);x=all.find(b=>b.id===x.parent_id);}}}
 const append=(id,host)=>{for(const a of children.get(id)||[]){if(q&&!visible.has(a.id))continue;const b=document.createElement('button');b.type='button';b.textContent=a.code+' — '+a.name;b.className=a.id===shellAccountId?'selected':'';b.onclick=()=>{shellAccountId=a.id;renderAccountExplorer();};if(children.has(a.id)){const d=document.createElement('details');d.open=!!q||!a.parent_id||a.id===shellAccountId||hasSelectedChild(a.id);const summary=document.createElement('summary');summary.append(b);d.append(summary);append(a.id,d);host.append(d);}else host.append(b);}};
 const hasSelectedChild=id=>{let a=all.find(x=>x.id===shellAccountId);const visited=new Set();while(a?.parent_id&&!visited.has(a.id)){visited.add(a.id);if(a.parent_id===id)return true;a=all.find(x=>x.id===a.parent_id);}return false;};append('',tree);
 const selected=all.find(a=>a.id===shellAccountId);detail.replaceChildren();if(!selected){detail.textContent='أنشئ دليل الحسابات أو اختر حسابًا لعرض تفاصيله.';return;}const head=document.createElement('h3');head.textContent=selected.code+' — '+selected.name;const meta=document.createElement('p');meta.textContent=[selected.kind==='summary'?'حساب تجميعي':'حساب فرعي',selected.normal_balance==='credit'?'طبيعته دائن':'طبيعته مدين',selected.active?'نشط':'غير نشط'].join(' • ');detail.append(head,meta);const actions=document.createElement('div');actions.className='shell-links';const report=document.createElement('button');report.type='button';report.className='secondary';report.textContent='كشف حركة الحساب';report.onclick=async()=>{await navigateSchool('reports');if(schoolPage!=='reports')return;try{await loadChart();$('report-account').value=selected.id;$('report-form').scrollIntoView({block:'start'});}catch(e){message(e.message,true);}};actions.append(report);if(chartData.canManage&&selected.parent_id&&(!chartData.branchId||selected.branch_id===chartData.branchId)){const edit=document.createElement('button');edit.type='button';edit.className='secondary';edit.textContent='تعديل الحساب';edit.onclick=()=>openChartAccount(selected);actions.append(edit);}detail.append(actions);const sub=children.get(selected.id)||[];if(sub.length){const table=reportTable(['الرقم','الحساب','النوع'],sub.map(a=>[a.code,a.name,a.kind==='summary'?'تجميعي':'فرعي']));const wrap=document.createElement('div');wrap.className='accounts-table-wrap';wrap.append(table);detail.append(wrap);}else{const p=document.createElement('p');p.className='muted';p.textContent='اختر كشف حركة الحساب لتحديد الفترة وعرض الرصيد والحركات المعتمدة.';detail.append(p);}}

installSchoolShell();

// Refresh only the approval count while on the dashboard; avoid rebuilding other controls.
let pendingApprovalRefresh=false;
async function refreshPendingApprovalCard(){
 const card=$('shell-dashboard-content')?.querySelector('[data-shell-action="grade-requests-review"]');
 if(pendingApprovalRefresh||document.hidden||schoolPage!=='home'||!card||!actor?.schoolId)return;
 const scope=JSON.stringify([actor.id,actor.schoolId,workspaceContext]);pendingApprovalRefresh=true;
 try{const data=await api('/api/schools/'+actor.schoolId+'/grade-requests?summary=pending');if(!card.isConnected||schoolPage!=='home'||scope!==JSON.stringify([actor?.id,actor?.schoolId,workspaceContext]))return;card.querySelector('strong').textContent=shellNumber(data.count);card.querySelector('small').textContent='المتبقي للاعتماد · لا ينقص بمجرد الاطلاع';}
 catch{if(card.isConnected&&schoolPage==='home'&&scope===JSON.stringify([actor?.id,actor?.schoolId,workspaceContext]))card.querySelector('small').textContent='تعذر تحديث العدد؛ اضغط تحديث المؤشرات';}
 finally{pendingApprovalRefresh=false;}
}
setInterval(refreshPendingApprovalCard,30000);
window.addEventListener('focus',refreshPendingApprovalCard);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshPendingApprovalCard();});
