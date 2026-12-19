'use strict';
// Group existing workflows; their authorization and save/post handlers stay intact.
let workspaceGroup='school',workspaceTab='marks',workspaceGroupBusy=false,systemGroupRequest=0;
const groupAdmin=()=>actor?.role==='school_admin';
const groupRecords=()=>['school_admin','branch_manager','deputy','student_affairs','administrative'].includes(actor?.role);
const workspaceGroups=[
 {key:'school',title:'البرنامج المدرسي',tabs:[
  {key:'teacher-grades',label:'درجاتي وطلباتي',page:'system-overview',system:'teacher-grades',allowed:()=>actor?.role==='teacher'&&shellEffective('academics')},
  {key:'marks',label:'الدرجات',page:'academic',action:'academic',allowed:()=>shellGrade()&&shellEffective('academics')},
  {key:'query',label:'استعلام وتعديل الطلاب',page:'students',mode:'query',allowed:shellStudy},
  {key:'sections',label:'توزيع الشعب',page:'students',mode:'sections',allowed:shellStudy},
  {key:'guardians',label:'أولياء الأمور',page:'students',mode:'guardians',allowed:shellStudy},
  {key:'guardian-review',label:'مراجعة الارتباطات',page:'students',mode:'guardian-review',allowed:shellStudy},
  {key:'documents',label:'الوثائق والتسليم',page:'student-records',action:'student-records',allowed:groupRecords},
  {key:'grade-requests',label:'طلبات تعديل الدرجات',page:'grade-requests',action:'grade-requests',allowed:()=>shellGrade()&&shellEffective('academics')},
  {key:'transport',label:'اشتراكات النقل',page:'transport',action:'transport',allowed:()=>shellStudy()&&shellEffective('transport')}
 ]},
 {key:'basic',title:'المدخلات الأساسية',tabs:[
  {key:'subjects',icon:'BookOpen',section:'الدراسة والدوام',label:'المواد الدراسية',page:'basic',action:'basic:subjects',allowed:groupAdmin},
  {key:'grades',icon:'GraduationCap',section:'الدراسة والدوام',label:'الصفوف الدراسية',page:'system-overview',system:'grade-catalog',allowed:groupAdmin},
  {key:'sections',icon:'Layers',section:'الدراسة والدوام',label:'الشعب والأقسام',page:'basic',action:'basic:sections',allowed:groupAdmin},
  {key:'study-shifts',icon:'Clock',section:'الدراسة والدوام',label:'فترات الدوام',page:'system-overview',system:'study-shifts',allowed:()=>['school_admin','branch_manager'].includes(actor?.role)},
  {key:'fees',icon:'WalletCards',section:'الرسوم والنقل',label:'لوائح الرسوم',page:'basic',action:'basic:fees',allowed:()=>groupAdmin()&&shellEffective('finance')},
  {key:'buses',icon:'BusFront',section:'الرسوم والنقل',label:'خطوط الباصات',page:'basic',action:'basic:buses',allowed:()=>groupAdmin()&&shellEffective('transport')},
  {key:'ratings',icon:'Award',section:'التقييم',label:'التقديرات',page:'basic',action:'basic:ratings',allowed:()=>groupAdmin()&&shellEffective('academics')}
 ]},
 {key:'exams',title:'الاختبارات والكنترول',tabs:[
  {key:'seats',label:'أرقام الجلوس والقاعات',page:'academic',action:'exams',allowed:()=>shellGrade()&&shellEffective('exams')},
  {key:'secrets',label:'الأرقام السرية والكشوف',page:'exam-secrets',action:'exam-secrets',allowed:()=>['school_admin','branch_manager'].includes(actor?.role)&&shellEffective('exams')}
 ]},
 {key:'finance',title:'الأستاذ العام',tabs:[
  {key:'cash-monitor',label:'متابعة الصندوق',page:'system-overview',system:'cash-monitor',allowed:()=>shellFinance()&&shellEffective('finance')},

  ...[['receipt','سندات القبض'],['payment','سندات الصرف'],['daily','القيود اليومية']].map(([key,label])=>({key,label,page:'vouchers',voucher:key,allowed:()=>shellFinance()&&shellEffective('finance')})),
  {key:'opening',label:'القيود الافتتاحية',page:'finance',action:'opening',allowed:()=>shellFinance()&&shellEffective('finance')},
  {key:'treasury',label:'الخزائن والبنوك',page:'finance',action:'treasury',allowed:()=>shellFinance()&&shellEffective('finance')},
  {key:'chart',label:'دليل الحسابات',page:'finance',action:'finance',allowed:()=>shellFinance()&&shellEffective('finance')},
 ]},
 {key:'system',title:'إدارة النظام',tabs:[
  {key:'identity',label:'بيانات المدرسة',icon:'School',page:'system-overview',system:'identity',allowed:groupAdmin},
  {key:'branches',label:'الفروع',icon:'Network',page:'system-overview',system:'branches',allowed:groupAdmin},
  {key:'periods',label:'السنوات والفترات',icon:'CalendarDays',page:'system-overview',system:'periods',allowed:groupAdmin},
  {key:'appearance',label:'رابط المدرسة ومظهر الدخول',icon:'PanelsTopLeft',page:'system-overview',system:'appearance',allowed:groupAdmin},
  {key:'applications',label:'إدارة التطبيقات',icon:'LayoutGrid',page:'applications',action:'applications',allowed:groupAdmin},
  {key:'staff',label:'سجل الموظفين',section:'المستخدمون والوصول',icon:'Contact',page:'system-overview',system:'staff',allowed:groupAdmin},
  {key:'users',label:'المستخدمون والصلاحيات',icon:'UsersRound',page:'system-overview',system:'users',allowed:()=>delegatedCapability('roles.delegate')},
  {key:'teacher-assignments',label:'صفوف المعلمين وموادهم',icon:'BookOpenCheck',page:'system-overview',system:'teacher-assignments',allowed:()=>['school_admin','branch_manager'].includes(actor?.role)},
  {key:'role-access',label:'الأدوار والصلاحيات',icon:'ShieldCheck',page:'system-overview',system:'role-access',allowed:()=>delegatedCapability('roles.delegate')},
  {key:'currency',label:'العملات وأسعار الصرف',icon:'Coins',page:'system-overview',system:'currency',allowed:()=>shellFinance()&&shellEffective('finance')},
  {key:'annual-closings',label:'الإغلاقات السنوية',icon:'Archive',page:'system-overview',system:'annual-closings',allowed:groupAdmin}
 ]},
 {key:'reports',title:'التقارير والطباعة',tabs:[
  {key:'center',label:'تقارير أكاديمية',reportHub:'academic',page:'report-center',action:'report-center:academic',allowed:()=>true},
  {key:'financial',label:'تقارير مالية',reportHub:'financial',page:'report-center',action:'report-center:financial',allowed:()=>true},
  {key:'academic-reports',label:'طباعة كشوفات الرصد',description:'كشوف فارغة للرصد اليدوي حسب المادة والفترة.',reportCategory:'academic',page:'academic',action:'academic-reports',allowed:()=>shellGrade()&&shellEffective('academics')},
  {key:'certificates',label:'طباعة الشهادات',description:'الشهادات الشهرية والفصلية والنهائية.',reportCategory:'academic',page:'academic',action:'certificates',allowed:()=>shellGrade()&&shellEffective('academics')},
  {key:'archive',label:'شهادات الأرشيف',description:'عرض وطباعة الشهادات المحفوظة.',reportCategory:'academic',page:'certificate-archive',action:'certificate-archive',allowed:()=>shellGrade()&&shellEffective('academics')},
  {key:'student-summary',label:'طباعة شهادة نقل طالب',description:'ابحث بالاسم أو رقم الملف لمعاينة استمارة درجات أعمال السنة وطباعتها.',reportCategory:'academic',page:'academic',action:'academic',allowed:()=>shellGrade()&&shellEffective('academics')},
  {key:'primary-rosters',label:'الكشوفات النصفية والنهائية',description:'كشوف الصفوف ١–٨ والأول الثانوي والثاني العلمي، للبنين ثم البنات.',reportCategory:'academic',page:'academic',action:'primary-rosters',allowed:()=>shellGrade()&&shellEffective('academics')},
  {key:'student-contacts',label:'كشف عناوين الطلاب وأرقام التواصل',description:'أسماء الطلاب وصفوفهم وعناوينهم وهواتفهم.',reportCategory:'academic',page:'system-overview',system:'student-contacts',allowed:shellStudy},
  {key:'documents',label:'نواقص الوثائق والتسليم',description:'متابعة ملفات الطلاب وتسليم الكتب والزي.',reportCategory:'academic',page:'student-records',action:'student-records',allowed:groupRecords},
  {key:'account-statement',label:'كشف حساب',description:'حركة حساب العميل أو الحساب المختار وأرصدته.',reportCategory:'financial',page:'reports',action:'report-account-statement',allowed:()=>shellFinance()&&shellEffective('finance')},
  {key:'fee-notices',label:'إشعارات الرسوم لأولياء الأمور',description:'عرض رصيد ولي الأمر وإصدار إشعار بالقسط أو إعادة طباعته.',reportCategory:'financial',page:'report-center',action:'report-fee-notices',allowed:()=>shellFinance()&&shellEffective('finance')&&accessAllowed('students.read')&&accessAllowed('finance.print')},
  {key:'trial-balance',label:'ميزان المراجعة',description:'أرصدة أول المدة والحركة وأرصدة آخر المدة.',reportCategory:'financial',page:'reports',action:'report-trial-balance',allowed:()=>shellFinance()&&shellEffective('finance')}
 ]}
];
function allowedWorkspaceTabs(group){return group.tabs.filter(tab=>tab.allowed());}
function workspaceReportEntries(category){return workspaceGroups.find(g=>g.key==='reports').tabs.filter(t=>t.reportCategory===category);}
function inferWorkspaceGroup(){
 if(workspaceGroupBusy||schoolPage==='home')return;
 const current=workspaceGroups.find(g=>g.key===workspaceGroup)?.tabs.find(t=>t.key===workspaceTab);
 if(current?.page===schoolPage&&current.allowed())return;
 const candidates=workspaceGroups.flatMap(g=>allowedWorkspaceTabs(g).map(t=>({g,t}))).filter(x=>x.t.page===schoolPage);
 if(candidates.length){workspaceGroup=candidates[0].g.key;workspaceTab=candidates[0].t.key;}
}
// Share the original panels and tab handlers with the other workspaces.
function layoutAdministration(vertical){
 const frame=$('system-layout'),tabs=$('workspace-section-tabs'),bar=$('report-context-bar');
 const panels=[$('system-overview'),$('applications-panel'),$('basic-inputs-dialog')];
 if(vertical){
  frame.dataset.group=workspaceGroup;
  if(frame.hidden){
   frame.hidden=false;
   $('system-sidebar').append(tabs);
   frame.append(...panels);
  }
  if(frame.previousElementSibling!==$('workspace-footer'))$('workspace-footer').after(frame);
  tabs.setAttribute('aria-orientation','vertical');
 }else{
  if(!frame.hidden){
   frame.hidden=true;
   $('system-toggle').setAttribute('aria-expanded','false');
   frame.after(...panels);
   tabs.removeAttribute('aria-orientation');
  }
  $('workspace-footer').after(tabs);
  tabs.after(bar);
 }
}
function addAdministrationTab(root,button,tab){
 const section=tab.section||(['users','teacher-assignments','role-access'].includes(tab.key)?'المستخدمون والوصول':
  ['currency','annual-closings'].includes(tab.key)?'المالية والإغلاقات':'إعدادات المدرسة');
 if(root.lastElementChild?.dataset.section!==section){
  const title=document.createElement('span');
  title.className='system-section-label';title.setAttribute('aria-hidden','true');title.textContent=section;
  root.append(title);
 }
 button.dataset.section=section;
 const icon=globalThis.lucide?.icons[tab.icon];
 if(icon){
  const svg=lucide.createElement(icon);
  svg.classList.add('design-icon');svg.setAttribute('aria-hidden','true');button.prepend(svg);
 }
}
function workspaceTabKeydown(e){
 const vertical=this.getAttribute('aria-orientation')==='vertical';
 const step={ArrowLeft:1,ArrowRight:-1,ArrowDown:vertical?1:0,ArrowUp:vertical?-1:0}[e.key];
 if(e.target.getAttribute('role')!=='tab'||(!step&&e.key!=='Home'&&e.key!=='End'))return;
 e.preventDefault();
 const tabs=[...this.querySelectorAll('[role=tab]')],i=tabs.indexOf(e.target);
 tabs[e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+step+tabs.length)%tabs.length].focus();
}
function refreshWorkspaceGroups(){
 const platform=!actor||actor.role==='platform_owner';$('workspace-section-tabs').hidden=platform||schoolPage==='home';$('workspace-groups-nav').hidden=platform;$('system-overview').hidden=platform||schoolPage!=='system-overview';
 if(!platform)inferWorkspaceGroup();
 const vertical=!platform&&(
  (workspaceGroup==='system'&&['applications','system-overview'].includes(schoolPage))||
  (workspaceGroup==='basic'&&['basic','system-overview'].includes(schoolPage))
 );
 layoutAdministration(vertical);
 if(platform){$('report-context-bar').hidden=true;return;}
 for(const group of workspaceGroups){const button=$('workspace-group-'+group.key);button.hidden=!allowedWorkspaceTabs(group).length;const on=workspaceGroup===group.key&&schoolPage!=='home';button.classList.toggle('selected',on);button.toggleAttribute('aria-current',on);}
 const group=workspaceGroups.find(g=>g.key===workspaceGroup),tabs=allowedWorkspaceTabs(group),root=$('workspace-section-tabs');if(schoolPage!=='home')$('workspace-title').textContent=group.title;root.setAttribute('aria-label',group.title);
 const focusKey=vertical&&root.contains(document.activeElement)?document.activeElement.dataset.workspaceTab:null;
 root.replaceChildren();
 const activeTab=group.tabs.find(t=>t.key===workspaceTab);
 // Report data can load before navigation commits the requested tab.
 if(schoolPage==='reports'&&!workspaceGroupBusy)reportAccountPicker.setMode(workspaceTab==='account-statement');
 if(vertical){
  const toggle=$('system-toggle');
  toggle.title='أقسام '+group.title;
  if(workspaceGroup==='basic'&&schoolPage==='basic'){
   $('basic-inputs-dialog').querySelector('.dialog-header h2').textContent=activeTab?.label||group.title;
  }
  if(toggle.dataset.current!==workspaceTab){
   toggle.setAttribute('aria-expanded','false');toggle.dataset.current=workspaceTab;
  }
  toggle.textContent=tabs.find(t=>t.key===workspaceTab)?.label||group.title;
 }
 for(const tab of tabs.filter(t=>!t.reportCategory)){
  const button=document.createElement('button');
  button.type='button';button.dataset.workspaceTab=tab.key;button.textContent=tab.label;
  button.setAttribute('role','tab');
  button.setAttribute('aria-selected',String(workspaceTab===tab.key||!!tab.reportHub&&tab.reportHub===activeTab?.reportCategory));
  button.onclick=()=>{
   if(vertical&&$('system-toggle').offsetWidth){
    $('system-toggle').setAttribute('aria-expanded','false');
    $('system-toggle').focus({preventScroll:true});
   }
   return openWorkspaceTab(group.key,tab.key).catch(e=>message(e.message,true));
  };
  if(vertical)addAdministrationTab(root,button,tab);
  root.append(button);
 }
 if(focusKey){
  const target=$('system-toggle').offsetWidth&&$('system-toggle').getAttribute('aria-expanded')==='false'
   ?$('system-toggle'):[...root.querySelectorAll('button')].find(b=>b.dataset.workspaceTab===focusKey);
  target?.focus({preventScroll:true});
 }
 const reportDetail=workspaceGroup==='reports'&&!!activeTab?.reportCategory&&schoolPage!=='home';
 $('report-context-bar').hidden=!reportDetail;
 const printingCertificates=reportDetail&&activeTab.key==='certificates';
 $('academic-reports-close').closest('.dialog-header').hidden=printingCertificates||reportDetail&&['academic-reports','primary-rosters'].includes(activeTab.key);
 const documents=reportDetail&&activeTab.key==='documents'&&schoolPage==='student-records';
 $('report-records-count').hidden=!documents;
 $('student-records-panel').classList.toggle('report-records',documents);
 if(documents)$('report-records-count').textContent=$('records-count')?.textContent||'';
 if(reportDetail){$('report-context-title').textContent=printingCertificates?'التقارير الأكاديمية / '+activeTab.label:activeTab.label;$('report-context-back').textContent=activeTab.reportCategory==='financial'?'رجوع للتقارير المالية':'رجوع للتقارير الأكاديمية';}
 const transferView=reportDetail&&workspaceTab==='student-summary';
 $('academic-portal').dataset.reportView=transferView?'student-summary':'';
 if(transferView&&$('academic-message').textContent==='اختر طالبًا، أو افتح الشهرية حسب الطالب أو حسب الصف.')$('academic-message').textContent='ابحث برقم الملف أو الاسم لاختيار الطالب.';
 root.onkeydown=workspaceTabKeydown;
 if(schoolPage==='system-overview'){$('workspace-title').textContent=group.title;for(const id of ['schools','platform-summary','platform-toolbar','empty','no-results'])$(id).hidden=true;}
 $('school-finance').dataset.groupFinanceTab=schoolPage==='finance'&&workspaceGroup==='finance'?workspaceTab:'chart';
 $('treasury-list').closest('details').classList.add('group-treasury-panel');$('opening-list').closest('details').classList.add('group-opening-panel');
 $('school-students').dataset.sheetMode=globalThis.studentSheetMode||'roster';
}
async function openWorkspaceTab(groupKey,key){
 closeSchoolApps();
 if(workspaceGroupBusy)return;const group=workspaceGroups.find(g=>g.key===groupKey),tab=group?.tabs.find(t=>t.key===key);if(!tab||!tab.allowed()){message('هذا القسم غير متاح لحسابك',true);return;}
 if(globalThis.studentSheetCanLeave&&!studentSheetCanLeave())return;
 if(typeof financeCanLeave==='function'&&!financeCanLeave())return;
 const previous={group:workspaceGroup,tab:workspaceTab};workspaceGroupBusy=true;
 try{
  if(tab.mode){await navigateSchool('students');if(schoolPage!=='students')return;globalThis.studentSheetMode=tab.mode;if($('directory-branch-view'))$('directory-branch-view').value='current';await loadDirectory();}
  else if(tab.system){await navigateSchool('system-overview');if(schoolPage!=='system-overview')return;await renderSystemOverview(tab.system);}
  else if(tab.voucher){await navigateSchool('vouchers');if(schoolPage==='vouchers'){selectVoucherTab(tab.voucher);openFinanceDefault(tab.voucher);}}
  else if(tab.modal){await navigateSchool('finance');if(schoolPage==='finance')await shellAction('currency');}
  else await shellAction(tab.action);
  if(schoolPage===tab.page){workspaceGroup=group.key;workspaceTab=tab.key;}else{workspaceGroup=previous.group;workspaceTab=previous.tab;}
 }finally{workspaceGroupBusy=false;refreshWorkspaceGroups();if(schoolPage==='students')renderDirectory();}
}
function installWorkspaceGroups(){
 const old=document.createElement('div');old.id='workspace-legacy-nav';const nav=$('school-nav'),home=$('school-home-nav');for(const node of [...nav.children])if(node!==home)old.append(node);nav.append(old);
 const grouped=document.createElement('div');grouped.id='workspace-groups-nav';for(const group of workspaceGroups){const b=document.createElement('button');b.type='button';b.id='workspace-group-'+group.key;b.className='nav-item';b.textContent=group.title;b.onclick=()=>{const tabs=allowedWorkspaceTabs(group).filter(t=>!t.reportCategory);if(tabs.length){const current=group.tabs.find(t=>t.key===workspaceTab),preferred=group.key==='reports'&&workspaceGroup==='reports'?tabs.find(t=>t.reportHub===current?.reportCategory)?.key:null;openWorkspaceTab(group.key,preferred||(workspaceGroup===group.key&&tabs.some(t=>t.key===workspaceTab)?workspaceTab:tabs[0].key)).catch(e=>message(e.message,true));}};grouped.append(b);}nav.append(grouped);
 const tabs=document.createElement('nav');tabs.id='workspace-section-tabs';tabs.setAttribute('role','tablist');tabs.hidden=true;$('workspace-footer').after(tabs);
 const reportBar=document.createElement('div');reportBar.id='report-context-bar';reportBar.hidden=true;const reportBack=document.createElement('button');reportBack.id='report-context-back';reportBack.type='button';reportBack.onclick=()=>openWorkspaceTab('reports',workspaceGroups.find(g=>g.key==='reports').tabs.find(t=>t.key===workspaceTab)?.reportCategory==='financial'?'financial':'center').catch(e=>message(e.message,true));const reportTitle=document.createElement('strong');reportTitle.id='report-context-title';const count=document.createElement('span');count.id='report-records-count';count.hidden=true;reportBar.append(reportTitle,count,reportBack);tabs.after(reportBar);
 for(const id of ['academic-reports-close','exam-control-close']){const button=$(id),previous=button.onclick;button.onclick=event=>workspaceGroup==='reports'?reportBack.onclick():previous?.call(button,event);}
 const panel=document.createElement('section');panel.id='system-overview';panel.hidden=true;document.querySelector('#workspace > main').append(panel);
 const frame=document.createElement('div'),side=document.createElement('div'),toggle=document.createElement('button');
 frame.id='system-layout';frame.hidden=true;side.id='system-sidebar';
 toggle.id='system-toggle';toggle.type='button';toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls',tabs.id);
 toggle.onclick=()=>toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'));
 side.onkeydown=e=>{
  if(e.key==='Escape'&&toggle.offsetWidth&&toggle.getAttribute('aria-expanded')==='true'){
   e.preventDefault();toggle.setAttribute('aria-expanded','false');toggle.focus();
  }
 };
 side.append(toggle);frame.append(side);reportBar.after(frame);
 const legacyMenu=document.createElement('div');legacyMenu.id='workspace-menu-legacy';legacyMenu.hidden=true;document.body.append(legacyMenu);const menu=$('school-apps-menu');legacyMenu.append(...menu.children);menu.append($('workspace-group-system'),$('workspace-group-basic'));
}
const groupedOriginalView=applyWorkspaceView;applyWorkspaceView=function(){groupedOriginalView();if($('workspace-section-tabs'))refreshWorkspaceGroups();};
const groupedOriginalNavigation=applyShellNavigation;applyShellNavigation=function(){groupedOriginalNavigation();if($('workspace-section-tabs'))refreshWorkspaceGroups();};
const groupedOriginalBasic=selectBasicTab;selectBasicTab=async function(which){await groupedOriginalBasic(which);if(schoolPage==='basic'&&!workspaceGroupBusy){workspaceGroup='basic';workspaceTab=which;refreshWorkspaceGroups();}};
const groupedOriginalVoucher=selectVoucherTab;selectVoucherTab=function(which){groupedOriginalVoucher(which);if(schoolPage==='vouchers'&&!workspaceGroupBusy){workspaceGroup='finance';workspaceTab=which;refreshWorkspaceGroups();}};
async function renderSystemOverview(tab){
 if(tab==='staff'){++systemGroupRequest;return renderStaffDirectory();}
 if(tab==='annual-closings')return renderAnnualClosings();
 if(tab==='study-shifts')return renderStudyShifts();
 const request=++systemGroupRequest,root=$('system-overview'),school=schools.find(s=>s.id===actor.schoolId);root.innerHTML='<p role="status">جارٍ تحميل بيانات الإدارة…</p>';
 let columns=[],rows=[],actionLabel='',action=null;
 if(tab==='identity'){columns=['البيان','القيمة'];rows=[['اسم المدرسة',school.name],['الاسم الإنجليزي',school.nameEn],...Object.entries({governorate:'المحافظة',district:'المديرية',principalName:'مدير المدرسة',educationOffice:'مكتب التربية',phone:'الهاتف',email:'البريد',address:'العنوان'}).map(([k,label])=>[label,school.profile?.[k]||'—'])];actionLabel='تعديل بيانات المدرسة';action=()=>openSchool(school);}
 if(tab==='branches'){const data=await api('/api/workspace');columns=['رقم الفرع','اسم الفرع','الحالة'];rows=(data.branches||[]).map(b=>[b.number??'—',b.name,b.active===0?'غير مفعل':'متاح']);actionLabel='طلب فرع جديد';action=()=>{openSchool(school);$('request-branch-button').click();};}
 if(tab==='periods'){const data=await api('/api/schools/'+actor.schoolId+'/periods');columns=['نوع الفترة','الاسم','من','إلى','الحالة'];rows=data.periods.map(p=>[periodKinds[p.kind]||p.kind,p.name,displayDate(p.start_date),displayDate(p.end_date),{draft:'مسودة',active:'مفعلة',closed:'مغلقة'}[p.state]]);actionLabel='إدارة الفترات';action=()=>openPeriods(school);}
 if(tab==='users'){const data=await api('/api/schools/'+actor.schoolId+'/access-control');columns=['رقم المستخدم','الاسم','الدور','النطاق','إدارة المستخدمين'];rows=data.users.map(u=>[u.user_number||'—',u.name,u.access_role_name||roleNames[u.role]||u.role,u.scopeLabel,u.managementLabel]);actionLabel=actor.role==='school_admin'?'إضافة مستخدم أو تعديل الصلاحيات':'إدارة صلاحيات الموظفين';action=()=>{if(actor.role==='school_admin'){openSchool(school);$('tab-staff').click();}else{accessTab='users';return openWorkspaceTab('system','role-access');}};}
 if(tab==='appearance'){columns=['البيان','القيمة'];rows=[['اسم رابط المدرسة',school.tenantSlug||'—'],['شعار المدرسة',school.logo?'موجود':'لم يحدد']];actionLabel='تعديل الرابط والشعار وخلفية الدخول';action=()=>openTenantSettings(school.id);}
 if(tab==='currency'){const data=await api(currencyPath());columns=['البيان','القيمة'];rows=[['العملة الأساسية',data.currency||'لم تحدد'],['الحالة',data.locked?'مثبتة بعمليات معتمدة':'قابلة للتعديل حسب الصلاحية']];actionLabel='إعداد العملات وأسعار الصرف';action=()=>shellAction('currency');}
 if(request!==systemGroupRequest||schoolPage!=='system-overview')return;
 const title=workspaceGroups.find(g=>g.key==='system').tabs.find(t=>t.key===tab).label;root.innerHTML='<div class="sheet-heading"><h2>'+shellEscape(title)+'</h2><button type="button" id="system-group-manage">'+shellEscape(actionLabel)+'</button></div><div class="sheet-scroll system-sheet"></div>';
 const table=reportTable(columns,rows);table.classList.add('workspace-sheet');
 if(columns.length>3){
  table.classList.add('system-records');
  for(const row of [...table.rows].slice(1)){
   for(const cell of row.cells)cell.dataset.label=columns[cell.cellIndex];
  }
 }
 root.querySelector('.sheet-scroll').append(table);$('system-group-manage').onclick=action;if(!rows.length)root.insertAdjacentHTML('beforeend','<p>لا توجد بيانات مسجلة في هذا القسم.</p>');
}
installWorkspaceGroups();
