let certificateTeacherData=null;
function renderCertificateTeachers(data){
 certificateTeacherData=data;const table=document.createElement('table');table.className='certificate-student-table';
 const head=table.createTHead().insertRow();for(const title of ['الصف','الشعبة','اسم مربي الصف']){const th=document.createElement('th');th.textContent=title;head.append(th);}
 const body=table.createTBody();
 for(const entry of data.rows){const row=body.insertRow();row.insertCell().textContent=classLabels.grade(entry.grade);row.insertCell().textContent=classLabels.section(entry.section);const input=document.createElement('input');input.value=entry.teacherName;input.maxLength=200;input.dataset.sectionId=entry.sectionId;input.setAttribute('aria-label','مربي '+classLabels.grade(entry.grade)+' '+classLabels.section(entry.section));row.insertCell().append(input);}
 $('certificate-teachers-table').replaceChildren(table);$('certificate-teachers-save').disabled=!data.rows.length;
}
$('certificate-teachers-open').onclick=async()=>{
 $('certificate-teachers-panel').hidden=false;$('certificate-teachers-message').textContent='جارٍ تحميل الأسماء…';$('certificate-teachers-save').disabled=true;certificateTeacherData=null;$('certificate-teachers-table').replaceChildren();
 try{renderCertificateTeachers(await api(directoryPath('certificate-teachers')));$('certificate-teachers-message').textContent='';}catch(e){$('certificate-teachers-message').textContent=e.message;}
};
$('certificate-teachers-close').onclick=()=>{$('certificate-teachers-panel').hidden=true;};
$('certificate-teachers-save').onclick=async()=>{
 if(!certificateTeacherData)return;$('certificate-teachers-save').disabled=true;
 try{const rows=[...$('certificate-teachers-table').querySelectorAll('input')].map(el=>{const old=certificateTeacherData.rows.find(r=>r.sectionId===el.dataset.sectionId);return {sectionId:old.sectionId,revision:old.revision,teacherName:el.value};});
 renderCertificateTeachers(await api(directoryPath('certificate-teachers'),{method:'POST',body:{rows}}));invalidateCertificatePreview();$('certificate-teachers-message').textContent='تم حفظ الأسماء. أعد المعاينة لتظهر على الشهادات.';
 }catch(e){$('certificate-teachers-message').textContent=e.message;}finally{$('certificate-teachers-save').disabled=!certificateTeacherData?.rows.length;}
};
