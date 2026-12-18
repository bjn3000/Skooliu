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
  <label>القسم<select name="department"><option value="">الكل</option><option value="boys">البنين</option><option value="girls">البنات</option></select></label>
  <label>الحالة<select name="state"><option value="">الكل</option><option value="1" selected>نشط</option><option value="0">غير نشط</option></select></label>
  <button type="reset" class="secondary">مسح الفلاتر</button>
 </form>
 <div role="status" aria-live="polite">جارٍ تحميل السجل…</div>
 <div class="ahmed-table" tabindex="0" aria-label="سجل الموظفين">
  <table><thead><tr><th>م</th><th>الاسم الكامل</th><th>الفئة</th><th>القسم</th><th>الحالة</th><th>تعديل</th><th>الرقم الوظيفي</th><th>المادة أو المسمى الوظيفي</th><th>الجوال</th></tr></thead><tbody></tbody></table>
 </div>
 <dialog aria-labelledby="staff-title"><form>
  <h2 id="staff-title"></h2><p>بيانات الموظف مستقلة عن حسابات الدخول.</p>
  <div class="ahmed-tools">
   <label>الاسم الكامل<input required name="name" maxlength="180"></label>
   <label>الفئة<input name="category" required maxlength="65" list="staff-categories"><datalist id="staff-categories"></datalist></label>
   <label>القسم<select name="department" required><option value="">اختر القسم</option><option value="boys">البنين</option><option value="girls">البنات</option></select></label>
   <label>الحالة<select name="state"><option value="1">نشط</option><option value="0">غير نشط</option></select></label>
   <label>الرقم الوظيفي<input name="employeeCode" maxlength="45"></label>
   <label>المادة أو المسمى الوظيفي<input name="jobTitle" maxlength="150"></label>
   <label>رقم الجوال<input name="phone" type="tel" maxlength="40" dir="ltr"></label>
  </div>
  <p role="alert"></p><div class="ahmed-tools"><button class="primary" type="submit">حفظ</button><button class="secondary" type="button">إلغاء</button></div>
 </form></dialog>`;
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
 const section=r=>r.department==='boys'?'البنين':'البنات';
 function render(){
  const matches=ahmedMatcher(query.value);
  const visible=rows.filter(r=>(!category.value||r.category===category.value)&&(!department.value||r.department===department.value)&&
   (!state.value||Number(state.value)===Number(r.active))&&matches(r.name,r.phone,r.employeeCode,r.jobTitle,r.category,r.number));
  const n=visible.filter(r=>r.active).length;
  count.textContent=visible.length?'المعروض '+visible.length+' من '+rows.length+'   ·   نشط '+n+'   ·   غير نشط '+(visible.length-n):
   rows.length?'لا توجد نتائج مطابقة.':'لا يوجد موظفون مسجلون في هذا الفرع.';
  body.replaceChildren(...visible.map(r=>{
   const tr=document.createElement('tr');
   const cell=v=>{const td=tr.insertCell();td.textContent=v||'—';return td;};
   cell(r.number);cell(r.name);cell(r.category);cell(section(r));
   const badge=document.createElement('span');badge.className=r.active?'on':'off';badge.textContent=r.active?'نشط':'غير نشط';
   tr.insertCell().append(badge);
   const button=document.createElement('button');
   button.type='button';button.className='secondary';button.textContent='تعديل';button.setAttribute('aria-label','تعديل '+r.name);
   button.onclick=()=>open(r);tr.insertCell().append(button);
   cell(r.employeeCode);cell(r.jobTitle);cell(r.phone).dir='ltr';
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
   render();add.disabled=false;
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
