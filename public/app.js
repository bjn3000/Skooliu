// Explicit delegated capabilities never fall back to legacy role defaults.
function delegatedCapability(key){return actor?.role==='school_admin'||actor?.role==='branch_manager'&&!!actor?.accessProfile?.permissions.includes(key);}
function financialRecordAllowed(type){return actor?.role!=='branch_manager'||!!actor?.accessProfile?.permissions.some(k=>k===type+'.write'||k===type+'.post');}
'use strict';
function gradeOptionLabel(code){const key=String(code??''),name=schools.find(s=>s.id===actor?.schoolId)?.profile?.gradeCatalog?.names?.[key];return name?key+' — '+classLabels.grade(name):key.replace(/^(\d+)S$/,'$1 علمي').replace(/^(\d+)L$/,'$1 أدبي');}
const $=id=>document.getElementById(id);
function displayDate(value){if(!value)return '';const parts=value.split('-');return parts.length===3?parts[2]+'/'+parts[1]+'/'+parts[0]:value;}
function storageDate(value){const text=value.trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632));if(!text)return '';const m=/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text);if(!m)return 'invalid';return m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');}
function validDateInput(value){const iso=storageDate(value);if(!iso)return true;const d=new Date(iso+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===iso;}
const profileFields=['country','ministry','educationOffice','district','address','phone','email','license','licenseDate','establishedDate','governorate','principalName','districtSpecialist','districtExamHead','districtEducationDirector','governorateSpecialist','governorateExamDirector','governorateEducationDirector','generalExamDirector','attestationDirector'];
const roleNames={platform_owner:'مدير المنصة',school_admin:'مدير النظام',general_accountant:'المحاسب العام',branch_manager:'مدير المدرسة / الفرع',deputy:'الوكيل',branch_accountant:'محاسب الفرع',student_affairs:'شؤون الطلاب',teacher:'المعلم',administrative:'إداري',parent:'ولي الأمر'};
let schoolPage='home';let staffEditing=null;
let workspaceContext=null;
function workspaceYear(periods){return workspaceContext?.periodId?periods.find(p=>p.id===workspaceContext.periodId):undefined;}

let tenantContext=null;
let actor=null,csrf='',schools=[],editing=null,pendingLogo=null,pendingRepublicLogo=null,pendingEducationLogo=null,setup=false,setupAllowed=false;
const registrationWelcomeToken=new URLSearchParams(location.hash.slice(1)).get('welcome')||'';
const incomingSetupToken=new URLSearchParams(location.hash.slice(1)).get('setup')||'';
let setupToken=incomingSetupToken;
try{if(incomingSetupToken)sessionStorage.setItem('myschools_setup_token',incomingSetupToken);else setupToken=sessionStorage.getItem('myschools_setup_token')||'';}catch{}
if(location.hash)history.replaceState(null,'',location.pathname);
let messageTimer;
function message(text,error=false){$('message').textContent=text;$('message').className=error?'error':'';$('message').hidden=false;clearTimeout(messageTimer);messageTimer=setTimeout(()=>$('message').hidden=true,6500);}
async function api(path,{method='GET',body}={}){
 const retry=method==='GET'&&['/api/tenant','/api/setup','/api/me','/api/workspace','/api/schools','/api/branch-requests'].includes(path);
 let res,data;
 for(let attempt=0;;attempt++){
  try{
   res=await fetch(path,{method,credentials:'same-origin',headers:{...(body?{'Content-Type':'application/json'}:{}),...(csrf?{'X-CSRF-Token':csrf}:{})},body:body?JSON.stringify(body):undefined});
  }catch(error){
   if(error.name!=='TypeError')throw error;
   if(!retry||attempt>=2)throw Object.assign(new Error('تعذر الاتصال بالخادم. تحقق من الشبكة ثم أعد المحاولة.'),{connection:true});
   await new Promise(resolve=>setTimeout(resolve,300*(attempt+1)));
   continue;
  }
  if(retry&&attempt<2&&[502,503,504].includes(res.status)){
   await new Promise(resolve=>setTimeout(resolve,300*(attempt+1)));
   continue;
  }
  try{data=await res.json();}
  catch{throw Object.assign(new Error('تعذر قراءة رد الخادم ('+res.status+').'),{status:res.status});}
  break;
 }
 if(res.ok&&path==='/api/logout'){try{localStorage.setItem('skooliu-offline-locked','1');}catch{}}if(!res.ok){const error=new Error(data.error||'تعذر إتمام الطلب');error.status=res.status;error.code=data.code;if(data.code==='SUBSCRIPTION_REQUIRED'&&window.showSubscriptionLocked)window.showSubscriptionLocked();throw error;}if(data.gradeRequest)message('تم حفظ مسودة طلب رقم '+data.gradeRequest.number+'؛ افتح طلبات تعديل الدرجات لترحيلها.');if(data.draft&&data.requests)message('تم إنشاء مسودات طلبات التعبئة: '+data.requests.map(r=>r.number).join('، ')+'؛ الدرجات الرسمية لم تتغير.');return data;}
function setPasswordVisible(visible){$('login-password').type=visible?'text':'password';const label=visible?'إخفاء كلمة المرور':'إظهار كلمة المرور';$('toggle-password').setAttribute('aria-label',label);$('toggle-password').title=label;$('toggle-password').setAttribute('aria-pressed',String(visible));$('password-eye-slash').toggleAttribute('hidden',!visible);}
$('toggle-password').addEventListener('click',()=>setPasswordVisible($('login-password').type==='password'));
function showAuth(){document.title='Skooliu | تسجيل الدخول';document.querySelector('input[name="login-mode"][value="'+(tenantContext?.mode==='platform'?'platform':'school')+'"]').checked=true;syncLoginMode();$('first-login').hidden=true;$('login-mode-label').hidden=setup||tenantContext?.mode!=='legacy';setPasswordVisible(false);actor=null;csrf='';$('workspace').hidden=true;$('auth').hidden=false;$('auth-title').textContent=setup?'إنشاء حسابك الأول':'تسجيل الدخول';$('auth-description').textContent=setup?'أنشئ حساب إدارة المنصة والدعم الفني مرة واحدة.':'استخدم حسابك للوصول إلى المدارس المصرّح بها.';$('setup-name').hidden=!setup;$('owner-name').required=setup;$('login-password').minLength=setup?12:1;$('login-password').autocomplete=setup?'new-password':'current-password';$('setup-hint').hidden=!setup;$('auth-submit').textContent=setup?'إنشاء حساب المنصة':'تسجيل الدخول';$('auth-submit').disabled=setup&&!setupToken&&!setupAllowed;if(setup&&!setupToken&&!setupAllowed)$('setup-hint').textContent='زر الإنشاء غير مفعّل لأن هذه الصفحة فُتحت دون إذن التهيئة. افتح رابط التهيئة الأولى الذي أرسلته لك، ثم أنشئ حسابك من الصفحة نفسها.';}
async function showWorkspace(session){
 if(session.actor.role==='platform_owner'){
   resetDirectoryFilters();
 }
 schoolPage='home';document.title='Skooliu | إدارة المدارس';actor=session.actor;csrf=session.csrf;if(session.mustChangePassword){document.title='Skooliu | إكمال الدخول الأول';$('first-form').reset();$('first-name').value=actor.name||'';$('first-error').textContent='';$('auth').hidden=true;$('workspace').hidden=true;$('first-login').hidden=false;requestAnimationFrame(()=>$('first-password').focus());return;}$('first-login').hidden=true;$('auth').hidden=true;$('workspace').hidden=false;$('actor-name').textContent=actor.name;$('actor-role').textContent=actor.accessProfile?.name||roleNames[actor.role]||'مستخدم المدرسة';$('scope-label').textContent=actor.accessProfile?.name||roleNames[actor.role]||'حساب المدرسة';$('add-school').hidden=actor.role!=='platform_owner';$('school-identity').hidden=true;$('workspace-title').textContent=actor.role==='platform_owner'?'المدارس':'مدرستي';if(!['platform_owner','school_admin','general_accountant','branch_accountant','branch_manager','deputy','student_affairs','administrative','teacher'].includes(actor.role)){schools=[];$('empty').hidden=false;$('empty').textContent='هذا الحساب لا يملك صلاحية إدارة المدارس.';return;}await ensureWorkspace();await reloadSchools();await refreshBranchAlerts();applyRoleNavigation();}
async function reloadSchools(){$('apps-tenant').hidden=actor.role!=='school_admin';const data=await api('/api/schools');schools=data.schools;renderSchoolIdentity();render();applyWorkspaceView();}
function schoolLogo(logo,container){container.replaceChildren();if(logo){const img=document.createElement('img');img.src=logo;img.alt='شعار المدرسة';container.append(img);}else container.textContent='◈';}
function render(){
 if(actor?.role==='platform_owner'){renderPlatformDirectory(schools);return;}
 const q=ahmedFilter($('search').value);const shown=schools.filter(s=>ahmedFilter(s.name+' '+s.nameEn).includes(q));$('school-count').textContent=schools.length.toLocaleString('ar');$('empty').hidden=schools.length!==0;$('no-results').hidden=schools.length===0||shown.length!==0;const container=$('schools');container.replaceChildren();for(const school of shown){const card=document.createElement('article');card.className='school-card';const top=document.createElement('div');top.className='school-top';const logo=document.createElement('div');logo.className='school-logo';schoolLogo(school.logo,logo);const identity=document.createElement('div');const title=document.createElement('h2');title.textContent=school.name;identity.append(title);if(school.nameEn){const en=document.createElement('p');en.textContent=school.nameEn;en.dir='ltr';identity.append(en);}top.append(logo,identity);const info=document.createElement('p');info.textContent=[school.profile.country,school.profile.district].filter(Boolean).join(' · ')||'لم تُستكمل بيانات الموقع';const foot=document.createElement('div');foot.className='card-footer';const status=document.createElement('span');status.className='status';status.textContent='ملف المدرسة';const edit=document.createElement('button');edit.type='button';edit.className='secondary';edit.textContent='عرض وتعديل';edit.hidden=!['platform_owner','school_admin'].includes(actor.role);edit.addEventListener('click',()=>openSchool(school));const tenantButton=document.createElement('button');tenantButton.type='button';tenantButton.className='secondary';tenantButton.textContent=actor.role==='platform_owner'?'تعديل رابط المدرسة':'مظهر صفحة الدخول';tenantButton.hidden=!['platform_owner','school_admin'].includes(actor.role);tenantButton.onclick=()=>openTenantSettings(school.id);foot.append(tenantButton);status.textContent=actor.role==='platform_owner'?'رمز المدرسة: '+school.loginCode:'ملف المدرسة';foot.append(status,edit);if(actor.role==='platform_owner'&&school.tenantSlug){const link=document.createElement('p');link.className='school-tenant-address';link.dir='ltr';link.textContent=school.tenantSlug+'.'+(tenantContext?.baseDomain||location.hostname.replace(/^admin\./,''));card.append(top,info,link,foot);}else card.append(top,info,foot);container.append(card);}}
function openSchool(school=null){editing=school;pendingLogo=school?.logo||null;pendingRepublicLogo=school?.republicLogo||null;pendingEducationLogo=school?.educationLogo||null;const owner=actor.role==='platform_owner';$('school-form').reset();$('form-error').hidden=true;$('dialog-title').textContent=school?'بيانات المدرسة':'إضافة مدرسة';$('school-name').value=school?.name||'';$('school-branch-badge').textContent=workspaceContext?'الفرع '+workspaceContext.branchNumber:'';$('request-branch-button').hidden=!school||actor.role!=='school_admin';$('school-name-en').value=school?.nameEn||'';for(const field of profileFields)$('school-form').elements[field].value=['licenseDate','establishedDate'].includes(field)?displayDate(school?.profile[field]):school?.profile[field]||'';for(const id of ['school-name','school-name-en','logo-file','remove-logo','republic-logo-file','remove-republic-logo','education-logo-file','remove-education-logo'])$(id).disabled=!owner;$('identity-note').hidden=owner;schoolLogo(pendingLogo,$('logo-preview'));schoolLogo(pendingRepublicLogo,$('republic-logo-preview'));schoolLogo(pendingEducationLogo,$('education-logo-preview'));for(const button of document.querySelectorAll('.logo-pick'))button.disabled=!owner;configureSchoolTabs();selectSchoolTab('details');$('school-dialog').showModal();$('school-name').focus();}
$('add-school').addEventListener('click',()=>openSchool());$('search').addEventListener('input',()=>render());
for(const id of ['close-dialog','cancel-dialog'])$(id).addEventListener('click',()=>$('school-dialog').close());
$('remove-logo').addEventListener('click',()=>{pendingLogo=null;$('logo-file').value='';schoolLogo(null,$('logo-preview'));});
$('logo-file').addEventListener('change',async()=>{const file=$('logo-file').files[0];if(!file)return;if(file.size>1048576||!['image/png','image/jpeg','image/webp'].includes(file.type)){message('اختر صورة PNG أو JPEG أو WebP بحجم لا يتجاوز ١ ميغابايت',true);$('logo-file').value='';return;}const reader=new FileReader();reader.onload=()=>{pendingLogo=reader.result;schoolLogo(pendingLogo,$('logo-preview'));};reader.onerror=()=>message('تعذر قراءة الصورة',true);reader.readAsDataURL(file);});
$('school-form').addEventListener('submit',async event=>{event.preventDefault();$('save-school').disabled=true;$('form-error').hidden=true;const values={profile:{}};for(const field of profileFields)values.profile[field]=['licenseDate','establishedDate'].includes(field)?storageDate($('school-form').elements[field].value):$('school-form').elements[field].value;if(actor.role==='platform_owner'){values.name=$('school-name').value;values.nameEn=$('school-name-en').value;values.logo=pendingLogo;values.republicLogo=pendingRepublicLogo;values.educationLogo=pendingEducationLogo;}try{const saved=await api(editing?'/api/schools/'+editing.id:'/api/schools',{method:editing?'PATCH':'POST',body:values});editing=saved.school;configureSchoolTabs();$('dialog-title').textContent='بيانات '+editing.name;await reloadSchools();message('تم حفظ بيانات المدرسة');}catch(e){$('form-error').textContent=e.message;$('form-error').hidden=false;if(e.status===401){$('school-dialog').close();setup=false;showAuth();}}finally{$('save-school').disabled=false;}});
$('auth-form').addEventListener('submit',async event=>{event.preventDefault();setPasswordVisible(false);$('auth-submit').disabled=true;$('auth-submit').setAttribute('aria-busy','true');const body={email:$('login-email').value,password:$('login-password').value};if(!setup&&loginMode()!=='platform'){delete body.email;body.userNumber=$('login-number').value;}if(setup){body.name=$('owner-name').value;body.token=setupToken;}try{const session=await api(setup?'/api/setup':'/api/login',{method:'POST',body});setup=false;setupToken='';try{sessionStorage.removeItem('myschools_setup_token');}catch{}$('login-password').value='';await showWorkspace(session);}catch(e){message(e.message,true);}finally{$('auth-submit').removeAttribute('aria-busy');$('auth-submit').disabled=setup&&!setupToken&&!setupAllowed;}});
$('logout').addEventListener('click',async()=>{try{await api('/api/logout',{method:'POST',body:{}});setup=false;showAuth();}catch(e){if(e.status===401){setup=false;showAuth();}else message(e.message,true);}});
// The deferred school and platform scripts must be ready before restoring a session.
document.addEventListener('DOMContentLoaded',async()=>{
 try{
  tenantContext=await api('/api/tenant');
  applyTenantBranding();
  const status=await api('/api/setup');
  setup=status.needed;setupAllowed=!!status.allowed;
  if(setup){showAuth();return;}
  const session=await (registrationWelcomeToken?api('/api/registration-login',{method:'POST',body:{token:registrationWelcomeToken}}):api('/api/me'));
  await showWorkspace(session);
 }catch(e){
  showAuth();
  if(e.status===401)return;
  if(!e.status&&!e.connection)console.error('Workspace initialization failed',e);
  message(e.connection||e.status?e.message:'تعذر تجهيز الواجهة. أعد تحميل الصفحة.',true);
 }
},{once:true});

setInterval(async()=>{if(!setup||setupAllowed||setupToken)return;try{const status=await api('/api/setup');if(status.allowed){setupAllowed=true;$('auth-submit').disabled=false;$('setup-hint').textContent='التهيئة جاهزة. أدخل بياناتك ثم اضغط إنشاء حساب المنصة. كلمة المرور لا تقل عن ١٢ حرفًا.';}}catch{}},3000);

for(const key of ['republic','education']){const setLogo=value=>{if(key==='republic')pendingRepublicLogo=value;else pendingEducationLogo=value;schoolLogo(value,$(key+'-logo-preview'));};$('remove-'+key+'-logo').addEventListener('click',()=>{setLogo(null);$(key+'-logo-file').value='';});$(key+'-logo-file').addEventListener('change',()=>{const file=$(key+'-logo-file').files[0];if(!file)return;if(file.size>1048576||!['image/png','image/jpeg','image/webp'].includes(file.type)){message('اختر صورة لا تتجاوز ١ ميغابايت بصيغة PNG أو JPEG أو WebP',true);$(key+'-logo-file').value='';return;}const reader=new FileReader();reader.onload=()=>setLogo(reader.result);reader.onerror=()=>message('تعذر قراءة الصورة',true);reader.readAsDataURL(file);});}

function loginMode(){return setup?'platform':document.querySelector('input[name="login-mode"]:checked').value;}
function syncLoginMode(){const school=loginMode()==='school';$('numeric-login').hidden=!school;for(const id of ['login-number']){$(id).required=school;$(id).disabled=!school;}$('email-login').hidden=school;$('login-email').required=!school;$('login-email').disabled=school;}
for(const option of document.querySelectorAll('input[name="login-mode"]'))option.addEventListener('change',()=>{syncLoginMode();setPasswordVisible(false);});
let accountSchool=null;
function openAccount(school){if(!editing||editing.id!==school.id||!$('school-dialog').open)openSchool(school);selectSchoolTab('account');}
$('account-cancel').onclick=()=>selectSchoolTab('details');
$('account-form').addEventListener('submit',async e=>{e.preventDefault();$('account-save').disabled=true;try{await api('/api/school-accounts',{method:'POST',body:{schoolId:accountSchool.id,userNumber:$('account-number').value,role:'school_admin'}});message('تم إنشاء مدير نظام المدرسة. كلمة الدخول الأولية 1 ويلزم تغييرها.');}catch(e){$('account-error').textContent=e.message;}finally{$('account-save').disabled=false;}});
$('first-form').addEventListener('submit',async e=>{
 e.preventDefault();if($('first-save').disabled)return;$('first-error').textContent='';
 if($('first-password').value!==$('first-confirm').value){$('first-error').textContent='كلمتا المرور غير متطابقتين';$('first-confirm').focus();return;}
 $('first-save').disabled=true;$('first-form').setAttribute('aria-busy','true');
 try{const session=await api('/api/first-login',{method:'POST',body:{name:$('first-name').value.trim(),password:$('first-password').value}});$('first-form').reset();await showWorkspace(session);}
 catch(e){if(!$('first-login').hidden)$('first-error').textContent=e.message;else message(e.message,true);}
 finally{$('first-save').disabled=false;$('first-form').removeAttribute('aria-busy');}
});

function renderSchoolIdentity(){const school=actor?.role!=='platform_owner'?schools.find(s=>s.id===actor.schoolId):null;$('school-identity').hidden=!school;$('school-header-tools').hidden=!school;$('school-apps-menu').hidden=true;if(!school)return;$('actor-name').textContent=actor.name;$('actor-name').title=actor.name;$('actor-role').textContent=actor.accessProfile?.name||roleNames[actor.role]||'مستخدم المدرسة';schoolLogo(school.logo,$('header-school-logo'));$('header-school-settings').title='إعدادات '+school.name;$('header-school-settings').disabled=!(actor.role==='school_admin'||actor.role==='branch_manager'&&actor.canManageBranchUsers);$('sidebar-school-name').textContent=school.name;$('sidebar-workspace-context').textContent=workspaceContext?'الفرع '+workspaceContext.branchNumber+'\nالعام الدراسي '+(workspaceContext.periodName||'غير محدد').replace(/\s*\/\s*/g,' - '):'';schoolLogo(school.logo,$('sidebar-school-logo'));$('workspace-title').textContent=school.name;document.title=school.name+' | Skooliu';}

let periodSchool=null,periodEditing=null;
const periodKinds={subscription:'الاشتراك',academic:'السنة الدراسية',financial:'الفترة المالية'};
function resetPeriodForm(){periodEditing=null;const now=new Date();const year=now.getMonth()<7?now.getFullYear()-1:now.getFullYear();$('period-name').value=year+' / '+(year+1);$('period-start').value='01/08/'+year;$('period-end').value='31/07/'+(year+1);$('period-kind').value='all';$('period-kind').disabled=false;$('period-form-title').textContent='إضافة فترة';$('period-error').textContent='';}
async function openPeriods(school){if(!editing||editing.id!==school.id||!$('school-dialog').open)openSchool(school);await selectSchoolTab('periods');}
async function loadPeriods(){const data=await api('/api/schools/'+periodSchool.id+'/periods');const list=$('period-list');list.replaceChildren();if(!data.periods.length)list.textContent='لم تُضف فترات لهذه المدرسة بعد.';for(const row of data.periods){const card=document.createElement('article');card.className='period-row';const title=document.createElement('strong');title.textContent=periodKinds[row.kind]+' — '+row.name;const details=document.createElement('p');details.textContent=displayDate(row.start_date)+' ← '+displayDate(row.end_date)+' · '+({draft:'مسودة',active:'مفعلة',closed:'مغلقة'}[row.state]);card.append(title,details);if(actor.role==='platform_owner'&&row.state==='draft'){const activate=document.createElement('button');activate.className='secondary';activate.textContent='تفعيل وتثبيت التواريخ';activate.onclick=async()=>{if(!confirm('تفعيل هذه الفترة يثبت تواريخها. هل تريد المتابعة؟'))return;activate.disabled=true;try{await api('/api/schools/'+periodSchool.id+'/periods/'+row.id,{method:'PATCH',body:{action:'activate'}});await loadPeriods();}catch(e){message(e.message,true);activate.disabled=false;}};const edit=document.createElement('button');edit.className='secondary';edit.textContent='تعديل مسودة مستقبلية';edit.onclick=()=>{periodEditing=row;$('period-kind').value=row.kind;$('period-kind').disabled=true;$('period-name').value=row.name;$('period-start').value=displayDate(row.start_date);$('period-end').value=displayDate(row.end_date);$('period-form-title').textContent='تعديل الفترة المستقبلية';};card.append(activate,edit);}list.append(card);}}
$('period-new').onclick=resetPeriodForm;
$('period-form').addEventListener('submit',async e=>{e.preventDefault();$('period-save').disabled=true;$('period-error').textContent='';const value={name:$('period-name').value,start:storageDate($('period-start').value),end:storageDate($('period-end').value)};try{const path='/api/schools/'+periodSchool.id+'/periods';if(periodEditing)await api(path+'/'+periodEditing.id,{method:'PATCH',body:value});else{const kinds=$('period-kind').value==='all'?Object.keys(periodKinds):[$('period-kind').value];await api(path,{method:'POST',body:{periods:kinds.map(kind=>({...value,kind}))}});}resetPeriodForm();await loadPeriods();message('تم حفظ الفترات');}catch(e){$('period-error').textContent=e.message;}finally{$('period-save').disabled=false;}});

for(const field of document.querySelectorAll('[data-date="dmy"]')){field.addEventListener('input',()=>field.setCustomValidity(validDateInput(field.value)?'':'أدخل تاريخًا صحيحًا بصيغة يوم/شهر/سنة'));field.addEventListener('blur',()=>{if(field.value&&validDateInput(field.value))field.value=displayDate(storageDate(field.value));});field.form?.addEventListener('reset',()=>field.setCustomValidity(''));}

function configureSchoolTabs(){const saved=!!editing;$('tab-staff').disabled=!saved;$('tab-staff').hidden=!(actor.role==='school_admin'||actor.role==='branch_manager'&&actor.canManageBranchUsers);$('tab-periods').disabled=!saved;$('tab-account').disabled=!saved;$('tab-account').hidden=actor.role!=='platform_owner';$('tab-periods').title=saved?'':'احفظ المدرسة أولًا';$('tab-account').title=saved?'':'احفظ المدرسة أولًا';}
async function selectSchoolTab(tab){for(const key of ['details','periods','staff','account']){$('panel-'+key).hidden=key!==tab;$('tab-'+key).setAttribute('aria-selected',String(key===tab));}if(tab==='periods'&&editing){periodSchool=editing;resetPeriodForm();$('period-form').hidden=actor.role!=='platform_owner';try{await loadPeriods();}catch(e){$('period-list').textContent=e.message;}}if(tab==='account'&&editing){accountSchool=editing;$('account-school').textContent=editing.name;$('account-error').textContent='';}}
for(const tab of ['details','periods','account'])$('tab-'+tab).onclick=()=>selectSchoolTab(tab);
for(const button of document.querySelectorAll('.logo-pick'))button.onclick=()=>$(button.dataset.file).click();

function applyWorkspaceView(){$('grade-requests-panel').hidden=schoolPage!=='grade-requests';$('grade-requests-nav').classList.toggle('selected',schoolPage==='grade-requests');$('grade-requests-nav').toggleAttribute('aria-current',schoolPage==='grade-requests');if(schoolPage!=='academic')$('exam-control-panel').hidden=true;const platform=actor?.role==='platform_owner';$('workspace').classList.toggle('owner-view',platform);$('scope-label').hidden=!platform;const schoolIdentity=schools.find(s=>s.id===actor?.schoolId);$('workspace-school-english').textContent=schoolIdentity?.nameEn||'';$('workspace-school-english').hidden=platform||schoolPage!=='home'||!schoolIdentity?.nameEn;$('workspace-title').classList.toggle('school-title',!platform);$('platform-nav').hidden=!platform;$('school-nav').hidden=platform;for(const id of ['platform-summary','platform-toolbar'])$(id).hidden=!platform;const home=!platform&&schoolPage==='home';const finance=!platform&&schoolPage==='finance';$('school-finance').hidden=!finance;$('school-vouchers').hidden=platform||schoolPage!=='vouchers';$('school-reports').hidden=platform||schoolPage!=='reports';$('school-students').hidden=platform||schoolPage!=='students';$('school-home').hidden=!home;$('basic-inputs-dialog').hidden=platform||schoolPage!=='basic';$('academic-portal').hidden=platform||schoolPage!=='academic';$('monthly-nav').classList.toggle('selected',!platform&&schoolPage==='academic');if(!platform&&schoolPage==='academic')$('monthly-nav').setAttribute('aria-current','page');else $('monthly-nav').removeAttribute('aria-current');$('settings-heading').hidden=platform||schoolPage!=='settings';$('academic-subject-settings').hidden=platform||schoolPage!=='settings';$('schools').hidden=!platform&&schoolPage!=='settings';if(!platform){$('empty').hidden=true;$('no-results').hidden=true;$('workspace-title').textContent=home?(schools.find(s=>s.id===actor.schoolId)?.name||'المدرسة'):(finance?'شجرة الحسابات':schoolPage==='vouchers'?'السندات والقيود':schoolPage==='reports'?'التقارير المالية':schoolPage==='students'?'الطلاب وأولياء الأمور':schoolPage==='academic'?'بيانات الطالب والدرجات':schoolPage==='basic'?'المدخلات الأساسية':schoolPage==='grade-requests'?'طلبات تعديل الدرجات':'إعدادات المدرسة');}for(const page of ['home','settings','finance','vouchers','reports','students']){const button=$('school-'+page+'-nav');button.classList.toggle('selected',schoolPage===page);if(schoolPage===page)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');}$('workspace-footer').textContent=platform?'إدارة المدارس المشتركة وبياناتها':'أقسام المدرسة تُجهّز تدريجيًا حسب ترتيب التنفيذ.';}
async function navigateSchool(page){if(seatChangesPending())return;if(page!==schoolPage&&typeof financeCanLeave==='function'&&!financeCanLeave())return;if(schoolPage==='grade-requests'&&!(await gradeRequestCanLeave()))return;if(!$('term-entry').hidden){if(!(await termDiscard()))return;$('term-entry').hidden=true;termData=null;}if(compareHasDrafts()){message('انتظر اكتمال الحفظ التلقائي، أو اضغط حالة السطر لإعادة المحاولة.',true);return;}if(!$('monthly-dialog').hidden){if(monthlyBusy||monthlySubmitting||monthlyStudentSwitching||!(await monthlyDiscard()))return;const inline=monthlyStudentMode;endMonthlyEntry();if(inline)academicRender(null);}$('academic-reports-panel').hidden=true;$('exam-control-panel').hidden=true;schoolPage=page;applyWorkspaceView();if(page==='students')loadDirectory().catch(e=>{$('directory-error').textContent=e.message;});if(page==='settings'||page==='basic')loadSubjectPlan().catch(e=>{$('subject-message').textContent=e.message;});if(page==='settings')loadCurrency().catch(e=>{$('currency-error').textContent=e.message;});if(page==='finance'||page==='vouchers'||page==='reports')await loadChart().catch(e=>{$('chart-message').textContent=e.message;$('voucher-page-error').textContent=e.message;});}
$('school-home-nav').onclick=()=>navigateSchool('home');$('school-settings-nav').onclick=()=>navigateSchool('settings');

let chartData={accounts:[],branches:[]},chartEditing=null;
const chartPath=()=>'/api/schools/'+actor.schoolId+'/accounts';
async function loadChart(){chartData=await api(chartPath());$('chart-initialize').hidden=chartData.accounts.length>0||!chartData.canInitialize;$('account-add').hidden=!chartData.canManage||!chartData.accounts.length;$('chart-message').textContent=chartData.accounts.length?chartData.accounts.length+' حسابًا':'لم تُنشأ شجرة الحسابات لهذه المدرسة بعد.';renderChart();await loadOpenings();await loadTreasury();setupWorkingContext();await loadReceipts();await loadPayments();await loadDailys();if(accessAllowed('finance.reports'))await prepareReports();if(schoolPage==='vouchers'&&!workspaceGroupBusy&&typeof openFinanceDefault==='function')openFinanceDefault(document.querySelector('.voucher-tabs [aria-selected=true]')?.id.replace('voucher-tab-','')||'receipt');}
function renderChart(){const body=$('accounts-body');body.replaceChildren();const q=ahmedFilter($('account-search').value);const byParent=new Map();for(const row of chartData.accounts){const key=row.parent_id||'';if(!byParent.has(key))byParent.set(key,[]);byParent.get(key).push(row);}function visit(parent,depth){for(const row of byParent.get(parent)||[]){if(!q||ahmedFilter(row.code+' '+row.name+' '+row.name_en).includes(q)){const tr=document.createElement('tr');tr.className=row.kind==='summary'?'account-summary':'';for(const [i,value] of [row.code,row.name,row.kind==='summary'?'رئيسي':'فرعي',row.normal_balance==='credit'?'دائن':'مدين',row.branch_id?(chartData.branches.find(b=>b.id===row.branch_id)?.name||'الفرع'):'عام',row.active?'نشط':'غير نشط'].entries()){const td=document.createElement('td');td.textContent=value;if(i===1)td.style.paddingInlineStart=(12+depth*16)+'px';if(i===0)td.dir='ltr';tr.append(td);}const actions=document.createElement('td');if(chartData.canManage&&row.parent_id&&(!chartData.branchId||row.branch_id===chartData.branchId)){const edit=document.createElement('button');edit.type='button';edit.className='text-button';edit.textContent='تعديل';edit.onclick=()=>openChartAccount(row);actions.append(edit);}tr.append(actions);body.append(tr);}visit(row.id,depth+1);}}visit('',0);}
function openChartAccount(row=null){chartEditing=row;++accountCodeRequest;$('chart-save').disabled=false;$('chart-account-form').reset();$('chart-error').textContent='';$('chart-account-title').textContent=row?'تعديل الحساب':'إضافة حساب';const parent=$('chart-parent');parent.replaceChildren();for(const item of chartData.accounts.filter(a=>a.kind==='summary'&&a.active&&(!chartData.branchId||!a.branch_id||a.branch_id===chartData.branchId))){const option=document.createElement('option');option.value=item.id;option.textContent=item.code+' — '+item.name;parent.append(option);}const branches=$('chart-branch');branches.replaceChildren();if(!chartData.branchId){const option=document.createElement('option');option.value='';option.textContent='عام للمدرسة';branches.append(option);}for(const branch of chartData.branches){const option=document.createElement('option');option.value=branch.id;option.textContent=branch.name;branches.append(option);}if(row){parent.value=row.parent_id;$('chart-code').value=row.code;$('chart-name').value=row.name;$('chart-name-en').value=row.name_en||'';$('chart-kind').value=row.kind;$('chart-normal').value=row.normal_balance;branches.value=row.branch_id||'';$('chart-active').value=String(!!row.active);}for(const id of ['chart-parent','chart-code','chart-kind','chart-branch'])$(id).disabled=!!row;$('chart-active-label').hidden=!row;$('chart-manual-label').hidden=!!row;$('chart-code-note').hidden=!!row;$('chart-code').readOnly=true;updateChartReport();$('chart-account-dialog').showModal();if(!row){suggestNormalBalance();refreshAccountCode();}}
$('school-finance-nav').onclick=()=>navigateSchool('finance');$('account-search').oninput=()=>renderChart();$('account-add').onclick=()=>openChartAccount();$('chart-account-close').onclick=()=>$('chart-account-dialog').close();
$('chart-initialize').onclick=async()=>{$('chart-initialize').disabled=true;try{await api(chartPath()+'/initialize',{method:'POST',body:{}});await loadChart();}catch(e){message(e.message,true);}finally{$('chart-initialize').disabled=false;}};
$('chart-account-form').addEventListener('submit',async e=>{e.preventDefault();$('chart-save').disabled=true;const input=chartEditing?{originalName:chartEditing.name,name:$('chart-name').value,nameEn:$('chart-name-en').value,active:$('chart-active').value==='true',normalBalance:$('chart-normal').value}:{name:$('chart-name').value,nameEn:$('chart-name-en').value,code:$('chart-code').value,autoCode:!$('chart-manual').checked,parentId:$('chart-parent').value,kind:$('chart-kind').value,normalBalance:$('chart-normal').value,branchId:$('chart-branch').value||null};try{await api(chartPath()+(chartEditing?'/'+chartEditing.id:''),{method:chartEditing?'PATCH':'POST',body:input});$('chart-account-dialog').close();await loadChart();message('تم حفظ الحساب');}catch(e){$('chart-error').textContent=e.message;}finally{$('chart-save').disabled=false;}});

let openingData={entries:[],periods:[]},openingEditing=null;
const openingPath=()=>'/api/schools/'+actor.schoolId+'/opening';
const money=cents=>(cents/100).toLocaleString('en',{minimumFractionDigits:2,maximumFractionDigits:2});
async function loadOpenings(){if(!financialRecordAllowed('opening')){const [periods,currency]=await Promise.all([api('/api/schools/'+actor.schoolId+'/periods'),api(currencyPath())]);openingData={entries:[],periods:periods.periods.filter(p=>p.kind==='financial'&&p.state==='active'),baseCurrency:currency.currency};$('opening-list').replaceChildren();return;}openingData=await api(openingPath());const list=$('opening-list');list.replaceChildren();for(const row of openingData.entries){const card=document.createElement('article');card.className='period-row';const title=document.createElement('strong');title.textContent=displayDate(row.entry_date)+' · '+row.reference+' · '+(row.state==='posted'?'معتمد':'مسودة');const totals=document.createElement('p');totals.textContent='مدين '+money(row.lines.reduce((n,l)=>n+l.debit,0))+' / دائن '+money(row.lines.reduce((n,l)=>n+l.credit,0))+' '+row.currency;card.append(title,totals);const view=document.createElement('button');view.type='button';view.className='secondary';view.textContent=row.state==='posted'?'عرض القيد':'مراجعة وتعديل';view.onclick=()=>openOpening(row);card.append(view);if(row.state==='draft'){const post=document.createElement('button');post.type='button';post.className='secondary';post.textContent='اعتماد القيد';post.onclick=async()=>{if(!confirm('اعتماد الأرصدة يثبت القيد ويمنع تعديله مباشرة. هل راجعت المدين والدائن؟'))return;post.disabled=true;try{await api(openingPath()+'/'+row.id+'/post',{method:'POST',body:{}});await loadOpenings();}catch(e){message(e.message,true);post.disabled=false;}};card.append(post);}list.append(card);}}
function openingLine(line={}){const tr=document.createElement('tr');const account=document.createElement('select');account.className='opening-account';account.required=true;for(const row of chartData.accounts.filter(a=>a.kind==='posting'&&(a.active||a.id===line.account_id)&&!['revenue','expense'].includes(a.category))){const option=document.createElement('option');option.value=row.id;option.textContent=row.code+' — '+row.name;account.append(option);}if(line.account_id)account.value=line.account_id;let td=document.createElement('td');td.append(account);tr.append(td);const cur=document.createElement('select');cur.className='opening-currency';for(const code of ['YER','SAR','USD','OMR','AED']){const o=document.createElement('option');o.value=code;o.textContent=code;cur.append(o);}cur.value=line.transaction_currency||$('opening-currency').value;td=document.createElement('td');td.append(cur);tr.append(td);const rate=document.createElement('input');rate.className='opening-rate';rate.inputMode='decimal';rate.value=line.exchange_rate||(cur.value===(openingData.baseCurrency||'YER')?'1':$('opening-rate').value);rate.oninput=openingTotals;cur.onchange=()=>{rate.value=cur.value===(openingData.baseCurrency||'YER')?'1':'';openingTotals();};td=document.createElement('td');td.append(rate);tr.append(td);for(const key of ['debit','credit','memo']){const input=document.createElement('input');input.className='opening-'+key;input.value=key==='memo'?line.memo||'':line['original_'+key]??(line[key]?(line[key]/100).toFixed(2):'');if(key!=='memo'){input.inputMode='decimal';input.placeholder='0.00';input.oninput=openingTotals;}else input.maxLength=500;td=document.createElement('td');td.append(input);tr.append(td);}const remove=document.createElement('button');remove.type='button';remove.textContent='حذف';remove.className='text-button';remove.onclick=()=>{tr.remove();openingTotals();};td=document.createElement('td');td.append(remove);tr.append(td);$('opening-lines').append(tr);}
function openingTotals(){let debit=0,credit=0;for(const row of $('opening-lines').children){const rate=Number(row.querySelector('.opening-rate').value)||0;debit+=Math.round((Number(row.querySelector('.opening-debit').value)||0)*rate*100);credit+=Math.round((Number(row.querySelector('.opening-credit').value)||0)*rate*100);}$('opening-totals').textContent='المقابل التقريبي بالعملة الأساسية — المدين: '+money(debit)+' — الدائن: '+money(credit)+' — الفرق: '+money(debit-credit);}
function openOpening(row=null){openingEditing=row;$('opening-form').reset();$('opening-error').textContent='';const period=$('opening-period');period.replaceChildren();for(const p of openingData.periods){const option=document.createElement('option');option.value=p.id;option.textContent=p.name;period.append(option);}if(row&&!openingData.periods.some(p=>p.id===row.period_id)){const option=document.createElement('option');option.value=row.period_id;option.textContent='الفترة المسجلة للقيد';period.append(option);}if(row)period.value=row.period_id;$('opening-date').value=displayDate(row?.entry_date||workingDate());$('opening-currency').value=row?.transaction_currency||row?.currency||openingData.baseCurrency||'YER';$('opening-rate').value=row?.exchange_rate||'1';const branches=$('opening-branch');branches.replaceChildren();if(!chartData.branchId){const option=document.createElement('option');option.value='';option.textContent='عام للمدرسة';branches.append(option);}for(const b of chartData.branches){const option=document.createElement('option');option.value=b.id;option.textContent=b.name;branches.append(option);}if(row)branches.value=row.branch_id||'';$('opening-reference').value=row?.reference||'';$('opening-lines').replaceChildren();if(row)for(const l of row.lines)openingLine(l);else {openingLine();openingLine();}const posted=row?.state==='posted';for(const field of $('opening-form').querySelectorAll('input,select,button'))field.disabled=posted;$('opening-close').disabled=false;$('opening-save').hidden=posted;$('opening-add-line').hidden=posted;$('opening-currency').disabled=posted;openingTotals();$('opening-dialog').showModal();}
$('opening-new').onclick=()=>openOpening();$('opening-close').onclick=()=>$('opening-dialog').close();$('opening-add-line').onclick=()=>{openingLine();openingTotals();};
$('opening-form').addEventListener('submit',async e=>{e.preventDefault();$('opening-save').disabled=true;try{const lines=Array.from($('opening-lines').children,row=>({accountId:row.querySelector('.opening-account').value,currency:row.querySelector('.opening-currency').value,exchangeRate:row.querySelector('.opening-rate').value,debit:row.querySelector('.opening-debit').value||'0',credit:row.querySelector('.opening-credit').value||'0',memo:row.querySelector('.opening-memo').value}));await api(openingPath(),{method:'POST',body:{id:openingEditing?.id,periodId:$('opening-period').value,date:storageDate($('opening-date').value),currency:$('opening-currency').value,exchangeRate:$('opening-rate').value,branchId:$('opening-branch').value||null,reference:$('opening-reference').value,lines}});$('opening-dialog').close();await loadOpenings();message('حُفظ القيد كمسودة دون اعتماد');}catch(e){$('opening-error').textContent=e.message;}finally{$('opening-save').disabled=false;}});

$('opening-import-button').onclick=()=>$('opening-import-file').click();
$('opening-import-file').onchange=async()=>{const file=$('opening-import-file').files[0];if(!file)return;$('opening-import-button').disabled=true;try{if(!file.name.toLowerCase().endsWith('.xlsx')||file.size>2097152)throw new Error('اختر قالب XLSX بحجم لا يتجاوز 2 ميغابايت');const encoded=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=reject;r.readAsDataURL(file);});const preview=await api('/api/schools/'+actor.schoolId+'/opening-import',{method:'POST',body:{file:encoded,sourceName:file.name}});openOpening();$('opening-lines').replaceChildren();for(const line of preview.lines)openingLine(line);$('opening-reference').value=file.name.slice(0,200);openingTotals();$('opening-error').textContent=preview.balanced?'تمت قراءة '+preview.lines.length+' سطرًا متوازنًا. حدد الفترة والتاريخ والنطاق ثم احفظ المسودة.':'القيد غير متوازن؛ راجع المدين والدائن قبل الاعتماد. لم تُحفظ أي بيانات بعد.';}catch(e){message(e.message,true);}finally{$('opening-import-button').disabled=false;$('opening-import-file').value='';}};

let accountCodeRequest=0;
async function refreshAccountCode(){const request=++accountCodeRequest;if(chartEditing)return;const manual=$('chart-manual').checked;$('chart-code').readOnly=!manual;if(manual){$('chart-code-note').textContent='أدخل رقمًا يبدأ برقم الحساب الأب وغير مكرر.';$('chart-save').disabled=false;return;}const parentId=$('chart-parent').value;$('chart-code').value='';$('chart-save').disabled=true;$('chart-code-note').textContent='جارٍ اقتراح الرقم…';if(!parentId){$('chart-code-note').textContent='اختر الحساب الأب أولًا';return;}try{const data=await api('/api/schools/'+actor.schoolId+'/account-next-code?parentId='+encodeURIComponent(parentId));if(request!==accountCodeRequest||chartEditing)return;$('chart-code').value=data.code;$('chart-code-note').textContent='رقم تلقائي؛ يُؤكد عند الحفظ لمنع التكرار.';$('chart-save').disabled=false;}catch(e){if(request===accountCodeRequest){$('chart-error').textContent=e.message;$('chart-code-note').textContent='تعذر اقتراح الرقم';}}}
$('chart-parent').addEventListener('change',()=>{if(!$('chart-manual').checked)refreshAccountCode();});$('chart-manual').addEventListener('change',refreshAccountCode);

function suggestNormalBalance(){if(chartEditing)return;const parent=chartData.accounts.find(a=>a.id===$('chart-parent').value);$('chart-normal').value=parent&&['liability','equity','revenue'].includes(parent.category)?'credit':'debit';}
$('chart-parent').addEventListener('change',suggestNormalBalance);

function updateChartReport(){const account=chartEditing||chartData.accounts.find(a=>a.id===$('chart-parent').value);$('chart-report').value=account?(['revenue','expense'].includes(account.category)?'قائمة الدخل':'الميزانية العمومية'):'';}
$('chart-parent').addEventListener('change',updateChartReport);

let treasuryData={items:[]},treasuryEditing=null;
const treasuryPath=()=>'/api/schools/'+actor.schoolId+'/treasury';
async function loadTreasury(){treasuryData=await api(treasuryPath());$('treasury-add').hidden=!treasuryData.canManage;const list=$('treasury-list');list.replaceChildren();if(!treasuryData.items.length)list.textContent='لم تُربط صناديق أو بنوك بعد.';for(const row of treasuryData.items){const p=document.createElement('p');p.textContent=(row.kind==='bank'?'بنك':'صندوق')+' · '+row.code+' — '+row.name+' · '+(row.branch_id?(chartData.branches.find(b=>b.id===row.branch_id)?.name||'الفرع'):'عام للمدرسة')+' · '+(row.active&&row.account_active?'نشط':'موقوف')+(row.bank_number?' · '+row.bank_number:'');if(treasuryData.canManage){const b=document.createElement('button');b.type='button';b.className='text-button';b.textContent='تعديل';b.onclick=()=>openTreasury(row);p.append(b);}list.append(p);}}
function treasuryChoices(){const kind=$('treasury-kind').value,branch=$('treasury-branch').value;const select=$('treasury-account');select.replaceChildren();const blank=document.createElement('option');blank.value='';blank.textContent='اختر حسابًا من الدليل';select.append(blank);for(const a of chartData.accounts){let cur=a,valid=false;while(cur){if(cur.code===(kind==='bank'?'1112':'1111')){valid=true;break;}cur=chartData.accounts.find(r=>r.id===cur.parent_id);}if((a.id===treasuryEditing?.account_id)||(valid&&a.kind==='posting'&&a.active&&(!a.branch_id||a.branch_id===branch)&&!treasuryData.items.some(r=>r.account_id===a.id))){const o=document.createElement('option');o.value=a.id;o.textContent=a.code+' — '+a.name;select.append(o);}}if(treasuryEditing)select.value=treasuryEditing.account_id;$('treasury-number-label').hidden=kind!=='bank';$('treasury-default').disabled=kind!=='cash';if(kind!=='cash')$('treasury-default').checked=false;}
function openTreasury(row=null){treasuryEditing=row;$('treasury-form').reset();$('treasury-error').textContent='';const select=$('treasury-branch');select.replaceChildren();for(const b of [{id:'',name:'عام للمدرسة'},...chartData.branches]){const o=document.createElement('option');o.value=b.id;o.textContent=b.name;select.append(o);}if(row){$('treasury-kind').value=row.kind;select.value=row.branch_id||'';$('treasury-number').value=row.bank_number;$('treasury-active').value=String(!!row.active);$('treasury-default').checked=!!row.is_default;}for(const id of ['treasury-kind','treasury-branch','treasury-account'])$(id).disabled=!!row;treasuryChoices();$('treasury-dialog').showModal();}
$('treasury-add').onclick=()=>openTreasury();
$('treasury-close').onclick=()=>$('treasury-dialog').close();
$('treasury-kind').onchange=treasuryChoices;$('treasury-branch').onchange=treasuryChoices;
$('treasury-form').onsubmit=async e=>{e.preventDefault();$('treasury-save').disabled=true;try{await api(treasuryPath()+(treasuryEditing?'/'+treasuryEditing.id:''),{method:treasuryEditing?'PATCH':'POST',body:{accountId:$('treasury-account').value,kind:$('treasury-kind').value,branchId:$('treasury-branch').value||null,bankNumber:$('treasury-number').value,active:$('treasury-active').value==='true',isDefault:$('treasury-default').checked}});$('treasury-dialog').close();await loadTreasury();message('تم حفظ الربط');}catch(e){$('treasury-error').textContent=e.message;}finally{$('treasury-save').disabled=false;}};

let receiptEditing=null;
const receiptPath=()=>'/api/schools/'+actor.schoolId+'/receipts';
async function loadReceipts(){const data=await api(receiptPath()),list=$('receipt-list');list.replaceChildren();if(!data.items.length)list.textContent='لا توجد سندات قبض.';for(const row of data.items.filter(r=>!$('working-period').value||r.period_id===$('working-period').value)){const p=document.createElement('p');p.textContent='سند '+row.number+' · '+displayDate(row.entry_date)+' · '+row.payer+' · '+(row.amount/100).toFixed(2)+' '+row.currency+' · '+(row.state==='posted'?'معتمد':'مسودة');const view=document.createElement('button');view.type='button';view.className='text-button';view.textContent=row.state==='posted'||!accessAllowed('receipts.write')?'عرض':'تعديل';view.onclick=()=>openReceipt(row);p.append(view);const print=document.createElement('button');print.type='button';print.className='text-button';print.textContent='طباعة';print.onclick=()=>printVoucher(row);if(accessAllowed('finance.print'))p.append(print);if(row.state==='draft'&&accessAllowed('receipts.post')){const post=document.createElement('button');post.type='button';post.className='secondary';post.textContent='اعتماد السند';post.onclick=async()=>{if(!confirm('اعتماد سند القبض '+row.number+' بمبلغ '+(row.amount/100).toFixed(2)+' '+row.currency+'؟ سيُنشأ قيده ويُمنع تعديله مباشرة.'))return;post.disabled=true;try{await api(receiptPath()+'/'+row.id+'/post',{method:'POST',body:{}});await loadChart();message('تم اعتماد سند القبض');}catch(e){message(e.message,true);post.disabled=false;}};p.append(post);}list.append(p);}}
function receiptOptions(id,items,value){const select=$(id);select.replaceChildren();for(const r of items){const o=document.createElement('option');o.value=r.id;o.textContent=r.code?r.code+' — '+r.name:r.name;select.append(o);}if(value)select.value=value;refreshAccountSearch(id);}
function receiptCounters(){const tr=treasuryData.items.find(r=>r.id===$('receipt-treasury').value);receiptOptions('receipt-counter',[{id:'',name:'اختر الحساب الذي تخصه العملية'},...chartData.accounts.filter(a=>a.kind==='posting'&&(a.active||a.id===receiptEditing?.counter_id)&&a.id!==tr?.account_id&&(!a.branch_id||a.branch_id===tr?.branch_id)).map(a=>({id:a.id,name:a.code+' — '+a.name}))],receiptEditing?.counter_id);}
function openReceipt(row=null){if(typeof financePrepareOpen==='function'&&!financePrepareOpen('receipt',row))return;$('receipt-number').textContent=row?'رقم السند المرجعي: '+row.number:'رقم السند: يُحدد تلقائيًا عند الحفظ';receiptEditing=row;$('receipt-form').reset();$('receipt-error').textContent='';$('receipt-title').textContent=row?'سند قبض '+row.number:'سند قبض جديد';receiptOptions('receipt-period',openingData.periods,row?.period_id||$('working-period').value);if(row&&!openingData.periods.some(p=>p.id===row.period_id))receiptOptions('receipt-period',[{id:row.period_id,name:'الفترة المسجلة'}],row.period_id);receiptOptions('receipt-treasury',treasuryData.items.filter(t=>(t.active&&t.account_active)||t.id===row?.treasury_id),row?.treasury_id||defaultCash());if(!row&&!defaultCash())$('receipt-treasury').value='';receiptCounters();$('receipt-date').value=displayDate(row?.entry_date||workingDate());$('receipt-amount').value=row?(row.original_amount??(row.amount/100).toFixed(2)):'';$('receipt-currency').value=row?.transaction_currency||row?.currency||openingData.baseCurrency||'YER';$('receipt-rate').value=row?.exchange_rate||'1';$('receipt-payer').value=row?.payer||'';$('receipt-memo').value=row?.memo||'';const journal=$('receipt-journal');journal.replaceChildren();for(const l of row?.lines||[]){const p=document.createElement('p');p.textContent=l.code+' — '+l.name+' · مدين '+(l.debit/100).toFixed(2)+' · دائن '+(l.credit/100).toFixed(2);journal.append(p);}const posted=row?.state==='posted';for(const el of $('receipt-form').querySelectorAll('input,select,button'))el.disabled=posted;$('receipt-close').disabled=false;$('receipt-save').hidden=posted;$('receipt-amount').value=formatAmount($('receipt-amount').value);updateVoucherWords('receipt');setupVoucherActions('receipt',row);showFinanceEntry('receipt',row);}
$('receipt-new').onclick=()=>openReceipt();$('receipt-close').onclick=()=>$('receipt-dialog').close();$('receipt-treasury').onchange=receiptCounters;
// Saving these forms is handled by finance-entry.js.
let paymentEditing=null;
const paymentPath=()=>'/api/schools/'+actor.schoolId+'/payments';
async function loadPayments(){const data=await api(paymentPath()),list=$('payment-list');list.replaceChildren();if(!data.items.length)list.textContent='لا توجد سندات صرف.';for(const row of data.items){const p=document.createElement('p');p.textContent='سند '+row.number+' · '+displayDate(row.entry_date)+' · '+row.payer+' · '+(row.amount/100).toFixed(2)+' '+row.currency+' · '+(row.state==='posted'?'معتمد':'مسودة');const view=document.createElement('button');view.type='button';view.className='text-button';view.textContent=row.state==='posted'||!accessAllowed('payments.write')?'عرض':'تعديل';view.onclick=()=>openPayment(row);p.append(view);const print=document.createElement('button');print.type='button';print.className='text-button';print.textContent='طباعة';print.onclick=()=>printVoucher(row);if(accessAllowed('finance.print'))p.append(print);if(row.state==='draft'&&accessAllowed('payments.post')){const post=document.createElement('button');post.type='button';post.className='secondary';post.textContent='اعتماد السند';post.onclick=async()=>{if(!confirm('اعتماد سند الصرف '+row.number+' بمبلغ '+(row.amount/100).toFixed(2)+' '+row.currency+'؟ سيُنشأ قيده ويُمنع تعديله مباشرة.'))return;post.disabled=true;try{await api(paymentPath()+'/'+row.id+'/post',{method:'POST',body:{}});await loadChart();message('تم اعتماد سند الصرف');}catch(e){message(e.message,true);post.disabled=false;}};p.append(post);}list.append(p);}}
function paymentOptions(id,items,value){const select=$(id);select.replaceChildren();for(const r of items){const o=document.createElement('option');o.value=r.id;o.textContent=r.code?r.code+' — '+r.name:r.name;select.append(o);}if(value)select.value=value;refreshAccountSearch(id);}
function paymentCounters(){const tr=treasuryData.items.find(r=>r.id===$('payment-treasury').value);paymentOptions('payment-counter',[{id:'',name:'اختر الحساب الذي تخصه العملية'},...chartData.accounts.filter(a=>a.kind==='posting'&&(a.active||a.id===paymentEditing?.counter_id)&&a.id!==tr?.account_id&&(!a.branch_id||a.branch_id===tr?.branch_id)).map(a=>({id:a.id,name:a.code+' — '+a.name}))],paymentEditing?.counter_id);}
function openPayment(row=null){if(typeof financePrepareOpen==='function'&&!financePrepareOpen('payment',row))return;$('payment-number').textContent=row?'رقم السند المرجعي: '+row.number:'رقم السند: يُحدد تلقائيًا عند الحفظ';paymentEditing=row;$('payment-form').reset();$('payment-error').textContent='';$('payment-title').textContent=row?'سند صرف '+row.number:'سند صرف جديد';paymentOptions('payment-period',openingData.periods,row?.period_id||$('working-period').value);if(row&&!openingData.periods.some(p=>p.id===row.period_id))paymentOptions('payment-period',[{id:row.period_id,name:'الفترة المسجلة'}],row.period_id);paymentOptions('payment-treasury',treasuryData.items.filter(t=>(t.active&&t.account_active)||t.id===row?.treasury_id),row?.treasury_id||defaultCash());if(!row&&!defaultCash())$('payment-treasury').value='';paymentCounters();$('payment-date').value=displayDate(row?.entry_date||workingDate());$('payment-amount').value=row?(row.original_amount??(row.amount/100).toFixed(2)):'';$('payment-currency').value=row?.transaction_currency||row?.currency||openingData.baseCurrency||'YER';$('payment-rate').value=row?.exchange_rate||'1';$('payment-payer').value=row?.payer||'';$('payment-memo').value=row?.memo||'';const journal=$('payment-journal');journal.replaceChildren();for(const l of row?.lines||[]){const p=document.createElement('p');p.textContent=l.code+' — '+l.name+' · مدين '+(l.debit/100).toFixed(2)+' · دائن '+(l.credit/100).toFixed(2);journal.append(p);}const posted=row?.state==='posted';for(const el of $('payment-form').querySelectorAll('input,select,button'))el.disabled=posted;$('payment-close').disabled=false;$('payment-save').hidden=posted;$('payment-amount').value=formatAmount($('payment-amount').value);updateVoucherWords('payment');setupVoucherActions('payment',row);showFinanceEntry('payment',row);}
$('payment-new').onclick=()=>openPayment();$('payment-close').onclick=()=>$('payment-dialog').close();$('payment-treasury').onchange=paymentCounters;
// Saving these forms is handled by finance-entry.js.

function printVoucher(row){if(typeof accessAllowed==='function'&&!accessAllowed('finance.print')){message('الطباعة المالية غير مسموحة لدورك',true);return;}const root=$('voucher-print');root.replaceChildren();const heading=document.createElement('h1');heading.textContent=(row.voucher_kind==='payment'?'سند صرف':'سند قبض')+' رقم '+row.number;root.append(heading);const school=document.createElement('h2');school.textContent=$('sidebar-school-name').textContent;root.append(school);for(const [label,value] of [['الحالة',row.state==='posted'?'معتمد':'مسودة — غير معتمدة'],['التاريخ',displayDate(row.entry_date)],['الصندوق أو البنك',row.treasury_name],['الحساب المقابل',row.counter_name],[row.voucher_kind==='payment'?'يصرف إلى':'الطالب أو الجهة المسدد عنها',row.payer],['المبلغ الأصلي',(row.original_amount??(row.amount/100).toFixed(2))+' '+(row.transaction_currency||row.currency)],['المبلغ كتابةً',amountInWords(row.original_amount??(row.amount/100).toFixed(2),row.transaction_currency||row.currency)],['سعر الصرف',row.exchange_rate||'1'],['المقابل بالعملة الأساسية',(row.amount/100).toFixed(2)+' '+row.currency],['البيان',row.memo]]){const p=document.createElement('p');const strong=document.createElement('strong');strong.textContent=label+': ';p.append(strong,document.createTextNode(value));root.append(p);}if(row.lines.length){const table=document.createElement('table');table.className='accounts-table';const tr=document.createElement('tr');for(const text of ['الحساب','مدين','دائن']){const th=document.createElement('th');th.textContent=text;tr.append(th);}table.append(tr);for(const line of row.lines){const tr=document.createElement('tr');for(const text of [line.code+' — '+line.name,(line.debit/100).toFixed(2),(line.credit/100).toFixed(2)]){const td=document.createElement('td');td.textContent=text;tr.append(td);}table.append(tr);}root.append(table);}const sign=document.createElement('p');sign.style.marginTop='3rem';sign.textContent='المحاسب: __________________     المستلم: __________________';root.append(sign);document.body.append(root);preparePlatformWindowPrint();window.print();}

$('school-vouchers-nav').onclick=()=>navigateSchool('vouchers');

function selectVoucherTab(key){if(key==='daily'&&!financialRecordAllowed('daily'))return;for(const name of ['receipt','payment','daily']){$('voucher-tab-'+name).setAttribute('aria-selected',String(name===key));$('voucher-panel-'+name).hidden=name!==key;}}
for(const key of ['receipt','payment','daily'])$('voucher-tab-'+key).onclick=()=>selectVoucherTab(key);
let dailyData={entries:[],periods:[]},dailyEditing=null;
const dailyPath=()=>'/api/schools/'+actor.schoolId+'/daily';
async function loadDailys(){if(!financialRecordAllowed('daily')){dailyData={entries:[],periods:[]};$('daily-list').replaceChildren();return;}dailyData=await api(dailyPath());const list=$('daily-list');list.replaceChildren();for(const row of dailyData.entries.filter(r=>!$('working-period').value||r.period_id===$('working-period').value)){const card=document.createElement('article');card.className='period-row';const title=document.createElement('strong');title.textContent='قيد رقم '+row.number+' · '+displayDate(row.entry_date)+' · '+row.reference+' · '+(row.state==='posted'?'معتمد':'مسودة');const totals=document.createElement('p');totals.textContent='مدين '+money(row.lines.reduce((n,l)=>n+l.debit,0))+' / دائن '+money(row.lines.reduce((n,l)=>n+l.credit,0))+' '+row.currency;card.append(title,totals);const view=document.createElement('button');view.type='button';view.className='secondary';view.textContent=row.state==='posted'?'عرض القيد':'مراجعة وتعديل';view.onclick=()=>openDaily(row);card.append(view);if(row.state==='draft'&&accessAllowed('daily.post')){const post=document.createElement('button');post.type='button';post.className='secondary';post.textContent='اعتماد القيد';post.onclick=async()=>{if(!confirm('اعتماد الأرصدة يثبت القيد ويمنع تعديله مباشرة. هل راجعت المدين والدائن؟'))return;post.disabled=true;try{await api(dailyPath()+'/'+row.id+'/post',{method:'POST',body:{}});await loadDailys();}catch(e){message(e.message,true);post.disabled=false;}};card.append(post);}list.append(card);}}
function dailyLine(line={}){const tr=document.createElement('tr');const account=document.createElement('select');account.className='daily-account';account.required=true;for(const row of chartData.accounts.filter(a=>a.kind==='posting'&&(a.active||a.id===line.account_id))){const option=document.createElement('option');option.value=row.id;option.textContent=row.code+' — '+row.name;account.append(option);}if(line.account_id)account.value=line.account_id;let td=document.createElement('td');td.append(account);tr.append(td);const cur=document.createElement('select');cur.className='daily-currency';for(const code of ['YER','SAR','USD','OMR','AED']){const o=document.createElement('option');o.value=code;o.textContent=code;cur.append(o);}cur.value=line.transaction_currency||$('daily-currency').value;td=document.createElement('td');td.append(cur);tr.append(td);const rate=document.createElement('input');rate.className='daily-rate';rate.inputMode='decimal';rate.value=line.exchange_rate||(cur.value===(dailyData.baseCurrency||'YER')?'1':$('daily-rate').value);rate.oninput=dailyTotals;cur.onchange=()=>{rate.value=cur.value===(dailyData.baseCurrency||'YER')?'1':'';dailyTotals();};td=document.createElement('td');td.append(rate);tr.append(td);for(const key of ['debit','credit','memo']){const input=document.createElement('input');input.className='daily-'+key;input.value=key==='memo'?line.memo||'':line['original_'+key]??(line[key]?(line[key]/100).toFixed(2):'');if(key!=='memo'){input.inputMode='decimal';input.placeholder='0.00';input.oninput=dailyTotals;}else input.maxLength=500;td=document.createElement('td');td.append(input);tr.append(td);}const remove=document.createElement('button');remove.type='button';remove.textContent='حذف';remove.className='text-button';remove.onclick=()=>{tr.remove();dailyTotals();};td=document.createElement('td');td.append(remove);tr.append(td);$('daily-lines').append(tr);}
function dailyTotals(){let debit=0,credit=0;for(const row of $('daily-lines').children){const rate=Number(row.querySelector('.daily-rate').value)||0;debit+=Math.round((Number(row.querySelector('.daily-debit').value)||0)*rate*100);credit+=Math.round((Number(row.querySelector('.daily-credit').value)||0)*rate*100);}$('daily-totals').textContent='المقابل التقريبي بالعملة الأساسية — المدين: '+money(debit)+' — الدائن: '+money(credit)+' — الفرق: '+money(debit-credit);}
function openDaily(row=null){if(typeof financePrepareOpen==='function'&&!financePrepareOpen('daily',row))return;dailyEditing=row;$('daily-form').reset();$('daily-error').textContent='';const period=$('daily-period');period.replaceChildren();for(const p of dailyData.periods){const option=document.createElement('option');option.value=p.id;option.textContent=p.name;period.append(option);}if(row&&!dailyData.periods.some(p=>p.id===row.period_id)){const option=document.createElement('option');option.value=row.period_id;option.textContent='الفترة المسجلة للقيد';period.append(option);}period.value=row?.period_id||$('working-period').value;$('daily-date').value=displayDate(row?.entry_date||workingDate());$('daily-currency').value=row?.transaction_currency||row?.currency||dailyData.baseCurrency||'YER';$('daily-rate').value=row?.exchange_rate||'1';const branches=$('daily-branch');branches.replaceChildren();if(!chartData.branchId){const option=document.createElement('option');option.value='';option.textContent='عام للمدرسة';branches.append(option);}for(const b of chartData.branches){const option=document.createElement('option');option.value=b.id;option.textContent=b.name;branches.append(option);}branches.value=row?row.branch_id||'':$('working-branch').value;$('daily-reference').value=row?.reference||'';$('daily-lines').replaceChildren();if(row)for(const l of row.lines)dailyLine(l);else {dailyLine();}const posted=row?.state==='posted';for(const field of $('daily-form').querySelectorAll('input,select,button'))field.disabled=posted;$('daily-close').disabled=false;$('daily-save').hidden=posted;$('daily-add-line').hidden=posted;$('daily-currency').disabled=posted;dailyTotals();showFinanceEntry('daily',row);}
$('daily-new').onclick=()=>openDaily();$('daily-close').onclick=()=>$('daily-dialog').close();$('daily-add-line').onclick=()=>{dailyLine();dailyTotals();};
// Saving these forms is handled by finance-entry.js.


$('school-reports-nav').onclick=()=>navigateSchool('reports');
let reportPeriodData=[],reportRequest=0;
async function prepareReports(){if(typeof accessAllowed==='function'&&!accessAllowed('finance.reports')){$('report-result').replaceChildren();return;}reportPeriodData=(await api('/api/schools/'+actor.schoolId+'/financial-report')).periods;receiptOptions('report-period',reportPeriodData);receiptOptions('report-branch',[...(!chartData.branchId?[{id:'',name:'جميع الفروع والنطاق العام'}]:[]),...chartData.branches]);receiptOptions('report-account',[{id:'',name:'ميزان المراجعة — جميع الحسابات'},...chartData.accounts.map(a=>({id:a.id,name:a.code+' — '+a.name}))]);reportDates();reportAccountPicker.reload();}
function reportDates(){const p=reportPeriodData.find(p=>p.id===$('report-period').value);$('report-from').value=displayDate(p?.start_date||'');$('report-to').value=displayDate(p?.end_date||'');}
$('report-period').onchange=reportDates;
function reportTable(headers,rows){const table=document.createElement('table');table.className='accounts-table';const head=document.createElement('tr');for(const text of headers){const th=document.createElement('th');th.textContent=text;head.append(th);}table.append(head);for(const values of rows){const tr=document.createElement('tr');for(const text of values){const td=document.createElement('td');td.textContent=text;tr.append(td);}table.append(tr);}return table;}
const balanceText=n=>money(Math.abs(n))+(n>0?' مدين':n<0?' دائن':'');
$('report-form').onsubmit=async e=>{e.preventDefault();$('report-error').textContent='';$('report-result').replaceChildren();
 const request=++reportRequest,accountId=$('report-account').value;
 if($('report-account').required&&!accountId){$('report-error').textContent='اختر الحساب من نتائج البحث';return;}
 try{const data=await api('/api/schools/'+actor.schoolId+'/financial-report',{method:'POST',body:{periodId:$('report-period').value,branchId:$('report-branch').value||null,accountId:accountId||null,from:storageDate($('report-from').value),to:storageDate($('report-to').value)}});if(request!==reportRequest)return;const root=$('report-result'),summary=document.createElement('p');summary.textContent='العملة: '+data.currency;root.append(summary);if(data.statement){const st=data.statement;
 const native=document.createElement('p');native.textContent='الأرصدة الأصلية: '+st.currencies.map(c=>c.currency+' '+balanceText(c.balance)).join(' · ');root.append(native);summary.textContent+=' · أول المدة: '+balanceText(st.opening)+' · آخر المدة: '+balanceText(st.closing);
 if(st.guardianAccountId&&canViewStudentStatements())summary.append(studentStatementButton(st.guardianAccountId));
 root.append(reportTable(['التاريخ','النوع','المرجع','البيان','العملة','سعر الصرف','مدين أصلي','دائن أصلي','مدين أساسي','دائن أساسي','الرصيد الأساسي'],st.rows.map(r=>[displayDate(r.entry_date),r.kind,r.reference,r.memo,r.transaction_currency,r.exchange_rate,r.original_debit??money(r.debit),r.original_credit??money(r.credit),money(r.debit),money(r.credit),balanceText(r.balance)])));}else{const rows=data.trial.map(r=>[r.code,r.name,money(Math.max(r.opening,0)),money(Math.max(-r.opening,0)),money(r.debit),money(r.credit),money(Math.max(r.closing,0)),money(Math.max(-r.closing,0))]);const totals=[0n,0n,0n,0n,0n,0n];for(const r of data.trial){[Math.max(r.opening,0),Math.max(-r.opening,0),r.debit,r.credit,Math.max(r.closing,0),Math.max(-r.closing,0)].forEach((n,i)=>totals[i]+=BigInt(n));}rows.push(['','الإجمالي',...totals.map(n=>{if(n>BigInt(Number.MAX_SAFE_INTEGER))throw Error('الإجمالي أكبر من حد العرض');return money(Number(n));})]);root.append(reportTable(['الرقم','الحساب','أول المدة مدين','أول المدة دائن','الحركة مدين','الحركة دائن','آخر المدة مدين','آخر المدة دائن'],rows));}}catch(e){if(request===reportRequest)$('report-error').textContent=e.message;}};

const currencyPath=()=>'/api/schools/'+actor.schoolId+'/currency';
async function loadCurrency(){await loadRates();const d=await api(currencyPath());$('base-currency').value=d.currency||'YER';const can=['school_admin','general_accountant'].includes(actor.role);$('base-currency').disabled=d.locked||!can;$('currency-save').disabled=d.locked||!can;$('currency-status').textContent=d.locked?'العملة مثبتة لوجود عمليات معتمدة.':d.currency?'العملة محفوظة. يمكن تغييرها قبل أول اعتماد، مع مراجعة المسودات.':'لم تُحدد العملة بعد. اختر العملة واحفظها قبل اعتماد الأرصدة أو السندات.';}
$('currency-form').onsubmit=async e=>{e.preventDefault();$('currency-error').textContent='';$('currency-save').disabled=true;try{await api(currencyPath(),{method:'POST',body:{currency:$('base-currency').value}});await loadCurrency();message('حُفظت العملة الأساسية');}catch(e){$('currency-error').textContent=e.message;$('currency-save').disabled=false;}};

for(const kind of ['receipt','payment','opening','daily']){$(kind+'-currency').addEventListener('change',()=>{$(kind+'-rate').value=$(kind+'-currency').value===(openingData.baseCurrency||'YER')?'1':'';});}

let fxRates=[];
async function loadRates(){fxRates=(await api('/api/schools/'+actor.schoolId+'/exchange-rates')).rates;const root=$('rates-list');root.replaceChildren();const table=document.createElement('table');table.className='accounts-table';const header=document.createElement('tr');for(const text of ['العملة','آخر سعر محفوظ','تاريخه','']){const th=document.createElement('th');th.textContent=text;header.append(th);}table.append(header);for(const [code,name] of [['SAR','ريال سعودي'],['USD','دولار أمريكي'],['OMR','ريال عماني'],['AED','درهم إماراتي']]){const r=fxRates.filter(x=>x.currency===code).sort((a,b)=>b.rate_date.localeCompare(a.rate_date))[0];const tr=document.createElement('tr');for(const text of [name,r?.rate||'',r?displayDate(r.rate_date):'']){const td=document.createElement('td');td.textContent=text;tr.append(td);}const td=document.createElement('td'),button=document.createElement('button');button.type='button';button.className='text-button';button.textContent=r?'تعديل':'تحديد السعر';button.onclick=()=>{$('rate-currency').value=code;$('rate-value').value=r?.rate||'';$('rate-date').value=displayDate(r?.rate_date||workingDate());$('rate-value').focus();};td.append(button);tr.append(td);table.append(tr);}root.append(table);}
$('rates-form').onsubmit=async e=>{e.preventDefault();$('rate-error').textContent='';try{await api('/api/schools/'+actor.schoolId+'/exchange-rates',{method:'POST',body:{currency:$('rate-currency').value,date:storageDate($('rate-date').value),rate:$('rate-value').value}});await loadRates();}catch(e){$('rate-error').textContent=e.message;}};
async function suggestFx(kind){const currency=$(kind+'-currency').value,date=storageDate($(kind+'-date').value),base=openingData.baseCurrency||'YER';if(currency===base){$(kind+'-rate').value='1';return;}await loadRates();const r=fxRates.find(r=>r.currency===currency&&r.rate_date===date);$(kind+'-rate').value=r?.rate||'';}
for(const kind of ['receipt','payment','opening','daily']){for(const field of ['currency','date'])$(kind+'-'+field).addEventListener('change',()=>suggestFx(kind).catch(e=>{$(kind+'-error').textContent=e.message;}));}

for(const kind of ['receipt','payment']){const show=()=>{$(kind+'-equivalent').textContent='المقابل التقريبي: '+((Number(unformatAmount($(kind+'-amount').value))||0)*(Number($(kind+'-rate').value)||0)).toFixed(2)+' '+(openingData.baseCurrency||'YER');};for(const field of ['amount','rate'])$(kind+'-'+field).addEventListener('input',show);}

function setupWorkingContext(){const key='financial-period-'+actor.id+'-'+actor.schoolId,previous=$('working-period').value||localStorage.getItem(key);if(workspaceContext?.periodId)openingData.periods=openingData.periods.filter(p=>p.start_date>=workspaceContext.startDate&&p.end_date<=workspaceContext.endDate);receiptOptions('working-period',openingData.periods,openingData.periods.some(p=>p.id===previous)?previous:undefined);const branch=workspaceContext?.branchId||chartData.branchId||'';receiptOptions('working-branch',[...(!chartData.branchId?[{id:'',name:'عام للمدرسة'}]:[]),...chartData.branches],branch);}
function defaultCash(){const scope=$('working-branch').value||null,items=treasuryData.items.filter(t=>t.kind==='cash'&&t.active&&t.account_active&&t.branch_id===scope);return items.find(t=>t.is_default)?.id||(items.length===1?items[0].id:'');}
function workingDate(){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Aden',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const get=type=>parts.find(p=>p.type===type).value;return get('year')+'-'+get('month')+'-'+get('day');}
$('working-period').onchange=async()=>{localStorage.setItem('financial-period-'+actor.id+'-'+actor.schoolId,$('working-period').value);await loadReceipts();await loadPayments();await loadDailys();};

function amountInWords(value,currency){const text=String(value).replace(/[,٬]/g,'').trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/٫/g,'.');if(!/^\d{1,12}(?:\.\d{1,2})?$/.test(text))return 'أدخل مبلغًا صحيحًا بمنزلتين عشريتين كحد أقصى';const [whole,fraction='']=text.split('.');const ones=['صفر','واحد','اثنان','ثلاثة','أربعة','خمسة','ستة','سبعة','ثمانية','تسعة'];const teens=['عشرة','أحد عشر','اثنا عشر','ثلاثة عشر','أربعة عشر','خمسة عشر','ستة عشر','سبعة عشر','ثمانية عشر','تسعة عشر'];const tens=['','','عشرون','ثلاثون','أربعون','خمسون','ستون','سبعون','ثمانون','تسعون'];const hundreds=['','مائة','مائتان','ثلاثمائة','أربعمائة','خمسمائة','ستمائة','سبعمائة','ثمانمائة','تسعمائة'];function chunk(n){const parts=[];if(n>=100){parts.push(hundreds[Math.floor(n/100)]);n%=100;}if(n>=20){parts.push((n%10?ones[n%10]+' و':'')+tens[Math.floor(n/10)]);}else if(n>=10)parts.push(teens[n-10]);else if(n)parts.push(ones[n]);return parts.join(' و');}function integer(n){if(!n)return 'صفر';const scales=[['','',''],['ألف','ألفان','آلاف'],['مليون','مليونان','ملايين'],['مليار','ملياران','مليارات']],parts=[];let i=0;while(n){const g=n%1000;if(g){let part=chunk(g);if(i)part=g===1?scales[i][0]:g===2?scales[i][1]:part+' '+(g<=10?scales[i][2]:scales[i][0]);parts.unshift(part);}n=Math.floor(n/1000);i++;}return parts.join(' و');}const labels={YER:'ريال يمني',SAR:'ريال سعودي',USD:'دولار أمريكي',OMR:'ريال عماني',AED:'درهم إماراتي'};const cents=Number(fraction.padEnd(2,'0'));return 'فقط '+integer(Number(whole))+' '+(labels[currency]||currency)+(cents?' و'+integer(cents)+' جزء من مائة':'')+' لا غير';}
function updateVoucherWords(kind){const value=$(kind+'-amount').value;$(kind+'-words').textContent=value?amountInWords(value,$(kind+'-currency').value):'—';}
for(const kind of ['receipt','payment']){for(const field of ['amount','currency'])$(kind+'-'+field).addEventListener('input',()=>updateVoucherWords(kind));}

function unformatAmount(value){return String(value).replace(/[,٬]/g,'').replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/٫/g,'.');}
function formatAmount(value){const text=unformatAmount(value);if(!/^\d+(?:\.\d{0,2})?$/.test(text))return value;const parts=text.split('.');parts[0]=parts[0].replace(/\B(?=(\d{3})+(?!\d))/g,',');return parts.join('.');}
for(const kind of ['receipt','payment']){const input=$(kind+'-amount');input.dir='ltr';input.addEventListener('input',()=>{const pos=input.selectionStart||0,rawBefore=unformatAmount(input.value.slice(0,pos)).length;input.value=formatAmount(input.value);let at=0,count=0;while(at<input.value.length&&count<rawBefore){if(input.value[at]!==',')count++;at++;}input.setSelectionRange(at,at);updateVoucherWords(kind);});}

function setupVoucherActions(kind,row){refreshAccountSearch(kind+"-treasury");refreshAccountSearch(kind+"-counter");$(kind+'-number-field').value=row?String(row.number):'';$(kind+'-state').textContent=row?(row.state==='posted'?'سند معتمد':'مسودة محفوظة'):'مسودة جديدة — لم تُحفظ';$(kind+'-approve').disabled=!row||row.state==='posted';$(kind+'-approve').hidden=row?.state==='posted';$(kind+'-print').disabled=!row;$(kind+'-equivalent').textContent='المقابل بالعملة الأساسية: '+(row?money(row.amount):'0.00')+' '+(row?.currency||openingData.baseCurrency||'YER');}
for(const kind of ['receipt','payment']){$(kind+'-form').addEventListener('input',()=>{$(kind+'-approve').disabled=true;$(kind+'-print').disabled=true;$(kind+'-state').textContent='تعديلات غير محفوظة — احفظ قبل الاعتماد أو الطباعة';});$(kind+'-print').onclick=()=>{const row=kind==='receipt'?receiptEditing:paymentEditing;if(row)printVoucher(row);};$(kind+'-approve').onclick=async()=>{const row=kind==='receipt'?receiptEditing:paymentEditing;if(!row||row.state!=='draft')return;if(!confirm('اعتماد السند رقم '+row.number+'؟ سيُثبت القيد ويمنع التعديل المباشر.'))return;$(kind+'-approve').disabled=true;try{await api((kind==='receipt'?receiptPath():paymentPath())+'/'+row.id+'/post',{method:'POST',body:{}});$(kind+'-dialog').close();await loadChart();message('تم اعتماد السند');}catch(e){$(kind+'-error').textContent=e.message;$(kind+'-approve').disabled=false;}};}



function normalizeAccountSearch(value){return String(value).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).normalize('NFKD').replace(/[\u064B-\u065F\u0670]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').trim().toLowerCase();}
function refreshAccountSearch(id){if(!['receipt-treasury','receipt-counter','payment-treasury','payment-counter'].includes(id))return;const select=$(id);let box=$(id+'-picker');if(!box){box=document.createElement('div');box.id=id+'-picker';box.className='account-picker';const code=document.createElement('input'),name=document.createElement('input'),results=document.createElement('div');code.className='picker-code';name.className='picker-name';code.placeholder='رقم الحساب';code.inputMode='numeric';code.dir='ltr';name.placeholder='اكتب اسم الحساب للبحث';for(const input of [code,name]){input.autocomplete='off';input.required=true;input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-expanded','false');input.setAttribute('aria-controls',id+'-matches');}code.setAttribute('aria-label','رقم الحساب');name.setAttribute('aria-label','اسم الحساب');results.id=id+'-matches';results.className='account-matches';results.setAttribute('role','listbox');results.hidden=true;box.append(code,name,results);select.after(box);select.hidden=true;select.required=false;
const entries=()=>Array.from(select.options).filter(o=>o.value).map(o=>{const cut=o.textContent.indexOf(' — ');return {id:o.value,code:cut>=0?o.textContent.slice(0,cut):'',name:cut>=0?o.textContent.slice(cut+3):o.textContent};});
const close=()=>{results.hidden=true;for(const i of [code,name])i.setAttribute('aria-expanded','false');};
const choose=r=>{select.value=r.id;code.value=r.code;name.value=r.name;code.setCustomValidity('');name.setCustomValidity('');close();select.dispatchEvent(new Event('change',{bubbles:true}));name.focus();};
function search(input){select.value='';const other=input===code?name:code;other.value='';for(const i of [code,name])i.setCustomValidity('اختر حسابًا من النتائج المطابقة');results.replaceChildren();const q=ahmedFilter(input.value);if(!q){close();return;}const tokens=q.split(/\s+/);const matches=entries().map(r=>({...r,key:ahmedFilter(input===code?r.code:r.name)})).filter(r=>input===code?r.key.startsWith(q):tokens.every(t=>r.key.includes(t))).sort((a,b)=>{const av=a.key,bv=b.key;return Number(bv===q)-Number(av===q)||Number(bv.startsWith(q))-Number(av.startsWith(q))||a.code.localeCompare(b.code);}).slice(0,8);if(!matches.length){const empty=document.createElement('span');empty.textContent='لا توجد حسابات مطابقة';results.append(empty);}for(const r of matches){const button=document.createElement('button');button.type='button';button.setAttribute('role','option');button.textContent=r.code+' — '+r.name;button.onmousedown=e=>e.preventDefault();button.onclick=()=>choose(r);results.append(button);}results.hidden=false;input.setAttribute('aria-expanded','true');select.dispatchEvent(new Event('change',{bubbles:true}));}
for(const input of [code,name]){input.oninput=()=>search(input);input.onkeydown=e=>{if(e.key==='Escape')close();if(e.key==='ArrowDown'&&!results.hidden){e.preventDefault();results.querySelector('button')?.focus();}if(e.key==='Enter'&&!results.hidden){e.preventDefault();const options=results.querySelectorAll('button');if(input===name&&options.length>1)options[0].focus();else options[0]?.click();}};}
results.onkeydown=e=>{const buttons=Array.from(results.querySelectorAll('button')),at=buttons.indexOf(document.activeElement);if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();buttons[(at+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus();}if(e.key==='Escape'){close();name.focus();}};
box.addEventListener('focusout',()=>setTimeout(()=>{if(!box.contains(document.activeElement))close();},0));
}
const code=box.querySelector('.picker-code'),name=box.querySelector('.picker-name'),label=select.value?select.selectedOptions[0]?.textContent||'':'',cut=label.indexOf(' — ');code.value=cut>=0?label.slice(0,cut):'';name.value=cut>=0?label.slice(cut+3):label;for(const input of [code,name]){input.disabled=select.disabled;input.setCustomValidity('');input.setAttribute('aria-expanded','false');}box.querySelector('.account-matches').hidden=true;
}

let directory={students:[],guardians:[],branches:[]},guardianEditing=null,studentEditing=null;
const directoryPath=kind=>'/api/schools/'+actor.schoolId+'/'+kind;
$('school-students-nav').onclick=()=>navigateSchool('students');
async function loadDirectory(){const branchView=$('directory-branch-view')?.dataset.school===actor.schoolId?$('directory-branch-view').value:'current';directory=await api(directoryPath('student-directory')+'?viewBranch='+encodeURIComponent(branchView));if(!$('directory-branch-view')){const label=document.createElement('label');label.id='directory-branch-view-label';label.textContent='عرض الفروع ';const select=document.createElement('select');select.id='directory-branch-view';label.append(select);$('student-list').before(label);select.onchange=()=>loadDirectory().catch(e=>message(e.message,true));}const branchSelect=$('directory-branch-view');branchSelect.dataset.school=actor.schoolId;branchSelect.replaceChildren(new Option('الفرع المختار عند الدخول','current'));if(directory.canViewAllBranches){branchSelect.add(new Option('جميع الفروع','all'));for(const b of directory.branchOptions)branchSelect.add(new Option('الفرع '+b.number+' — '+b.name,b.id));}branchSelect.value=branchView; $('directory-branch-view-label').hidden=!directory.canViewAllBranches;$('guardian-new').hidden=!directory.canManage;$('student-new').hidden=!directory.canManage;$('student-import-open').hidden=!directory.canManage;renderDirectory();setupAcademicSections();}
function renderDirectory(){const q=normalizeStudentName($('directory-search').value);const gl=$('guardian-list');gl.replaceChildren();for(const g of directory.guardians){const children=directory.students.filter(s=>s.guardian_id===g.id);if(q&&!ahmedFilter([g.number,g.name,...children.map(c=>c.name),g.phone,g.account_code].join(' ')).includes(q))continue;const card=document.createElement('article');card.className='period-row';const title=document.createElement('strong');title.textContent=g.number+' — '+g.name+(g.active?'':' — غير نشط');const detail=document.createElement('p');detail.textContent='الطلاب المرتبطون: '+(children.map(c=>c.name+' ('+c.relationship+')').join('، ')||'لا يوجد');card.append(title,detail);const ledger=document.createElement('p');ledger.textContent=g.account_code?'الحساب المحاسبي: '+g.account_code+' — '+g.account_name:'غير مرتبط بحساب محاسبي';card.append(ledger);if(directory.canLinkAccounts&&!g.account_id){const choose=document.createElement('select');choose.setAttribute('aria-label','حساب ولي الأمر');const fresh=document.createElement('option');fresh.value='';fresh.textContent='إنشاء حساب باسم ولي الأمر';choose.append(fresh);for(const a of directory.guardianAccountOptions.filter(a=>a.branch_id===g.branch_id)){const option=document.createElement('option');option.value=a.id;option.textContent=a.code+' — '+a.name;choose.append(option);}const link=document.createElement('button');link.type='button';link.className='text-button';link.textContent='ربط الحساب';link.onclick=async()=>{link.disabled=true;try{await api(directoryPath('guardian-account'),{method:'POST',body:{guardianId:g.id,accountId:choose.value||undefined}});await loadDirectory();message('تم ربط الحساب دون إنشاء رصيد أو حركة مالية');}catch(e){message(e.message,true);link.disabled=false;}};card.append(choose,link);}if(directory.canManage){const button=document.createElement('button');button.type='button';button.className='text-button';button.textContent='تعديل';button.onclick=()=>openGuardian(g);card.append(button);}gl.append(card);}const table=document.createElement('table');table.className='accounts-table';const head=document.createElement('tr');for(const label of ['رقم الطالب','رقم الفرع','اسم الفرع','اسم الطالب','الصف','الشعبة','اسم الأب','ولي الأمر','صلة المسؤول','الحالة','']){const th=document.createElement('th');th.textContent=label;head.append(th);}table.append(head);for(const st of directory.students){if(q&&!normalizeStudentName(st.number+' '+st.name+' '+st.father_name+' '+st.branch_number+' '+st.branch_name).includes(q))continue;const tr=document.createElement('tr');for(const value of [st.number,st.branch_number??'—',st.branch_name,st.name,...(()=>{const e=directory.enrollments.find(e=>e.student_id===st.id&&e.period_id===workspaceContext?.periodId),sec=directory.sections.find(s=>s.id===e?.section_id);return [classLabels.grade(sec?.grade_name)||'غير مقيد',classLabels.section(sec?.section_name)];})(),st.father_name,directory.guardians.find(g=>g.id===st.guardian_id)?.name||'',st.relationship,(st.active?'نشط':'غير نشط')+(!st.gender||!st.guardian_id?' · يحتاج استكمالًا':'')]){const td=document.createElement('td');td.textContent=value;tr.append(td);}const td=document.createElement('td');if(directory.canManage){const b=document.createElement('button');b.type='button';b.className='text-button';b.textContent='تعديل بيانات الطالب';b.onclick=()=>{try{openStudent(st);}catch(e){message('تعذر فتح تعديل الطالب: '+e.message,true);}};td.append(b);const enroll=document.createElement('button');enroll.type='button';enroll.className='text-button';enroll.textContent='الصف والشعبة والقيد';enroll.onclick=()=>openEnrollment(st);td.append(enroll);}if(['school_admin','branch_manager','deputy','student_affairs'].includes(actor.role)&&!directory.branchOverview){const records=document.createElement('button');records.type='button';records.className='text-button';records.textContent='الوثائق والدراسة السابقة';records.onclick=()=>openStudentRecords(st.id);td.append(records);}tr.append(td);table.append(tr);}$('student-list').replaceChildren(table);if(directory.branchOverview){const notice=document.createElement('p');notice.textContent='عرض موحد للقراءة. لتعديل طالب أو استيراد بيانات، اختر فرعه من محدد الفرع عند الدخول.';$('student-list').prepend(notice);}}
function directoryBranches(id,row){receiptOptions(id,[...(!directory.branchId?[{id:'',name:'عام للمدرسة'}]:[]),...directory.branches],row?.branch_id||directory.branchId||'');$(id).disabled=!!row;}
let studentGuardianPicker=null,guardianPickerSequence=0;
const guardianNameKey=value=>normalizeAccountSearch(String(value??'')).replace(/\s+/g,' ').trim();
function guardianFinancialAllowed(){return !!directory.canLinkAccounts&&(typeof accessAllowed!=='function'||accessAllowed('finance.chart'));}
function guardianRelationDefault(student){
 return student?.guardian_id?(student.relationship?.trim()||'ولي أمر'):'الأب';
}
function guardianRelationValue(value){return value?.trim()||'ولي أمر';}
function makeGuardianPicker({value='',onChoose,onCreate,onPending,newAccountHint,onCancel=()=>{},branchId,existingAction='اختيار'}){
 const root=document.createElement('div');root.className='guardian-picker';root.addEventListener('click',event=>event.stopPropagation());root.addEventListener('dblclick',event=>event.stopPropagation());
 const box=document.createElement('div');box.className='guardian-picker-box';
 const input=document.createElement('input');input.type='text';input.autocomplete='off';input.maxLength=200;input.placeholder='اكتب اسم ولي الأمر أو اختر من القائمة';input.setAttribute('aria-label','بحث واختيار ولي الأمر');input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-expanded','false');
 const list=document.createElement('div');list.className='guardian-picker-list';list.id='guardian-picker-list-'+(++guardianPickerSequence);list.role='listbox';list.hidden=true;input.setAttribute('aria-controls',list.id);
 const button=(label,text,fn)=>{const b=document.createElement('button');b.type='button';b.title=label;b.setAttribute('aria-label',label);b.textContent=text;b.onclick=fn;return b;};
 let selected=value,busy=false,matches=[],highlight=-1;
 const label=()=>selected==='__father__'?'إنشاء ملف للأب':directory.guardians.find(g=>g.id===selected)?.name||'';
 const hide=()=>{list.hidden=true;input.setAttribute('aria-expanded','false');toggle.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');};
 const status=document.createElement('small');status.className='guardian-picker-status';status.setAttribute('role','status');
 const reset=()=>{input.value=label();save.hidden=true;clear.hidden=true;status.textContent='';hide();onPending?.(false);};
 const clear=button('إلغاء الكتابة','×',()=>{if(busy)return;reset();onCancel();});clear.className='guardian-picker-clear';
 const toggle=button('قائمة أولياء الأمور','',()=>{
  if(busy)return;
  const open=list.hidden;
  input.focus();
  if(open)show(true);else hide();
 });
 toggle.className='guardian-picker-toggle';
 toggle.setAttribute('aria-controls',list.id);toggle.setAttribute('aria-haspopup','listbox');
 const choose=async guardian=>{if(busy)return;await run(async()=>{await onChoose(guardian);selected=guardian.id;reset();});};
 const save=button('حفظ ولي الأمر الجديد','حفظ',()=>{if(busy)return;const name=input.value.trim();if(!name)return;const exact=matches.filter(g=>guardianNameKey(g.name)===guardianNameKey(name));if(exact.length===1){choose(exact[0]);return;}if(exact.length>1){status.textContent='توجد أسماء متطابقة؛ اختر ولي الأمر المطلوب من القائمة.';return;}run(async()=>{const guardian=await onCreate(name);selected=guardian.id;reset();});});save.className='guardian-picker-save';
 async function run(fn){busy=true;for(const e of [input,save,clear,toggle])e.disabled=true;status.textContent='جارٍ الحفظ…';try{await fn();}catch(e){status.textContent=e.message;input.focus();}finally{busy=false;for(const e of [input,save,clear,toggle])e.disabled=false;}}
 const position=()=>{if(list.hidden)return;const rect=box.getBoundingClientRect(),width=Math.min(Math.max(rect.width,260),innerWidth-24);list.style.width=width+'px';list.style.left=Math.max(12,Math.min(rect.right-width,innerWidth-width-12))+'px';const below=innerHeight-rect.bottom-12,above=rect.top-12,height=Math.min(230,Math.max(below,above));list.style.maxHeight=height+'px';list.style.top=(below>=Math.min(230,list.scrollHeight)||below>=above?rect.bottom+3:Math.max(12,rect.top-Math.min(height,list.scrollHeight)-3))+'px';};
 const show=(showAll=false)=>{
  const branch=typeof branchId==='function'?branchId():branchId,q=ahmedFilter(input.value),all=directory.guardians.filter(g=>g.active&&(g.branch_id||'')===(branch||''));matches=all.filter(g=>showAll===true||!q||ahmedFilter(g.name).includes(q));
  // The search key never identifies a guardian. Prefer the typed spelling and ask for a choice on ties.
  const typed=input.value.trim(),full=matches.filter(g=>q&&ahmedFilter(g.name)===q);
  const spelling=matches.findIndex(g=>g.name.trim()===typed);
  input.removeAttribute('aria-activedescendant');
  highlight=full.length>1?-1:spelling>=0?spelling:full.length?matches.indexOf(full[0]):matches.length&&showAll!==true?0:-1;list.replaceChildren();
  const exact=matches.filter(g=>guardianNameKey(g.name)===guardianNameKey(typed));save.hidden=!q||full.length>1||input.value===label();save.textContent=exact.length===1?existingAction:'حفظ';save.title=exact.length===1?'اختيار ولي الأمر الموجود دون تكراره':'حفظ ولي الأمر الجديد';save.setAttribute('aria-label',save.title);clear.hidden=input.value===label();onPending?.(typed!==label());
  for(const [i,g] of matches.entries()){const option=document.createElement('div');option.id=list.id+'-'+i;option.role='option';option.setAttribute('aria-selected',String(i===highlight));option.textContent=g.name+' · رقم '+g.number+(g.account_code?' · حساب '+g.account_code:'');option.onpointerdown=e=>e.preventDefault();option.onclick=()=>choose(g);list.append(option);}
  if(!matches.length){const note=document.createElement('p');note.textContent=q?'الاسم غير موجود. اضغط «حفظ» لإضافته.':'اكتب اسم ولي الأمر لإضافته.';list.append(note);}
  status.textContent=full.length>1?'توجد أسماء متشابهة؛ اختر ولي الأمر برقم السجل من القائمة.':full.length&&!exact.length?'ظهر اسم مشابه. اختره من القائمة إذا كان هو المقصود، أو احفظ الاسم الجديد.':!save.hidden?(exact.length===1?'ولي الأمر موجود؛ اختره من القائمة أو اضغط «'+existingAction+'».':newAccountHint?newAccountHint():guardianFinancialAllowed()?'حفظ الاسم الجديد وربطه بالطالب والحساب المالي.':'حفظ الاسم في أولياء الأمور؛ الربط المالي يحتاج صلاحية شجرة الحسابات.') : '';
  list.hidden=false;input.setAttribute('aria-expanded','true');toggle.setAttribute('aria-expanded','true');if(highlight>=0)input.setAttribute('aria-activedescendant',list.id+'-'+highlight);position();
 };
 input.oninput=show;input.onfocus=()=>{input.select();show();};input.onkeydown=e=>{if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();e.stopPropagation();if(list.hidden){show();return;}highlight=Math.max(0,Math.min(matches.length-1,highlight+(e.key==='ArrowDown'?1:-1)));[...list.children].forEach((el,i)=>el.setAttribute('aria-selected',String(i===highlight)));if(matches[highlight]){input.setAttribute('aria-activedescendant',list.id+'-'+highlight);list.children[highlight].scrollIntoView({block:'nearest'});}}else if(e.key==='Enter'){e.preventDefault();e.stopPropagation();if(matches[highlight]&&!list.hidden)choose(matches[highlight]);}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();reset();onCancel();}};
 const outside=e=>{if(!root.contains(e.target))hide();};document.addEventListener('pointerdown',outside);window.addEventListener('resize',position);document.addEventListener('scroll',position,true);
 box.append(input,toggle,clear,save);root.append(box,list,status);reset();
 return {root,input,hide,sync(id){selected=id;reset();},pending:()=>input.value.trim()!==label(),destroy(){document.removeEventListener('pointerdown',outside);window.removeEventListener('resize',position);document.removeEventListener('scroll',position,true);root.remove();}};
}
async function saveGuardianChoice({student,name,guardianId,relationship,accountId}){
 const result=await api(directoryPath('student-guardian'),{method:'POST',body:{studentId:student?.id,token:student?.edit_token,name,guardianId,relationship,createAccount:!!name&&guardianFinancialAllowed(),accountId}});
 const index=directory.guardians.findIndex(g=>g.id===result.guardian.id);if(index<0)directory.guardians.push(result.guardian);else directory.guardians[index]=result.guardian;
 if(result.student){const i=directory.students.findIndex(s=>s.id===result.student.id);if(i>=0)directory.students[i]={...directory.students[i],...result.student};if(academicStudent?.id===result.student.id){Object.assign(academicStudent,{guardian_name:result.guardian.name});academicRender(academicStudent);}}
 return result;
}
function installStudentGuardianPicker(){
 const select=$('student-guardian');select.hidden=true;select.closest('label').classList.add('student-guardian-field');$('student-active').closest('label').classList.add('student-state-field');select.closest('label').parentElement.classList.add('student-personal-grid');
 studentGuardianPicker=makeGuardianPicker({
  onPending:pending=>{$('student-guardian-account-panel').hidden=pending;$('student-guardian-match').hidden=pending;},
  newAccountHint:()=>guardianFinancialAllowed()
   ?studentEditing?'حفظ ينشئ ملف ولي الأمر وحسابه المالي ويربطه بالطالب.':'حفظ ينشئ ملف ولي الأمر وحسابه المالي الآن. احفظ الطالب لإتمام الربط.'
   :'حفظ ينشئ ملف ولي الأمر فقط. الربط المالي يحتاج صلاحية شجرة الحسابات.',
  branchId:()=>studentEditing?.branch_id||directory.branchId||$('student-branch').value,value:select.value,onChoose:async g=>{if(!$('student-relationship').value.trim())$('student-relationship').value='ولي أمر';select.value=g.id;select.dispatchEvent(new Event('change'));},onCreate:async name=>{
  const result=await saveGuardianChoice({student:studentEditing,name,relationship:guardianRelationValue($('student-relationship').value)});
  if(result.student)studentEditing={...studentEditing,...result.student};if(!$('student-relationship').value.trim())$('student-relationship').value=result.student?.relationship||'ولي أمر';if(![...select.options].some(o=>o.value===result.guardian.id))select.add(new Option(result.guardian.name,result.guardian.id));select.value=result.guardian.id;select.dispatchEvent(new Event('change'));renderDirectory();message(result.student?'تم حفظ ولي الأمر وربطه بالطالب':'تم حفظ ولي الأمر؛ احفظ الاستمارة لربطه بالطالب الجديد');return result.guardian;
 }});select.after(studentGuardianPicker.root);
}
function guardianFamily(guardian,currentId){
 const family=document.createElement('section');
 family.className='guardian-family';
 const students=directory.students.filter(s=>s.guardian_id===guardian.id);
 const heading=document.createElement('h3');
 heading.textContent='الطلاب المرتبطون · '+students.length;
 if(workspaceContext?.periodName){
  const year=document.createElement('bdi');year.textContent=workspaceContext.periodName;year.dir='ltr';
  heading.append(' — ',year);
 }
 family.append(heading);
 if(!students.length){
  const empty=document.createElement('p');
  empty.textContent='لا يوجد طلاب مرتبطون بولي الأمر في نطاق العرض الحالي.';
  family.append(empty);
  return family;
 }
 const enrollments=new Map(directory.enrollments.filter(e=>e.period_id===workspaceContext?.periodId).map(e=>[e.student_id,e]));
 const sections=new Map(directory.sections.map(s=>[s.id,s]));
 const scroll=document.createElement('div'),table=document.createElement('table');
 scroll.className='family-scroll';scroll.tabIndex=0;
 table.setAttribute('aria-label','الطلاب المرتبطون بولي الأمر '+guardian.name);
 const head=table.createTHead().insertRow(),body=table.createTBody();
 const labels=['رقم الملف','اسم الطالب','الصف','الشعبة','الحالة'];
 const showAccounts=!directory.branchOverview&&guardian.account_id&&guardian.account_usable&&canViewStudentStatements();
 if(showAccounts)labels.push('الحساب');
 if(directory.branchOverview)labels.push('الفرع');
 for(const label of labels){
  const th=document.createElement('th');th.scope='col';th.textContent=label;head.append(th);
 }
 for(const student of students){
  const record=enrollments.get(student.id),section=sections.get(record?.section_id);
  const row=body.insertRow();
  if(student.id===currentId)row.setAttribute('aria-current','true');
  const values=[record?.file_number,student.name,classLabels.grade(section?.grade_name)||gradeOptionLabel(section?.grade_code),
   section?.section_name?studentSectionLabel(section.section_name):'',student.active?'نشط':'غير نشط'];
  if(directory.branchOverview)values.push(student.branch_name);
  values.forEach((value,index)=>{
   const cell=row.insertCell();cell.dataset.label=labels[index];cell.textContent=value||'—';
   if(index===4){
    cell.className=student.active&&record?'family-active':'family-inactive';
    if(!record){
     const note=document.createElement('small');note.textContent='غير مقيد هذا العام';cell.append(note);
    }
   }
  });
  if(showAccounts){
   const cell=row.insertCell();cell.dataset.label='الحساب';
   if(record)cell.append(studentStatementButton(guardian.account_id,student.id,student.name));
   else cell.textContent='—';
  }
 }
 scroll.append(table);family.append(scroll);
 return family;
}
function showGuardianFamily(guardian,currentId){
 const dialog=document.createElement('dialog'),header=document.createElement('div');
 dialog.className='guardian-family-dialog';dialog.setAttribute('aria-label','أبناء '+guardian.name);
 header.className='dialog-header';
 const title=document.createElement('h2'),close=document.createElement('button');
 title.textContent=guardian.name+' · رقم ولي الأمر '+guardian.number;
 close.type='button';close.textContent='إغلاق';close.onclick=()=>dialog.close();
 header.append(title,close);
 dialog.append(header,guardianFamily(guardian,currentId));
 dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();
}
function installStudentGuardianAccount(){
 if($('student-guardian-account-panel'))return;
 const panel=document.createElement('div');panel.id='student-guardian-account-panel';panel.className='student-guardian-account-panel';
 panel.innerHTML='<button type="button" id="student-add-guardian">إضافة ولي أمر</button><p id="student-guardian-account-status" role="status"></p><label id="student-guardian-link-label"><input type="checkbox" id="student-guardian-link"> إنشاء أو ربط حساب مالي عند حفظ الطالب</label><label id="student-guardian-account-label" hidden>الحساب المالي<select id="student-guardian-account"></select></label>';
 $('student-guardian').closest('label').parentElement.append(panel);
 panel.before($('student-guardian-match'));
 $('student-add-guardian').hidden=true;installStudentGuardianPicker();
 $('student-guardian-link').onchange=()=>{if(!$('student-guardian-link').checked)$('student-guardian-account').value='';$('student-guardian-account-label').hidden=!$('student-guardian-link').checked;};
}
function refreshStudentGuardianAccount(reset=false){
 const panel=$('student-guardian-account-panel');if(!panel)return;
 const value=$('student-guardian').value,guardian=directory.guardians.find(g=>g.id===value),branch=guardian?.branch_id??$('student-branch').value;
 if(reset||panel.dataset.guardian!==value){
  panel.querySelector('.guardian-family')?.remove();
  if(guardian)panel.append(guardianFamily(guardian,studentEditing?.id));
 }
 const allowed=directory.canLinkAccounts&&(typeof accessAllowed!=='function'||accessAllowed('finance.chart'));
 const eligible=allowed&&!!value&&!guardian?.account_id;
 if(reset||panel.dataset.guardian!==value){$('student-guardian-link').checked=false;const select=$('student-guardian-account');select.replaceChildren(new Option('إنشاء حساب باسم ولي الأمر',''));for(const account of (directory.guardianAccountOptions||[]).filter(a=>(a.branch_id||'')===(branch||'')))select.add(new Option(account.code+' — '+account.name,account.id));}
 panel.dataset.guardian=value;$('student-guardian-link-label').hidden=!eligible;$('student-guardian-link').disabled=!eligible;$('student-guardian-account-label').hidden=!eligible||!$('student-guardian-link').checked;
 $('student-add-guardian').hidden=true;if(reset||panel.dataset.pickerGuardian!==value){studentGuardianPicker?.sync(value);panel.dataset.pickerGuardian=value;}
 $('student-guardian-account-status').textContent=guardian?.account_id?'الحساب المالي: '+guardian.account_code+' — '+guardian.account_name:value==='__father__'?'':guardian?'ولي الأمر غير مرتبط بحساب مالي.':'اختر ولي أمر موجودًا أو أضف ولي أمر جديدًا.';
}
function readStudentGuardianAccount(){if(studentGuardianPicker?.pending())throw new Error('اختر ولي الأمر من القائمة، أو احفظ الاسم الجديد، أو اضغط × لإلغاء الكتابة.');return $('student-guardian-link')?.checked&&!$('student-guardian-link').disabled?{accountId:$('student-guardian-account').value||undefined}:undefined;}
let guardianFromStudent=false;
function openGuardian(row=null,fromStudent=false){
 guardianFromStudent=fromStudent;guardianEditing=row;$('guardian-form').reset();$('guardian-error').textContent='';
 directoryBranches('guardian-branch',row);$('guardian-name').value=row?.name||'';$('guardian-phone').value=row?.phone||'';$('guardian-address').value=row?.address||'';$('guardian-active').value=String(row?!!row.active:true);
 $('guardian-form').querySelector('.guardian-family')?.remove();
 if(row)$('guardian-error').before(guardianFamily(row));
 $('guardian-dialog').showModal();
}
let studentAnnualCurrent=null,studentAnnualSections=[];
function setupStudentAnnual(row,current){
 studentAnnualCurrent=current||null;const bid=row?.branch_id||$('student-branch').value||directory.branchId;
 const allowed=directory.canManage&&!directory.branchOverview&&accessAllowed('enrollments.write')&&!!workspaceContext?.periodId;
 studentAnnualSections=directory.sections.filter(s=>s.active&&s.branch_id===bid&&s.period_id===workspaceContext?.periodId);
 const selected=studentAnnualSections.find(s=>s.id===current?.section_id);
 const grades=[...new Map(studentAnnualSections.map(s=>[s.grade_code||s.grade_name,s])).values()];
 receiptOptions('student-annual-grade',[{id:'',name:'اختر الصف'},...grades.map(s=>({id:s.grade_code||s.grade_name,name:gradeOptionLabel(s.grade_code)||classLabels.grade(s.grade_name)}))],selected?.grade_code||selected?.grade_name||'');
 fillStudentAnnualSections();if(selected)$('student-annual-section').value=selected.id;
 $('student-annual-classification').value=current?.classification||'';
 for(const id of ['student-annual-grade','student-annual-section','student-annual-classification'])$(id).disabled=!allowed;
 for(const id of ['student-current-file','student-current-form']){
  const field=$(id);
  field.readOnly=!!current||!allowed;
  field.tabIndex=field.readOnly?-1:0;
  const hint=!field.readOnly?(id==='student-current-file'?directory.nextFileNumber:directory.nextFormNumber):null;
  field.placeholder=field.readOnly?'ضمن التسجيل السنوي':hint||(id==='student-current-file'?'أدخل رقم الملف':'أدخل رقم الاستمارة');
  field.toggleAttribute(id==='student-current-file'?'data-file-hint':'data-form-hint',!!hint);
  field.title=hint?(id==='student-current-form'?'اترك الخانة فارغة لاعتماد الرقم المقترح أو اكتب رقم استمارة، حتى لو كان مستخدمًا.':'اترك الخانة فارغة للترقيم التلقائي أو اكتب رقم ملف غير مستخدم في هذه السنة.'):'';
 }
 $('student-annual-hint').textContent=!allowed?'عرض التسجيل فقط حسب صلاحياتك والفرع والعام المحددين.':!studentAnnualSections.length?'لا توجد صفوف وشعب مفعّلة لهذا الفرع والعام.':current?'يمكن تعديل الصف والشعبة وحالة التسجيل ثم حفظ التعديلات أسفل الاستمارة.':'للتسجيل السنوي اختر الصف والشعبة والحالة واترك الرقمين المقترحين فارغين لاعتمادهما عند الحفظ، أو أدخل الرقمين يدويًا. يمكن تكرار رقم الاستمارة فقط. يمكنك حفظ بيانات الطالب وحدها بترك التسجيل فارغًا.';
}
function fillStudentAnnualSections(){const grade=$('student-annual-grade').value;receiptOptions('student-annual-section',[{id:'',name:'اختر الشعبة'},...studentAnnualSections.filter(s=>(s.grade_code||s.grade_name)===grade).map(s=>({id:s.id,name:classLabels.section(s.section_name)}))],'');}
$('student-annual-grade').onchange=fillStudentAnnualSections;
function readStudentAnnual(){
 if($('student-annual-grade').disabled)return undefined;
 const current=studentAnnualCurrent,sectionId=$('student-annual-section').value,classification=$('student-annual-classification').value,fileNumber=$('student-current-file').value.trim(),formNumber=$('student-current-form').value.trim();
 if(current&&sectionId===current.section_id&&classification===(current.classification||''))return undefined;
 if(!current&&!$('student-annual-grade').value&&!sectionId&&!classification&&!fileNumber&&!formNumber)return undefined;
 if(!current&&$('student-active').value!=='true'){
  $('student-error').dataset.field='student-active';$('student-active').focus();
  throw new Error('التسجيل السنوي يتطلب طالبًا نشطًا. يمكنك ترك حقول التسجيل فارغة لحفظ بيانات الطالب فقط.');
 }
 const autoFormNumber=!current&&!formNumber&&$('student-current-form').hasAttribute('data-form-hint');
 const autoFileNumber=!current&&!fileNumber&&$('student-current-file').hasAttribute('data-file-hint');
 for(const [id,label] of [['student-current-file','رقم الملف الحالي'],['student-current-form','رقم الاستمارة'],['student-annual-grade','الصف'],['student-annual-section','الشعبة'],['student-annual-classification','حالة التسجيل']]){
  const field=$(id);
  if((id==='student-current-file'&&autoFileNumber)||(id==='student-current-form'&&autoFormNumber))continue;
  if(!field.value.trim()||(id.startsWith('student-current-')&&field.value.trim().length>50)){
   $('student-error').dataset.field=id;field.focus();
   throw new Error(!field.value.trim()?'أكمل '+label+' للتسجيل السنوي.':label+' يتجاوز 50 حرفًا.');
  }
 }
 return {id:current?.id,token:current?.correction_token,periodId:workspaceContext.periodId,sectionId,classification,fileNumber,formNumber,autoFileNumber,autoFormNumber};
}
function openStudent(row=null){confirmedNewFather='';suggestedGuardianId='';studentEditing=row;$('student-form-print').hidden=!accessAllowed('students.print');installStudentGuardianAccount();$('student-form').reset();for(const key of ['address','phone','phone2','nationality','religion','external_school_number','birth_place'])$('student-contact-'+key).value=row?.[key]||'';const records=(directory.enrollments||[]).filter(e=>e.student_id===row?.id),current=records.find(e=>e.period_id===workspaceContext?.periodId),previous=records.find(e=>e.start_date<workspaceContext?.startDate);$('student-record-number').value=row?.number||'';$('student-current-file').value=current?.file_number||'';$('student-current-form').value=current?.form_number||'';$('student-previous-file').value=previous?.file_number||row?.previous_file_number||'';$('student-open-annual').disabled=!row;$('student-open-annual').title=row?'إدخال أرقام الملف والاستمارة':'احفظ بيانات الطالب أولًا';$('student-error').textContent='';directoryBranches('student-branch',row);if(!row&&!directory.branchId&&directory.branches.length===1)$('student-branch').value=directory.branches[0].id;$('student-branch').disabled=true;$('student-branch-context').textContent=$('student-branch').selectedOptions[0]?.textContent||'عام للمدرسة';const year=(directory.academicPeriods||[]).find(p=>p.id===workspaceContext?.periodId);$('student-year-context').textContent=year?.name||'لا توجد سنة دراسية مفعلة لتاريخ اليوم';const savedParts=row?.name_parts?JSON.parse(row.name_parts):[];const parts=Array.from({length:5},(_,i)=>Array.isArray(savedParts)?String(savedParts[i]??''):'');parts.forEach((v,i)=>{$('student-part-'+i).value=v;$('student-part-'+i).disabled=false;$('student-part-'+i).readOnly=false;});$('student-name').value=row?.name||'';if(row&&!row.name_parts)$('student-error').textContent='الاسم السابق: '+row.name+' — وزعه يدويًا على الخانات للحفاظ على الأسماء المركبة.';$('student-father').value=row?.father_name||'';$('student-gender').value=row?(row.gender||''):'male';$('student-birth').value=displayDate(row?.birth_date||'');$('student-active').value=String(row?!!row.active:true);receiptOptions('student-guardian',[{id:'__father__',name:'إنشاء ملف للأب بالاسم المجمع'}, {id:'',name:'اختر ولي الأمر المسؤول'},...directory.guardians.filter(g=>g.active||g.id===row?.guardian_id).map(g=>({id:g.id,name:g.number+' — '+g.name}))],row?(row.guardian_id||''):'__father__');if(row&&!row.guardian_id)$('student-guardian').value='';$('student-relationship').value=guardianRelationDefault(row);updateStudentNames();$('student-dialog').querySelector('h2').textContent=row?'تعديل بيانات الطالب · '+row.number:'استمارة طالب جديد';$('student-save').textContent=row?'حفظ التعديلات':'حفظ بيانات الطالب';$('student-save').disabled=false;setupStudentAnnual(row,current);refreshStudentGuardianAccount(true);if(!$('student-dialog').open)$('student-dialog').showModal();$(!row&&!$('student-current-file').readOnly?'student-current-file':'student-part-0').focus();}
$('guardian-new').onclick=()=>openGuardian();$('student-new').onclick=()=>openStudent();$('guardian-close').onclick=()=>$('guardian-dialog').close();$('student-close').onclick=()=>$('student-dialog').close();$('directory-search').oninput=renderDirectory;
function updateStudentNames(){const p=[0,1,2,3,4].map(i=>$('student-part-'+i).value.trim());const keepFull=!!studentEditing&&!studentEditing.name_parts&&!p.some(Boolean);$('student-part-0').required=!keepFull;$('student-part-1').required=!keepFull;$('student-name').value=keepFull?studentEditing.name:p.filter(Boolean).join(' ');$('student-father').value=keepFull?studentEditing.father_name:p.slice(1).filter(Boolean).join(' ');const opt=$('student-guardian').querySelector('option[value="__father__"]');if(opt){opt.hidden=$('student-relationship').value!=='الأب';opt.textContent='إنشاء ملف للأب: '+($('student-father').value||'أكمل الاسم');}const guardian=$('student-guardian');
 if($('student-relationship').value!=='الأب'&&guardian.value==='__father__')guardian.value='';
 if(!studentEditing&&!guardian.value&&$('student-relationship').value==='الأب'&&!studentGuardianPicker.pending())guardian.value='__father__';
 renderGuardianMatches();}
[0,1,2,3,4].forEach(i=>$('student-part-'+i).oninput=updateStudentNames);$('student-relationship').oninput=updateStudentNames;
$('guardian-form').onsubmit=async e=>{e.preventDefault();$('guardian-save').disabled=true;try{const result=await api(directoryPath('guardians'),{method:'POST',body:{id:guardianEditing?.id,originalName:guardianEditing?.name,name:$('guardian-name').value,phone:$('guardian-phone').value,address:$('guardian-address').value,branchId:$('guardian-branch').value||null,active:$('guardian-active').value==='true'}});$('guardian-dialog').close();await loadDirectory();if(guardianFromStudent&&$('student-dialog').open){const select=$('student-guardian');for(const guardian of directory.guardians.filter(g=>g.active))if(![...select.options].some(o=>o.value===guardian.id))select.add(new Option(guardian.number+' — '+guardian.name,guardian.id));select.value=result.id;select.dispatchEvent(new Event('change'));}guardianFromStudent=false;message('تم حفظ ولي الأمر');}catch(e){$('guardian-error').textContent=e.message;}finally{$('guardian-save').disabled=false;}};
$('student-form').addEventListener('input',event=>{
 const error=$('student-error');
 if(error.dataset.field===event.target.id){
  error.textContent='';delete error.dataset.field;
 }
});
$('student-form').onsubmit=async e=>{e.preventDefault();if(!checkFatherChoice())return;delete $('student-error').dataset.field;$('student-save').disabled=true;$('student-error').textContent='جارٍ حفظ التعديلات…';try{const result=await api(directoryPath('students'),{method:'POST',body:{...Object.fromEntries(['address','phone','phone2','nationality','religion','external_school_number','birth_place'].map(key=>[key,$('student-contact-'+key).value])),id:studentEditing?.id,guardianAccount:readStudentGuardianAccount(),annualEnrollment:readStudentAnnual(),reason:$('student-correction-reason')?.value||'',nameParts:studentEditing&&!studentEditing.name_parts&&![0,1,2,3,4].some(i=>$('student-part-'+i).value.trim())?undefined:[0,1,2,3,4].map(i=>$('student-part-'+i).value),name:$('student-name').value,fatherName:$('student-father').value,gender:$('student-gender').value,birthDate:studentBirthDate($('student-birth').value),branchId:$('student-branch').value||null,guardianId:$('student-guardian').value,relationship:$('student-guardian').value?guardianRelationValue($('student-relationship').value):'',active:$('student-active').value==='true'}});await loadDirectory();const saved=directory.students.find(s=>s.id===result.id);const expected=$('student-name').value;if(!saved||saved.name!==expected)throw new Error('لم يظهر التعديل في البيانات المحفوظة؛ أبقِ النافذة مفتوحة وأعد المحاولة.');const assigned=!studentAnnualCurrent&&directory.enrollments.find(e=>e.student_id===result.id&&e.period_id===workspaceContext.periodId);
 $('student-dialog').close();message(assigned?'تم حفظ بيانات الطالب · رقم الملف: '+assigned.file_number+' · رقم الاستمارة: '+assigned.form_number:'تم حفظ بيانات الطالب وتحديث القائمة');}catch(e){$('student-error').textContent=e.message;
  const conflict=e.message.includes('رقم الملف مستخدم')?'student-current-file':null;
  if(conflict&&!$(conflict).readOnly){$('student-error').dataset.field=conflict;$(conflict).focus();$(conflict).select();}
  $('student-error').scrollIntoView({block:'nearest'});}finally{$('student-save').disabled=false;}};

$('student-form').addEventListener('keydown',e=>{if(e.key!=='Enter'||e.isComposing||e.ctrlKey||e.altKey||e.shiftKey)return;const order=['student-current-file','student-current-form','student-part-0','student-part-1','student-part-2','student-part-3','student-part-4','student-gender','student-birth','student-active','student-guardian','student-relationship','student-save'];const at=order.indexOf(e.target.id);if(at<0||e.target.id==='student-save')return;e.preventDefault();if(!e.target.checkValidity()){e.target.reportValidity();return;}const next=order.slice(at+1).map(id=>$(id)).find(el=>!el.disabled&&!el.hidden);next?.focus();});

$('student-form').addEventListener('invalid',e=>{const label=e.target.closest('label')?.childNodes[0]?.textContent?.trim()||'البيانات';$('student-error').textContent='لم يتم الحفظ: راجع '+label;e.target.focus();},true);

let confirmedNewFather='',suggestedGuardianId='';
function renderGuardianMatches(){
 refreshStudentGuardianAccount();
 const box=$('student-guardian-match'),select=$('student-guardian');
 box.replaceChildren();
 const name=$('student-father').value.trim();
 if(suggestedGuardianId&&suggestedGuardianId!==select.value)suggestedGuardianId='';
 if(suggestedGuardianId&&$('student-relationship').value==='الأب'){
  box.append(action('مراجعة اختيار الأب',()=>{
   select.value='__father__';
   select.dispatchEvent(new Event('change'));
   (box.querySelector('button')||studentGuardianPicker.input).focus();
  }));
  return;
 }
 if(select.value!=='__father__'||$('student-relationship').value!=='الأب'||!name){
  confirmedNewFather='';
  return;
 }
 if(confirmedNewFather!==name)confirmedNewFather='';
 const matches=guardianSuggestions(name,directory.guardians,$('student-branch').value);
 if(!matches.length)return;
 function action(label,handler){
  const button=document.createElement('button');
  button.type='button';button.className='secondary';button.textContent=label;
  button.onclick=handler;
  return button;
 }
 const title=document.createElement('strong');
 if(confirmedNewFather){
  title.textContent='سيُنشأ عند حفظ الطالب ملف جديد للأب '+name;
  box.append(title,action('مراجعة الأسماء',()=>{
   confirmedNewFather='';renderGuardianMatches();box.querySelector('button')?.focus();
  }));
  return;
 }
 title.textContent='هل الأب «'+name+'» مسجّل من قبل؟';
 const rows=document.createElement('div');rows.className='father-options';
 const children=new Map();
 for(const student of directory.students){
  if(!student.guardian_id)continue;
  if(!children.has(student.guardian_id))children.set(student.guardian_id,[]);
  children.get(student.guardian_id).push(student.name);
 }
 for(const guardian of matches){
  const row=document.createElement('div'),info=document.createElement('div');
  const label=document.createElement('b');
  label.textContent=guardian.name+' · سجل '+guardian.number;
  info.append(label);
  const linked=children.get(guardian.id);
  if(linked){
   const detail=document.createElement('small');
   detail.textContent='الطلاب المرتبطون · '+linked.join('، ');
   info.append(detail);
  }
  const choose=action('اختيار',()=>{
   suggestedGuardianId=guardian.id;
   select.value=guardian.id;
   select.dispatchEvent(new Event('change'));
   $('student-error').textContent='';
   $('student-relationship').focus();
  });
  choose.setAttribute('aria-label','اختيار '+guardian.name+' سجل '+guardian.number);
  row.append(info,choose);rows.append(row);
 }
 box.append(title,rows);
 if(!matches.some(g=>g.name.trim()===name)){
  box.append(action('أب مختلف · إنشاء ملف عند حفظ الطالب',()=>{
   confirmedNewFather=name;renderGuardianMatches();$('student-error').textContent='';
   box.querySelector('button').focus();
  }));
 }else{
  const note=document.createElement('small');
  note.textContent='الاسم مسجل بالكامل. اختر السجل الصحيح أو راجع اسم الأب.';
  box.append(note);
 }
}
function checkFatherChoice(){
 if($('student-guardian').value!=='__father__'||studentGuardianPicker.pending())return true;
 renderGuardianMatches();
 const first=$('student-guardian-match').querySelector('.father-options button');
 if(!first)return true;
 $('student-error').textContent='اختر سجل الأب أو راجع الاسم قبل الحفظ.';
 first.focus();first.scrollIntoView({block:'center'});
 return false;
}
$('student-guardian').addEventListener('change',renderGuardianMatches);

function studentBirthDate(value){const text=value.trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776));if(!text)return '';const y=/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(text);const iso=y?y[1]+'-'+y[2].padStart(2,'0')+'-'+y[3].padStart(2,'0'):storageDate(text);const d=new Date(iso+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==iso)throw new Error('تاريخ الميلاد غير مكتمل أو غير صحيح. اكتب اليوم/الشهر/السنة، مثل 12/03/2016.');if(iso>workingDate())throw new Error('تاريخ الميلاد لا يمكن أن يكون في المستقبل؛ راجع السنة والشهر واليوم.');return iso;}
$('student-birth').addEventListener('blur',()=>{try{$('student-birth').value=displayDate(studentBirthDate($('student-birth').value));}catch{}});

let enrollmentStudent=null,enrollmentPeriod=null;
function openEnrollment(st){enrollmentStudent=st;enrollmentPeriod=(directory.academicPeriods||[]).find(p=>p.id===workspaceContext?.periodId);$('enrollment-form').reset();$('enrollment-error').textContent='';$('enrollment-student').textContent='رقم الطالب: '+st.number+' · '+st.name;$('enrollment-context').textContent='الفرع: '+(directory.branches.find(b=>b.id===st.branch_id)?.name||'عام للمدرسة')+' · السنة الدراسية: '+(enrollmentPeriod?.name||'لا توجد سنة مفعلة لتاريخ اليوم');const records=(directory.enrollments||[]).filter(e=>e.student_id===st.id);const previous=records.find(e=>enrollmentPeriod&&e.start_date<enrollmentPeriod.start_date);$('enrollment-previous').value=previous?previous.file_number+' · '+previous.period_name:st.previous_file_number||'';$('enrollment-history').replaceChildren();for(const r of records){const line=document.createElement('p');line.textContent=r.period_name+' · ملف '+r.file_number+' · استمارة '+r.form_number;$('enrollment-history').append(line);if(r.bus_id){const busInfo=document.createElement('p');busInfo.textContent='المواصلات: '+r.bus_label+' · '+(r.bus_fee==null?'الرسوم غير محددة':formatAmount((r.bus_fee/100).toFixed(2))+' '+r.bus_currency);$('enrollment-history').append(busInfo);}const subjects=(directory.enrollmentSubjects||[]).filter(s=>s.enrollment_id===r.id);if(subjects.length){const note=document.createElement('p');note.textContent='المواد: '+subjects.map(s=>s.subject_name+(s.kind===2?' (غير أساسية)':'')).join('، ');$('enrollment-history').append(note);}}const current=records.find(e=>e.period_id===enrollmentPeriod?.id);$('enrollment-classification').value=current?.classification||'';$('enrollment-classification').disabled=!!current;$('enrollment-save').disabled=!enrollmentPeriod||!!current;$('enrollment-file').disabled=!!current;$('enrollment-number').disabled=!!current;if(current){$('enrollment-file').value=current.file_number;$('enrollment-number').value=current.form_number;$('enrollment-error').textContent='الطالب مسجل في هذه السنة؛ هذه أرقامه المحفوظة.';}setupEnrollmentSections(current);setupEnrollmentTransport(current);$('enrollment-dialog').showModal();}
$('enrollment-close').onclick=()=>$('enrollment-dialog').close();$('enrollment-form').onsubmit=async e=>{e.preventDefault();if(!enrollmentPeriod)return;$('enrollment-save').disabled=true;try{await api(directoryPath('enrollments'),{method:'POST',body:{busId:selectedEnrollmentBus(),sectionId:$('enrollment-section').value,classification:$('enrollment-classification').value,studentId:enrollmentStudent.id,periodId:enrollmentPeriod.id,fileNumber:$('enrollment-file').value,formNumber:$('enrollment-number').value}});await loadDirectory();$('enrollment-dialog').close();message('تم حفظ التسجيل السنوي دون تغيير رقم الطالب أو تسجيلاته السابقة');}catch(e){$('enrollment-error').textContent=e.message;}finally{$('enrollment-save').disabled=false;}};

function setupAcademicSections(){ $('section-form').hidden=!directory.canManage;const current=(directory.academicPeriods||[]).find(p=>p.id===workspaceContext?.periodId);receiptOptions('section-period',directory.academicPeriods||[],current?.id);$('section-period').value=current?.id||'';$('section-save').disabled=!current;directoryBranches('section-branch',null);$('section-list').replaceChildren();for(const s of directory.sections||[]){const p=document.createElement('p');p.textContent=classLabels.grade(s.grade_name)+' / '+classLabels.section(s.section_name)+' · '+(directory.branches.find(b=>b.id===s.branch_id)?.name||'عام للمدرسة')+' · '+(directory.academicPeriods.find(y=>y.id===s.period_id)?.name||'سنة سابقة');$('section-list').append(p);}}
$('section-form').onsubmit=async e=>{e.preventDefault();$('section-save').disabled=true;try{await api(directoryPath('academic-sections'),{method:'POST',body:{periodId:$('section-period').value,branchId:$('section-branch').value||null,gradeCode:$('section-grade').value,gradeName:$('section-grade').selectedOptions[0].dataset.gradeName||$('section-grade').selectedOptions[0].textContent,sectionName:sectionCatalogValue($('section-name').value)}});$('section-grade').value='';$('section-name').value='';$('section-error').textContent='';await loadDirectory();}catch(e){$('section-error').textContent=e.message;}finally{$('section-save').disabled=false;}};
function enrollmentSections(){return (directory.sections||[]).filter(s=>s.active&&s.period_id===enrollmentPeriod?.id&&s.branch_id===enrollmentStudent?.branch_id);}
function setupEnrollmentSections(current){const sections=enrollmentSections(),selected=sections.find(s=>s.id===current?.section_id);receiptOptions('enrollment-grade',[{id:'',name:'اختر الصف'},...Array.from(new Set(sections.map(s=>s.grade_name))).map(n=>({id:n,name:gradeOptionLabel(sections.find(s=>s.grade_name===n)?.grade_code)||classLabels.grade(n)}))],selected?.grade_name);fillEnrollmentSections();if(selected)$('enrollment-section').value=selected.id;$('enrollment-grade').disabled=!!current;$('enrollment-section').disabled=!!current;if(!sections.length&&!current)$('enrollment-error').textContent='أضف الصفوف والشعب لهذا الفرع والسنة من إعداد الصفوف والشعب أولًا.';}
function fillEnrollmentSections(){receiptOptions('enrollment-section',[{id:'',name:'اختر الشعبة'},...enrollmentSections().filter(s=>s.grade_name===$('enrollment-grade').value).map(s=>({id:s.id,name:classLabels.section(s.section_name)}))]);}
$('enrollment-grade').onchange=fillEnrollmentSections;

let subjectData={periods:[],rows:[],gradeCodes:[]};
async function loadSubjectPlan(){subjectData=await api(directoryPath('subject-plan'));const current=subjectData.periods.find(p=>p.id===workspaceContext?.periodId);receiptOptions('subject-year',subjectData.periods,current?.id);$('subject-year').value=current?.id||'';$('subject-year-context').textContent=current?'السنة الدراسية: '+current.name:'لا توجد سنة دراسية مفعلة لتاريخ اليوم؛ الحفظ غير متاح.';renderSubjectMatrix();await loadCourseworkSettings();}
function subjectRow(name='',kinds=[],subjectNumber=null){const tr=document.createElement('tr');const number=document.createElement('td');number.className='subject-row-number';const known=subjectNumber??subjectData.catalog?.find(s=>s.name===name)?.number;tr.dataset.subjectNumber=known??'';number.textContent=known??(name?$('subject-matrix-body').children.length+1:'جديد');tr.append(number);const cell=document.createElement('td');const input=document.createElement('input');input.value=name;input.readOnly=known!=null;input.maxLength=100;input.setAttribute('aria-label','اسم المادة');cell.append(input);tr.append(cell);subjectData.gradeCodes.forEach((code,i)=>{const td=document.createElement('td'),select=document.createElement('select');select.setAttribute('aria-label',name+' — '+code);for(const [n,label] of [[0,'0'],[1,'1'],[2,'2']]){const opt=document.createElement('option');opt.value=n;opt.textContent=label;select.append(opt);}select.value=String(kinds[i]||0);td.append(select);tr.append(td);});$('subject-matrix-body').append(tr);}
function renderSubjectMatrix(){const table=document.createElement('table');table.className='accounts-table subject-table';const header=document.createElement('tr');
 for(const label of ['الرقم','اسم المادة']){
  const th=document.createElement('th');th.scope='col';th.textContent=label;header.append(th);
 }
 for(const code of subjectData.gradeCodes){
  const th=document.createElement('th');
  th.scope='col';th.dir='ltr';th.textContent=code;th.title=gradeOptionLabel(code);
  header.append(th);
 }
 table.append(header);const body=document.createElement('tbody');body.id='subject-matrix-body';table.append(body);const foot=document.createElement('tfoot'),addRow=document.createElement('tr'),addCell=document.createElement('td'),addButton=document.createElement('button');addButton.type='button';addButton.className='subject-add-row';addButton.textContent='＋ إضافة مادة';addButton.onclick=()=>{subjectRow();$('subject-matrix-body').lastElementChild.querySelector('input').focus();};addCell.append(addButton);addRow.append(document.createElement('td'));addRow.append(addCell);for(const code of subjectData.gradeCodes)addRow.append(document.createElement('td'));foot.append(addRow);table.append(foot);$('subject-matrix').replaceChildren(table);const rows=subjectData.rows.filter(r=>r.period_id===$('subject-year').value);for(const name of [...new Set(rows.map(r=>r.subject_name))])subjectRow(name,subjectData.gradeCodes.map(code=>rows.find(r=>r.subject_name===name&&r.grade_code===code)?.kind||0));if(!rows.length)fillReferenceSubjects();$('subject-save').disabled=!$('subject-year').value;}
$('subject-year').onchange=()=>renderSubjectMatrix();function fillReferenceSubjects(){const names=['القرآن الكريم','التربية الإسلامية','اللغة العربية','اللغة الإنجليزية','الرياضيات','العلوم والصحة','المواد الاجتماعية','الفيزياء','الكيمياء','الأحياء','الجغرافيا','التاريخ','المجتمع','التربية الفنية','التربية الرياضية','الكمبيوتر','اللغة الفرنسية','الموسيقى','السلوك'];$('subject-matrix-body').replaceChildren();names.forEach((name,index)=>{const values=subjectData.gradeCodes.map(code=>{const n=Number(code);if(index<5)return 1;if(index===5)return n>=0&&n<=9?1:0;if(index===6)return n>=3&&n<=9?1:0;if(index>=7&&index<=9)return ['11S','11L','12S','12L'].includes(code)?1:0;if(index>=10&&index<=12)return code==='11S'?1:0;if([13,14,18].includes(index))return 2;if(index===15)return (n>=4&&n<=8)||code==='10'||['11S','11L','12S','12L'].includes(code)?1:0;return 0;});subjectRow(name,values);});$('subject-message').textContent='';}$('subject-save').onclick=async()=>{$('subject-save').disabled=true;try{const rows=[...$('subject-matrix-body').children].map(tr=>({number:tr.dataset.subjectNumber?Number(tr.dataset.subjectNumber):undefined,name:tr.querySelector('input').value,kinds:[...tr.querySelectorAll('select')].map(s=>Number(s.value))}));subjectData=await api(directoryPath('subject-plan'),{method:'POST',body:{periodId:$('subject-year').value,rows}});renderSubjectMatrix();$('subject-message').textContent='تم حفظ المواد وتحديث ربط الطلاب المسجلين؛ المواد الصفرية مستبعدة مع الاحتفاظ بدرجاتها السابقة.';}catch(e){$('subject-message').textContent=e.message;}finally{$('subject-save').disabled=false;}};

$('basic-inputs-open').onclick=()=>navigateSchool('basic');$('basic-inputs-close').onclick=()=>navigateSchool('home');

$('currency-settings-open').onclick=()=>$('currency-settings-dialog').showModal();$('currency-settings-close').onclick=()=>$('currency-settings-dialog').close();

let calendarTarget=null,calendarYear=0,calendarMonth=0;
const calendarMonths=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
for(let y=1900;y<=2100;y++){const option=document.createElement('option');option.value=y;option.textContent=y;$('date-picker-year').append(option);}calendarMonths.forEach((name,i)=>{const option=document.createElement('option');option.value=i;option.textContent=name;$('date-picker-month').append(option);});
function renderCalendar(){ $('date-picker-year').value=calendarYear;$('date-picker-month').value=calendarMonth;const grid=$('date-picker-days');grid.replaceChildren();for(const name of ['أحد','إثنين','ثلاثاء','أربعاء','خميس','جمعة','سبت']){const span=document.createElement('span');span.textContent=name;grid.append(span);}const first=new Date(Date.UTC(calendarYear,calendarMonth,1)).getUTCDay(),count=new Date(Date.UTC(calendarYear,calendarMonth+1,0)).getUTCDate();for(let n=0;n<first;n++)grid.append(document.createElement('span'));for(let day=1;day<=count;day++){const button=document.createElement('button');button.type='button';button.textContent=day;button.onclick=()=>chooseCalendar(calendarYear+'-'+String(calendarMonth+1).padStart(2,'0')+'-'+String(day).padStart(2,'0'));grid.append(button);}}
function chooseCalendar(iso){if(!calendarTarget||calendarTarget.disabled||calendarTarget.readOnly)return;calendarTarget.value=iso?displayDate(iso):'';calendarTarget.dispatchEvent(new Event('input',{bubbles:true}));calendarTarget.dispatchEvent(new Event('change',{bubbles:true}));$('date-picker-dialog').close();calendarTarget.focus();}
function openCalendar(input){if(input.disabled||input.readOnly||input.closest('fieldset[disabled]'))return;calendarTarget=input;let iso=storageDate(input.value);if(!/^\d{4}-\d{2}-\d{2}$/.test(iso))iso=workingDate();const parts=iso.split('-').map(Number);calendarYear=Math.max(1900,Math.min(2100,parts[0]));calendarMonth=Math.max(0,Math.min(11,parts[1]-1));renderCalendar();$('date-picker-dialog').showModal();}
$('date-picker-year').onchange=()=>{calendarYear=Number($('date-picker-year').value);renderCalendar();};$('date-picker-month').onchange=()=>{calendarMonth=Number($('date-picker-month').value);renderCalendar();};function shiftCalendar(n){const d=new Date(Date.UTC(calendarYear,calendarMonth+n,1));if(d.getUTCFullYear()<1900||d.getUTCFullYear()>2100)return;calendarYear=d.getUTCFullYear();calendarMonth=d.getUTCMonth();renderCalendar();}$('date-picker-prev').onclick=()=>shiftCalendar(-1);$('date-picker-next').onclick=()=>shiftCalendar(1);$('date-picker-close').onclick=()=>$('date-picker-dialog').close();$('date-picker-today').onclick=()=>chooseCalendar(workingDate());$('date-picker-clear').onclick=()=>chooseCalendar('');
for(const input of document.querySelectorAll('input[data-date],input[placeholder="يوم/شهر/سنة"],#opening-date,#daily-date,#student-birth')){if(input.closest('fieldset[disabled]'))continue;const wrapper=document.createElement('span');wrapper.className='date-input-wrap';input.before(wrapper);wrapper.append(input);const button=document.createElement('button');button.type='button';button.className='date-input-button';button.textContent='▦';button.title='اختيار التاريخ';button.setAttribute('aria-label','فتح التقويم');button.onclick=()=>openCalendar(input);wrapper.append(button);}

$('header-school-settings').onclick=()=>{const school=schools.find(s=>s.id===actor.schoolId);if(school)openSchool(school);};$('school-apps-toggle').onclick=()=>{const menu=$('school-apps-menu');menu.hidden=!menu.hidden;$('school-apps-toggle').setAttribute('aria-expanded',String(!menu.hidden));};function closeSchoolApps(){$('school-apps-menu').hidden=true;$('school-apps-toggle').setAttribute('aria-expanded','false');}
$('apps-currency').onclick=async()=>{closeSchoolApps();$('currency-settings-dialog').showModal();try{await loadCurrency();}catch(e){$('currency-error').textContent=e.message;}};$('apps-basic').onclick=()=>{closeSchoolApps();navigateSchool('basic');};document.addEventListener('click',e=>{if(!e.target.closest('#school-header-tools'))closeSchoolApps();});document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSchoolApps();});

function fitEnglishSchoolName(){const title=$('workspace-title'),en=$('workspace-school-english');if(!title||!en||en.hidden||!en.textContent)return;const range=document.createRange();range.selectNodeContents(title);const width=range.getBoundingClientRect().width;if(!width)return;en.style.fontSize='24px';const measured=en.getBoundingClientRect().width;if(measured>0)en.style.fontSize=(24*width/measured)+'px';}
new ResizeObserver(()=>requestAnimationFrame(fitEnglishSchoolName)).observe($('workspace-title'));new MutationObserver(()=>requestAnimationFrame(fitEnglishSchoolName)).observe($('workspace-school-english'),{childList:true,attributes:true,attributeFilter:['hidden']});document.fonts.ready.then(fitEnglishSchoolName);

async function selectBasicTab(which){for(const page of ['subjects','sections','fees','buses','ratings']){const on=page===which;$('basic-'+page+'-panel').hidden=!on;$('basic-'+page+'-tab').classList.toggle('selected',on);if(on)$('basic-'+page+'-tab').setAttribute('aria-current','page');else $('basic-'+page+'-tab').removeAttribute('aria-current');}try{if(which==='ratings')await loadRatingSettings();if(which==='sections')await loadSectionCatalog();if(which==='fees')await loadFeeSchedule();if(which==='buses')await loadBusFees();}catch(e){message(e.message,true);}}$('basic-subjects-tab').onclick=()=>selectBasicTab('subjects');$('basic-sections-tab').onclick=()=>selectBasicTab('sections');

function sectionCatalogValue(value){
 const entries=(directory?.sectionCatalog||[]).map(r=>r.name_ar);
 return entries.includes(value)?value:entries.find(name=>classLabels.section(name)===classLabels.section(value))??value;
}
async function loadSectionCatalog(){const data=await api(directoryPath('section-catalog'));const defaults=[['أ','A'],['ب','B'],['ج','J'],['د','D'],['ه','H'],['و','O'],['ز','Z'],['ك','K'],['ل','L'],['م','M'],['ن','N'],['ي','Y']];const rows=data.rows.length?data.rows:defaults.map((v,i)=>({number:i+1,name_ar:v[0],name_en:v[1]}));const table=document.createElement('table');table.className='accounts-table';const head=document.createElement('tr');for(const name of ['رقم الشعبة','الشعبة بالعربي','الشعبة بالإنجليزي','القسم']){const th=document.createElement('th');th.textContent=name;head.append(th);}table.append(head);const body=document.createElement('tbody');body.id='section-catalog-body';for(const row of rows){const tr=document.createElement('tr');tr.dataset.number=row.number;const n=document.createElement('td');n.textContent=row.number;tr.append(n);for(const field of ['name_ar','name_en']){const td=document.createElement('td'),input=document.createElement('input');input.value=field==='name_ar'?classLabels.section(row[field]):row[field];if(field==='name_ar')input.dataset.original=row[field];input.maxLength=40;input.setAttribute('aria-label',field==='name_ar'?'الشعبة بالعربي':'الشعبة بالإنجليزي');if(field==='name_en')input.dir='ltr';td.append(input);tr.append(td);}const department=document.createElement('select');department.setAttribute('aria-label','قسم الشعبة '+classLabels.section(row.name_ar));for(const [value,label] of [['','غير محدد'],['boys','البنين'],['girls','البنات']])department.append(new Option(label,value));department.value=row.department||'';const cell=document.createElement('td');cell.append(department);tr.append(cell);body.append(tr);}table.append(body);$('section-catalog-table').replaceChildren(table);}
$('section-catalog-save').onclick=async()=>{$('section-catalog-save').disabled=true;try{const rows=[...$('section-catalog-body').children].map(tr=>({number:Number(tr.dataset.number),name_ar:classLabels.original(tr.querySelector('input').value,tr.querySelector('input').dataset.original,classLabels.section),name_en:tr.querySelectorAll('input')[1].value,department:tr.querySelector('select').value}));await api(directoryPath('section-catalog'),{method:'POST',body:{rows}});$('section-catalog-error').textContent='تم حفظ دليل الشعب';}catch(e){$('section-catalog-error').textContent=e.message;}finally{$('section-catalog-save').disabled=false;}};

let feesData=null,feesPeriod=null;const feeColumns=['tuition','registration','uniform','books','activities'];
$('basic-fees-tab').onclick=()=>selectBasicTab('fees');
async function loadFeeSchedule(){feesData=await api(directoryPath('fee-schedule'));feesPeriod=feesData.periods.find(p=>p.id===workspaceContext?.periodId);$('fees-currency').textContent='العملة: '+(feesData.currency||'غير محددة');$('fees-save').disabled=!feesPeriod||!feesData.currency;$('fees-error').textContent=!feesPeriod?'لا توجد سنة دراسية مفعلة لتاريخ اليوم.':'';const table=document.createElement('table');table.className='accounts-table fee-table';const head=document.createElement('tr');for(const n of ['الصف','الدراسة','التسجيل','الزي','الكتب','الأنشطة','الإجمالي']){const th=document.createElement('th');th.textContent=n;head.append(th);}table.append(head);const body=document.createElement('tbody');body.id='fees-body';for(const code of [...Array.from({length:11},(_,i)=>String(i)),'11S','11L','12S','12L']){const row=feesData.rows.find(r=>r.period_id===feesPeriod?.id&&r.grade_code===code),tr=document.createElement('tr');tr.dataset.grade=code;const name=document.createElement('td');name.textContent=schools.find(s=>s.id===actor?.schoolId)?.profile?.gradeCatalog?.names?.[code]?gradeOptionLabel(code):({'0':'0 — تمهيدي','10':'10 — الأول ثانوي','11S':'11S — الثاني ثانوي علمي','11L':'11L — الثاني ثانوي أدبي','12S':'12S — الثالث ثانوي علمي','12L':'12L — الثالث ثانوي أدبي'})[code]||'الصف '+code;tr.append(name);for(const field of feeColumns){const td=document.createElement('td'),input=document.createElement('input');input.inputMode='decimal';input.dataset.field=field;input.setAttribute('aria-label',name.textContent+' '+field);input.value=row?.[field]==null?'':formatAmount((row[field]/100).toFixed(2));input.oninput=()=>{const position=input.selectionStart;const digits=input.value.slice(0,position).replace(/[,٬]/g,'').length;input.value=formatAmount(input.value);let caret=0,count=0;while(caret<input.value.length&&count<digits){if(!/[,٬]/.test(input.value[caret]))count++;caret++;}input.setSelectionRange(caret,caret);feeTotal(tr);};td.append(input);tr.append(td);}const total=document.createElement('td');total.className='fee-total';tr.append(total);body.append(tr);feeTotal(tr);}table.append(body);$('fees-table').replaceChildren(table);}
function feeTotal(tr){const values=[...tr.querySelectorAll('input')].map(i=>unformatAmount(i.value.trim()));tr.querySelector('.fee-total').textContent=values.some(v=>v==='')?'—':values.every(v=>/^\d+(\.\d{1,2})?$/.test(v))?formatAmount((values.reduce((sum,v)=>sum+Math.round(Number(v)*100),0)/100).toFixed(2)):'—';}
$('fees-save').onclick=async()=>{if(!feesPeriod)return;$('fees-save').disabled=true;try{const rows=[...$('fees-body').children].map(tr=>{const row={gradeCode:tr.dataset.grade};for(const input of tr.querySelectorAll('input'))row[input.dataset.field]=unformatAmount(input.value.trim());return row;});await api(directoryPath('fee-schedule'),{method:'POST',body:{periodId:feesPeriod.id,rows}});await loadFeeSchedule();$('fees-error').textContent='تم حفظ لائحة الرسوم دون إنشاء مديونيات أو قيود.';}catch(e){$('fees-error').textContent=e.message;}finally{$('fees-save').disabled=false;}};

let busesData=null,busesPeriod=null; $('basic-buses-tab').onclick=()=>selectBasicTab('buses');
async function loadBusFees(){busesData=await api(directoryPath('bus-fees'));busesPeriod=busesData.periods.find(p=>p.id===workspaceContext?.periodId);$('buses-save').disabled=!busesPeriod||!busesData.currency;$('buses-error').textContent=!busesPeriod?'لا توجد سنة دراسية مفعلة.':'';const table=document.createElement('table');table.className='accounts-table bus-table';const head=document.createElement('tr');for(const name of ['الرقم','الخط / المنطقة','صاحب الباص','رقم الجوال','الحجم','عدد الخطوط','نقل الطالب / سنة','الحالة']){const th=document.createElement('th');th.textContent=name;head.append(th);}table.append(head);const body=document.createElement('tbody');body.id='buses-body';table.append(body);$('buses-table').replaceChildren(table);for(const row of busesData.rows.filter(r=>r.period_id===busesPeriod?.id))busFeeRow(row);busFeeRow();applyBusStatusFilter();}
function busFeeRow(row=null){const tr=document.createElement('tr');tr.dataset.id=row?.id||'';const number=document.createElement('td');number.textContent=row?.number||'جديد';tr.append(number);for(const [field,value] of [['routeName',row?.route_name||''],['ownerName',row?.owner_name||''],['phone',row?.phone||''],['annualFee',row?.annual_fee==null?'':formatAmount((row.annual_fee/100).toFixed(2))]]){const td=document.createElement('td'),input=document.createElement('input');input.dataset.field=field;input.value=value;input.maxLength=field==='annualFee'?20:field==='phone'?40:150;if(field==='phone'){input.type='tel';input.dir='ltr';}input.setAttribute('aria-label',field==='routeName'?'اسم الخط':field==='ownerName'?'صاحب الباص':field==='phone'?'رقم الجوال':'الرسوم السنوية');if(field==='annualFee'){const sizeCell=document.createElement('td'),size=document.createElement('select');size.dataset.field='busSize';size.setAttribute('aria-label','حجم الباص');for(const [value,label] of [['','حدد'],['small','صغير'],['large','كبير']]){const option=document.createElement('option');option.value=value;option.textContent=label;size.append(option);}size.value=row?.bus_size||'';sizeCell.append(size);tr.append(sizeCell);const countCell=document.createElement('td'),count=document.createElement('input');count.dataset.field='routeCount';count.type='number';count.min='1';count.max='20';count.step='1';count.title='1 خط واحد، 2 خط مزدوج';count.setAttribute('aria-label','عدد الخطوط');count.value=row?(row.route_count??''):1;countCell.append(count);tr.append(countCell);input.inputMode='decimal';input.onblur=()=>{input.value=formatAmount(input.value);};}td.append(input);tr.append(td);}const td=document.createElement('td'),select=document.createElement('select');for(const [value,name] of [['true','نشط'],['false','متوقف']]){const o=document.createElement('option');o.value=value;o.textContent=name;select.append(o);}select.value=String(row?!!row.active:true);td.append(select);tr.append(td);$('buses-body').append(tr);const ensureBlank=()=>{if(tr===$('buses-body').lastElementChild&&busRowHasData(tr))busFeeRow();};tr.addEventListener('input',ensureBlank);tr.addEventListener('change',ensureBlank);}
$('buses-save').onclick=async()=>{if(!busesPeriod)return;$('buses-save').disabled=true;try{const rows=[...$('buses-body').children].filter(busRowHasData).map(tr=>({id:tr.dataset.id||undefined,routeName:tr.querySelector('[data-field=routeName]').value,ownerName:tr.querySelector('[data-field=ownerName]').value,phone:tr.querySelector('[data-field=phone]').value,busSize:tr.querySelector('[data-field=busSize]').value,routeCount:tr.querySelector('[data-field=routeCount]').value,annualFee:unformatAmount(tr.querySelector('[data-field=annualFee]').value),active:tr.querySelector('td:last-child select').value==='true'}));await api(directoryPath('bus-fees'),{method:'POST',body:{periodId:busesPeriod.id,rows}});await loadBusFees();$('buses-error').textContent='تم حفظ لائحة الباصات.';}catch(e){$('buses-error').textContent=e.message;}finally{$('buses-save').disabled=false;}};

let currentTransportEnrollment=null,transportChoices=[];
function setupEnrollmentTransport(current){currentTransportEnrollment=current||null;transportChoices=(directory.buses||[]).filter(b=>b.period_id===enrollmentPeriod?.id&&(b.active||b.id===current?.bus_id)).map(b=>({...b,label:b.number+' — '+b.route_name+' — '+b.owner_name}));const list=$('enrollment-bus-options');list.replaceChildren();for(const b of transportChoices){const option=document.createElement('option');option.value=b.label;list.append(option);}$('enrollment-bus-enabled').checked=!!current?.bus_id;$('enrollment-bus-search').value=transportChoices.find(b=>b.id===current?.bus_id)?.label||'';$('enrollment-transport-save').hidden=!current;updateTransportDisplay();}
function selectedEnrollmentBus(){if(!$('enrollment-bus-enabled').checked)return null;const bus=transportChoices.find(b=>b.label===$('enrollment-bus-search').value);if(!bus)throw new Error('اختر باصًا من الاقتراحات قبل الحفظ');return bus.id;}
function updateTransportDisplay(){const enabled=$('enrollment-bus-enabled').checked;$('enrollment-bus-fields').hidden=!enabled;$('enrollment-bus-search').required=enabled;const bus=transportChoices.find(b=>b.label===$('enrollment-bus-search').value);const same=bus&&bus.id===currentTransportEnrollment?.bus_id;const amount=same?currentTransportEnrollment.bus_fee:bus?.annual_fee,currency=same?currentTransportEnrollment.bus_currency:bus?.currency;$('enrollment-bus-amount').textContent=bus?(amount==null?'الرسوم السنوية: غير محددة':'الرسوم السنوية: '+formatAmount((amount/100).toFixed(2))+' '+currency):'اختر الخط وصاحب الباص. لا ينشئ هذا الاختيار قيدًا أو مطالبة مالية.';}
$('enrollment-bus-enabled').onchange=updateTransportDisplay;$('enrollment-bus-search').oninput=updateTransportDisplay;$('enrollment-transport-save').onclick=async()=>{if(!currentTransportEnrollment)return;$('enrollment-transport-save').disabled=true;try{await api(directoryPath('enrollment-transport'),{method:'POST',body:{enrollmentId:currentTransportEnrollment.id,busId:selectedEnrollmentBus()}});await loadDirectory();const updated=directory.enrollments.find(e=>e.id===currentTransportEnrollment.id);setupEnrollmentTransport(updated);$('enrollment-error').textContent='تم حفظ اشتراك المواصلات دون إنشاء قيود مالية';}catch(e){$('enrollment-error').textContent=e.message;}finally{$('enrollment-transport-save').disabled=false;}};

async function ensureWorkspace(){if(actor.role==='platform_owner'){workspaceContext=null;return;}const data=await api('/api/workspace');if(data.context){workspaceContext=data.context;actor.branchId=data.context.branchId;return;}receiptOptions('workspace-branch',data.branches.map(b=>({id:b.id,name:'الفرع '+b.number+' — '+b.name})));receiptOptions('workspace-year',data.periods);$('workspace-entry-error').textContent='';$('workspace-entry').showModal();await new Promise(resolve=>{$('workspace-entry-form').onsubmit=async e=>{e.preventDefault();try{const saved=await api('/api/workspace',{method:'POST',body:{branchId:$('workspace-branch').value,periodId:$('workspace-year').value||null}});workspaceContext=saved.context;actor.branchId=workspaceContext.branchId;$('workspace-entry').close();resolve();}catch(err){$('workspace-entry-error').textContent=err.message;}};});}
$('workspace-entry').addEventListener('cancel',e=>e.preventDefault());

async function refreshBranchAlerts(){const owner=actor?.role==='platform_owner';$('branch-alerts').hidden=!owner;if(!owner)return;const d=await api('/api/branch-requests');$('branch-alerts').textContent='طلبات الفروع ('+d.requests.filter(r=>!r.branch_id).length+')';}
$('request-branch-button').onclick=()=>{$('branch-request-form').reset();$('branch-request-message').textContent='الفرع الجديد يحتاج موافقة صاحب المنصة قبل التفعيل.';$('branch-request-dialog').showModal();};
$('branch-request-close').onclick=()=>$('branch-request-dialog').close();
$('branch-request-form').onsubmit=async e=>{e.preventDefault();$('branch-request-submit').disabled=true;try{await api('/api/branch-requests',{method:'POST',body:{schoolId:editing.id,name:$('branch-request-name').value,location:$('branch-request-location').value}});$('branch-request-message').textContent='تم إرسال الطلب لصاحب المنصة — بانتظار الموافقة';$('branch-request-form').reset();await refreshBranchAlerts();}catch(err){$('branch-request-message').textContent=err.message;}finally{$('branch-request-submit').disabled=false;}};
async function renderBranchApprovals(){const d=await api('/api/branch-requests');const list=$('branch-approvals-list');list.replaceChildren();for(const r of d.requests){const card=document.createElement('article'),label=document.createElement('p');label.textContent=r.school_name+' · '+r.name+' · '+r.location+' — '+(r.branch_id?'تمت الموافقة · الفرع '+r.branch_number:'بانتظار الموافقة');card.append(label);if(!r.branch_id){const approve=document.createElement('button');approve.type='button';approve.textContent='الموافقة وتفعيل الفرع';approve.onclick=async()=>{approve.disabled=true;try{await api('/api/branch-requests/'+r.id+'/approve',{method:'POST',body:{}});await renderBranchApprovals();await refreshBranchAlerts();}catch(err){$('branch-approvals-message').textContent=err.message;approve.disabled=false;}};card.append(approve);}list.append(card);}if(!d.requests.length)list.textContent='لا توجد طلبات فروع';}
$('branch-alerts').onclick=async()=>{$('branch-approvals-message').textContent='';$('branch-approvals-dialog').showModal();try{await renderBranchApprovals();}catch(e){$('branch-approvals-message').textContent=e.message;}};$('branch-approvals-close').onclick=()=>$('branch-approvals-dialog').close();

function applyRoleNavigation(){$('grade-requests-nav').hidden=!['school_admin','branch_manager','student_affairs'].includes(actor.role);$('monthly-nav').hidden=!['school_admin','branch_manager','student_affairs'].includes(actor.role);const finance=['school_admin','general_accountant','branch_accountant'].includes(actor.role),students=['school_admin','branch_manager','deputy','student_affairs','general_accountant','branch_accountant'].includes(actor.role);for(const key of ['finance','vouchers','reports'])$('school-'+key+'-nav').hidden=!finance;$('school-students-nav').hidden=!students;$('apps-basic').hidden=!['school_admin'].includes(actor.role);$('tab-staff').hidden=!(actor.role==='school_admin'||actor.role==='branch_manager'&&actor.canManageBranchUsers);}
async function loadStaff(){const data=await api('/api/schools/'+actor.schoolId+'/users');const list=$('staff-list');list.replaceChildren();for(const u of data.users){const row=document.createElement('p');row.textContent=(u.user_number||'—')+' · '+u.name+' · '+(u.access_role_name||roleNames[u.role]||u.role);if(actor.role==='school_admin'&&u.role==='branch_manager'){const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=!!u.can_manage_branch_users;check.onchange=async()=>{try{await api('/api/branch-user-permission',{method:'POST',body:{userId:u.id,enabled:check.checked}});}catch(e){check.checked=!check.checked;$('staff-error').textContent=e.message;}};label.append(check,document.createTextNode(' تفويض إدارة مستخدمي فرعه'));row.append(label);}if(actor.role==='school_admin'||actor.role==='branch_manager'&&['deputy','student_affairs','administrative','teacher','branch_accountant','parent'].includes(u.role)){const edit=document.createElement('button');edit.type='button';edit.className='text-button';edit.textContent='تعديل الصلاحيات';edit.onclick=()=>{staffEditing=u;$('staff-name').value=u.name;$('staff-number').value=u.user_number||'';$('staff-number').disabled=true;const allowed=actor.role==='school_admin'?['school_admin','general_accountant','branch_manager','deputy','student_affairs','administrative','teacher','branch_accountant','parent']:['deputy','student_affairs','administrative','teacher','branch_accountant','parent'];receiptOptions('staff-role',allowed.map(id=>({id,name:roleNames[id]})),u.role);$('staff-save').textContent='حفظ';$('staff-cancel').hidden=false;$('staff-name').focus();};row.append(edit);}list.append(row);}}
$('tab-staff').onclick=async()=>{$('staff-error').textContent='';resetStaffEditor();const roles=actor.role==='school_admin'?['branch_manager','deputy','student_affairs','administrative','teacher','branch_accountant','general_accountant']:['deputy','student_affairs','administrative','teacher','branch_accountant'];receiptOptions('staff-role',roles.map(id=>({id,name:roleNames[id]})));await selectSchoolTab('staff');try{await loadStaff();}catch(e){$('staff-error').textContent=e.message;}};
$('staff-form').onsubmit=async e=>{e.preventDefault();$('staff-save').disabled=true;try{const target=staffEditing;await api(target?'/api/schools/'+actor.schoolId+'/users':'/api/school-accounts',{method:target?'PATCH':'POST',body:{id:target?.id,schoolId:actor.schoolId,branchId:workspaceContext.branchId,name:$('staff-name').value,userNumber:$('staff-number').value,role:$('staff-role').value}});if(target?.id===actor.id){$('school-dialog').close();showAuth();message('تغيرت بيانات حسابك؛ سجّل الدخول مجددًا');return;}resetStaffEditor();$('staff-error').textContent=target?'تم تعديل الصلاحيات وإنهاء جلسات الحساب السابقة.':'تم إنشاء المستخدم؛ كلمة الدخول الأولية 1 ويلزم تغييرها عند الدخول.';await loadStaff();}catch(err){$('staff-error').textContent=err.message;}finally{$('staff-save').disabled=false;}};

function resetStaffEditor(){staffEditing=null;$('staff-form').reset();$('staff-number').disabled=false;$('staff-save').textContent='إضافة';$('staff-cancel').hidden=true;}
$('staff-cancel').onclick=resetStaffEditor;

$('student-open-annual').onclick=()=>{if(!studentEditing)return;const student=studentEditing;$('student-dialog').close();openEnrollment(student);};

let studentImportPlan=null,studentImportSelected=new Set(),studentImportApprovals=new Set(),studentImportPage=0,studentImportBusy=false;
const importMessage=(text,bad=false)=>{$('student-import-message').textContent=text;$('student-import-message').classList.toggle('import-error',bad);};
function importCount(){$('student-import-count').textContent='المحدد: '+studentImportSelected.size;const unresolved=studentImportPlan?.rows.some(r=>studentImportSelected.has(r.row)&&r.changes.some(c=>c.conflict&&!studentImportApprovals.has(r.row+':'+c.field)));$('student-import-commit').disabled=studentImportBusy||!studentImportSelected.size||unresolved||!!(studentImportPlan?.excludedColumns.length&&!$('student-import-excluded').checked);}
function renderStudentImport(){const plan=studentImportPlan;if(!plan)return;const table=document.createElement('table');table.className='accounts-table';const head=document.createElement('tr');for(const title of ['اختيار','صف إكسل','رقم الطالب','الاسم','النتيجة','المراجعة']){const th=document.createElement('th');th.textContent=title;head.append(th);}table.append(head);const actionNames={add:'إضافة',update:'تعديل',unchanged:'بلا تغيير',error:'مرفوض'};for(const r of plan.rows.slice(studentImportPage*50,(studentImportPage+1)*50)){const tr=document.createElement('tr'),choice=document.createElement('td'),check=document.createElement('input');check.type='checkbox';check.disabled=r.action==='error'||studentImportBusy;check.checked=studentImportSelected.has(r.row);check.setAttribute('aria-label','اختيار الطالب '+r.number);check.onchange=()=>{if(check.checked)studentImportSelected.add(r.row);else studentImportSelected.delete(r.row);importCount();};choice.append(check);tr.append(choice);for(const v of [r.sourceRow,r.number??'—',r.name,actionNames[r.action]+(r.changes.some(c=>c.conflict)?' · تعارض':'')]){const td=document.createElement('td');td.textContent=v;tr.append(td);}const detail=document.createElement('td'),details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='التفاصيل ('+r.changes.length+')';details.append(summary);for(const msg of [...r.errors,...(r.warning?[r.warning]:[])]){const p=document.createElement('p');p.textContent=msg;details.append(p);}for(const c of r.changes){const p=document.createElement('p');const display=v=>v===null?'فارغ':c.field==='gender'?({male:'ذكر',female:'أنثى'}[v]||String(v)):c.field==='active'?(v?'نشط':'غير نشط'):c.field==='guardian_id'?(directory.guardians.find(g=>g.id===v)?.name||String(v)):c.field==='name_parts'&&v?JSON.parse(v).join(' | '):String(v);p.textContent=c.label+' — المحفوظ: '+display(c.before)+' | من الملف: '+display(c.after);details.append(p);if(c.conflict){const label=document.createElement('label'),approve=document.createElement('input'),key=r.row+':'+c.field;approve.type='checkbox';approve.checked=studentImportApprovals.has(key);approve.disabled=studentImportBusy;approve.onchange=()=>{if(approve.checked)studentImportApprovals.add(key);else studentImportApprovals.delete(key);importCount();};label.append(approve,document.createTextNode(' أوافق على استبدال القيمة المحفوظة لهذا الحقل'));details.append(label);}}detail.append(details);tr.append(detail);table.append(tr);}$('student-import-table').replaceChildren(table);$('student-import-page').textContent=(studentImportPage+1)+' / '+Math.ceil(plan.rows.length/50);$('student-import-prev').disabled=studentImportBusy||studentImportPage===0;$('student-import-next').disabled=studentImportBusy||(studentImportPage+1)*50>=plan.rows.length;importCount();}
$('student-import-open').onclick=()=>{$('student-import-dialog').showModal();loadStudentImportHistory();};
$('student-import-close').onclick=()=>{if(!studentImportBusy)$('student-import-dialog').close();};
$('student-import-dialog').addEventListener('cancel',e=>{if(studentImportBusy)e.preventDefault();});
$('student-import-excluded').onchange=importCount;
$('student-import-prev').onclick=()=>{studentImportPage--;renderStudentImport();};$('student-import-next').onclick=()=>{studentImportPage++;renderStudentImport();};
$('student-import-safe').onclick=()=>{studentImportSelected=new Set(studentImportPlan.rows.filter(r=>r.action!=='error'&&!r.changes.some(c=>c.conflict)).map(r=>r.row));renderStudentImport();};
$('student-import-none').onclick=()=>{studentImportSelected.clear();renderStudentImport();};
function importBusy(value){studentImportBusy=value;for(const id of ['student-import-preview','student-import-file','student-import-template','student-import-pick','student-import-close','student-import-safe','student-import-none','student-import-excluded'])$(id).disabled=value;importCount();}
$('student-import-preview').onclick=async()=>{const file=$('student-import-file').files[0];if(!file||!file.name.toLowerCase().endsWith('.xlsx')||file.size>3*1024*1024){importMessage('اختر ملف xlsx لا يتجاوز 3 ميغابايت',true);return;}studentImportPlan=null;$('student-import-plan').hidden=true;importBusy(true);importMessage('جارٍ قراءة الملف وإعداد المعاينة…');try{const encoded=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(new Error('تعذر قراءة الملف'));reader.readAsDataURL(file);});studentImportPlan=await api(directoryPath('student-import/preview'),{method:'POST',body:{file:encoded,sourceName:file.name}});studentImportSelected.clear();studentImportApprovals.clear();studentImportPage=0;const s=studentImportPlan.summary;$('student-import-summary').textContent='إضافة: '+s.add+' · تعديل: '+s.update+' · بلا تغيير: '+s.unchanged+' · مرفوض: '+s.error+' · صفوف متعارضة: '+s.conflicts;$('student-import-excluded').checked=false;$('student-import-excluded-label').hidden=!studentImportPlan.excludedColumns.length;$('student-import-excluded-text').textContent='أفهم أن الأعمدة التالية لن تُستورد بهذه العملية: '+studentImportPlan.excludedColumns.join('، ');$('student-import-plan').hidden=false;importMessage('المعاينة جاهزة. لم تُحفظ أي بيانات طالب. اختر الصفوف بعد المراجعة.');}catch(e){importMessage(e.message,true);}finally{importBusy(false);renderStudentImport();}};
$('student-import-commit').onclick=async()=>{if(studentImportBusy||!studentImportPlan)return;importBusy(true);renderStudentImport();importMessage('جارٍ إنشاء النسخة الاحتياطية وحفظ الصفوف المحددة…');try{const result=await api(directoryPath('student-import/commit'),{method:'POST',body:{id:studentImportPlan.id,acknowledgeExcluded:$('student-import-excluded').checked,rows:[...studentImportSelected],approveConflicts:[...studentImportApprovals]}});$('student-import-plan').hidden=true;studentImportPlan=null;studentImportSelected.clear();importMessage('تم الحفظ: إضافة '+result.added+'، تعديل '+result.updated+'، بلا تغيير '+result.unchanged+'. النسخة الاحتياطية: '+result.backup);await loadDirectory();await loadStudentImportHistory();}catch(e){importMessage(e.message,true);}finally{importBusy(false);renderStudentImport();}};

async function loadStudentImportHistory(){try{const history=await api(directoryPath('student-import/history'));$('student-import-history').replaceChildren();for(const row of history){const p=document.createElement('p');p.textContent=new Date(row.createdAt).toLocaleString('ar')+' — إضافة '+row.added+'، تعديل '+row.updated+'، بلا تغيير '+row.unchanged+' — نسخة: '+row.backup;$('student-import-history').append(p);}if(!history.length)$('student-import-history').textContent='لا توجد عمليات استيراد محفوظة.';}catch(e){$('student-import-history').textContent=e.message;}}

const studentImportPickerOptions={id:'students-import-folder',startIn:'desktop',types:[{description:'ملف إكسل للطلاب',accept:{'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':['.xlsx']}}]};
$('student-import-file').onchange=()=>{studentImportPlan=null;studentImportSelected.clear();studentImportApprovals.clear();$('student-import-plan').hidden=true;const file=$('student-import-file').files[0];$('student-import-filename').textContent=file?'الملف المختار: '+file.name:'لم يُختر ملف بعد.';importMessage(file?'اختر «معاينة الملف» لمراجعة البيانات قبل الحفظ.':'');importCount();};
$('student-import-pick').onclick=async()=>{if(studentImportBusy)return;try{if(!window.showOpenFilePicker){$('student-import-file').click();return;}const [handle]=await window.showOpenFilePicker({...studentImportPickerOptions,multiple:false});const transfer=new DataTransfer();transfer.items.add(await handle.getFile());$('student-import-file').files=transfer.files;$('student-import-file').dispatchEvent(new Event('change'));}catch(e){if(e.name!=='AbortError')importMessage('تعذر اختيار الملف: '+e.message,true);}};
$('student-import-template').onclick=async()=>{if(studentImportBusy)return;importBusy(true);let handle;try{if(window.showSaveFilePicker)handle=await window.showSaveFilePicker({...studentImportPickerOptions,suggestedName:'قالب_استيراد_الطلاب.xlsx'});const response=await fetch(directoryPath('student-import/template'));if(!response.ok){const result=await response.json();throw new Error(result.error||'تعذر تنزيل القالب');}const blob=await response.blob();if(handle){const stream=await handle.createWritable();try{await stream.write(blob);await stream.close();}catch(e){await stream.abort().catch(()=>{});throw e;}importMessage('تم حفظ القالب الفارغ. عبّئه واحفظه، ثم اختر الملف نفسه من المجلد الذي حفظته فيه.');}else{const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='قالب_استيراد_الطلاب.xlsx';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);importMessage('بدأ تنزيل القالب حسب إعدادات المتصفح. احفظه على سطح المكتب، ثم اختر النسخة المعبأة من مكان حفظها.');}}catch(e){if(e.name!=='AbortError')importMessage('تعذر حفظ القالب: '+e.message,true);}finally{importBusy(false);}};
// Student entry shares the academic search and swaps only the annual table.
let monthlyStudentMode=false,monthlyStudentSwitching=false,monthlySubmitting=false;
const monthlyHome=document.createComment('class monthly entry');
$('monthly-dialog').before(monthlyHome);
function lockStudentSearch(locked){
 for(const id of ['academic-search','academic-number','academic-monthly-student'])$(id).disabled=locked;
}
function canEnterMonthly(s){return !!s?.enrollment_id&&!!s.section_id&&!academicInactive(s);}
function studentMonthlyControls(){
 const valid=canEnterMonthly(academicStudent);
 $('monthly-title').textContent='الدرجات الشهرية حسب الطالب';
 $('monthly-month').disabled=monthlyBusy||!valid;
 $('monthly-form').hidden=!valid||!monthlyData;
 $('monthly-request-reason').value=$('monthly-request-reason').defaultValue;
 monthlyMessage(!academicStudent?'ابحث عن الطالب بالاسم أو رقم الملف.':!valid?(academicInactive(academicStudent)?'الطالب غير نشط.':'أكمل التسجيل السنوي والصف والشعبة أولًا.'):'اختر الشهر لعرض المواد وإدخال الدرجات.');
}
function setMonthlyLayout(inline){
 monthlyStudentMode=inline;
 $('monthly-dialog').classList.toggle('monthly-by-class',!inline);
 const portal=$('academic-portal'),panel=$('monthly-dialog');
 portal.classList.toggle('academic-monthly-active',inline);
 $('academic-monthly-student').setAttribute('aria-pressed',String(inline));
 // Move the existing controls so keyboard navigation and draft guards stay attached.
 const filters=panel.querySelector('.monthly-filters'),month=$('monthly-month').closest('label');
 const manual=$('monthly-manual-navigation').closest('.monthly-navigation-row');
 $('monthly-title').hidden=inline;
 if(inline){
  $('academic-monthly-slot').append(panel);
  $('academic-monthly-picker').append(month,manual);
  $('academic-monthly-actions').append($('monthly-summary'),$('monthly-save'),$('monthly-close'));
 }else if(panel.parentElement===$('academic-monthly-slot')){
  panel.querySelector('.dialog-header').append($('monthly-summary'),$('monthly-save'),$('monthly-close'));
  filters.before(manual);
  filters.prepend(month);
  monthlyHome.after(panel);
 }
 $('monthly-close').textContent=inline?'كشف العام':'رجوع لبيانات الطالب';
 $('monthly-form').hidden=false;
}
function endMonthlyEntry(){
 $('monthly-dialog').hidden=true;
 monthlyClear();
 if(monthlyStudentMode){
  setMonthlyLayout(false);
  $('monthly-request-reason').value=$('monthly-request-reason').defaultValue;
  $('academic-search').value=academicStudent?.name||'';
  $('academic-number').value=academicStudent?.file_number||'';
  academicHideSuggestions();
 }
}
async function leaveMonthlyEntry(){
 if(monthlyBusy||monthlySubmitting||monthlyStudentSwitching||!(await monthlyDiscard()))return false;
 endMonthlyEntry();
 $('academic-portal').hidden=false;
 academicRender(academicStudent);
 return true;
}
let monthlyData=null,monthlySelection=null,monthlyDirty=false,monthlyBusy=false,monthlySid=null;
const monthlySectionIds=new Set();let monthlySectionOptions=[],monthlySectionChanging=false;
const monthlySectionField=document.createElement('div');monthlySectionField.id='monthly-section-picker-field';monthlySectionField.hidden=true;
monthlySectionField.innerHTML='<span>الصفوف والشعب</span><details id="monthly-section-picker"><summary>اختر الصفوف والشعب</summary><div class="monthly-section-panel" popover="manual"><input id="monthly-section-search" type="search" placeholder="بحث بالصف أو الشعبة" aria-label="بحث الصفوف والشعب"><label class="monthly-section-all"><input id="monthly-section-all" type="checkbox"> اختيار الكل</label><div id="monthly-section-options"></div></div></details>';
$('monthly-section').closest('label').before(monthlySectionField);
const monthlySectionPicker=$('monthly-section-picker'),monthlySectionPanel=monthlySectionField.querySelector('.monthly-section-panel'),monthlySectionSummary=monthlySectionPicker.querySelector('summary');
function monthlySectionInput(){return {sectionIds:JSON.stringify(monthlySectionOptions.filter(s=>monthlySectionIds.has(s.id)).map(s=>s.id))};}
function monthlySectionLabel(section){return gradeOptionLabel(section.grade_code)+' — '+classLabels.section(section.section_name);}
function lockMonthlySections(value){const disabled=value||monthlySectionChanging;for(const el of monthlySectionField.querySelectorAll('input'))el.disabled=disabled;monthlySectionSummary.setAttribute('aria-disabled',String(disabled));}
function renderMonthlySections(){
 const list=$('monthly-section-options'),query=ahmedFilter($('monthly-section-search').value);list.replaceChildren();
 for(const section of monthlySectionOptions){const name=monthlySectionLabel(section);if(!classLabels.matches(query,name,section.grade_name,section.grade_code+' '+section.section_name,classLabels.grade(section.grade_name)+' '+classLabels.section(section.section_name)))continue;const label=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.value=section.id;box.checked=monthlySectionIds.has(section.id);box.onchange=()=>{const next=new Set(monthlySectionIds);if(box.checked)next.add(section.id);else next.delete(section.id);void changeMonthlySections(next);};label.append(box,document.createTextNode(name));list.append(label);}
 if(!list.children.length)list.textContent='لا توجد صفوف وشعب مطابقة.';
 const count=monthlySectionIds.size;monthlySectionSummary.textContent=count?('الصفوف والشعب: '+count+' محددة'):'اختر الصفوف والشعب';monthlySectionSummary.title=monthlySectionOptions.filter(s=>monthlySectionIds.has(s.id)).map(monthlySectionLabel).join('، ');
 monthlySectionSummary.dataset.compact=count===1?monthlySectionSummary.title:count?'الشعب ('+count+')':'الصف والشعبة';
 $('monthly-section-all').checked=count>0&&count===monthlySectionOptions.length;$('monthly-section-all').indeterminate=count>0&&!$('monthly-section-all').checked;lockMonthlySections(monthlyBusy);
}
async function changeMonthlySections(next){
 if(monthlyBusy||monthlySectionChanging){renderMonthlySections();return;}
 monthlySectionChanging=true;lockMonthlySections(true);
 try{
  if(!(await monthlyDiscard())){renderMonthlySections();return;}
  const previousSubject=$('monthly-subject').value;monthlySectionIds.clear();for(const id of next)monthlySectionIds.add(id);renderMonthlySections();
  await monthlySubjects();
  if(previousSubject&&[...$('monthly-subject').options].some(o=>o.value===previousSubject)){$('monthly-subject').value=previousSubject;await $('monthly-load').onclick();}
  document.dispatchEvent(new Event('monthly-sections-changed'));
 }catch(error){monthlyMessage(error.message,true);}finally{monthlySectionChanging=false;lockMonthlySections(monthlyBusy);}
}
function positionMonthlySections(){if(!monthlySectionPicker.open)return;const r=monthlySectionPicker.getBoundingClientRect(),width=Math.min(Math.max(240,r.width),innerWidth-32),below=innerHeight-r.bottom-12,above=below<200&&r.top>below,height=Math.min(320,Math.max(100,above?r.top-12:below));Object.assign(monthlySectionPanel.style,{position:'fixed',inset:'auto',left:Math.max(16,Math.min(r.right-width,innerWidth-width-16))+'px',top:(above?r.top-height-4:r.bottom+4)+'px',width:width+'px',maxHeight:height+'px',margin:'0'});$('monthly-section-options').style.maxHeight=Math.max(40,height-96)+'px';}
monthlySectionSummary.onclick=e=>{if(monthlyBusy||monthlySectionChanging)e.preventDefault();};
monthlySectionPicker.addEventListener('toggle',()=>{if(monthlySectionPicker.open){monthlySectionPanel.showPopover();positionMonthlySections();}else monthlySectionPanel.hidePopover();});
$('monthly-section-search').oninput=renderMonthlySections;
$('monthly-section-all').onchange=()=>changeMonthlySections(new Set($('monthly-section-all').checked?monthlySectionOptions.map(s=>s.id):[]));
monthlySectionPicker.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();monthlySectionPicker.open=false;monthlySectionSummary.focus();}});
document.addEventListener('click',e=>{if(!monthlySectionField.contains(e.target))monthlySectionPicker.open=false;});
monthlySectionField.addEventListener('focusout',e=>{if(e.relatedTarget&&!monthlySectionField.contains(e.relatedTarget))monthlySectionPicker.open=false;});
window.addEventListener('resize',positionMonthlySections);document.addEventListener('scroll',positionMonthlySections,true);
new MutationObserver(()=>{if($('monthly-dialog').hidden)monthlySectionPicker.open=false;}).observe($('monthly-dialog'),{attributes:true,attributeFilter:['hidden']});

function monthlyMessage(s,error=false){$('monthly-message').textContent=s;$('monthly-message').classList.toggle('error',error);}
function monthlyPath(){return '/api/schools/'+monthlySid+(monthlyStudentMode?'/student-monthly-marks':'/monthly-marks');}
function monthlyLock(value){monthlyBusy=value;
 if(monthlyStudentMode)lockStudentSearch(value||monthlySubmitting);
 lockMonthlySections(value);for(const id of ['monthly-month','monthly-section','monthly-section-to','monthly-subject','monthly-load','monthly-close','coursework-divisor','coursework-save'])$(id).disabled=value;if(monthlyStudentMode){$('monthly-month').disabled=value||monthlySubmitting||!canEnterMonthly(academicStudent);$('monthly-form').hidden=!monthlyData;}$('monthly-save').disabled=value||!monthlyData?.rows.length;for(const id of ['coursework-divisor','coursework-save'])$(id).disabled=value||!monthlyData?.coursework?.canEdit;for(const x of $('monthly-table').querySelectorAll('input'))x.disabled=value;}
let monthlyExitChoice=null;
function chooseMonthlyExit(anchor=$('monthly-month').closest('label')){if(monthlyExitChoice)return Promise.resolve('cancel');monthlyExitChoice=new Promise(resolve=>{const panel=document.createElement('div');panel.id='monthly-unsaved-actions';panel.dir='rtl';panel.setAttribute('role','group');panel.setAttribute('aria-label','تعديلات غير محفوظة');panel.style.cssText='display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;padding:6px 8px;border:1px solid #e5c77c;border-radius:8px;background:#fff9e8';const title=document.createElement('span');title.textContent='تعديلات غير محفوظة';title.setAttribute('role','status');title.style.fontSize='12px';panel.append(title);const finish=choice=>{panel.remove();monthlyExitChoice=null;resolve(choice);};for(const [value,label] of [['save','حفظ ومتابعة'],['discard','تجاهل ومتابعة'],['cancel','إلغاء والبقاء']]){const button=document.createElement('button');button.type='button';button.dataset.choice=value;button.textContent=label;button.style.cssText='padding:5px 8px;font-size:12px;min-height:30px';if(value==='discard')button.title='إلغاء التعديلات غير المحفوظة والمتابعة دون تغيير الدرجات المحفوظة سابقًا';button.onclick=()=>finish(value);panel.append(button);}panel.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();finish('cancel');}};const toolbar=anchor.closest('.monthly-filters,.academic-search');(toolbar||anchor).insertAdjacentElement('afterend',panel);panel.style.display='flex';panel.style.margin='6px 0';panel.querySelector('[data-choice="cancel"]').focus();});return monthlyExitChoice;}

async function monthlyDiscard(){if(monthlySaving)await monthlySaving;if(!monthlyPendingRows().length){monthlyDirty=false;return true;}const choice=await chooseMonthlyExit();if(choice==='cancel')return false;if(choice==='discard'){monthlyDirty=false;renderMonthly();monthlyMessage('تم تجاهل التعديلات غير المحفوظة.');return true;}await saveMonthlyAutomatically();return !monthlyDirty&&!monthlySaving;}

function monthlyClear(){$('coursework-controls').hidden=true;$('monthly-summary').textContent='';monthlyData=null;monthlySelection=null;monthlyDirty=false;$('monthly-table').replaceChildren();$('monthly-save').disabled=true;globalThis.clearMonthlyClassColumns?.();}
function monthlyOptionsFill(id,rows,empty){$(id).replaceChildren(new Option(empty,''),...rows.map(r=>new Option(r.label,r.value)));}
async function openMonthlyEntry(student=false){
 setMonthlyLayout(!!student);
 if(student){academicRender(academicStudent);academicHideSuggestions();$('academic-message').textContent='';}
 else $('monthly-title').textContent='إدخال الدرجات الشهرية · حسب الصف والمادة';
 $('monthly-load').textContent=student?'عرض المواد':'عرض الطلاب';$('monthly-load').hidden=true;for(const id of ['monthly-section','monthly-section-to'])$(id).closest('label').hidden=true;$('monthly-subject').closest('label').hidden=!!student;monthlySectionField.hidden=!!student;monthlySectionPicker.open=false;monthlySectionIds.clear();monthlySectionOptions=[];$('monthly-section-search').value='';renderMonthlySections();monthlySid=actor.schoolId;monthlyClear();monthlyMessage('');
 $('academic-portal').hidden=!student;$('monthly-dialog').hidden=false;
 if(!student)document.querySelector('#workspace>main').scrollTop=0;
 else studentMonthlyControls();
 monthlyLock(true);
 monthlyOptionsFill('monthly-month',[],'اختر الشهر');$('monthly-month').dataset.previous='';
 try{const data=await api('/api/schools/'+monthlySid+'/monthly-marks');monthlySectionOptions=data.sections;renderMonthlySections();monthlyOptionsFill('monthly-month',data.months.map(m=>({value:m,label:m+' — الشهر '+['الأول','الثاني','الثالث','الرابع','الخامس','السادس'][Number(m)-1]+' · الفصل '+(Number(m)<=3?'الأول':'الثاني')})),'اختر الشهر');monthlyOptionsFill('monthly-section',data.sections.map(s=>({value:s.id,label:gradeOptionLabel(s.grade_code)+' — '+classLabels.section(s.section_name)})),'اختر');monthlyOptionsFill('monthly-section-to',data.sections.map(s=>({value:s.id,label:gradeOptionLabel(s.grade_code)+' — '+classLabels.section(s.section_name)})),'إلى');monthlyOptionsFill('monthly-subject',[],'اختر المادة');if(!student&&!data.sections.length)monthlyMessage('لا توجد صفوف وشعب مفعلة لهذا الفرع والعام. أكمل التسجيل السنوي وربط الصف والشعبة أولًا.');}catch(e){monthlyMessage(e.message,true);}finally{monthlyLock(false);}
 if(student){if(canEnterMonthly(academicStudent))$('monthly-month').focus();else $('academic-search').focus();}
}
async function monthlySubjects(){monthlyClear();if(monthlyStudentMode)return;monthlyOptionsFill('monthly-subject',[],'اختر المادة');if(!$('monthly-month').value||!monthlySectionIds.size)return;monthlyLock(true);try{const d=await api(monthlyPath()+'?'+new URLSearchParams({month:$('monthly-month').value,...monthlySectionInput()}));monthlyOptionsFill('monthly-subject',d.subjects.map(s=>({value:s.subject_name,label:(s.subject_number??'')+' — '+s.subject_name})),'اختر المادة');monthlyMessage(d.subjects.length?'اختر المادة لعرض طلاب النطاق.':'لا توجد مواد مرتبطة بتسجيلات الطلاب في النطاق المحدد.');}catch(e){monthlyMessage(e.message,true);}finally{monthlyLock(false);}}
for(const id of ['monthly-month','monthly-section','monthly-section-to','monthly-subject']){$(id).addEventListener('focus',()=>{$(id).dataset.previous=$(id).value;});$(id).onchange=async()=>{if(!(await monthlyDiscard())){$(id).value=$(id).dataset.previous||'';return;}$(id).dataset.previous=$(id).value;if(id==='monthly-section'){$('monthly-section-to').value=$(id).value;$('monthly-section-to').dataset.previous=$(id).value;}if(monthlyStudentMode){monthlyClear();studentMonthlyControls();if($('monthly-month').value&&canEnterMonthly(academicStudent))await $('monthly-load').onclick();}else if(id==='monthly-subject'){monthlyClear();if($('monthly-subject').value)await $('monthly-load').onclick();}else{const previousSubject=$('monthly-subject').value;await monthlySubjects();if(previousSubject&&[...$('monthly-subject').options].some(o=>o.value===previousSubject)){$('monthly-subject').value=previousSubject;await $('monthly-load').onclick();}}};}
$('monthly-load').onclick=async()=>{if(!(await monthlyDiscard()))return;const input=monthlyStudentMode?{month:$('monthly-month').value,enrollmentId:canEnterMonthly(academicStudent)?academicStudent.enrollment_id:null}:{month:$('monthly-month').value,...monthlySectionInput(),subjectName:$('monthly-subject').value};if(Object.values(input).some(x=>!x)||(!monthlyStudentMode&&!monthlySectionIds.size)){monthlyMessage(monthlyStudentMode?'اختر الشهر.':'اختر الشهر والصف والشعبة والمادة.',true);return;}monthlyLock(true);if(monthlyStudentMode)monthlyMessage('جارٍ تحميل درجات الطالب…');try{monthlyData=await api(monthlyPath()+'?'+new URLSearchParams(input));if(monthlyData.groups)monthlyData.rows=monthlyData.groups.flatMap(g=>g.rows);monthlySelection=input;monthlyDirty=false;renderMonthly();monthlyMessage(monthlyData.rows.length?'':'لا توجد درجات متاحة لهذا الاختيار.');}catch(e){monthlyMessage(e.message,true);}finally{monthlyLock(false);}};
function updateMonthlyRowStatus(tr,values){
 const row=tr._monthlyRow;
 if(!row)return;
 const badge=tr.querySelector('.monthly-row-status'),request=tr._monthlyRequest;
 const changed=values.some((v,i)=>v!==String(row.values[i]??''));
 const official=row.values.some(v=>v!=null&&v!=='');
 badge.hidden=!changed&&!request&&!official;
 badge.textContent=changed?'غير محفوظة':request?'مسودة':official?'معتمدة':'';
 badge.classList.toggle('is-approved',!changed&&!request&&official);
 badge.title=changed?'التعديل الحالي لم يُحفظ بعد':request?'الطلب رقم '+request.number+(request.submitted_at?' · بانتظار المراجعة':''):badge.textContent;
}
// Keep grade components in their original scheme order even when columns move.
function monthlyEntryFields(){
 return [...$('monthly-table').querySelectorAll('td:not([hidden]) input:not(:disabled):not([readonly])')];
}
function monthlyTotal(tr){const view=tr._monthlyView||monthlyData;const values=tr._monthlyInputs.map(x=>x.value);const valid=values.every((v,i)=>v!==''&&Number.isInteger(Number(v))&&Number(v)>=0&&Number(v)<=view.scheme.limits[i]);const total=values.reduce((n,v)=>n+Number(v||0),0);tr.querySelector('.monthly-total').textContent=valid?String(total):'ناقص';const c=view.coursework;const count=Number(tr.dataset.otherCount)+(valid?1:0);const result=(Number(tr.dataset.otherTotal)+(valid?total:0))/c.divisor;const cell=tr.querySelector('.monthly-coursework');cell.replaceChildren();cell.append(document.createTextNode(count?String(Math.round(result)):'—'));const note=document.createElement('small');note.textContent=result>c.maximum?'راجع القسمة':count*view.scheme.maximum/c.divisor<c.maximum?'مؤقت · '+count+' شهر':'من '+c.maximum;cell.append(note);cell.title='مجموع الأشهر المكتملة للفصل '+c.term+' ÷ '+c.divisor+'؛ عدد الأشهر المكتملة: '+count;cell.classList.toggle('error',result>c.maximum);updateMonthlyRowStatus(tr,values);}
function renderMonthly(){
 const groups=monthlyData.groups||[monthlyData],buckets=new Map(),expanded=!monthlyStudentMode&&monthlyData.sectionCount>1;
 for(const group of groups){if(!group.rows.length)continue;const key=JSON.stringify([group.scheme.labels,group.scheme.limits,group.scheme.maximum,group.coursework.maximum]);const part=renderMonthlyGroup(group,expanded);const bucket=buckets.get(key);if(bucket){bucket.table.tBodies[0].append(...part.tBodies[0].rows);}else buckets.set(key,{table:part,view:group});}
 const content=[];let sequence=0;
 if(buckets.size>1){const notice=document.createElement('p');notice.className='monthly-scheme-notice';notice.setAttribute('role','status');notice.textContent='آلية الإدخال وحدود الدرجات مختلفة بين الصفوف المختارة؛ فُصلت إلى جدولين. تعبئة العمود تطبّق على طلاب الجدول نفسه فقط.';content.push(notice);}
 for(const {table,view} of buckets.values()){for(const tr of table.tBodies[0].rows){if(!monthlyStudentMode)tr.cells[0].textContent=++sequence;}if(buckets.size>1){const caption=table.createCaption();caption.textContent=(view.scheme.maximum===50?'الصفوف 1–3':'التمهيدي والصفوف 4–12')+' · المجموع الشهري '+view.scheme.maximum;}content.push(table);}
 $('monthly-table').replaceChildren(...content);updateMonthlyRanks();
 if(!monthlyStudentMode)globalThis.fitMonthlyClassColumns?.();
}
function renderMonthlyGroup(view,expanded=false,offset=0){const showRank=!monthlyStudentMode&&monthlyRankVisible(monthlySelection?.month);$('coursework-controls').hidden=true;$('coursework-divisor').value=String(view.coursework.divisor);const table=document.createElement('table');table.className='accounts-table monthly-grid'+(!monthlyStudentMode?' monthly-range-grid':'')+(!monthlyStudentMode?' monthly-subject-grid':'');if(!monthlyStudentMode){const measure=document.createElement('canvas').getContext('2d');measure.font='bold 12px '+getComputedStyle($('monthly-table')).fontFamily;const names=view.rows.map(row=>row.subjectName||monthlySelection?.subjectName||'');const width=Math.min(180,Math.max(64,...names.map(name=>Math.ceil(measure.measureText(name).width)+18)));table.style.setProperty('--monthly-subject-width',width+'px');}const leading=monthlyStudentMode?2:4;const head=table.createTHead().insertRow();for(const label of [monthlyStudentMode?'رقم المادة':'م',...(!monthlyStudentMode?['المادة','الصف والشعبة']:[]),monthlyStudentMode?'اسم المادة':'اسم الطالب',...view.scheme.labels.map((n,i)=>n+' / '+view.scheme.limits[i]),'المجموع / '+view.scheme.maximum,'المحصلة / '+view.coursework.maximum,...(showRank?['ترتيب الشهر']:[])]){const th=document.createElement('th');const parts=label.split(' / ');th.append(document.createTextNode(parts[0]));if(parts[1]){const max=document.createElement('strong');max.textContent=parts[1];th.append(max);}const index=head.cells.length;th.className=index===0?'monthly-sequence':index===leading-1?'monthly-name':!monthlyStudentMode&&index===2?'monthly-section-cell':!monthlyStudentMode&&index===1?'monthly-subject-cell':index<leading+4?'monthly-mark-cell':'monthly-result-cell';if(index===leading+5)th.classList.add('monthly-coursework-heading');if(showRank&&index===leading+6)th.classList.add('monthly-rank-heading');const column=index-leading;if(column>=0&&column<4){th.title='انقر مرتين لتعبئة العمود بالدرجة الكاملة';th.ondblclick=()=>{if(monthlyBusy)return;for(const tr of table.tBodies[0].rows){const field=tr._monthlyInputs[column];field.value=String(tr._monthlyView.scheme.limits[column]);field.dataset.valid=field.value;monthlyTotal(tr);}monthlyDirty=true;monthlyMessage('توجد تعديلات غير محفوظة؛ اضغط حفظ الدرجات.');};}head.append(th);}const body=table.createTBody();for(const [rowIndex,row] of view.rows.entries()){const tr=body.insertRow();tr._monthlyView=view;tr.dataset.enrollment=row.enrollmentId;tr.dataset.subject=row.subjectName||'';tr.dataset.otherTotal=row.coursework.otherTotal;tr.dataset.otherCount=row.coursework.otherCount;tr.insertCell().textContent=monthlyStudentMode?row.number:offset+rowIndex+1;if(!monthlyStudentMode){const subject=tr.insertCell();subject.className='monthly-subject-cell';subject.textContent=row.subjectName||monthlySelection?.subjectName||'';const section=tr.insertCell();section.className='monthly-section-cell';const gradeCode=row.gradeCode??view.section?.gradeCode??view.coursework?.gradeCode;const sectionName=row.sectionName??view.section?.name??'';const grade=document.createElement('span');grade.textContent=gradeOptionLabel(gradeCode);section.append(grade,' — '+classLabels.section(sectionName));section.title=section.textContent;}const name=tr.insertCell();name.className='monthly-name';
 tr._monthlyRow=row;tr._monthlyInputs=[];
 const line=document.createElement('div'),label=document.createElement('span'),badge=document.createElement('small');
 line.className='monthly-name-line';
 label.textContent=label.title=row.name;
 badge.className='monthly-row-status';
 line.append(label,badge);name.append(line);
 row.values.forEach((v,i)=>{const input=document.createElement('input');input.type='text';input.inputMode='numeric';input.pattern='[0-9]*';input.autocomplete='off';input.value=v??'';input.dataset.valid=input.value;input.setAttribute('aria-label',row.name+' — '+view.scheme.labels[i]);input.onfocus=()=>input.select();input.oninput=()=>{const raw=input.value.replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776));if(raw!==''&&(!/^[0-9]+$/.test(raw)||!Number.isInteger(Number(raw))||Number(raw)>view.scheme.limits[i])){input.value=input.dataset.valid;monthlyMessage('هذه الخانة تقبل عددًا صحيحًا من 0 إلى '+view.scheme.limits[i]+' فقط.',true);return;}input.value=raw;input.dataset.valid=raw;monthlyDirty=true;monthlyTotal(tr);if(!$('monthly-manual-navigation').checked&&raw!==''&&(Number(raw)===view.scheme.limits[i]||raw.length>=2)){const fields=monthlyEntryFields();const next=fields[fields.indexOf(input)+1];if(next){next.focus();next.select();}}};input.onkeydown=e=>{if((e.key==='ArrowRight'||e.key==='ArrowLeft')&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.isComposing){if(input.disabled||input.readOnly)return;e.preventDefault();const fields=monthlyEntryFields();const target=fields[fields.indexOf(input)+(e.key==='ArrowLeft'?1:-1)];if(target){target.focus();target.select();}return;}if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();const next=Math.max(0,Math.min(view.scheme.limits[i],Number(input.value||0)+(e.key==='ArrowUp'?1:-1)));input.value=String(next);input.dataset.valid=input.value;monthlyDirty=true;monthlyTotal(tr);return;}if(e.key==='Enter'){e.preventDefault();const fields=monthlyEntryFields();fields[fields.indexOf(input)+1]?.focus();}};tr._monthlyInputs.push(input);tr.insertCell().append(input);});tr.insertCell().className='monthly-total';tr.insertCell().className='monthly-coursework';if(showRank){const rank=tr.insertCell();rank.className='monthly-rank';rank.textContent=row.ranking?.label||'معلّق';rank.title='ترتيب مجموع المواد الأساسية للشهر داخل الشعبة، وفق الدرجات المحفوظة';}monthlyTotal(tr);}return table;}
let monthlySaving=null;
function monthlyPendingRows(){if(!monthlyData)return [];return monthlyData.rows.map(row=>{const tr=[...$('monthly-table').querySelectorAll('tbody tr')].find(t=>t.dataset.enrollment===row.enrollmentId&&(!monthlyStudentMode||t.dataset.subject===row.subjectName));return {...row,values:tr._monthlyInputs.map(x=>x.value===''?null:Number(x.value))};}).filter(r=>{const old=monthlyData.rows.find(x=>x.enrollmentId===r.enrollmentId&&x.subjectName===r.subjectName);return JSON.stringify(r.values)!==JSON.stringify(old.values);});}
function saveMonthlyAutomatically(){if(monthlySaving)return monthlySaving;if(monthlyBusy||!monthlyData||!monthlySelection)return Promise.resolve();if(!monthlyPendingRows().length){monthlyDirty=false;monthlyMessage('تم حفظ الدرجات.');return Promise.resolve();}const work=async()=>{try{while(true){const rows=monthlyPendingRows();if(!rows.length){monthlyDirty=false;return;}monthlyDirty=true;monthlyMessage('جارٍ الحفظ…');const result=await api(monthlyPath(),{method:'POST',body:{...monthlySelection,rows:rows.map(r=>({enrollmentId:r.enrollmentId,subjectName:r.subjectName,revision:r.revision,values:[...r.values]}))}});monthlyData=result;monthlyDirty=monthlyPendingRows().length>0;updateMonthlyRanks();monthlyMessage('تم حفظ الدرجات.');}}catch(e){monthlyDirty=true;monthlyMessage('لم يتم الحفظ: '+e.message+' — اضغط هنا لإعادة المحاولة.',true);}finally{monthlySaving=null;}};monthlySaving=work();return monthlySaving;}
$('monthly-message').onclick=()=>{if(monthlyDirty)saveMonthlyAutomatically();};
$('monthly-form').onsubmit=e=>{e.preventDefault();saveMonthlyAutomatically();};
$('monthly-save').hidden=false;
$('monthly-close').onclick=leaveMonthlyEntry;
$('monthly-dialog').addEventListener('cancel',e=>{e.preventDefault();$('monthly-close').click();});
window.addEventListener('beforeunload',e=>{if(monthlyDirty){e.preventDefault();e.returnValue='';}});

let academicData=null,academicStudent=null,academicReport=null,academicReportRequest=0;
let academicMatches=[],academicHighlight=-1;
function academicFileKey(value){return ahmedFilter(value).replace(/^0+(?=\d)/,'');}
function academicHideSuggestions(){$('academic-suggestions').hidden=true;$('academic-search').setAttribute('aria-expanded','false');$('academic-search').removeAttribute('aria-activedescendant');}
async function academicChoose(student){
 if(!student||monthlyStudentSwitching||monthlyBusy||monthlySubmitting)return;
 academicHideSuggestions();
 if(!monthlyStudentMode){showAcademicStudent(student);return;}
 monthlyStudentSwitching=true;lockStudentSearch(true);
 const month=$('monthly-month');
 month.disabled=true;
 $('monthly-form').inert=true;
 try{
  // Keep the old enrollment and its draft request until save/discard is resolved.
  if(!(await monthlyDiscard())){
   $('academic-search').value=academicStudent?.name||'';
   $('academic-number').value=academicStudent?.file_number||'';
   return;
  }
  monthlyClear();
  showAcademicStudent(student);studentMonthlyControls();
  if(!canEnterMonthly(student))return;
  if(!month.value){month.disabled=false;month.focus();return;}
  await $('monthly-load').onclick();
 }finally{
  monthlyStudentSwitching=false;lockStudentSearch(monthlyBusy);$('monthly-form').inert=false;
  month.disabled=monthlyBusy||!canEnterMonthly(academicStudent);
 }
 $('monthly-table').querySelector('input:not(:disabled):not([readonly])')?.focus();
}
function showAcademicStudent(student){
 academicRender(student);
 $('academic-search').value=student.name;$('academic-number').value=student.file_number||'';
 academicHideSuggestions();$('academic-message').textContent='';
}
function academicPickList(){const q=normalizeStudentName($('academic-search').value),file=academicFileKey(q);academicMatches=q?(academicData?.students||[]).filter(s=>(normalizeStudentName(s.name).includes(q)||academicFileKey(s.file_number).includes(file))):[];if(/^\d+$/.test(file))academicMatches.sort((a,b)=>Number(academicFileKey(b.file_number)===file)-Number(academicFileKey(a.file_number)===file));academicHighlight=academicMatches.length?0:-1;academicSuggestions();}
function academicInactive(student){return !!student&&(student.active===0||student.active===false);}
function academicStudentStatus(student){return academicInactive(student)?'غير نشط':!student.enrollment_id?'غير مقيد هذا العام':'نشط';}
function academicSuggestions(){const list=$('academic-suggestions');list.replaceChildren();for(const [i,s] of academicMatches.entries()){const row=document.createElement('div');row.id='academic-option-'+i;row.role='option';row.setAttribute('aria-selected',String(i===academicHighlight));row.textContent='ملف '+(String(s.file_number??'').trim()||'—')+' — '+s.name+' — الصف '+(String(s.grade_code??classLabels.grade(s.grade_name)).trim()||'—')+(s.section_name?' / '+classLabels.section(s.section_name):'')+' — '+academicStudentStatus(s);row.classList.toggle('academic-inactive-option',academicInactive(s));row.onmousedown=e=>e.preventDefault();row.onclick=()=>academicChoose(s);list.append(row);}if(!academicMatches.length){const note=document.createElement('div');note.textContent='لا توجد أسماء مطابقة';list.append(note);}list.hidden=!$('academic-search').value.trim();$('academic-search').setAttribute('aria-expanded',String(!list.hidden));if(academicHighlight>=0){$('academic-search').setAttribute('aria-activedescendant','academic-option-'+academicHighlight);$('academic-option-'+academicHighlight).scrollIntoView({block:'nearest'});}else $('academic-search').removeAttribute('aria-activedescendant');}
function academicRender(student){const inactive=academicInactive(student);$('academic-subjects').hidden=inactive;document.querySelector('#academic-portal .academic-subject-heading').hidden=inactive;for(const id of ['academic-term1','academic-report-print'])$(id).hidden=inactive;academicReport=null;academicReportRequest++;$('academic-report-print').disabled=true;for(const id of ['academic-term1'])$(id).disabled=true;academicStudent=student;$('academic-monthly-student').disabled=monthlyBusy;$('academic-edit').disabled=!student;$('academic-card').replaceChildren();$('academic-subjects').replaceChildren();if(!student){$('academic-card').textContent='اختر طالبًا لعرض بياناته ومواده.';return;}const title=document.createElement('h3');title.textContent=student.name;$('academic-card').append(title);const grid=document.createElement('dl');for(const [label,value] of [['الحالة',academicStudentStatus(student)],['الصف',classLabels.grade(student.grade_name)],['الشعبة',classLabels.section(student.section_name)],['رقم الملف',student.file_number],['رقم الاستمارة',student.form_number],['ولي الأمر',student.guardian_name],['الجوال',student.phone],['العنوان',student.address]]){const item=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value||'—';if(label==='الحالة'&&student.enrollment_id&&!inactive)dd.className='academic-active-status';if(label==='ولي الأمر')item.className='academic-guardian';item.append(dt,dd);grid.append(item);}$('academic-card').append(grid);if(inactive){const notice=document.createElement('p');notice.className='academic-inactive-notice';notice.setAttribute('role','status');notice.textContent='الطالب غير نشط — ملفه موجود في النظام. تُعرض بياناته للتعريف فقط، ولا يُعرض كشف درجاته هنا.';$('academic-card').append(notice);return;}if(monthlyStudentMode){$('academic-term1').disabled=!canEnterMonthly(student)||['1','2','3'].includes(student.grade_code);return;}if(student.enrollment_id&&student.section_id)loadAcademicReport(student,academicReportRequest);else $('academic-subjects').textContent='أكمل التسجيل السنوي والصف والشعبة لعرض كشف الطالب.';}
$('monthly-nav').onclick=async()=>{await navigateSchool('academic');if(schoolPage!=='academic'||!$('monthly-dialog').hidden)return;academicData=null;academicRender(null);$('academic-search').value='';$('academic-number').value='';academicHideSuggestions();$('academic-message').textContent='';try{academicData=await api(directoryPath('academic-portal'));academicHideSuggestions();if(!monthlyStudentMode)$('academic-message').textContent=academicData.students.length?'اختر طالبًا، أو افتح الشهرية حسب الطالب أو حسب الصف.':'لا يوجد طلاب في الفرع الحالي.';}catch(e){$('academic-message').textContent=e.message;}};
$('academic-search').oninput=()=>{$('academic-number').value='';if(!monthlyStudentMode)academicRender(null);academicPickList();};
$('academic-search').onfocus=()=>{if($('academic-search').value)academicPickList();};
$('academic-search').onblur=academicHideSuggestions;
$('academic-search').onkeydown=e=>{if(e.key==='Escape'){academicHideSuggestions();return;}if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if($('academic-suggestions').hidden)academicPickList();else {academicHighlight=Math.max(0,Math.min(academicMatches.length-1,academicHighlight+(e.key==='ArrowDown'?1:-1)));academicSuggestions();}}if(e.key==='Enter'){e.preventDefault();if($('academic-suggestions').hidden)academicPickList();academicChoose(academicMatches[academicHighlight]);}};
$('academic-number').oninput=()=>{$('academic-search').value='';academicHideSuggestions();if(!monthlyStudentMode)academicRender(null);};
$('academic-number').onkeydown=e=>{if(e.key!=='Enter')return;e.preventDefault();const n=ahmedFilter($('academic-number').value);const matches=(academicData?.students||[]).filter(s=>academicFileKey(s.file_number)===academicFileKey(n)&&academicFileKey(n));if(matches.length===1)academicChoose(matches[0]);else if(matches.length){$('academic-search').value=n;academicMatches=matches;academicHighlight=0;academicSuggestions();$('academic-message').textContent='اختر الطالب من نتائج رقم الملف.';}else $('academic-message').textContent='لا يوجد طالب بهذا رقم الملف.';};

$('academic-class').onclick=()=>openMonthlyEntry();
$('academic-edit').onclick=async()=>{const id=academicStudent?.id;if(!id)return;$('academic-edit').disabled=true;try{await loadDirectory();const student=directory.students.find(s=>s.id===id);if(!student)throw Error('الطالب غير متاح');openStudent(student);}catch(e){$('academic-message').textContent=e.message;}finally{$('academic-edit').disabled=false;}};
$('student-dialog').addEventListener('close',async()=>{if($('academic-portal').hidden)return;try{const id=academicStudent?.id;academicData=await api(directoryPath('academic-portal'));academicHideSuggestions();academicRender(academicData.students.find(s=>s.id===id)||null);}catch(e){$('academic-message').textContent=e.message;}});

$('academic-monthly-student').onclick=()=>monthlyStudentMode?leaveMonthlyEntry():openMonthlyEntry(true);
// Keep all grade actions on one line, including on narrow screens.
{
 const bar=document.querySelector('#academic-portal .academic-actions');
 const prev=$('academic-actions-prev'),next=$('academic-actions-next');
 const edges=()=>{
  const start=Math.abs(bar.scrollLeft);
  prev.disabled=start<1;
  next.disabled=start+bar.clientWidth>=bar.scrollWidth-1;
 };
 const measure=()=>{
  const overflow=bar.scrollWidth+bar.offsetWidth-bar.clientWidth>bar.parentElement.clientWidth+1;
  prev.hidden=next.hidden=!overflow;
  edges();
 };
 const step=direction=>bar.scrollBy({left:direction*Math.max(120,bar.clientWidth*0.8),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 prev.onclick=()=>step(1);next.onclick=()=>step(-1);
 bar.addEventListener('scroll',edges,{passive:true});
 const resize=new ResizeObserver(measure);
 resize.observe(bar.parentElement);
 for(const child of bar.children)resize.observe(child);
}
// Other actions can replace this shared grid. Finish the current student's draft first.
document.querySelector('#academic-portal .academic-actions').addEventListener('click',async event=>{
 const button=event.target.closest('button');
 if(!monthlyStudentMode||!button||button.id==='academic-monthly-student')return;
 event.preventDefault();event.stopImmediatePropagation();
 if(await leaveMonthlyEntry()){if(button.id==='academic-term1')await openTerm(1);else button.click();}
},true);
for(const id of ['academic-search','academic-number'])$(id).addEventListener('focus',()=>{if(monthlyStudentMode)$(id).select();});
// A search is only a query until a result is chosen. Keep the displayed name in sync with the grid.
document.querySelector('#academic-portal .academic-search').addEventListener('focusout',event=>{
 if(!monthlyStudentMode||!academicStudent||['academic-search','academic-number'].includes(event.relatedTarget?.id))return;
 $('academic-search').value=academicStudent.name;
 $('academic-number').value=academicStudent.file_number||'';
});

$('coursework-save').onclick=async()=>{if(monthlyBusy||!monthlyData?.coursework||!monthlySelection)return;if(monthlyDirty){monthlyMessage('احفظ الدرجات أولًا قبل تغيير إعداد القسمة.',true);return;}monthlyLock(true);try{await api('/api/schools/'+monthlySid+'/coursework-settings',{method:'POST',body:{sectionId:monthlyData.coursework.sectionId,divisor:Number($('coursework-divisor').value),previousDivisor:monthlyData.coursework.divisor}});monthlyData=await api(monthlyPath()+'?'+new URLSearchParams(monthlySelection));renderMonthly();monthlyMessage('تم تطبيق القسمة على جميع طلاب الصف ومواده في الفصلين.');}catch(e){monthlyMessage(e.message,true);}finally{monthlyLock(false);}};

let courseworkSettingsData=null;
async function loadCourseworkSettings(){try{courseworkSettingsData=await api(directoryPath('coursework-settings'));$('coursework-setting-divisor').value=courseworkSettingsData.divisor;$('coursework-lower-divisor').value=courseworkSettingsData.lowerDivisor;$('coursework-setting-save').disabled=false;$('coursework-setting-message').textContent='';}catch(e){$('coursework-setting-save').disabled=true;$('coursework-setting-message').textContent=e.message;}}
$('coursework-setting-save').onclick=async()=>{if(!courseworkSettingsData)return;for(const id of ['coursework-setting-save','coursework-setting-divisor'])$(id).disabled=true;try{const saved=await api(directoryPath('coursework-settings'),{method:'POST',body:{previousDivisor:courseworkSettingsData.divisor,divisor:Number($('coursework-setting-divisor').value)}});courseworkSettingsData.divisor=saved.divisor;$('coursework-setting-message').textContent='تم تطبيق القسمة على الرابع إلى الثانوي للفصلين. أعد عرض الدرجات لتحديث المحصلة.';}catch(e){$('coursework-setting-message').textContent=e.message;}finally{for(const id of ['coursework-setting-save','coursework-setting-divisor'])$(id).disabled=false;}};

$('coursework-lower-save').onclick=async()=>{if(!courseworkSettingsData)return;$('coursework-lower-save').disabled=true;$('coursework-lower-divisor').disabled=true;try{const saved=await api(directoryPath('coursework-settings'),{method:'POST',body:{group:'lower',previousDivisor:courseworkSettingsData.lowerDivisor,divisor:Number($('coursework-lower-divisor').value)}});courseworkSettingsData.lowerDivisor=saved.divisor;$('coursework-setting-message').textContent='تم حفظ قسمة الصفوف الصغرى للفصلين. أعد عرض الدرجات لتحديث المحصلة.';}catch(e){$('coursework-setting-message').textContent=e.message;}finally{$('coursework-lower-save').disabled=false;$('coursework-lower-divisor').disabled=false;}};

let fillMode='fill',compareRows=[],comparePage=0;
let fillOptions=null,fillPreview=null,fillSelection=null,fillBusy=false;
function fillInvalidate(){$('fill-preview').hidden=false;const monthChoices=[...$('fill-months').querySelectorAll('input')];$('fill-month-all').textContent=monthChoices.length&&monthChoices.every(x=>x.checked)?'إلغاء التحديد':'تحديد كل الأشهر';const choices=[...$('fill-sections').querySelectorAll('input')];$('fill-all').textContent=choices.length&&choices.every(x=>x.checked)?'إلغاء التحديد':'تحديد كل الشعب';$('compare-download').hidden=true;compareRows=[];$('compare-results').replaceChildren();$('compare-pages').hidden=true;fillPreview=null;fillSelection=null;$('fill-commit').hidden=true;$('fill-message').textContent='';}
function fillChecks(id,rows){$(id).replaceChildren();for(const row of rows){const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.value=row.value;check.onchange=()=>{if(compareHasDrafts()){check.checked=!check.checked;$('fill-message').textContent='انتظر اكتمال الحفظ التلقائي، أو اضغط حالة السطر لإعادة المحاولة.';return;}fillInvalidate();};label.append(check,document.createTextNode(row.label));$(id).append(label);}}
function fillLock(locked){fillBusy=locked;for(const el of $('fill-panel').querySelectorAll('input,select,button'))el.disabled=locked;}
async function openFillPanel(mode='fill'){if(compareHasDrafts()){$('fill-message').textContent='انتظر اكتمال الحفظ التلقائي، أو اضغط حالة السطر لإعادة المحاولة.';return;}fillMode=mode;$('fill-title').textContent=mode==='compare'?'مقارنة الدرجات الفارغة والصفرية':'تعبئة تلقائية للدرجات';$('fill-description').textContent=mode==='compare'?'تعديل الفارغ والصفر: يحفظ تلقائيًا عند مغادرة الخانة أو Enter. راقب حالة الحفظ؛ الصفوف المكتملة تختفي عند إعادة عرض المقارنة.':'تملأ المواظبة والواجبات والشفهي بالدرجة الكاملة في الخانات الفارغة فقط. التحريري والدرجات الموجودة لا تتغير.';$('fill-preview').textContent=mode==='compare'?'عرض المقارنة':'معاينة التعبئة';$('fill-panel').hidden=false;fillInvalidate();fillLock(true);try{fillOptions=await api(directoryPath('monthly-marks'));const grades=Array.from({length:13},(_,i)=>({value:String(i),label:String(i)}));monthlyOptionsFill('fill-grade',grades,'اختر الصف');monthlyOptionsFill('fill-grade-to',grades,'اختر الصف');fillChecks('fill-sections',(fillOptions.sectionNames||[...new Set(fillOptions.sections.map(s=>s.section_name))]).map(name=>({value:name,label:classLabels.section(name)})));fillChecks('fill-months',fillOptions.months.map(m=>({value:m,label:'الشهر '+m})));}catch(e){$('fill-message').textContent=e.message;}finally{fillLock(false);$('fill-panel').scrollIntoView({block:'start',behavior:'smooth'});}};
for(const id of ['fill-grade','fill-grade-to']){$(id).onfocus=()=>{$(id).dataset.previous=$(id).value;};$(id).onchange=()=>{if(compareHasDrafts()){$(id).value=$(id).dataset.previous||'';$('fill-message').textContent='انتظر اكتمال الحفظ التلقائي أولًا.';return;}if(id==='fill-grade'&&!$('fill-grade-to').value)$('fill-grade-to').value=$('fill-grade').value;fillInvalidate();const from=Number($('fill-grade').value),to=Number($('fill-grade-to').value);const sections=fillOptions.sections.filter(s=>parseInt(s.grade_code,10)>=from&&parseInt(s.grade_code,10)<=to);if(from>to)$('fill-message').textContent='صف البداية يجب ألا يتجاوز صف النهاية.';else if(!sections.length)$('fill-message').textContent='لا توجد شعب مفعلة في هذا النطاق.';};}
$('fill-month-all').onclick=()=>{if(compareHasDrafts())return;const inputs=[...$('fill-months').querySelectorAll('input')];const checked=inputs.length>0&&!inputs.every(input=>input.checked);for(const input of inputs)input.checked=checked;fillInvalidate();};
$('fill-all').onclick=()=>{if(compareHasDrafts())return;const inputs=[...$('fill-sections').querySelectorAll('input')];const checked=!inputs.length?false:!inputs.every(input=>input.checked);for(const input of inputs)input.checked=checked;fillInvalidate();};
$('fill-preview').onclick=async()=>{if(compareHasDrafts()){$('fill-message').textContent='انتظر اكتمال الحفظ التلقائي، أو اضغط حالة السطر لإعادة المحاولة.';return;}const input={gradeFrom:$('fill-grade').value,gradeTo:$('fill-grade-to').value,sectionIds:fillOptions.sections.filter(s=>parseInt(s.grade_code,10)>=Number($('fill-grade').value)&&parseInt(s.grade_code,10)<=Number($('fill-grade-to').value)&&[...$('fill-sections').querySelectorAll('input:checked')].some(x=>x.value===s.section_name)).map(s=>s.id),months:[...$('fill-months').querySelectorAll('input:checked')].map(x=>x.value)};fillInvalidate();fillLock(true);try{if(fillMode==='compare'){const report=await api(directoryPath('monthly-fill/compare'),{method:'POST',body:input});compareRows=report.rows;comparePage=0;renderComparison();$('fill-message').textContent=compareRows.length?'عدد سجلات المواد التي تحتاج مراجعة: '+compareRows.length:'لا توجد خانات فارغة أو صفرية ضمن الاختيار.';return;}fillPreview=await api(directoryPath('monthly-fill/preview'),{method:'POST',body:input});fillSelection=input;$('fill-message').textContent=fillPreview.students+' طالب · '+fillPreview.sections+' شعبة · '+fillPreview.months+' شهر · ستُملأ '+fillPreview.cells+' خانة فارغة. ستبقى '+fillPreview.preserved+' خانة مدخلة دون تغيير. التحريري مستثنى.';$('fill-commit').hidden=!fillPreview.cells;$('fill-preview').hidden=!!fillPreview.cells;}catch(e){$('fill-message').textContent=e.message;}finally{fillLock(false);}};
$('fill-commit').onclick=async()=>{if(!fillPreview||!fillSelection)return;fillLock(true);try{const result=await api(directoryPath('monthly-fill/commit'),{method:'POST',body:{...fillSelection,fingerprint:fillPreview.fingerprint}});fillInvalidate();$('fill-message').textContent='تم حفظ تعبئة '+result.cells+' خانة فارغة. لم تتغير الدرجات الموجودة أو التحريري.';}catch(e){fillInvalidate();$('fill-message').textContent=e.message;}finally{fillLock(false);}};
$('fill-close').onclick=()=>{if(!fillBusy&&!compareHasDrafts()){$('fill-panel').hidden=true;fillInvalidate();}};

$('academic-fill').onclick=()=>openFillPanel('fill');
$('academic-compare').onclick=()=>openFillPanel('compare');
function renderComparison(){$('compare-download').hidden=!compareRows.length;const table=document.createElement('table');table.className='accounts-table compare-grid';const head=table.createTHead().insertRow();for(const label of ['الرقم','اسم الطالب','الصف','الشعبة','الشهر','المادة','المواظبة','الواجبات','الشفهي','التحريري','الحالة']){const th=document.createElement('th');th.textContent=label;head.append(th);}const body=table.createTBody();for(const [rowIndex,row] of compareRows.slice(comparePage*100,(comparePage+1)*100).entries()){const tr=body.insertRow();for(const value of [comparePage*100+rowIndex+1,row.name,classLabels.grade(row.grade),classLabels.section(row.section),row.month,row.subject])tr.insertCell().textContent=value;row.editable??=row.values.map(v=>v===null||v===0);for(let i=0;i<4;i++){const td=tr.insertCell();if(!row.editable[i]){td.textContent=row.values[i];td.className='compare-readonly';continue;}const input=document.createElement('input');input.type='text';input.inputMode='numeric';input.value=(row.draft||row.values)[i]??'';input.dataset.valid=input.value;input.placeholder='—';input.setAttribute('aria-label',row.name+' — '+row.subject+' — '+row.labels[i]);input.title=row.labels[i]+' من '+row.limits[i];input.oninput=()=>{const raw=input.value.replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632));if(raw!==''&&(!/^[0-9]+$/.test(raw)||Number(raw)>row.limits[i])){input.value=input.dataset.valid;return;}input.value=raw;input.dataset.valid=raw;row.draft??=[...row.values];row.draft[i]=raw===''?null:Number(raw);row.status='غير محفوظ';if(row.statusElement)row.statusElement.textContent=row.status;};input.onblur=()=>autoSaveComparison(row);input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();autoSaveComparison(row);const fields=[...$('compare-results').querySelectorAll('input')];fields[fields.indexOf(input)+1]?.focus();}};td.append(input);}const status=tr.insertCell();status.className='compare-save-status';row.statusElement=status;status.textContent=row.status||'جاهز';status.title='اضغط لإعادة محاولة الحفظ عند الخطأ';status.onclick=()=>autoSaveComparison(row);}$('compare-results').replaceChildren(table);$('compare-pages').hidden=compareRows.length<=100;$('compare-page').textContent=(comparePage+1)+' / '+Math.ceil(compareRows.length/100);$('compare-prev').disabled=comparePage===0;$('compare-next').disabled=(comparePage+1)*100>=compareRows.length;}
$('compare-prev').onclick=()=>{if(comparePage>0){comparePage--;renderComparison();}};
$('compare-next').onclick=()=>{if((comparePage+1)*100<compareRows.length){comparePage++;renderComparison();}};

$('compare-download').onclick=()=>{const rows=[['م','اسم الطالب','الصف','الشعبة','الشهر الدراسي','المادة','الخانات الفارغة','الدرجات الصفرية'],...compareRows.map((r,i)=>[i+1,r.name,classLabels.grade(r.grade),classLabels.section(r.section),r.month,r.subject,r.empty.join('، '),r.zero.join('، ')])];const quote=value=>{let text=String(value??'');if(/^[\s]*[=+@-]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';};const csv='\uFEFF'+rows.map(r=>r.map(quote).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));const a=document.createElement('a');a.href=url;a.download='مقارنات-الدرجات.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};

function compareHasDrafts(){return typeof compareRows!=='undefined'&&compareRows.some(r=>r.saving||(r.draft&&JSON.stringify(r.draft)!==JSON.stringify(r.values)));}
async function autoSaveComparison(row){if(row.saving)return;row.saving=true;try{while(row.draft&&JSON.stringify(row.draft)!==JSON.stringify(row.values)){const submitted=[...row.draft];row.status='جارٍ الحفظ';if(row.statusElement)row.statusElement.textContent=row.status;const data=await api(directoryPath('monthly-marks'),{method:'POST',body:{sectionId:row.sectionId,month:row.month,subjectName:row.subject,rows:[{enrollmentId:row.enrollmentId,revision:row.revision,values:submitted}]}});const updated=data.rows.find(r=>r.enrollmentId===row.enrollmentId);row.values=updated.values;row.revision=updated.revision;row.empty=row.labels.filter((_,i)=>row.values[i]===null);row.zero=row.labels.filter((_,i)=>row.values[i]===0);row.status='تم الحفظ';if(row.statusElement)row.statusElement.textContent=row.status;}delete row.draft;}catch(e){row.status='تعذر الحفظ · أعد المحاولة';if(row.statusElement)row.statusElement.textContent=row.status;$('fill-message').textContent=e.message+' — بقيت تعديلاتك في الشاشة ولم تُفقد.';}finally{row.saving=false;}}
window.addEventListener('beforeunload',e=>{if(compareHasDrafts()){e.preventDefault();e.returnValue='';}});

async function loadAcademicReport(student,request){$('academic-subjects').textContent='جارٍ تحميل الكشف…';try{if($('academic-portal').dataset.reportView==='student-summary'){await loadTransferForm(student,request);return;}const data=await api(directoryPath('student-grade-summary')+'?'+new URLSearchParams({enrollmentId:student.enrollment_id}));if(request!==academicReportRequest)return;academicReport=data;for(const id of ['academic-term1'])$(id).disabled=data.early;const table=document.createElement('table');table.className='accounts-table academic-report-table';const header=table.createTHead().insertRow();for(const label of (data.early?['رقم','المادة','المحصلة الأولى\nمن ٥٠','المحصلة الثانية\nمن ٥٠','المجموع النهائي\nمن ١٠٠']:['رقم','المادة','المحصلة\nالأولى','النصفي','مجموع الفصل\nالأول','المحصلة\nالثانية','النهائي','مجموع الفصل\nالثاني','المجموع\nالسنوي'])){const th=document.createElement('th');th.textContent=label;header.append(th);}const body=table.createTBody();const show=result=>result.value===null?'—':result.value+(result.over?' !':result.provisional?' *':'');for(const row of data.rows){const tr=body.insertRow();const marks=row.kind===2?Array(7).fill('—'):[show(row.first),data.early?'لا ينطبق':row.midExam??'—',row.term1===null?'—':row.term1+(row.first.provisional?' *':''),show(row.second),data.early?'لا ينطبق':row.finalExam??'—',row.term2===null?'—':row.term2+(row.second.provisional?' *':''),row.total===null?'—':row.total+((row.first.provisional||row.second.provisional)?' *':'')];if(row.kind===2)tr.title='مادة إضافية تعرض دون درجات';const displayedMarks=data.early?[marks[0],marks[3],marks[6]]:marks;for(const value of [row.number??'—',row.name,...displayedMarks])tr.insertCell().textContent=value;}const note=document.createElement('p');note.className='academic-report-note';note.textContent='كشف متابعة غير معتمد · * محصلة مؤقتة من الأشهر المكتملة · ! راجع إعداد القسمة · — لا توجد درجة متاحة. '+(data.early?'الصفوف الصغرى تعتمد متوسط الأشهر دون اختبار فصلي منفصل.':'خانات الاختبار الفارغة لم تُدخل بعد؛ ليست أصفارًا.');$('academic-subjects').replaceChildren(table,note);$('academic-report-print').disabled=!data.rows.length;}catch(e){if(request===academicReportRequest)$('academic-subjects').textContent=e.message;}}

let termData=null,termStudent=null,termBusy=false,termSelection=null;
function termPending(){if(!termData)return [];return [...$('term-table').querySelectorAll('input')].map((field,i)=>({enrollmentId:termData.rows[i].enrollmentId,subjectName:termData.rows[i].subjectName||termData.rows[i].name,revision:termData.rows[i].revision,mark:field.value===''?null:Number(field.value)})).filter((r,i)=>r.mark!==termData.rows[i].mark);}
function termLock(busy){termBusy=busy;for(const id of ['term-save','term-choice','term-close','term-section','term-subject'])$(id).disabled=busy;for(const field of $('term-table').querySelectorAll('input'))field.disabled=busy;}
function renderTerm(){const table=document.createElement('table');table.className='accounts-table monthly-grid';const header=table.createTHead().insertRow();for(const label of ['رقم',termStudent?'المادة':'اسم الطالب','المحصلة / 20',termData.term===1?'النصفي / 30':'النهائي / 30','مجموع الفصل / 50']){const th=document.createElement('th');const parts=label.split(' / ');th.append(document.createTextNode(parts[0]));if(parts[1]){const limit=document.createElement('strong');limit.textContent=parts[1];th.append(limit);}if(header.cells.length===3){th.title='انقر مرتين لتعبئة درجة الاختبار كاملة لكل الصفوف المعروضة';th.ondblclick=()=>{if(termBusy)return;for(const field of $('term-table').querySelectorAll('input')){field.value='30';field.dispatchEvent(new Event('input'));}$('term-message').textContent='تمت تعبئة الدرجة الكاملة؛ اضغط حفظ الدرجات لاعتمادها.';};}header.append(th);}const body=table.createTBody();for(const [rowIndex,row] of termData.rows.entries()){const tr=body.insertRow();tr.insertCell().textContent=termStudent?row.number:rowIndex+1;tr.insertCell().textContent=row.name;tr.insertCell().textContent=row.coursework.value===null?'—':row.coursework.value+(row.coursework.provisional?' *':'');const field=document.createElement('input');field.type='text';field.inputMode='numeric';field.value=row.mark??'';field.dataset.valid=field.value;field.setAttribute('aria-label',row.name+' — درجة الاختبار من 30');tr.insertCell().append(field);const total=tr.insertCell();const update=()=>{total.textContent=field.value===''||row.coursework.value===null?'—':String(row.coursework.value+Number(field.value))+(row.coursework.provisional?' *':'');};field.oninput=()=>{const raw=field.value.replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632));if(raw!==''&&(!/^\d+$/.test(raw)||Number(raw)>30)){field.value=field.dataset.valid;$('term-message').textContent='أدخل عددًا صحيحًا من صفر إلى 30.';return;}field.value=raw;field.dataset.valid=raw;update();if(!$('term-manual-navigation').checked&&raw!==''&&(Number(raw)===30||(raw.length>=2&&Number(raw)!==10))&&document.activeElement===field){const fields=[...$('term-table').querySelectorAll('input')];const next=fields[fields.indexOf(field)+1];if(next){next.focus();next.select();}}};field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();const fields=[...$('term-table').querySelectorAll('input')];fields[fields.indexOf(field)+1]?.focus();}};update();}$('term-table').replaceChildren(table);}
async function loadTerm(term){termLock(true);termData=null;$('term-table').replaceChildren();$('term-message').textContent='جارٍ تحميل المواد…';const input=termStudent?{enrollmentId:termStudent.enrollment_id,term}:{sectionId:$('term-section').value,subjectName:$('term-subject').value,term};try{const data=await api(directoryPath(termStudent?'student-term-exams':'class-term-exams')+'?'+new URLSearchParams(input));if(!termStudent&&!input.subjectName){monthlyOptionsFill('term-subject',data.subjects.map(r=>({value:r.subject_name,label:(r.subject_number||'')+' · '+r.subject_name})),'اختر المادة');$('term-message').textContent='اختر المادة لعرض الطلاب.';termSelection=input;return;}termData=data;termSelection=input;renderTerm();$('term-message').textContent=data.rows.length?'':'لا توجد مواد أساسية أو طلاب لهذا الاختيار.';}catch(e){$('term-message').textContent=e.message;}finally{termLock(false);}}

async function openTerm(term){if(!academicStudent)return;termStudent=academicStudent;for(const id of ['term-section','term-subject'])$(id).hidden=true;$('academic-portal').hidden=true;$('term-entry').hidden=false;$('term-title').textContent='اختبارات الفصل · '+termStudent.name;$('term-choice').value=String(term);await loadTerm(term);}
async function saveTerm(){if(termBusy)return false;const rows=termPending();if(!rows.length)return true;termLock(true);$('term-message').textContent='جارٍ الحفظ…';try{termData=await api(directoryPath(termStudent?'student-term-exams':'class-term-exams'),{method:'POST',body:{...termSelection,rows}});renderTerm();$('term-message').textContent='تم حفظ درجات الاختبار.';return true;}catch(e){$('term-message').textContent='لم يتم الحفظ: '+e.message;return false;}finally{termLock(false);}}
async function termDiscard(){if(termBusy)return false;if(!termPending().length)return true;const choice=await chooseMonthlyExit($('term-save'));if(choice==='cancel')return false;if(choice==='discard'){renderTerm();return true;}return saveTerm();}
$('academic-term1').onclick=()=>openTerm(1);$('term-save').onclick=saveTerm;
$('term-choice').onchange=async()=>{const next=$('term-choice').value,previous=termData?.term||termSelection?.term||1;if(!(await termDiscard())){$('term-choice').value=String(previous);return;}if(termStudent||$('term-section').value)await loadTerm(next);};
$('term-close').onclick=async()=>{if(!(await termDiscard()))return;$('term-entry').hidden=true;$('academic-portal').hidden=false;termData=null;academicRender(termStudent||academicStudent);};

window.addEventListener('beforeunload',e=>{if(termPending().length||termBusy){e.preventDefault();e.returnValue='';}});

async function openClassTerm(term){termStudent=null;termData=null;termSelection={term};$('academic-portal').hidden=true;$('term-entry').hidden=false;$('term-title').textContent='اختبارات الفصل · حسب الصف والمادة';$('term-choice').value=String(term);$('term-table').replaceChildren();for(const id of ['term-section','term-subject'])$(id).hidden=false;monthlyOptionsFill('term-subject',[],'اختر المادة');termLock(true);try{const data=await api(directoryPath('monthly-marks'));monthlyOptionsFill('term-section',data.sections.filter(r=>!['1','2','3'].includes(r.grade_code)).map(r=>({value:r.id,label:gradeOptionLabel(r.grade_code)+' — '+classLabels.section(r.section_name)})),'اختر الصف والشعبة');$('term-message').textContent='اختر الصف والشعبة والمادة لعرض الطلاب. الصفوف 1–3 تُدخل درجاتها من الدرجات الشهرية. التمهيدي: 20 محصلة و30 اختبار.';}catch(e){$('term-message').textContent=e.message;}finally{termLock(false);}}
$('academic-term-class1').onclick=()=>openClassTerm(1);
for(const id of ['term-section','term-subject'])$(id).onchange=async()=>{if(!(await termDiscard())){$(id).value=(id==='term-section'?termSelection?.sectionId:termSelection?.subjectName)||'';return;}if(id==='term-section')monthlyOptionsFill('term-subject',[],'اختر المادة');if($('term-section').value)await loadTerm($('term-choice').value);else{termData=null;$('term-table').replaceChildren();}};

// Month one still contributes to marks and totals. Only its rank is omitted.
function monthlyRankVisible(month){return /^[2-6]$/.test(String(month));}
function updateMonthlyRanks(){
 const visible=monthlyRankVisible(monthlySelection?.month);
 $('monthly-summary').textContent=monthlyStudentMode&&visible&&monthlyData?.rows.length
  ?'ترتيب الشهر: '+(monthlyData.ranking?.label||'معلّق'):'';
 if(!visible||monthlyStudentMode||!monthlyData)return;
 const labels=new Map(monthlyData.rows.map(row=>[row.enrollmentId,row.ranking?.label]));
 for(const cell of $('monthly-table').querySelectorAll('.monthly-rank')){
  cell.textContent=labels.get(cell.parentElement.dataset.enrollment)||'معلّق';
 }
}

let rosterGeneratorLoading=null;
async function ensureRosterGenerator(){if(typeof globalThis.buildAcademicRosterDocument==='function')return;if(!rosterGeneratorLoading)rosterGeneratorLoading=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='/monthly-roster.js';script.onload=()=>{if(typeof globalThis.buildAcademicRosterDocument==='function')resolve();else reject(new Error('تعذر تجهيز قالب التقرير. أعد المحاولة.'));};script.onerror=()=>{script.remove();reject(new Error('تعذر تحميل قالب التقرير. تحقق من الاتصال وأعد المحاولة.'));};document.head.append(script);}).catch(e=>{rosterGeneratorLoading=null;throw e;});await rosterGeneratorLoading;}
let certificateModeActive=false,certificateCandidates=[];let rosterOptions=null,rosterBusy=false,rosterReady=false;
// Shared selection for certificates, mark sheets and student contact reports.
function createReportSectionPicker(prefix,onChange,isBusy){
 const field=document.createElement('div');
 field.id=prefix+'-section-field';field.className='report-section-field';
 field.innerHTML='<span>الصفوف والشعب</span><div class="certificate-section-row"><details><summary>اختر الصفوف والشعب</summary><div class="certificate-section-panel" popover="manual"><input type="search" placeholder="بحث بالصف أو الشعبة" aria-label="بحث الصفوف والشعب"><label><input type="checkbox">اختيار الكل</label><div class="report-section-list"></div></div></details></div>';
 const picker=field.querySelector('details'),summary=field.querySelector('summary'),panel=field.querySelector('[popover]');
 const search=panel.querySelector('input[type=search]'),all=panel.querySelector('[type=checkbox]'),list=panel.querySelector('.report-section-list');
 picker.id=prefix+'-section-picker';all.id=prefix+'-section-all';all.parentElement.id=prefix+'-section-all-label';list.id=prefix+'-section-options';
 const ids=new Set();
 let sections=[],gradesOnly=false;
 const selected=()=>sections.filter(s=>ids.has(s.id));
 const gradeNames=['','الأولى','الثانية','الثالثة','الرابعة','الخامسة','السادسة','السابعة','الثامنة'];
 const labelFor=s=>gradesOnly?(gradeNames[s.grade_code]||classLabels.grade(s.grade_code)):classLabels.grade(s.grade_name)+' — '+classLabels.section(s.section_name);
 function update(){
  const chosen=selected();
  all.checked=chosen.length>0&&chosen.length===sections.length;
  all.indeterminate=chosen.length>0&&!all.checked;
  const title=gradesOnly?'الصفوف':'الصفوف والشعب';
  summary.textContent=!chosen.length?'اختر '+title:chosen.length===1?labelFor(chosen[0]):all.checked?'جميع '+title+' ('+chosen.length+')':title+': '+chosen.length+' محددة';
  summary.title=chosen.map(labelFor).join('، ');
 }
 function render(){
  list.replaceChildren();
  for(const section of sections){
   const name=labelFor(section);
   if(!classLabels.matches(search.value.trim(),name,section.grade_name+' '+section.section_name,section.grade_code+' '+section.section_name))continue;
   const label=document.createElement('label'),box=document.createElement('input');
   box.type='checkbox';box.value=section.id;box.checked=ids.has(section.id);box.disabled=isBusy();
   box.onchange=()=>{
    if(isBusy()){box.checked=ids.has(section.id);return;}
    if(box.checked)ids.add(section.id);else ids.delete(section.id);
    update();onChange();
   };
   label.append(box,document.createTextNode(name));list.append(label);
  }
  if(!list.children.length)list.textContent=gradesOnly?'لا توجد صفوف مطابقة.':'لا توجد صفوف وشعب مطابقة.';
  update();
 }
 function position(){
  if(!picker.open)return;
  const rect=picker.getBoundingClientRect(),width=Math.min(Math.max(240,rect.width),innerWidth-32),below=innerHeight-rect.bottom-12;
  const above=below<200&&rect.top>below,height=Math.min(320,Math.max(100,above?rect.top-12:below));
  Object.assign(panel.style,{position:'fixed',inset:'auto',left:Math.max(16,Math.min(rect.right-width,innerWidth-width-16))+'px',top:(above?rect.top-height-4:rect.bottom+4)+'px',width:width+'px',maxHeight:height+'px',margin:'0'});
  list.style.maxHeight=Math.max(40,height-96)+'px';
 }
 summary.onclick=e=>{if(isBusy())e.preventDefault();};
 picker.addEventListener('toggle',()=>{
  if(picker.open&&picker.isConnected){panel.showPopover();position();}
  else if(panel.matches(':popover-open'))panel.hidePopover();
 });
 window.addEventListener('resize',position);
 document.addEventListener('scroll',position,true);
 search.oninput=render;
 search.onkeydown=e=>{if(e.key==='Enter')e.preventDefault();};
 all.onchange=()=>{
  if(isBusy()){update();return;}
  ids.clear();
  if(all.checked)for(const section of sections)ids.add(section.id);
  render();onChange();
 };
 document.addEventListener('click',e=>{if(!field.contains(e.target))picker.open=false;});
 field.addEventListener('focusout',e=>{if(e.relatedTarget&&!field.contains(e.relatedTarget))picker.open=false;});
 picker.addEventListener('keydown',e=>{if(e.key==='Escape'){picker.open=false;summary.focus();}});
 return {field,picker,selected,reset(items,checkAll=false,preserve=false,byGrade=false){
  gradesOnly=byGrade;
  field.querySelector('span').textContent=gradesOnly?'الصفوف':'الصفوف والشعب';
  search.placeholder=gradesOnly?'بحث بالصف':'بحث بالصف أو الشعبة';
  search.setAttribute('aria-label',gradesOnly?'بحث الصفوف':'بحث الصفوف والشعب');
  const prior=preserve?selected():[];
  picker.open=false;sections=items;search.value='';ids.clear();
  for(const s of prior)if(items.some(item=>item.id===s.id))ids.add(s.id);
  if(checkAll)for(const s of sections)ids.add(s.id);
  render();
 }};
}
const rosterPicker=createReportSectionPicker('certificate',invalidateRoster,()=>rosterBusy);
$('roster-month-label').before(rosterPicker.field);
function certificateUsesSections(){return certificateModeActive&&$('roster-kind').value!=='final';}
function updateCertificateSectionPicker(){
 const active=!certificateModeActive||certificateUsesSections();
 rosterPicker.field.hidden=rosterPicker.picker.hidden=!active;
 const filters=rosterPicker.field.closest('.roster-filters');
 filters.classList.toggle('certificate-section-mode',active);
 for(const id of ['roster-from','roster-to'])$(id).closest('label').hidden=active;
 $('roster-sections').closest('.roster-sections').hidden=active;
 if(!active)rosterPicker.picker.open=false;
}
async function certificateRoster(input){
 const report=await api(directoryPath('academic-roster-report'),{method:'POST',body:input});
 if(!input.sectionIds)return report;
 const selected=(rosterOptions?.sections||[]).filter(s=>input.sectionIds.includes(s.id));
 if(selected.length!==input.sectionIds.length)throw Error('تغير اختيار الصفوف والشعب؛ أعد فتح القائمة.');
 const keys=new Set(selected.map(s=>JSON.stringify([String(s.grade_code),s.section_name])));
 return {...report,groups:report.groups.filter(g=>keys.has(JSON.stringify([String(g.gradeKey),g.section])))};
}
const certificateRankingControl=document.createElement('label');
certificateRankingControl.id='certificate-hide-ranking-label';
certificateRankingControl.hidden=true;
certificateRankingControl.innerHTML='<input type="checkbox" id="certificate-hide-ranking">إخفاء الترتيب';
const monthField=$('roster-month-label'),monthControls=document.createElement('div');
monthControls.id='certificate-month-controls';
monthField.before(monthControls);
const rosterMonthTitles=['الشهر','الشهر الأول','الشهر الثاني','الشهر الثالث','الشهر الرابع','الشهر الخامس','الشهر السادس'];
$('roster-month').addEventListener('keydown',event=>{
 if(event.ctrlKey||event.altKey||event.metaKey||!/^[1-6١-٦]$/.test(event.key))return;
 event.preventDefault();
 const month=event.currentTarget;
 const value=String(Number(event.key)||event.key.charCodeAt(0)-1632);
 if(month.value!==value){
  month.value=value;
  month.dispatchEvent(new Event('change',{bubbles:true}));
 }
});
const excludeBlankControl=document.createElement('label');
excludeBlankControl.id='certificate-exclude-blank-label';
excludeBlankControl.hidden=true;
excludeBlankControl.innerHTML='<input type="checkbox" id="certificate-exclude-blank" checked>استبعاد الشهادات الفارغة';
monthControls.append(monthField,certificateRankingControl,excludeBlankControl);
function updateCertificateRankingControl(){
 const allowed=certificateModeActive&&$('roster-kind').value==='monthly'&&actor?.role==='school_admin';
 certificateRankingControl.hidden=!allowed;
 excludeBlankControl.hidden=!certificateUsesSections();
 if(!allowed)$('certificate-hide-ranking').checked=false;
}
$('certificate-exclude-blank').onchange=$('certificate-hide-ranking').onchange=()=>{
 invalidateCertificatePreview();
 $('roster-message').textContent='';
};
function invalidateCertificatePreview(){certificatePrintJob=null;rosterReady=false;$('roster-print').disabled=true;$('roster-preview').hidden=true;}
function fitRosterPanel(){
 const frame=$('roster-preview'),panel=frame.closest('.dialog-body');
 const available=panel.clientHeight-(frame.getBoundingClientRect().top-panel.getBoundingClientRect().top+panel.scrollTop)-12;
 const height=Math.max(Math.min(275,innerHeight*0.76),Math.min(available,innerHeight*0.85,frame.clientWidth*0.71+58));
 frame.style.height=Math.floor(height)+'px';
}
const rosterSizeObserver=new ResizeObserver(()=>{
 if(primaryRosterMode&&!$('roster-preview').hidden)fitRosterPanel();
});
function watchRosterPanel(frame){
 const panel=frame.closest('.dialog-body');
 panel.scrollTop=0;
 fitRosterPanel();
 for(const el of [panel,$('roster-message'),rosterPicker.field.closest('.roster-filters')])rosterSizeObserver.observe(el);
 requestAnimationFrame(()=>{
  if(!frame.hidden&&primaryRosterMode)frame.scrollIntoView({block:'nearest',behavior:'instant'});
 });
}
function invalidateRoster(){rosterSizeObserver.disconnect();$('roster-preview').style.removeProperty('height');certificatePrintJob=null;certificateCandidates=[];resetCertificateFinder();$('certificate-students').replaceChildren();rosterReady=false;$('roster-print').disabled=true;$('roster-preview').hidden=true;$('roster-message').textContent='';}
function rosterGrade(s){return /تمهيد|روضة/.test(s.grade_name)?0:parseInt(s.grade_code,10);}
function rosterNames(){
 $('roster-month-title').textContent=rosterMonthTitles[Number($('roster-month').value)];
 const names=['التمهيدي','الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع','الأول ثانوي','الثاني ثانوي','الثالث ثانوي'];for(const id of ['roster-from','roster-to'])$(id+'-name').textContent=$(id).value===''?'':names[Number($(id).value)]||'رقم الصف من 0 إلى 12';}
function rosterSections(){if(!rosterOptions)return;const previous=new Set([...document.querySelectorAll('#roster-sections input:checked')].map(x=>x.value));$('roster-sections').replaceChildren();if($('roster-from').value===''||$('roster-to').value===''){rosterAllLabel();return;}const names=[...new Set(rosterOptions.sections.filter(s=>rosterGrade(s)>=Number($('roster-from').value)&&rosterGrade(s)<=Number($('roster-to').value)).map(s=>s.section_name))];for(const name of names){const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.value=name;input.checked=previous.has(name);input.onchange=()=>{invalidateRoster();rosterAllLabel();};label.append(input,document.createTextNode(classLabels.section(name)));$('roster-sections').append(label);}rosterAllLabel();}
function rosterAllLabel(){const inputs=[...document.querySelectorAll('#roster-sections input')];$('roster-all').textContent=inputs.length&&inputs.every(x=>x.checked)?'إلغاء التحديد':'تحديد الكل';}
const rosterFormat=document.createElement('label');
rosterFormat.hidden=true;
rosterFormat.innerHTML='نموذج الطباعة<select id="roster-format"></select>';
rosterPicker.field.before(rosterFormat);
let primaryRosterMode=false;
function resetRosterFormat(){
 const final=$('roster-kind').value==='final';
 rosterFormat.hidden=!primaryRosterMode||!final;
 const format=$('roster-format');
 format.replaceChildren(new Option('الناجحون، الراسبون','all'));
 if(primaryRosterMode&&final){
  format.add(new Option('الناجحون','passed'));
  format.add(new Option('الراسبون','failed'));
 }
}
function refreshRosterScope(){
 if(!rosterOptions||certificateModeActive)return;
 const items=rosterOptions.sections;
 if(!primaryRosterMode){rosterPicker.reset(items,false,true);return;}
 const codes=[...new Set(items.map(s=>s.grade_code).filter(code=>/^(?:[1-8]|10|11S)$/.test(code)))];
 codes.sort((a,b)=>parseInt(a,10)-parseInt(b,10));
 rosterPicker.reset(codes.map(id=>({id,grade_code:id,grade_name:classLabels.grade(id),section_name:''})),false,true,true);
}
$('roster-format').onchange=()=>{invalidateRoster();refreshRosterScope();};
const rosterButtons=document.createElement('div');
rosterButtons.className='report-inline-buttons';
async function openAcademicReport(certificates,primary=false){
 certificateModeActive=certificates;
 const kind=$('roster-kind');
 if(primaryRosterMode!==primary){
  primaryRosterMode=primary;
  kind.value=primary?'mid':'monthly';
  kind.querySelector('[value="monthly"]').hidden=primary;
  kind.querySelector('[value="monthly"]').disabled=primary;
 }
 resetRosterFormat();
 $('certificate-teachers-panel').hidden=true;
 $('certificate-actions').hidden=!certificates;
 $('certificate-exclude-blank').checked=true;
 $('certificate-hide-ranking').checked=false;
 const filters=rosterPicker.field.closest('.roster-filters');
 filters.classList.toggle('mark-sheet-filters',!certificates);
 if(certificates){
  $('roster-message').before($('roster-show'),$('roster-print'));
  rosterButtons.remove();
 }else{
  rosterButtons.append($('roster-show'),$('roster-print'));filters.append(rosterButtons);
 }
 rosterOptions=null;rosterPicker.reset([]);
 for(const id of ['roster-from','roster-to','roster-month'])$(id).value='';
 $('roster-sections').replaceChildren();
 $('roster-month-label').hidden=$('roster-kind').value!=='monthly';
 updateCertificateSectionPicker();updateCertificateRankingControl();rosterNames();
 $('academic-portal').hidden=true;$('academic-reports-panel').hidden=false;invalidateRoster();
 try{
  rosterOptions=await api(directoryPath('monthly-marks'));
  if(certificates)rosterPicker.reset(rosterOptions.sections);else refreshRosterScope();
  $('roster-message').textContent=certificates?'اختر نوع الشهادة والنطاق. النهائي: وجه وخلف بالعرض للصفوف ١–٨ والأول ثانوي والثاني ثانوي علمي.':
   primary?'اختر الصفوف. تُجمع الشعب أبجديًا في كشوف مستقلة للبنين ثم البنات.':'اختر الصفوف والشعب لعرض كشف فارغ للرصد اليدوي.';
 }catch(e){$('roster-message').textContent=e.message;}
}
$('academic-reports-open').onclick=()=>openAcademicReport(false);
$('academic-certificates-open').onclick=()=>openAcademicReport(true);
$('academic-reports-close').onclick=()=>{$('academic-reports-panel').hidden=true;$('academic-portal').hidden=false;};
for(const id of ['roster-from','roster-to'])$(id).onchange=()=>{if(id==='roster-from'&&(!$('roster-to').value||Number($('roster-to').value)<Number($('roster-from').value)))$('roster-to').value=$('roster-from').value;invalidateRoster();rosterNames();rosterSections();};
$('roster-kind').onchange=()=>{resetRosterFormat();refreshRosterScope();updateCertificateSectionPicker();updateCertificateRankingControl();$('roster-month-label').hidden=$('roster-kind').value!=='monthly';invalidateRoster();};$('roster-month').onchange=()=>{updateCertificateRankingControl();invalidateRoster();rosterNames();};
$('roster-all').onclick=()=>{const inputs=[...document.querySelectorAll('#roster-sections input')],checked=!inputs.every(x=>x.checked);for(const x of inputs)x.checked=checked;invalidateRoster();rosterAllLabel();};
$('roster-show').onclick=async()=>{
 if(certificateModeActive)return showCertificates();
 if(rosterBusy)return;
 rosterBusy=true;invalidateRoster();
 const controls=[...$('academic-reports-panel').querySelectorAll('.roster-filters select,.roster-filters input,#roster-show')];
 for(const field of controls)field.disabled=true;
 try{
  const input=certificateSelection();
  if(input.kind==='monthly'&&!input.month)throw new Error('اختر الشهر من 1 إلى 6');
  const official=primaryRosterMode;
  if(official){input.official=true;input.outcome=$('roster-format').value;}
  const primary=official?await import('/primary-roster.js'):null;
  if(!official)await ensureRosterGenerator();
  const data=await certificateRoster(input);
  const notice=data.incomplete?(input.kind==='final'?' · مستبعدون لنقص الدرجات: ':' · درجات غير مكتملة: ')+data.incomplete:'';
  if(!data.groups.length)throw Error((official?'لا توجد نتائج مكتملة تطابق الاختيار':'لا يوجد طلاب مسجلون ضمن الاختيار')+notice);
  const frame=$('roster-preview');
  const html=primary?primary.buildPrimaryRosterDocument(data):globalThis.buildAcademicRosterDocument(data);
  await new Promise(resolve=>{frame.onload=resolve;frame.srcdoc=platformPrintDocument(html);frame.hidden=false;});
  await frame.contentDocument.fonts.ready;await Promise.all([...frame.contentDocument.images].map(img=>img.decode()));
  if(primary)primary.fitPrimaryRoster(frame.contentDocument);
  rosterReady=true;$('roster-print').disabled=false;
  const count=data.groups.reduce((n,g)=>n+g.students.length,0);
  $('roster-message').textContent=official?count+' طالب · '+data.groups.length+' كشف · A3 بالعرض'+notice:
   data.groups.length+' شعبة · '+count+' طالب · خانات الدرجات فارغة للرصد اليدوي.';
  if(official)watchRosterPanel(frame);
 }catch(e){$('roster-message').textContent=e.message;}
 finally{rosterBusy=false;for(const field of controls)field.disabled=false;}
};
let certificatePrintJob=null;
function firstPrintJob(data){
 if(!['monthly','mid'].includes(data.kind))return null;
 const items=data.certificates.filter(c=>c.firstPrint).map(c=>({
  id:c.student.enrollmentId,...c.firstPrint,rows:c.rows.map(r=>[r.name,r.values])
 }));
 if(!items.length)return null;
 return {url:directoryPath('certificate-preview/confirm-print'),items,kind:data.kind,month:data.kind==='monthly'?String(data.month):''};
}
async function recordFirstPrint(job,popup){
 if(!job.items.length||job.saving||popup.closed)return;
 const label=job.kind==='mid'?'النصفية':'لِلشهر '+job.month;
 if(!popup.confirm('هل تمت طباعة أو حفظ جميع الشهادات '+label+' بنجاح؟\nسيُحفظ مرجع المقارنة لأول مرة لـ '+job.items.length+' من الشهادات. إذا ألغيت الطباعة أو طبعت جزءًا فقط اختر «إلغاء».'))return;
 job.saving=true;
 const message=$('roster-message');
 try{
  while(job.items.length){
   const items=job.items.slice(0,100);
   await api(job.url,{method:'POST',body:{kind:job.kind,month:job.month,items}});
   job.items.splice(0,items.length);
  }
  if(job===certificatePrintJob)message.textContent='تم تثبيت مرجع الطباعة الأولى. عند إعادة عرض الشهادات سيظهر مثلث أحمر على الدرجات التي تغيّرت.';
 }catch(error){
  const warning='لم يكتمل حفظ مرجع الطباعة. '+error.message;
  if(job===certificatePrintJob)message.textContent=warning;
  (popup.closed?window:popup).alert(warning);
 }finally{job.saving=false;}
}
$('roster-print').onclick=async()=>{
 if(!rosterReady)return;
 const frame=$('roster-preview'),job=certificatePrintJob;
 try{
  if(frame.contentDocument?.querySelector('.certificate-sheet')){
   await printCertificateDocument(frame,job?popup=>recordFirstPrint(job,popup):null);
  }else{frame.contentWindow.focus();frame.contentWindow.print();}
 }catch(e){$('roster-message').textContent=e.message;}
};

for(const [index,id] of ['roster-from','roster-to','roster-month'].entries()){$(id).addEventListener('input',()=>{if(index<2){const value=$(id).value.replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[^0-9]/g,'');if(value!==''&&(value.length>2||Number(value)>12)){$(id).value=$(id).dataset.lastValid||'';}else{$(id).value=value;$(id).dataset.lastValid=value;}}invalidateRoster();rosterNames();if(index<2)rosterSections();else updateCertificateRankingControl();});$(id).addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$(id).dispatchEvent(new Event('change'));rosterNames();const next=index===2&&!rosterPicker.field.hidden?'roster-show':index===0?'roster-to':index===1&&$('roster-kind').value==='monthly'?'roster-month':'roster-all';$(next).focus();if($(next).select)$(next).select();}});}

function certificateSelection(){
 if(primaryRosterMode){
  const gradeKeys=rosterPicker.selected().map(s=>s.grade_code);
  if(!gradeKeys.length)throw Error('اختر صفًا واحدًا على الأقل.');
  return {kind:$('roster-kind').value,gradeKeys};
 }
 const input={kind:$('roster-kind').value,gradeFrom:$('roster-from').value,gradeTo:$('roster-to').value,month:$('roster-month').value,sectionNames:[...document.querySelectorAll('#roster-sections input:checked')].map(x=>x.value),mode:'class',hideRanking:actor?.role==='school_admin'&&$('roster-kind').value==='monthly'&&$('certificate-hide-ranking').checked};
 if(!certificateModeActive||certificateUsesSections()){
  const selected=rosterPicker.selected();if(!selected.length)throw Error('اختر صفًا وشعبة واحدة على الأقل من قائمة الصفوف والشعب.');
  input.sectionIds=selected.map(s=>s.id);input.gradeFrom=String(Math.min(...selected.map(rosterGrade)));input.gradeTo=String(Math.max(...selected.map(rosterGrade)));input.sectionNames=[...new Set(selected.map(s=>s.section_name))];
 }
 return input;
}

function certificateStudentSelection(){
 const input=certificateSelection();
 const table=$('certificate-students').querySelector('table');
 if(!table)return input;
 const enrollmentIds=[...table.querySelectorAll('tbody input:checked')].map(box=>box.value);
 if(!enrollmentIds.length)throw new Error('حدد طالبًا واحدًا على الأقل من خانة طباعة، أو اضغط تحديد الكل.');
 return {...input,mode:'students',enrollmentIds};
}
// Search the displayed roster only. Each match points to the original print checkbox.
const certificateFinder=$('certificate-finder'),certificateResults=$('certificate-results');
const certificateFields=[$('certificate-number'),$('certificate-name')];
function certificateSearchEntry(student,box){
 return {student,box,name:normalizeStudentName(student.name),number:academicFileKey(student.number),file:academicFileKey(student.fileNumber)};
}
function certificateSearch(entries,value,byNumber){
 const query=byNumber?academicFileKey(value):normalizeStudentName(value);
 if(!query)return [];
 if(byNumber)return entries.filter(e=>e.number===query||e.file===query);
 const words=query.split(' ');
 return entries.filter(e=>words.every(word=>e.name.includes(word)));
}
let certificateEntries=[],certificateMatches=[],certificateIndex=-1;
function closeCertificateResults(){
 certificateResults.hidden=true;certificateResults.replaceChildren();
 certificateMatches=[];certificateIndex=-1;
 for(const input of certificateFields){
  input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');
 }
}
function resetCertificateFinder(boxes=[]){
 closeCertificateResults();
 certificateEntries=boxes.map((box,i)=>certificateSearchEntry(certificateCandidates[i],box));
 for(const input of certificateFields)input.value='';
 certificateFinder.hidden=!boxes.length;
}
function highlightCertificate(input,index){
 const options=certificateResults.children;
 options[certificateIndex]?.setAttribute('aria-selected','false');
 certificateIndex=index;
 const option=options[index];
 if(!option)return;
 option.setAttribute('aria-selected','true');input.setAttribute('aria-activedescendant',option.id);
 option.scrollIntoView({block:'nearest'});
}
function searchCertificateStudents(input){
 closeCertificateResults();
 for(const other of certificateFields)if(other!==input)other.value='';
 if(!input.value.trim()||rosterBusy)return;
 certificateMatches=certificateSearch(certificateEntries,input.value,input===certificateFields[0]);
 const options=document.createDocumentFragment();
 for(const [i,{student,box}] of certificateMatches.entries()){
  const option=document.createElement('div');
  option.id='certificate-result-'+i;option.dataset.index=i;option.setAttribute('role','option');option.setAttribute('aria-selected','false');
  const title=document.createElement('strong'),detail=document.createElement('span');
  title.textContent=student.name+(box.checked?' ✓':'');
  detail.textContent=[classLabels.grade(student.grade||student.gradeCode)+' '+classLabels.section(student.section),'رقم الطالب '+(student.number??'—'),'الملف '+(student.fileNumber??'—')].join(' · ');
  option.append(title,detail);options.append(option);
 }
 if(!certificateMatches.length)options.append('لا يوجد طالب مطابق ضمن الكشف المعروض.');
 certificateResults.append(options);certificateResults.hidden=false;input.setAttribute('aria-expanded','true');
 if(certificateMatches.length===1)highlightCertificate(input,0);
}
function pickCertificateStudent(input,index){
 const match=certificateMatches[index];
 if(!match||rosterBusy)return;
 const {box,student}=match,container=$('certificate-students');
 const already=box.checked;
 if(!already){box.checked=true;syncCertificateSelection();invalidateCertificatePreview();}
 container.querySelector('.certificate-current')?.classList.remove('certificate-current');
 const row=box.closest('tr');row.classList.add('certificate-current');
 closeCertificateResults();input.value='';input.focus({preventScroll:true});
 const headHeight=row.closest('table').tHead.offsetHeight;
 container.scrollTop+=row.getBoundingClientRect().top-container.getBoundingClientRect().top-(container.clientHeight+headHeight-row.offsetHeight)/2;
 $('roster-message').textContent=student.name+(already?' محدد مسبقًا للطباعة.':' — تم تحديده للطباعة.');
}
for(const input of certificateFields){
 input.oninput=()=>searchCertificateStudents(input);
 input.onfocus=()=>{if(input.value)searchCertificateStudents(input);};
 input.onkeydown=e=>{
  if(e.isComposing||rosterBusy)return;
  if(e.key==='Escape'){e.preventDefault();input.value='';closeCertificateResults();return;}
  if(!['Enter','ArrowDown','ArrowUp'].includes(e.key))return;
  e.preventDefault();
  if(certificateResults.hidden)searchCertificateStudents(input);
  const count=certificateMatches.length;
  if(!count)return;
  if(e.key==='Enter'){
   if(certificateIndex<0){$('roster-message').textContent='يوجد أكثر من تطابق. اختر بالسهم ثم اضغط Enter، أو اضغط على الاسم.';return;}
   pickCertificateStudent(input,certificateIndex);return;
  }
  highlightCertificate(input,e.key==='ArrowDown'?Math.min(certificateIndex+1,count-1):certificateIndex<0?count-1:Math.max(0,certificateIndex-1));
 };
 input.onblur=closeCertificateResults;
}
certificateResults.onmousedown=e=>e.preventDefault();
certificateResults.onclick=e=>{
 const option=e.target.closest('[role=option]');
 const input=certificateFields.find(field=>field.getAttribute('aria-expanded')==='true');
 if(option&&input)pickCertificateStudent(input,Number(option.dataset.index));
};
function syncCertificateSelection(){const boxes=[...$('certificate-students').querySelectorAll('tbody input')],count=boxes.filter(x=>x.checked).length,all=$('certificate-print-all');$('certificate-count').textContent='محدد للطباعة '+count+' من '+boxes.length;if(all){all.checked=boxes.length>0&&count===boxes.length;all.indeterminate=count>0&&count<boxes.length;all.disabled=!boxes.length;}$('certificate-all').textContent=boxes.length>0&&count===boxes.length?'إلغاء التحديد':'تحديد الكل';}
function selectAllCertificateStudents(checked){$('roster-message').textContent='';for(const box of $('certificate-students').querySelectorAll('tbody input'))box.checked=checked;syncCertificateSelection();invalidateCertificatePreview();}
$('certificate-students').onchange=e=>{$('roster-message').textContent='';if(e.target.id==='certificate-print-all')selectAllCertificateStudents(e.target.checked);else{syncCertificateSelection();invalidateCertificatePreview();}};
$('certificate-load').onclick=async()=>{if(rosterBusy)return;rosterBusy=true;invalidateRoster();const controls=[...$('academic-reports-panel').querySelectorAll('select,input,button')].map(e=>[e,e.disabled]);for(const [e] of controls)e.disabled=true;try{const input=certificateSelection();if(input.gradeFrom===''||input.gradeTo==='')throw new Error('حدد نطاق الصفوف');const monthly=input.kind==='monthly',showRank=monthly&&monthlyRankVisible(input.month);const data=await certificateRoster({...input,includeMonthlyStanding:monthly});certificateCandidates=data.groups.flatMap(g=>g.students.map(s=>({...s,grade:g.grade,gradeCode:g.gradeCode,section:g.section})));$('certificate-students').replaceChildren();const table=document.createElement('table');table.className='certificate-student-table'+(monthly?' certificate-monthly-standings':'');const caption=document.createElement('caption');caption.textContent=monthly?'الطلاب النشطون — '+$('roster-month-title').textContent+' — الأعلى مجموعًا داخل كل صف وشعبة، ثم غير المكتملة':'الطلاب النشطون ضمن النطاق المحدد';table.append(caption);const head=table.createTHead().insertRow();for(const title of (monthly?['الصف','الشعبة','اسم الطالب','المجموع',...(showRank?['الترتيب']:[]),'الحالة','طباعة']:['الصف','الشعبة','اسم الطالب','الحالة','طباعة'])){const th=document.createElement('th');th.scope='col';th.textContent=title;if(title==='طباعة'){const label=document.createElement('label'),all=document.createElement('input');label.className='certificate-print-select-all';all.type='checkbox';all.id='certificate-print-all';all.setAttribute('aria-label','تحديد جميع الطلاب للطباعة');label.append(all,document.createTextNode('الكل'));th.append(label);}head.append(th);}const body=table.createTBody();for(const student of certificateCandidates){const row=body.insertRow();for(const value of [student.gradeCode,classLabels.section(student.section),student.name,...(monthly?[student.monthlyTotal??'غير مكتمل',...(showRank?[student.monthlyRankLabel??'—']:[])]:[]),'نشط']){const cell=row.insertCell();cell.textContent=String(value??'');}const box=document.createElement('input');box.type='checkbox';box.value=student.enrollmentId;box.setAttribute('aria-label','طباعة شهادة '+student.name);row.insertCell().append(box);}$('certificate-students').append(table);resetCertificateFinder([...body.querySelectorAll('input')]);syncCertificateSelection(); $('roster-message').textContent=certificateCandidates.length+' طالب ضمن النطاق';}catch(e){$('roster-message').textContent=e.message;}finally{rosterBusy=false;for(const [e,disabled] of controls)e.disabled=disabled;$('roster-print').disabled=true;}};
$('certificate-all').onclick=()=>{const boxes=[...$('certificate-students').querySelectorAll('tbody input')];selectAllCertificateStudents(!boxes.length||!boxes.every(x=>x.checked));};
async function loadCertificatePreview(input){
 const previewPath=directoryPath('certificate-preview');
 const read=body=>api(previewPath,{method:'POST',body});
 if(input.kind==='final')return read(input);
 $('roster-message').textContent='جارٍ تجهيز الشهادات…';
 const report=await certificateRoster(input);
 const available=report.groups.flatMap(g=>g.students.map(s=>s.enrollmentId));
 const ids=input.mode==='students'?input.enrollmentIds:available;
 if(!Array.isArray(ids)||!ids.length)throw Error('حدد طالبًا واحدًا على الأقل');
 const allowed=new Set(available);
 if(new Set(ids).size!==ids.length||ids.some(id=>!allowed.has(id)))throw Error('اختيار الطلاب غير صالح؛ أعد عرض الطلاب وتحديدهم.');
 if(ids.length<=300)return read(input.sectionIds?{...input,mode:'students',enrollmentIds:ids}:input);
 const certificates=[],seen=new Set();let first;
 for(let offset=0;offset<ids.length;offset+=100){
  $('roster-message').textContent='جارٍ تجهيز الشهادات: '+offset+' من '+ids.length+'…';
  const batch=ids.slice(offset,offset+100);
  const result=await read({...input,mode:'students',enrollmentIds:batch});
  const expected=new Set(batch);
  if(result.certificates.length!==batch.length||result.certificates.some(c=>!expected.has(c.student.enrollmentId)||seen.has(c.student.enrollmentId)))throw Error('تغير كشف الطلاب أثناء التجهيز؛ أعد عرض الشهادات.');
  for(const c of result.certificates){if(seen.has(c.student.enrollmentId))throw Error('تكرار غير متوقع في الشهادات؛ أعد المحاولة.');seen.add(c.student.enrollmentId);certificates.push(c);}
  first??=result;
 }
 $('roster-message').textContent='اكتمل تجهيز '+certificates.length+' شهادة؛ جارٍ بناء المعاينة…';
 const byId=new Map(certificates.map(c=>[c.student.enrollmentId,c]));
 return {...first,certificates:available.filter(id=>byId.has(id)).map(id=>byId.get(id))};
}
async function showCertificates(){if(rosterBusy)return;rosterBusy=true;invalidateCertificatePreview();const controls=[...$('academic-reports-panel').querySelectorAll('select,input,button')].map(e=>[e,e.disabled]);for(const [e] of controls)e.disabled=true;try{const input=certificateStudentSelection();if(input.gradeFrom===''||input.gradeTo==='')throw new Error('حدد نطاق الصفوف');const selection=await loadCertificatePreview(input);const builder=selection.kind==='final'?'buildYearEndCertificatePreview':'buildCertificatePreview';if(typeof globalThis[builder]!=='function')await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=selection.kind==='final'?'/year-end-certificates.js':'/certificate-preview.js';script.onload=resolve;script.onerror=()=>reject(new Error('تعذر تحميل قالب الشهادات؛ أعد المحاولة'));document.head.append(script);});
 const data=selection.kind==='final'?selection:globalThis.filterBlankCertificates(selection,$('certificate-exclude-blank').checked);
 const excluded=selection.certificates.length-data.certificates.length;
 const frame=$('roster-preview');await new Promise(resolve=>{frame.onload=resolve;frame.srcdoc=data.kind==='final'?globalThis[builder](data):platformPrintDocument(globalThis[builder](data),data.branding);frame.hidden=false;});await frame.contentDocument.fonts.ready;await Promise.all([...frame.contentDocument.images].map(img=>img.decode()));if(data.kind==="final")globalThis.fitYearEndFields(frame.contentDocument);certificatePrintJob=firstPrintJob(data);rosterReady=true;$('roster-message').textContent=data.certificates.length+' شهادة للمعاينة من الدرجات المحفوظة'+(excluded?' — الشهادات الفارغة المستبعدة: '+excluded:'')+' — غير المكتملة: '+data.certificates.filter(c=>!c.complete).length+(data.kind==='final'?' — '+data.warnings.join(' '):data.kind==='monthly'?' — الطباعة متاحة حتى مع نقص المواد؛ الخانات الناقصة تبقى دون درجات.':'');}catch(e){$('roster-message').textContent=e.message;$('roster-message').scrollIntoView({block:'center'});}finally{rosterBusy=false;for(const [e,disabled] of controls)e.disabled=disabled;$('roster-print').disabled=!rosterReady;}}

let ratingSettingsData=null;
function renderRatingSettings(){for(const [key,id] of [['ratings','rating-settings-table'],['levels','level-settings-table']]){const table=document.createElement('table');table.className='accounts-table';const head=table.createTHead().insertRow();for(const name of ['حتى نسبة % شاملة','التقدير / المستوى']){const th=document.createElement('th');th.textContent=name;head.append(th);}const body=table.createTBody();for(const row of [...ratingSettingsData[key]].reverse()){const tr=body.insertRow();for(const field of ['max','label']){const input=document.createElement('input');input.type=field==='max'?'number':'text';input.value=row[field];input.dataset.field=field;input.disabled=!ratingSettingsData.canEdit;if(field==='max'){input.min='0';input.max='100';input.step='1';}else input.maxLength=40;input.setAttribute('aria-label',(key==='ratings'?'التقدير':'المستوى')+' '+(field==='max'?'الحد الأعلى':'الاسم'));tr.insertCell().append(input);}}$(id).replaceChildren(table);}$('rating-settings-save').disabled=!ratingSettingsData.canEdit;}
async function loadRatingSettings(){ratingSettingsData=null;$('rating-settings-save').disabled=true;for(const id of ['rating-settings-table','level-settings-table'])$(id).replaceChildren();try{ratingSettingsData=await api(directoryPath('academic-rating-settings'));renderRatingSettings();$('rating-settings-message').textContent='';}catch(e){$('rating-settings-message').textContent=e.message;}}
$('basic-ratings-tab').onclick=()=>selectBasicTab('ratings');$('rating-settings-load').onclick=loadRatingSettings;
$('rating-settings-save').onclick=async()=>{if(!ratingSettingsData)return;const controls=[...$('basic-ratings-panel').querySelectorAll('input,button')];for(const field of controls)field.disabled=true;try{const rows=id=>[...$(id).querySelectorAll('tbody tr')].map(tr=>{const raw=tr.querySelector('[data-field=max]').value;if(raw==='')throw new Error('أدخل حدود النسب');return {max:Number(raw),label:tr.querySelector('[data-field=label]').value};}).reverse();ratingSettingsData=await api(directoryPath('academic-rating-settings'),{method:'POST',body:{revision:ratingSettingsData.revision,ratings:rows('rating-settings-table'),levels:rows('level-settings-table')}});renderRatingSettings();invalidateCertificatePreview();$('rating-settings-message').textContent='تم حفظ الجدولين وربطهما بالشهادات؛ أعد عرض الشهادة لتطبيق التعديل.';}catch(e){$('rating-settings-message').textContent=e.message;}finally{for(const field of controls)field.disabled=false;$('rating-settings-save').disabled=!ratingSettingsData?.canEdit;}};

// Enter moves vertically within the current fee column; it never submits or saves.
for(const id of ['fees-table','buses-table']){$(id).addEventListener('keydown',event=>{if(event.key!=='Enter'||event.isComposing||event.ctrlKey||event.altKey||event.metaKey)return;const field=event.target;if(!field.matches('input'))return;const row=field.closest('tr'),cell=field.closest('td'),body=row?.parentElement;if(!cell||body?.tagName!=='TBODY')return;event.preventDefault();const rows=[...body.rows],step=event.shiftKey?-1:1;for(let i=rows.indexOf(row)+step;i>=0&&i<rows.length;i+=step){const next=rows[i].cells[cell.cellIndex]?.querySelector('input,select');if(next&&!rows[i].hidden&&!next.disabled&&!next.readOnly){next.focus();if(next.matches('input:not([type=number])'))next.select();break;}}});}

function busRowHasData(tr){return !!tr.dataset.id||['routeName','ownerName','phone','annualFee','busSize'].some(name=>tr.querySelector('[data-field='+name+']').value.trim()!=='')||!['','1'].includes(tr.querySelector('[data-field=routeCount]').value)||tr.querySelector('td:last-child select').value!=='true';}

function applyBusStatusFilter(){$('bus-owner-matches').hidden=true;const filter=$('buses-status-filter').value;for(const row of $('buses-body')?.rows||[]){const placeholder=!busRowHasData(row);row.hidden=!placeholder&&filter!=='all'&&row.querySelector('td:last-child select').value!==filter;}}
$('buses-status-filter').onchange=applyBusStatusFilter;

function normalizedBusOwner(value){return ahmedFilter(value);}
function showBusOwnerMatches(field){const box=$('bus-owner-matches');box.replaceChildren();box.hidden=true;if(!field.matches('input[data-field=ownerName]'))return;const query=normalizedBusOwner(field.value);if(query.length<3)return;const current=field.closest('tr');const matches=[...$('buses-body').rows].filter(row=>row!==current).map(row=>({name:row.querySelector('[data-field=ownerName]').value,route:row.querySelector('[data-field=routeName]').value})).filter(row=>normalizedBusOwner(row.name).includes(query));if(!matches.length)return;const heading=document.createElement('strong');heading.textContent=matches.some(row=>normalizedBusOwner(row.name)===query)?'اسم موجود في القائمة؛ راجع الخط قبل الإضافة.':'أسماء مشابهة موجودة في القائمة:';box.append(heading);const list=document.createElement('ul');for(const match of matches.slice(0,8)){const item=document.createElement('li');item.textContent=match.name+(match.route?' — '+match.route:'');list.append(item);}box.append(list);if(matches.length>8){const note=document.createElement('small');note.textContent='توجد أسماء إضافية؛ أكمل الاسم لتضييق البحث.';box.append(note);}box.hidden=false;}
$('buses-table').addEventListener('input',event=>showBusOwnerMatches(event.target));
$('buses-table').addEventListener('focusin',event=>showBusOwnerMatches(event.target));
$('buses-table').addEventListener('keydown',event=>{if(event.key==='Escape')$('bus-owner-matches').hidden=true;});

let seatBusy=false,seatData=null,roomEdit=null,examRoomSections=[],seatCardReady=false;
function seatLock(value){seatBusy=value;for(const control of $('exam-control-panel').querySelectorAll('input,select,button'))control.disabled=value;$('seat-card-print').disabled=value||!seatCardReady;updateSeatSelection();}
$('seat-start').addEventListener('input',()=>{$('seat-message').textContent='رقم البداية الجديد لن يطبق إلا عند الضغط على توزيع وحفظ الأرقام.';});
let seatReportOnly=false;
function seatListEditable(){
 return !seatReportOnly&&!$('exam-control-panel').hidden&&!$('seat-panel').hidden&&!$('seat-table').hidden&&accessAllowed('exams.write');
}
async function openExamControl(report=''){
 if(seatBusy||seatChangesPending()||(report&&!accessAllowed('exams.print')))return;
 seatReportOnly=!!report;
 $('academic-portal').hidden=true;$('academic-reports-panel').hidden=true;
 $('exam-control-panel').hidden=false;
 $('exam-control-panel').querySelector('.dialog-header h2').textContent=seatReportOnly?'تقارير أرقام الجلوس والقاعات':'توزيع أرقام الجلوس';
 $('room-tab').hidden=seatReportOnly;
 $('seat-from').value='0';$('seat-to').value='12L';$('seat-start').value='101';
 $('seat-format').value=report==='report-labels'?'label':'card';
 seatData=null;$('seat-table').replaceChildren();$('seat-department').value='';
 showExamTab('seat');updateSeatFormat();
 if(report==='report-doors')return $('room-door-tab').onclick();
 if(report==='report-rooms')return $('room-report-tab').onclick();
 await loadSeatPreview(false);
}
$('exam-control-open').onclick=()=>openExamControl();
$('exam-control-close').onclick=()=>{if(seatChangesPending())return;$('exam-control-panel').hidden=true;$('academic-portal').hidden=false;};
function showExamTab(tab){$('seat-panel').hidden=tab!=='seat';$('room-panel').hidden=tab!=='room';$('seat-tab').classList.toggle('selected',tab==='seat');$('room-tab').classList.toggle('selected',tab==='room');updateSeatSelection();}
$('seat-tab').onclick=async()=>{showExamTab('seat');await loadSeatPreview(false);};$('room-tab').onclick=async()=>{if(seatReportOnly)return;showExamTab('room');await loadExamRooms();};
for(const id of ['seat-from','seat-to','seat-department'])$(id).addEventListener('change',async()=>{if(id==='seat-from'&&$('seat-to').selectedIndex<$('seat-from').selectedIndex)$('seat-to').value=$('seat-from').value;await loadSeatPreview(false);});$('seat-preview').onclick=()=>loadSeatPreview(true);
function examDepartmentLabel(value){return value==='boys'?'البنين':value==='girls'?'البنات':'غير محدد';}
function focusSeatRoom(tr){
 const field=tr?.querySelector('.seat-room-number');
 if(!field)return;
 field.focus({preventScroll:true});
 field.select();
 field.scrollIntoView({block:'nearest',inline:'nearest'});
}

const seatWrites=new Map(),seatErrors=new Map();
let seatAudio,seatTokenChanged=false;
const seatStatus=document.createElement('span');
seatStatus.id='seat-save-status';seatStatus.setAttribute('role','status');
$('exam-control-close').before(seatStatus);
const seatRetry=document.createElement('button');
seatRetry.type='button';seatRetry.textContent='إعادة المحاولة';seatRetry.hidden=true;
seatStatus.after(seatRetry);
seatRetry.onclick=()=>{
 for(const {row,tr,room} of [...seatErrors.values()])assignSeatRoom(row,tr,room,false);
};
function updateSeatStatus(){
 updateSeatSelection();
 const busy=seatWrites.size>0,errors=seatErrors.size;
 seatStatus.textContent=[busy?'جارٍ الحفظ · '+seatWrites.size:'',errors?'لم يُحفظ · '+errors:''].filter(Boolean).join('  |  ')||'تم الحفظ';
 seatStatus.classList.toggle('error',!!errors);
 seatRetry.hidden=!errors;
 for(const id of ['seat-tab','room-tab','room-report-tab','room-door-tab','seat-from','seat-to','seat-shift','seat-department','exam-control-close']){
  const control=$(id);
  if(!control)continue;
  if((busy||errors)&&!control.disabled){control.disabled=true;control.dataset.seatLocked='';}
  if(!busy&&!errors&&control.hasAttribute('data-seat-locked')){control.disabled=false;delete control.dataset.seatLocked;}
 }
}
function seatChangesPending(){
 if(!seatWrites.size&&!seatErrors.size)return false;
 $('seat-message').textContent=seatErrors.size?'راجع الخانات الحمراء. أعد المحاولة أو اضغط Esc في الخانة لاسترجاع القيمة السابقة.':'انتظر اكتمال حفظ القاعات.';
 return true;
}
window.addEventListener('beforeunload',e=>{if(seatWrites.size||seatErrors.size){e.preventDefault();e.returnValue='';}});
function seatSavedTone(){
 if(seatAudio?.state!=='running')return;
 try{
  const tone=seatAudio.createOscillator(),volume=seatAudio.createGain(),now=seatAudio.currentTime;
  tone.frequency.value=880;volume.gain.value=0.035;
  volume.gain.exponentialRampToValueAtTime(0.0001,now+0.1);
  tone.connect(volume).connect(seatAudio.destination);tone.start();tone.stop(now+0.11);
 }catch{}
}
function displaySeatRoom(tr,room){
 const field=tr.querySelector('.seat-room-number');
 field.value=room?.number??'';
 field.removeAttribute('aria-invalid');
 tr.querySelector('select').value=room?.id??'';
 tr.querySelector('[data-room-department]').textContent=room?examDepartmentLabel(room.department):'—';
}
function assignSeatRoom(row,tr,room,moveNext){
 if(seatBusy||!seatListEditable())return;
 const id=row.enrollmentId;
 if(!row.seatNumber){
  displaySeatRoom(tr,seatData.rooms.find(r=>r.id===row.roomId));
  $('seat-message').textContent='وزّع واحفظ رقم الجلوس أولًا.';
  focusSeatRoom(tr);return;
 }
 const retry=seatErrors.delete(id);
 const pending=seatWrites.get(id);
 displaySeatRoom(tr,room);
 if(pending)pending.room=room;
 else if(retry||(room?.id??null)!==(row.roomId??null)){
  invalidateSeatCards();
  try{
   seatAudio??=new AudioContext();
   if(seatAudio.state==='suspended')seatAudio.resume().catch(()=>{});
  }catch{}
  const job={row,tr,room};
  seatWrites.set(id,job);
  tr.dataset.saveState='saving';tr.removeAttribute('title');
  updateSeatStatus();
  saveSeatRoom(job);
 }
 if(moveNext)focusSeatRoom(tr.nextElementSibling??tr);
}
// Each student has one in-flight write. A newer choice uses its returned revision.
async function saveSeatRoom(job){
 const {row,tr}=job,id=row.enrollmentId;
 try{
  while(true){
   const roomId=job.room?.id??null;
   const result=await api(directoryPath('exam-seat-room'),{method:'POST',body:{enrollmentId:id,roomId,revision:row.revision}});
   row.roomId=roomId;row.revision=result.revision;seatTokenChanged=true;
   if((job.room?.id??null)===roomId)break;
  }
  delete tr.dataset.saveState;
  if(!seatErrors.size)$('seat-message').textContent=job.room?'تم حفظ القاعة '+job.room.number+' للطالب '+row.name:'تم إلغاء قاعة الطالب '+row.name;
  seatSavedTone();
 }catch(e){
  seatErrors.set(id,job);tr.dataset.saveState='error';tr.title=e.message;
  $('seat-message').textContent=row.name+' · '+e.message+' — أعد المحاولة أو اضغط Esc في الخانة لاسترجاع القيمة السابقة.';
 }finally{
  seatWrites.delete(id);updateSeatStatus();
 }
}
// Only renumbering needs a fresh list token. Never accept other users' edits silently.
async function currentSeatToken(scope){
 if(!seatTokenChanged)return seatData.token;
 const fresh=await api(directoryPath('exam-seat-preview'),{method:'POST',body:scope});
 if(fresh.rows.length!==seatData.rows.length||fresh.rows.some((r,i)=>{
  const old=seatData.rows[i];
  return r.enrollmentId!==old.enrollmentId||r.revision!==old.revision||r.department!==old.department||r.shift!==old.shift;
 }))throw Error('تغيّر الكشف من نافذة أخرى، أعد عرض الطلاب قبل توزيع الأرقام.');
 return fresh.token;
}

function selectedSeatRows(){
 const ids=new Set([...$('seat-table').querySelectorAll('[data-seat-select]:checked')].map(box=>box.dataset.seatSelect));
 return (seatData?.rows||[]).filter(row=>ids.has(row.enrollmentId));
}
function updateSeatSelection(){
 const selected=selectedSeatRows(),count=selected.length,total=seatData?.rows.length||0;
 const waiting=seatBusy||seatWrites.size>0||seatErrors.size>0;
 const write=seatListEditable(),print=accessAllowed('exams.print');
 $('seat-start').closest('label').hidden=!write;
 $('seat-preview').hidden=!write;
 $('seat-panel').querySelector('p.muted').hidden=!write;
 const all=$('seat-select-all');
 if(all){
  all.checked=count>0&&count===total;
  all.indeterminate=count>0&&!all.checked;
  all.disabled=seatBusy||!total;
 }
 $('seat-selection-count').textContent='المحدد: '+count+' من '+total;
 $('seat-preview').disabled=waiting||!write||!count;
 $('seat-card-show').disabled=waiting||!print||!count;
 $('seat-card-print').disabled=waiting||!print||!count||!seatCardReady;
 $('seat-clear-number').disabled=waiting||!write||!selected.some(row=>row.seatNumber!=null);
 $('seat-clear-room').disabled=waiting||!write||!selected.some(row=>row.roomId!=null);
 $('seat-clear-tools').hidden=!write||!selected.some(row=>row.seatNumber!=null||row.roomId!=null);
}
function changeSeatSelection(){
 invalidateSeatCards();
}
$('seat-clear-number').onclick=()=>clearSelectedSeats('seat');
$('seat-clear-room').onclick=()=>clearSelectedSeats('room');
async function clearSelectedSeats(target){
 if(!seatListEditable()||seatBusy||seatChangesPending())return;
 const number=target==='seat';
 const selected=selectedSeatRows().filter(row=>number?row.seatNumber!=null:row.roomId!=null);
 if(!selected.length)return;
 const label=number?'رقم الجلوس':'رقم القاعة';
 const details=number?'سيبقى توزيع القاعات كما هو.':'ستبقى أرقام الجلوس وتعريفات القاعات كما هي.';
 if(!confirm('مسح '+label+' من '+selected.length+' طالبًا ضمن التحديد؟\n'+details))return;
 const keep=new Set(selectedSeatRows().map(row=>row.enrollmentId));
 const wrap=$('seat-table'),top=wrap.scrollTop,left=wrap.scrollLeft;
 seatLock(true);
 try{
  const rows=selected.map(({enrollmentId,revision})=>({enrollmentId,revision}));
  seatData=await api(directoryPath('exam-seat-clear'),{method:'POST',body:{
   gradeFrom:$('seat-from').value,gradeTo:$('seat-to').value,department:$('seat-department').value,shift:$('seat-shift')?.value||'',target,rows
  }});
  seatTokenChanged=false;seatStatus.textContent='';
  invalidateSeatCards();renderSeatData(keep);
  wrap.scrollTop=top;wrap.scrollLeft=left;
  $('seat-message').textContent='تم مسح '+label+' من '+selected.length+' طالبًا. '+details;
 }catch(e){$('seat-message').textContent=e.message;}
 finally{seatLock(false);}
}
function renderSeatData(keep=new Set()){
 const editable=seatListEditable();
 const data=seatData,table=document.createElement('table');
 table.className='accounts-table seat-grid';
 const head=table.createTHead().insertRow();
 for(const title of ['م','الصف','الشعبة','اسم الطالب','رقم الجلوس','رقم القاعة','القسم','اسم القاعة / الموقع']){
  const th=document.createElement('th');th.textContent=title;head.append(th);
 }
 const th=document.createElement('th'),label=document.createElement('label'),all=document.createElement('input');
 all.type='checkbox';all.id='seat-select-all';all.title='تحديد الكل أو إلغاء التحديد';
 all.onchange=()=>{
  for(const box of table.querySelectorAll('[data-seat-select]'))box.checked=all.checked;
  changeSeatSelection();
 };
 label.append(all,'تحديد الكل');th.append(label);head.append(th);
 const body=table.createTBody();
 for(const row of data.rows){
  const tr=body.insertRow();tr.dataset.enrollment=row.enrollmentId;
  for(const value of [row.sequence,row.gradeCode,classLabels.section(row.section),row.name])tr.insertCell().textContent=String(value);
  const cell=tr.insertCell();cell.dataset.seat='';cell.textContent=row.seatNumber??'—';
  const current=data.rooms.find(r=>r.id===row.roomId);
  if(editable)renderSeatRoomEditor(data,row,tr,current);
  else{
   tr.insertCell().textContent=current?.number??'—';
   tr.insertCell().textContent=current?examDepartmentLabel(current.department):'—';
   tr.insertCell().textContent=current?(current.sectionId?classLabels.group(current.name):current.name)+(current.floor!=null?' · الدور '+current.floor:''):'—';
  }
  const box=document.createElement('input');
  box.type='checkbox';box.dataset.seatSelect=row.enrollmentId;
  box.checked=keep.has(row.enrollmentId);box.disabled=seatBusy;
  box.setAttribute('aria-label','تحديد '+row.name);
  box.onchange=changeSeatSelection;tr.insertCell().append(box);
 }
 $('seat-table').replaceChildren(table);updateSeatSelection();
}
function renderSeatRoomEditor(data,row,tr,current){
  const rooms=data.rooms.filter(r=>r.shift===row.shift&&(!row.department||r.department===row.department));
  const field=document.createElement('input');
  field.className='seat-room-number';field.type='text';field.inputMode='numeric';field.enterKeyHint='next';
  field.autocomplete='off';field.placeholder='—';field.value=current?.number??'';
  field.setAttribute('aria-label','رقم القاعة للطالب '+row.name);
  field.title='اكتب رقم القاعة واضغط Enter أو مسافة للحفظ والانتقال للطالب التالي. لإلغاء القاعة اختر أول خيار من قائمة الموقع.';
  tr.insertCell().append(field);
  const department=tr.insertCell();department.dataset.roomDepartment='';
  department.textContent=current?examDepartmentLabel(current.department):'—';
  const select=document.createElement('select');
  select.append(new Option('اختر القاعة',''));
  for(const room of rooms){
   select.append(new Option(room.number+' · '+examDepartmentLabel(room.department)+' · '+(room.shift==='evening'?'مسائي':'صباحي')+' · '+(room.sectionId?classLabels.group(room.name):room.name)+(room.floor!=null?' · الدور '+room.floor:''),room.id));
  }
  select.value=row.roomId||'';select.setAttribute('aria-label','قاعة '+row.name);
  select.onchange=()=>assignSeatRoom(row,tr,rooms.find(r=>r.id===select.value),false);
  tr.insertCell().append(select);
  field.onfocus=()=>field.select();
  field.oninput=()=>field.removeAttribute('aria-invalid');
  const restoreNumber=()=>{
   const job=seatWrites.get(row.enrollmentId)||seatErrors.get(row.enrollmentId);
   field.value=(job?job.room:data.rooms.find(r=>r.id===row.roomId))?.number??'';
   field.removeAttribute('aria-invalid');
  };
  field.onblur=restoreNumber;
  field.onkeydown=event=>{
   if(event.isComposing||event.ctrlKey||event.altKey||event.metaKey)return;
   if(event.key==='Escape'){
    if(seatErrors.delete(row.enrollmentId)){
     delete tr.dataset.saveState;tr.removeAttribute('title');
     displaySeatRoom(tr,data.rooms.find(r=>r.id===row.roomId));
     updateSeatStatus();
     $('seat-message').textContent='أُلغي التعديل غير المحفوظ. حدّث الكشف للتحقق من آخر قيمة على الخادم.';
     if(!seatErrors.size&&!seatWrites.size)seatStatus.textContent='';
    }
    restoreNumber();field.select();return;
   }
   if(event.key!=='Enter'&&event.key!==' '&&event.key!=='ArrowDown')return;
   event.preventDefault();
   if(event.repeat||seatBusy)return;
   const value=field.value.trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776));
   if(!value){restoreNumber();focusSeatRoom(tr.nextElementSibling??tr);return;}
   const matches=/^[0-9]{1,5}$/.test(value)?rooms.filter(room=>Number(room.number)===Number(value)):[];
   if(matches.length!==1){
    $('seat-message').textContent=matches.length?'رقم القاعة مكرر، اختر الموقع من القائمة.':'رقم القاعة غير متاح لقسم الطالب وفترته. اختر قاعة من القائمة.';
    field.setAttribute('aria-invalid','true');field.select();return;
   }
   return assignSeatRoom(row,tr,matches[0],true);
  };
}
async function loadSeatPreview(save){
 if(seatBusy||seatChangesPending())return;
 const enrollmentIds=save?selectedSeatRows().map(row=>row.enrollmentId):[];
 const scope={gradeFrom:$('seat-from').value,gradeTo:$('seat-to').value,department:$('seat-department').value,shift:$('seat-shift')?.value||''};
 const wrap=$('seat-table'),top=wrap.scrollTop,left=wrap.scrollLeft;
 let start;
 if(save){
  if(!enrollmentIds.length||!seatListEditable())return;
  start=$('seat-start').value.trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776));
  if(!/^[0-9]{1,9}$/.test(start)||Number(start)<1||Number(start)+enrollmentIds.length-1>999999999){
   $('seat-message').textContent='تحقق من رقم البداية ونهاية نطاق الأرقام.';return;
  }
  $('seat-start').value=start;
  if(!confirm('توزيع أرقام الجلوس على '+enrollmentIds.length+' من الطلاب المحددين حسب ترتيب الكشف، من '+Number(start)+' إلى '+(Number(start)+enrollmentIds.length-1)+'؟\nستُستبدل أرقامهم السابقة وتبقى القاعات كما هي.'))return;
 }else{
  // Do not keep an actionable roster if loading a new filter fails.
  seatData=null;wrap.replaceChildren();
 }
 invalidateSeatCards();seatLock(true);
 try{
  const body=save?{...scope,startNumber:start,token:await currentSeatToken(scope),enrollmentIds}:scope;
  seatData=await api(directoryPath(save?'exam-seats':'exam-seat-preview'),{method:'POST',body});
  seatTokenChanged=false;seatStatus.textContent='';renderSeatData(new Set(enrollmentIds));
  if(save){wrap.scrollTop=top;wrap.scrollLeft=left;}
  if($('seat-shift'))$('seat-shift').querySelector('[value=evening]').disabled=!seatData.studySettings.eveningEnabled;
  const assigned=seatData.rows.filter(r=>r.seatNumber!==null);
  $('seat-message').textContent=(save?'تم حفظ الأرقام لعدد '+enrollmentIds.length+' فقط. ':'')+'عدد الطلاب: '+seatData.total+' · أرقام محفوظة: '+assigned.length+(assigned.length?' · من '+Math.min(...assigned.map(r=>r.seatNumber))+' إلى '+Math.max(...assigned.map(r=>r.seatNumber)):'');
 }catch(e){$('seat-message').textContent=e.message;}
 finally{seatLock(false);}
}
let roomNextNumbers={},lastRoomDepartment='';
function updateRoomNumberHint(){
 const field=$('exam-room-number');
 const current=$('exam-room-department').value||selectedRoomSection()?.department;
 const department=current||lastRoomDepartment;
 const next=roomNextNumbers[department];
 const hint=!roomEdit&&next&&next<=99999;
 field.placeholder=hint?String(next):'';
 field.title=hint?'الرقم التالي المقترح لقسم '+examDepartmentLabel(department)+' هو '+next+'؛ اكتب الرقم للحفظ':'';
 field.parentElement.firstChild.textContent=hint&&!current?'رقم القاعة · '+(department==='boys'?'بنين':'بنات'):'رقم القاعة';
}
$('exam-room-department').addEventListener('change',updateRoomNumberHint);
function selectedRoomSection(){
 const name=$('exam-room-name').value.trim().replace(/\s+/g,' ');
 if(roomEdit&&name===(roomEdit.sectionId?classLabels.group(roomEdit.name):roomEdit.name))return examRoomSections.find(s=>s.id===roomEdit.sectionId);
 return examRoomSections.find(s=>s.locationName===name||s.locationName===classLabels.group(name));
}
function updateRoomLocation(row=null){
 const name=$('exam-room-name'),section=selectedRoomSection(),value=name.value.trim();
 const custom=!!value&&!section;
 const shift=$('exam-room-shift'),department=$('exam-room-department');
 name.setCustomValidity(!value&&name.value?'اكتب موقع القاعة':custom&&value.length>40?'اسم الموقع لا يتجاوز 40 حرفًا':'');
 shift.parentElement.hidden=!custom||shift.options.length<2;
 if(row)shift.value=row.shift;
 const auto=section?.department;
 department.options[0].textContent=auto?'تلقائي · '+examDepartmentLabel(auto):'اختر القسم';
 department.required=!auto;
 if(row)department.value=row.manualDepartment||!auto?row.department:'';
 else if(name.dataset.section!==(section?.id||''))department.value='';
 name.dataset.section=section?.id||'';
 updateRoomNumberHint();
}
function resetRoomForm(){
 roomEdit=null;$('exam-room-form').reset();updateRoomLocation();
}
async function removeExamRoom(row){
 if(seatBusy||seatChangesPending()||!accessAllowed('exams.write'))return;
 const message=$('exam-room-message');
 if(row.studentCount){
  message.textContent='القاعة '+row.number+' مرتبطة بطلاب. انقلهم أو امسح رقم القاعة من تبويب أرقام الجلوس أولًا.';
  return;
 }
 const label='القاعة '+row.number+' · '+examDepartmentLabel(row.department)+' · '+row.name+' · '+(row.shift==='evening'?'مسائية':'صباحية');
 if(!confirm('هل تريد حذف '+label+' من قائمة القاعات؟'))return;
 const shift=$('exam-room-shift').value;
 seatLock(true);
 try{
  const data=await api(directoryPath('exam-room-delete'),{method:'POST',body:{id:row.id,revision:row.revision}});
  renderExamRooms(data);
  if(roomEdit?.id===row.id)resetRoomForm();
  else{
   $('exam-room-shift').value=shift;
   updateRoomNumberHint();
  }
  invalidateSeatCards();
  message.textContent='تم حذف '+label;
 }catch(e){message.textContent=e.message;}
 finally{seatLock(false);}
}
function renderExamRooms(data){
 examRoomSections=data.sections.map(s=>({...s,locationName:classLabels.group(s.locationName)}));
 roomNextNumbers={boys:1,girls:1};
 for(const room of data.rows){
  if(Object.hasOwn(roomNextNumbers,room.department))roomNextNumbers[room.department]=Math.max(roomNextNumbers[room.department],room.number+1);
 }
 const names=new Set([...examRoomSections.map(s=>s.locationName),...data.rows.filter(r=>!r.sectionId).map(r=>r.name)]);
 $('exam-room-locations').replaceChildren(...Array.from(names,name=>new Option(name,name)));
 $('exam-room-shift').replaceChildren(new Option('صباحية','morning'));
 if(data.eveningEnabled)$('exam-room-shift').add(new Option('مسائية','evening'));
 const table=document.createElement('table');table.className='accounts-table';const head=table.createTHead().insertRow();for(const title of ['رقم القاعة','رقم القاعة كتابةً','القسم','الفترة','الموقع','الدور','عدد الطلاب','إجراءات']){const th=document.createElement('th');th.textContent=title;head.append(th);}const body=table.createTBody();for(const row of data.rows){const tr=body.insertRow();tr.insertCell().textContent=row.number;tr.insertCell().textContent=row.numberWords;tr.insertCell().textContent=examDepartmentLabel(row.department);tr.insertCell().textContent=row.shift==='evening'?'مسائية':'صباحية';tr.insertCell().textContent=row.sectionId?classLabels.group(row.name):row.name;tr.insertCell().textContent=row.floor??'—';tr.insertCell().textContent=row.studentCount;const button=document.createElement('button');button.type='button';button.textContent='تعديل';button.onclick=()=>{roomEdit=row;$('exam-room-number').value=row.number;
 $('exam-room-name').value=row.sectionId?classLabels.group(row.name):row.name;
 $('exam-room-floor').value=row.floor??'';
 updateRoomLocation(row);
 $('exam-room-name').focus();};
 const actions=tr.insertCell();
 actions.append(button);
 if(accessAllowed('exams.write')){
  const remove=document.createElement('button');
  remove.type='button';remove.className='exam-room-delete';
  remove.title='حذف القاعة '+row.number+' · '+examDepartmentLabel(row.department)+' · '+(row.sectionId?classLabels.group(row.name):row.name);
  remove.setAttribute('aria-label',remove.title);
  if(globalThis.lucide?.icons?.Trash2){
   const icon=lucide.createElement(lucide.icons.Trash2);
   icon.setAttribute('width','15');icon.setAttribute('height','15');icon.setAttribute('aria-hidden','true');
   remove.append(icon);
  }else remove.textContent='حذف';
  remove.onclick=()=>removeExamRoom(row);
  actions.append(remove);
 }
 }
 $('exam-room-table').replaceChildren(table);
}
async function loadExamRooms(){if(seatBusy)return;seatLock(true);try{
 const data=await api(directoryPath('exam-rooms'));
 lastRoomDepartment=data.rows.some(r=>r.department==='boys')?'boys':data.rows.some(r=>r.department==='girls')?'girls':'';
 renderExamRooms(data);resetRoomForm();
}catch(e){$('exam-room-message').textContent=e.message;}finally{seatLock(false);}}
$('exam-room-name').oninput=()=>updateRoomLocation();
$('exam-room-name').onfocus=event=>event.target.select();
$('exam-room-cancel').onclick=()=>{resetRoomForm();$('exam-room-message').textContent='';};
$('exam-room-form').onsubmit=async event=>{event.preventDefault();if(seatBusy)return;
 const section=selectedRoomSection();
 const department=$('exam-room-department').value||section?.department;
 seatLock(true);try{const data=await api(directoryPath('exam-rooms'),{method:'POST',body:{id:roomEdit?.id,revision:roomEdit?.revision,number:Number($('exam-room-number').value),
 sectionId:section?.id??null,
 floor:$('exam-room-floor').value===''?null:Number($('exam-room-floor').value),
 name:section?'':$('exam-room-name').value.trim(),
 shift:$('exam-room-shift').value,department:$('exam-room-department').value,
 manualDepartment:!!$('exam-room-department').value}});
 lastRoomDepartment=department;renderExamRooms(data);resetRoomForm();$('exam-room-message').textContent='تم حفظ القاعة';
 }catch(e){$('exam-room-message').textContent=e.message;}finally{seatLock(false);}};


const seatCardFrame=$('seat-card-frame');
const seatCardBack=document.createElement('button');
seatCardBack.type='button';seatCardBack.id='seat-card-back';seatCardBack.hidden=true;
seatCardBack.textContent='العودة إلى الكشف';
$('seat-card-print').after(seatCardBack);
$('seat-table').before(seatCardFrame);
function invalidateSeatCards(){
 seatCardReady=false;seatCardFrame.hidden=true;seatCardBack.hidden=true;
 $('seat-table').hidden=false;updateSeatSelection();
}
seatCardBack.onclick=()=>{
 invalidateSeatCards();
 $('seat-message').textContent='يمكنك تعديل التحديد ثم إعادة المعاينة.';
 $('seat-card-show').focus();
};
$('seat-card-term').onchange=()=>{
 invalidateSeatCards();$('seat-message').textContent='';
};
function updateSeatFormat(){
 const label=$('seat-format').value!=='card';
 invalidateSeatCards();
 $('seat-card-show').textContent=label?'معاينة اللواصق':'معاينة البطاقات';
 $('seat-card-print').textContent=label?'طباعة اللواصق':'طباعة البطاقات';
 seatCardFrame.title=label?'معاينة لاصق أرقام الجلوس':'معاينة بطاقات الجلوس';
 $('seat-message').textContent='';
}
$('seat-format').onchange=updateSeatFormat;
async function showSeatCards(printNow=false){
 if(seatBusy||seatChangesPending()||!accessAllowed('exams.print'))return;
 const rows=selectedSeatRows();
 if(!rows.length)return;
 const message=$('seat-message'),format=$('seat-format').value,labels=format!=='card';
 const enrollmentIds=rows.map(row=>row.enrollmentId);
 message.textContent='جارٍ تجهيز '+rows.length+(labels?' لاصق…':' بطاقة…');
 message.scrollIntoView({block:'nearest'});
 seatLock(true);
 try{
  if(rows.length>300)throw Error('حددت '+rows.length+' طالبًا. الحد الأقصى 300 طالب للدفعة، قلّل التحديد ثم أعد المعاينة.');
  const incomplete=rows.filter(row=>!row.seatNumber||!row.roomId);
  if(incomplete.length){
   const details=incomplete.slice(0,3).map(r=>r.name+' ('+(!r.seatNumber&&!r.roomId?'رقم الجلوس والقاعة':!r.seatNumber?'رقم الجلوس':'القاعة')+')');
   throw Error('بيانات ناقصة لدى '+incomplete.length+' من المحددين. '+details.join('، ')+(incomplete.length>3?'…':'')+' أكمل البيانات أو ألغِ تحديدهم.');
  }
  const data=await api(directoryPath('exam-seat-cards'),{method:'POST',body:{
   gradeFrom:$('seat-from').value,gradeTo:$('seat-to').value,department:$('seat-department').value,
   shift:$('seat-shift')?.value||'',term:Number($('seat-card-term').value),enrollmentIds,format
  }});
  if(typeof globalThis.buildExamSeatCards!=='function')throw Error('حدّث الصفحة لتحميل قالب بطاقات الجلوس');
  if(data.cards?.length!==rows.length)throw Error('عدد الطلاب لا يطابق التحديد. أعد عرض الكشف.');
  const frame=seatCardFrame,html=platformPrintDocument(buildExamSeatCards(data,format));
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{frame.onload=null;reject(Error('تأخر تحميل النموذج. أعد المعاينة.'));},30000);
   frame.onload=()=>{clearTimeout(timer);frame.onload=null;resolve();};
   frame.srcdoc=html;
  });
  const doc=frame.contentDocument;
  if(doc?.querySelectorAll('.seat-card').length!==rows.length)throw Error('تعذّر عرض النموذج. أعد تحميل الصفحة.');
  $('seat-table').hidden=true;frame.hidden=false;seatCardBack.hidden=false;updateSeatSelection();
  await doc.fonts.ready;
  await Promise.all([...doc.images].map(img=>img.decode().catch(()=>{})));
  globalThis.fitExamSeatCards?.(doc);
  seatCardReady=true;
  message.textContent=labels?'عدد اللواصق: '+data.cards.length+(format==='label-large'?' · النموذج الثاني · ٨ لواصق':' · النموذج الأول · ١٦ لاصقًا')+' لكل ورقة A4. اطبع بالحجم الفعلي 100٪.':'عدد البطاقات: '+data.cards.length+' · عشر بطاقات في كل صفحة A4 مع فراغات القص';
  if(!printNow)$('seat-card-show').closest('.seat-card-actions').scrollIntoView({block:'start'});
  if(printNow){frame.contentWindow.focus();frame.contentWindow.print();}
 }catch(e){
  invalidateSeatCards();message.textContent=e.message;message.scrollIntoView({block:'nearest'});
 }finally{seatLock(false);}
}
$('seat-card-show').onclick=()=>showSeatCards(false);$('seat-card-print').onclick=()=>showSeatCards(true);

function applyTenantBranding(){
 const schoolMode=tenantContext?.mode==='school',intro=document.querySelector('.auth-intro');
 $('auth').classList.toggle('school-auth',schoolMode);intro.classList.toggle('school-auth-intro',schoolMode);
 const platformLogo=document.querySelector('.auth-brand img');platformLogo.src='/platform-skooliu.jpg';platformLogo.alt='شعار منصة Skooliu';platformLogo.classList.remove('school-login-logo');
 intro.querySelector('.tenant-auth-background')?.remove();$('tenant-login-logo').hidden=true;
 if(schoolMode){const school=tenantContext.school;intro.querySelector('h1').textContent=school.name;intro.querySelector(':scope>p').textContent='تسجيل الدخول إلى حساب مدرستك';
  if(school.logo){const logo=$('tenant-login-logo').querySelector('img');logo.src=school.logo;logo.alt='شعار '+school.name;$('tenant-login-logo').hidden=false;}
  if(school.background){const background=document.createElement('img');background.className='tenant-auth-background';background.src=school.background;background.alt='';intro.prepend(background);}
 }else if(tenantContext?.mode==='platform')intro.querySelector('h1').textContent='إدارة منصة Skooliu';
}

// Native datalists filter the typed spelling again. Filter the same options ourselves,
// then dispatch the original label so existing ID checks and form validation still apply.
function attachAhmedSuggestions(input,values,picker,toggle){
 const source=input?.list||document.getElementById(input?.getAttribute('list'));
 if(!(source||picker)||!HTMLElement.prototype.showPopover)return;
 const popup=document.createElement('div');
 popup.className='ahmed-suggestions';popup.id=(source||input).id+'-suggestions-'+(++ahmedSuggestionId);
 popup.setAttribute('popover','manual');popup.setAttribute('role','listbox');
 input.removeAttribute('list');input.autocomplete='off';
 input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');
 input.setAttribute('aria-controls',popup.id);input.setAttribute('aria-expanded','false');
 let selected=-1,choosing=false,showingAll=false,events;
 const close=()=>{
  events?.abort();events=null;
  popup.remove();input.removeAttribute('aria-activedescendant');input.setAttribute('aria-expanded','false');
  toggle?.setAttribute('aria-expanded','false');
 };
 const select=option=>{
  close();choosing=true;
  try{
   input.focus({preventScroll:true});
   if(picker){picker.choose(option.dataset.value);return;}
   input.value=option.textContent;
   for(const type of ['input','change'])input.dispatchEvent(new Event(type,{bubbles:true}));
  }finally{choosing=false;}
 };
 const show=(all=false)=>{
  if(choosing||input.disabled||input.readOnly||document.activeElement!==input)return;
  showingAll=all;
  const q=all?'':ahmedFilter(input.value);
  const options=picker ? picker.matches(q) :
   (values?values():Array.from(source.options).filter(o=>!o.disabled).map(o=>o.value))
    .filter(value=>!q||ahmedFilter(value).includes(q));
  if(!options.length||(!picker&&options.length===1&&options[0]===input.value)){close();return;}
  selected=-1;input.removeAttribute('aria-activedescendant');
  popup.replaceChildren(...options.map((o,i)=>{
   const item=document.createElement('div');item.textContent=picker?o.label:o;
   if(picker)item.dataset.value=o.id;
   item.id=popup.id+'-'+i;
   item.setAttribute('role','option');item.setAttribute('aria-selected','false');
   item.onpointerdown=e=>e.preventDefault();item.onmousedown=e=>e.preventDefault();item.onclick=()=>select(item);return item;
  }));
  if(!popup.isConnected){
   (input.closest('dialog[open]')||document.body).append(popup);
   popup.showPopover();input.setAttribute('aria-expanded','true');
   toggle?.setAttribute('aria-expanded','true');
   events=new AbortController();
   window.addEventListener('resize',close,{signal:events.signal});
   document.addEventListener('scroll',e=>{if(e.target!==popup)close();},{capture:true,signal:events.signal});
  }
  const r=input.getBoundingClientRect(),below=innerHeight-r.bottom-8,above=r.top-8;
  const up=below<170&&above>below,width=Math.min(innerWidth-16,Math.max(toggle?144:250,r.width));
  Object.assign(popup.style,{width:width+'px',maxHeight:Math.min(260,Math.max(60,up?above:below))+'px',
   left:Math.min(innerWidth-width-8,Math.max(8,r.right-width))+'px',
   top:up?'auto':r.bottom+3+'px',bottom:up?innerHeight-r.top+3+'px':'auto'});
 };
 if(toggle){
  toggle.setAttribute('aria-controls',popup.id);
  toggle.setAttribute('aria-expanded','false');
  toggle.onpointerdown=e=>e.preventDefault();
  toggle.onclick=()=>{
   if(input.disabled||input.readOnly)return;
   input.focus({preventScroll:true});
   if(popup.isConnected&&showingAll)close();else show(true);
  };
 }
 input.addEventListener('input',()=>{
  if(toggle&&!input.value.trim())close();
  else show();
 });
 input.addEventListener('click',()=>show(!!toggle));
 input.addEventListener('blur',close);
 input.addEventListener('keydown',e=>{
  if(e.isComposing)return;
  if(!popup.isConnected){if(e.key==='ArrowDown'){e.preventDefault();e.stopPropagation();show(!!toggle);}return;}
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return;}
  if(e.key==='Enter'){
   if(picker&&selected<0){
    selected=picker.defaultIndex;
    if(selected<0&&!picker.hasSelection()){
     e.preventDefault();e.stopPropagation();
     $('report-error').textContent='اختر الحساب من النتائج بالأسهم أو بالضغط عليه';
     return;
    }
   }
   if(selected>=0){e.preventDefault();e.stopPropagation();select(popup.children[selected]);}
   else close();
   return;
  }
  if(!['ArrowDown','ArrowUp'].includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  popup.children[selected]?.setAttribute('aria-selected','false');
  selected=e.key==='ArrowDown'?Math.min(selected+1,popup.children.length-1):Math.max(0,selected-1);
  const current=popup.children[selected];current.setAttribute('aria-selected','true');
  input.setAttribute('aria-activedescendant',current.id);current.scrollIntoView({block:'nearest'});
 });
}
let ahmedSuggestionId=0;
function attachGuardianRelation(input){
 input.placeholder='ولي أمر';
 input.title='صلة القرابة · إذا تركتها فارغة تُحفظ «ولي أمر»';
 input.maxLength=200;
 input.setAttribute('list','guardian-relations');
 if(!HTMLElement.prototype.showPopover)return;
 const box=document.createElement('span'),toggle=document.createElement('button');
 box.className='guardian-relation-box';
 toggle.type='button';toggle.tabIndex=-1;
 toggle.setAttribute('aria-label','عرض صلات القرابة');
 toggle.setAttribute('aria-haspopup','listbox');
 input.replaceWith(box);box.append(input,toggle);
 attachAhmedSuggestions(input,null,null,toggle);
}
for(const id of ['enrollment-bus-search','exam-room-name'])attachAhmedSuggestions($(id));
attachGuardianRelation($('student-relationship'));

/* Keep the original account select as the source of IDs and as the native fallback. */
const reportAccountPicker=(()=>{
 const select=$('report-account'),label=select.closest('label');
 const input=document.createElement('input'),enhanced=!!HTMLElement.prototype.showPopover;
 input.id='report-account-search';
 input.placeholder='ابحث باسم الحساب أو رقمه';
 input.setAttribute('aria-describedby','report-error');
 input.spellcheck=false;
 input.hidden=input.disabled=true;
 select.after(input);
 const clearResult=()=>{
  ++reportRequest;
  $('report-error').textContent='';
  $('report-result').replaceChildren();
 };
 let accounts=[];
 const sync=()=>{
  input.value=select.value?select.selectedOptions[0].textContent:'';
  input.setCustomValidity('');
 };
 const picker={
  defaultIndex:-1,
  hasSelection:()=>!!select.value,
  matches(query){
   const q=select.value?'':query,words=q.split(' ');
   const matches=q?accounts.filter(a=>words.every(word=>a.code.startsWith(word)||a.name.includes(word))):accounts;
   const exact=q?matches.findIndex(a=>a.code===q):-1;
   if(exact>0)matches.unshift(...matches.splice(exact,1));
   picker.defaultIndex=q&&(matches.length===1||exact>=0)?0:-1;
   $('report-error').textContent=matches.length?'':'لا توجد حسابات مطابقة';
   return matches;
  },
  choose(id){
   select.value=id;
   select.dispatchEvent(new Event('change',{bubbles:true}));
   input.select();
  },
  reload(){
   accounts=chartData.accounts.map(({id,code,name})=>({
    id,label:code+' — '+name,code:ahmedFilter(code),name:ahmedFilter(name)
   }));
   clearResult();
   sync();
  },
  setMode(statement){
   const active=statement&&enhanced;
   select.required=statement;
   select.disabled=select.hidden=active;
   input.disabled=input.hidden=!active;
   input.required=active;
   label.htmlFor=active?input.id:select.id;
   if(select.options[0])select.options[0].textContent=statement?'اختر الحساب لعرض كشفه':'ميزان المراجعة — جميع الحسابات';
  }
 };
 select.addEventListener('change',()=>{clearResult();sync();});
 input.addEventListener('click',()=>{if(select.value)input.select();});
 input.addEventListener('input',()=>{
  select.value='';
  clearResult();
  input.setCustomValidity('اختر الحساب من نتائج البحث');
 });
 attachAhmedSuggestions(input,null,picker);
 return picker;
})();
