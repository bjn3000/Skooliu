'use strict';
let archiveReadinessMode='all',archiveReadinessField='',archiveActivity='active';
const beforeReadinessGrid=renderArchiveEditGrid;
renderArchiveEditGrid=function(data){
 const scoped=data.rows.filter(r=>archiveActivity==='all'||(archiveActivity==='active'?r.active===true:archiveActivity==='inactive'?r.active===false:r.active===null||r.active===undefined));
 const counts=new Map();for(const row of scoped)for(const field of row.missingRequired||[]){const old=counts.get(field.key)||{...field,count:0};old.count++;counts.set(field.key,old);}
 if(archiveReadinessField&&!counts.has(archiveReadinessField))archiveReadinessField='';
 const rows=scoped.filter(r=>(archiveReadinessMode==='all'||(archiveReadinessMode==='ready'?r.printable:archiveReadinessMode==='fields'?r.missingRequired?.length:!r.printable&&!r.missingRequired?.length))&&(!archiveReadinessField||r.missingRequired?.some(f=>f.key===archiveReadinessField)));
 beforeReadinessGrid({...data,rows,total:rows.length});
 const summary=document.createElement('section');summary.className='archive-readiness';summary.setAttribute('aria-label','جاهزية الشهادات');
 const ready=scoped.filter(r=>r.printable).length;
 summary.innerHTML='<div class="archive-readiness-row">'+recordsField('الحالة','<select id="archive-activity">'+recordsOptions({active:'نشط',inactive:'غير نشط',all:'الجميع',unknown:'غير محدد'},archiveActivity)+'</select>')+recordsField('عرض','<select id="archive-readiness-mode">'+recordsOptions({all:'جميع السجلات',ready:'جاهزة للطباعة',fields:'حقول إلزامية ناقصة',assessment:'تحتاج مراجعة القالب أو النتائج'},archiveReadinessMode)+'</select>')+recordsField('حقل ناقص','<select id="archive-readiness-field"><option value="">جميع الحقول</option>'+[...counts.values()].sort((a,b)=>b.count-a.count).map(f=>'<option value="'+recordsEscape(f.key)+'"'+(f.key===archiveReadinessField?' selected':'')+'>'+recordsEscape(f.label)+' ('+f.count+')</option>').join('')+'</select>')+'<strong>'+ready+' جاهزة من '+scoped.length+' — المعروض '+rows.length+'</strong></div><details><summary>عدد السجلات الناقصة لكل حقل</summary><p>'+([...counts.values()].map(f=>recordsEscape(f.label)+': '+f.count).join(' — ')||'الحقول الإلزامية مكتملة ضمن البحث.')+'</p><p>هذا فحص للاكتمال وفق إعدادات النجمة. القيم غير المعروفة لا تُستكمل تلقائيًا؛ التصحيح ينشئ نسخة جديدة ويحتفظ بالأصل.</p></details>';
 $('archive-list').prepend(summary);$('archive-activity').onchange=e=>{archiveActivity=e.target.value;renderArchiveEditGrid(data);};$('archive-readiness-mode').onchange=e=>{archiveReadinessMode=e.target.value;renderArchiveEditGrid(data);};$('archive-readiness-field').onchange=e=>{archiveReadinessField=e.target.value;renderArchiveEditGrid(data);};
};
