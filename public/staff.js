'use strict';
globalThis.renderStaffDirectory=async function(){
 const host=$('system-overview'),root=document.createElement('div');
 const url='/api/schools/'+actor.schoolId+'/staff';
 root.id='staff-register';
 host.replaceChildren(root);
 root.innerHTML=`<header><h2>سجل الموظفين</h2><span></span><button type="button" class="primary">إضافة موظف</button></header>
 <form class="ahmed-tools">
  <label>البحث<input type="search" name="query" autocomplete="off" placeholder="الاسم أو الرقم أو المسمى"></label>
  <label>الفئة<select name="category"><option value="">جميع الفئات</option></select></label>
  <label>القسم<select name="department"><option value="">الكل</option><option value="boys">البنين</option><option value="girls">البنات</option><option value="both">البنين والبنات</option></select></label>
  <label>الحالة<select name="state"><option value="">الكل</option><option value="1" selected>نشط</option><option value="0">غير نشط</option></select></label>
  <button type="reset" class="secondary">مسح الفلاتر</button>
 </form>
 <div role="status" aria-live="polite">جارٍ تحميل السجل…</div>
 <div class="ahmed-table" tabindex="0" aria-label="سجل الموظفين">
  <table><colgroup></colgroup><thead><tr></tr></thead><tbody></tbody></table>
 </div>
 <dialog aria-labelledby="staff-title"><form>
  <h2 id="staff-title"></h2><p>حفظ بيانات الموظف لا ينشئ حساب دخول. يمكنك إنشاؤه للمعلم من السجل.</p>
  <div class="ahmed-tools">
   <label>الاسم الكامل<input required name="name" maxlength="180"></label>
   <label>الفئة<input name="category" required maxlength="65" list="staff-categories"><datalist id="staff-categories"></datalist></label>
   <label>القسم<select name="department" required><option value="">اختر القسم</option><option value="boys">البنين</option><option value="girls">البنات</option><option value="both">البنين والبنات</option></select></label>
   <label>الحالة<select name="state"><option value="1">نشط</option><option value="0">غير نشط</option></select></label>
   <label>الرقم الوظيفي<input name="employeeCode" maxlength="45"></label>
   <label>المادة أو المسمى الوظيفي<input name="jobTitle" maxlength="150"></label>
   <label>رقم الجوال<input name="phone" type="tel" maxlength="40" dir="ltr"></label>
  </div>
  <p role="alert"></p><div class="ahmed-tools"><button class="primary" type="submit">حفظ</button><button class="secondary" type="button">إلغاء</button></div>
 </form></dialog>
 <dialog id="staff-account" aria-labelledby="staff-account-title">
  <h2 id="staff-account-title">إنشاء حساب معلم</h2>
  <strong id="staff-account-name"></strong>
  <p id="staff-account-details"></p>
  <p id="staff-account-hint"></p>
  <dl hidden>
   <dt>رقم المستخدم</dt><dd dir="ltr"></dd>
   <dt>كلمة المرور المؤقتة</dt><dd dir="ltr"></dd>
  </dl>
  <p role="alert"></p>
  <footer class="ahmed-tools">
   <button type="button" class="primary">إنشاء وربط الحساب</button>
   <button type="button" class="secondary">إلغاء</button>
  </footer>
 </dialog>`;
 const filters=root.querySelector('form'),{query,category,department,state}=filters.elements;
 const defaultState=state.value;
 const count=root.querySelector('[role=status]'),body=root.querySelector('tbody'),scroll=body.closest('.ahmed-table');
 const dialog=root.querySelector('dialog'),edit=dialog.querySelector('form'),alert=dialog.querySelector('[role=alert]');
 const add=root.querySelector('header button'),save=edit.querySelector('[type=submit]');
 const categories=edit.querySelector('datalist');
 attachAhmedSuggestions(edit.elements.category,()=>Array.from(categories.options,o=>o.value));
 const active=()=>root.isConnected&&schoolPage==='system-overview'&&actor?.schoolId&&url==='/api/schools/'+actor.schoolId+'/staff';
 let current=null,rows=[],branchId=null;
 add.disabled=true;
 function open(row){
  current=row;
  edit.reset();
  alert.textContent='';
  dialog.querySelector('h2').textContent=row?'تعديل بيانات الموظف':'إضافة موظف';
  if(row){
   for(const k of ['name','category','department','employeeCode','jobTitle','phone'])edit.elements[k].value=row[k];
   edit.elements.state.value=row.active?'1':'0';
  }
  dialog.showModal();edit.elements.namedItem('name').focus();
 }
 const section=r=>({boys:'البنين',girls:'البنات',both:'البنين والبنات'})[r.department];
 const account=root.querySelector('#staff-account'),create=account.querySelector('.primary'),cancel=account.querySelector('.secondary');
 const result=account.querySelector('dl'),[number,password]=result.querySelectorAll('dd');
 const hint=account.querySelector('#staff-account-hint'),error=account.querySelector('[role=alert]');
 const title=account.querySelector('h2');
 let target=null;
 function confirmAccount(r){
  target=r;
  title.textContent='إنشاء حساب معلم';
  account.querySelector('strong').textContent=r.name;
  account.querySelector('#staff-account-details').textContent='موظف رقم '+r.number+' · '+section(r)+' · '+root.querySelector('header span').textContent;
  hint.textContent='سيُنشأ رقم مستخدم تلقائيًا. سيظهر للمعلم ما أُسند إليه فقط، وتتحدث صلاحياته مع تكليفاته. إذا كان لديه حساب سابق فاربطه من «صفوف المعلمين وموادهم».';
  error.textContent='';
  result.hidden=true;create.hidden=false;cancel.textContent='إلغاء';
  account.showModal();cancel.focus();
 }
 cancel.onclick=()=>account.close();
 account.oncancel=e=>{if(create.disabled)e.preventDefault();};
 account.onclose=()=>{password.textContent=number.textContent='';target=null;};
 create.onclick=async()=>{
  if(create.disabled||!target||!active())return;
  const row=target;
  create.disabled=cancel.disabled=true;
  create.textContent='جارٍ الإنشاء…';error.textContent='';
  try{
   const data=await api(url+'/teacher-account',{method:'POST',body:{staffId:row.id,revision:row.revision,branchId}});
   if(!active()||!account.open)return;
   title.textContent='تم إنشاء الحساب وربطه';
   number.textContent=data.userNumber;password.textContent=data.temporaryPassword;
   result.hidden=false;create.hidden=true;cancel.textContent='إغلاق';
   hint.textContent='احفظ بيانات الدخول وسلّمها للمعلم فقط. ستختفي كلمة المرور عند الإغلاق، ويجب تغييرها عند أول دخول.';
   Object.assign(row,{linked:true,canCreateLogin:false,loginNumber:data.userNumber,loginActive:true});
   target=null;render();
  }catch(e){
   error.textContent=e.message;
   if(active())await load();
   if(!rows.some(r=>r.id===row.id&&r.canCreateLogin&&r.revision===row.revision))create.hidden=true;
  }finally{
   create.disabled=cancel.disabled=false;create.textContent='إنشاء وربط الحساب';
   if(account.open)cancel.focus();
  }
 };
 const table=body.closest('table'),group=table.querySelector('colgroup'),head=table.tHead.rows[0];
 const button=columnsButton.cloneNode(true);
 button.id='staff-columns';button.hidden=false;button.setAttribute('aria-expanded','false');
 button.title='إظهار وإخفاء الأعمدة وترتيبها وتغيير عرضها';
 add.after(button);
 const catalog=[
  ['number','م',48],['name','الاسم الكامل',matchMedia('(max-width:700px)').matches?166:235],
  ['login','حساب الدخول',116],
  ['category','الفئة',85],['department','القسم',106],['active','الحالة',88],['edit','تعديل',74],
  ['employeeCode','الرقم الوظيفي',112],['jobTitle','المادة أو المسمى الوظيفي',187],['phone','الجوال',122]
 ];
 let columns=[];
 const context={
  mode:'staff',button,catalog,key:()=>['staff-columns-v1',actor?.schoolId,actor?.id].join(':'),
  resize(key,px){
   const index=columns.findIndex(c=>c[0]===key);
   group.children[index].style.width=px+'px';
   table.style.width=columns.reduce((sum,c)=>sum+c[2],0)+'px';
  },
  apply(){
   if(!active())return;
   columns=visibleStudentColumns(catalog,context);
   group.replaceChildren(...columns.map(()=>document.createElement('col')));
   head.replaceChildren(...columns.map(([key,label],index)=>{
    const th=document.createElement('th');
    th.scope='col';th.dataset.key=key;th.textContent=label;
    attachStudentColumnResize(th,index,columns,table,group,context);
    return th;
   }));
   render();
  }
 };
 button.onclick=()=>columnContext===context?closeStudentColumns(true):openStudentColumns(undefined,undefined,context);
 head.oncontextmenu=e=>{e.preventDefault();openStudentColumns(e.clientX,e.clientY,context);};
 function render(){
  const matches=ahmedMatcher(query.value);
  const visible=rows.filter(r=>(!category.value||r.category===category.value)&&(!department.value||r.department==='both'||r.department===department.value)&&
   (!state.value||Number(state.value)===Number(r.active))&&matches(r.name,r.phone,r.employeeCode,r.jobTitle,r.category,r.number,r.loginNumber||''));
  const n=visible.filter(r=>r.active).length;
  count.textContent=visible.length?'المعروض '+visible.length+' من '+rows.length+'   ·   نشط '+n+'   ·   غير نشط '+(visible.length-n):
   rows.length?'لا توجد نتائج مطابقة.':'لا يوجد موظفون مسجلون في هذا الفرع.';
  body.replaceChildren(...visible.map(r=>{
   const tr=document.createElement('tr');
   for(const [key] of columns){
    const td=tr.insertCell();td.dataset.key=key;
    if(key==='active'){
     const badge=document.createElement('span');badge.className=r.active?'on':'off';badge.textContent=r.active?'نشط':'غير نشط';
     td.append(badge);
    }else if(key==='login'){
     if(r.linked){
      const badge=document.createElement('span');badge.className=r.loginActive?'on':'off';
      badge.textContent=(r.loginNumber||'مرتبط')+(r.loginActive?'':' · موقوف');td.append(badge);
     }else if(r.canCreateLogin){
      const action=document.createElement('button');
      action.type='button';action.className='primary';action.textContent='إنشاء حساب';
      action.setAttribute('aria-label','إنشاء حساب دخول للمعلم '+r.name);
      action.onclick=()=>confirmAccount(r);td.append(action);
     }else td.textContent='—';
    }else if(key==='edit'){
     const action=document.createElement('button');
     action.type='button';action.className='secondary';action.textContent='تعديل';action.setAttribute('aria-label','تعديل '+r.name);
     action.onclick=()=>open(r);td.append(action);
    }else{
     td.textContent=key==='department'?section(r):r[key]||'—';
     if(key==='phone')td.dir='ltr';
    }
   }
   return tr;
  }));
 }
 async function load(){
  try{
   const data=await api(url);if(!active())return;
   branchId=data.branchId;rows=data.rows;
   root.querySelector('header span').textContent=data.branch;
   const selected=category.value;
   const types=[...new Set(rows.map(r=>r.category))].sort((a,b)=>a.localeCompare(b,'ar'));
   category.replaceChildren(new Option('جميع الفئات',''),...types.map(v=>new Option(v,v)));
   if(types.includes(selected))category.value=selected;
   categories.replaceChildren(...types.map(v=>new Option(v,v)));
   context.apply();add.disabled=false;
  }catch(e){if(active())count.textContent=e.message;}
 }
 filters.onsubmit=e=>e.preventDefault();
 filters.oninput=()=>{scroll.scrollTop=0;render();};
 filters.onreset=e=>{
  e.preventDefault();
  query.value=category.value=department.value='';
  state.value=defaultState;
  scroll.scrollTop=scroll.scrollLeft=0;render();
 };
 add.onclick=()=>open(null);
 edit.querySelector('[type=button]').onclick=()=>dialog.close();
 edit.onsubmit=async e=>{
  e.preventDefault();if(save.disabled||!active())return;
  const data=Object.fromEntries(new FormData(edit));data.active=data.state==='1';delete data.state;
  data.branchId=branchId;
  if(current){data.id=current.id;data.revision=current.revision;}
  save.disabled=true;
  try{
   await api(url,{method:'POST',body:data});
   dialog.close();if(active())await load();
  }catch(err){alert.textContent=err.message;}
  finally{save.disabled=false;}
 };
 await load();
};
