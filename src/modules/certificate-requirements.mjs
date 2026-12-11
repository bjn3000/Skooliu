import {randomUUID} from 'node:crypto';
import {actorFor,requireRole,requireSchool} from '../core/access.mjs';
import {DomainError} from '../core/errors.mjs';
import {transaction} from '../core/database.mjs';

const fail=message=>{throw new DomainError('INVALID_INPUT',message);};
export const certificateFields={year:'العام الدراسي الميلادي',hijriYear:'العام الدراسي الهجري',gradeKey:'الصف',section:'الشعبة',schoolNumber:'الرقم المدرسي',certificateName:'اسم الطالب',surname:'اللقب',birthDate:'تاريخ الميلاد',birthPlace:'محل الميلاد',gender:'الجنس',nationality:'الجنسية',schoolName:'اسم المدرسة',governorate:'المحافظة',district:'المديرية',principalName:'مدير المدرسة',teacherName:'مربي الصف',districtSpecialist:'مختص المديرية',districtExamHead:'رئيس قسم الاختبارات بالمديرية',districtEducationDirector:'مدير التربية بالمديرية',governorateSpecialist:'مختص المحافظة',governorateExamDirector:'مدير الاختبارات بالمحافظة',governorateEducationDirector:'مدير التربية بالمحافظة',generalExamDirector:'مدير عام الاختبارات',attestationDirector:'مدير التصديقات',attendanceDays:'عدد أيام الحضور',teacherRemarks:'ملاحظات مربي الصف',principalRemarks:'ملاحظات مدير المدرسة',guardianRemarks:'ملاحظات ولي الأمر'};
const defaults=['year','hijriYear','gradeKey','section','schoolNumber','certificateName','surname','birthDate','schoolName','governorate','district','principalName'];
const setting=sid=>'school:'+sid+':certificate-requirements';
export function certificateRequirementPolicy(db,sid){
 const row=db.prepare('SELECT value FROM platform_settings WHERE key=?').get(setting(sid));
 const base=row?JSON.parse(row.value):{required:defaults,revision:0};
 const exemption=db.prepare('SELECT value FROM platform_settings WHERE key=?').get(setting(sid)+':historical-school-number-through');
 const locked=db.prepare('SELECT value FROM platform_settings WHERE key=?').get(setting(sid)+':locked-fields');
 return {...base,lockedFields:locked?JSON.parse(locked.value):['year'],historicalSchoolNumberThrough:exemption?.value||''};
}
export function archiveCertificatePolicy(policy,yearKey){return /^\d{4}-\d{4}$/.test(yearKey||'')&&policy.historicalSchoolNumberThrough&&yearKey<=policy.historicalSchoolNumberThrough?{...policy,required:policy.required.filter(key=>key!=='schoolNumber')}:policy;}
export function setHistoricalSchoolNumberExemption(db,uid,sid,throughYear){return transaction(db,()=>{
 const actor=actorFor(db,uid);requireSchool(actor,sid);requireRole(actor,['platform_owner','school_admin']);
 if(!/^\d{4}-\d{4}$/.test(throughYear)||Number(throughYear.slice(5))!==Number(throughYear.slice(0,4))+1)fail('العام الدراسي غير صحيح');
 const key=setting(sid)+':historical-school-number-through',before=db.prepare('SELECT value FROM platform_settings WHERE key=?').get(key)?.value||'';if(before===throughYear)return;
 db.prepare('INSERT INTO platform_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,throughYear);
 db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,null,uid,'certificate.historical-number-exemption.updated',sid,JSON.stringify({before,after:throughYear,reason:'استثناء الرقم المدرسي لشهادات السنوات السابقة بناءً على طلب إدارة المدرسة؛ القيم الأصلية محفوظة'}),new Date().toISOString());
});}
export function getCertificateRequirements(db,uid,sid){
 const actor=actorFor(db,uid);requireSchool(actor,sid);requireRole(actor,['platform_owner','school_admin','branch_manager','student_affairs']);
 return {...certificateRequirementPolicy(db,sid),fields:certificateFields,locked:certificateRequirementPolicy(db,sid).lockedFields,canEdit:['platform_owner','school_admin'].includes(actor.role)};
}
export function saveCertificateRequirements(db,uid,sid,input){return transaction(db,()=>{
 const actor=actorFor(db,uid);requireSchool(actor,sid);requireRole(actor,['platform_owner','school_admin']);
 if(!Array.isArray(input.required)||new Set(input.required).size!==input.required.length||input.required.some(k=>!Object.hasOwn(certificateFields,k))||!input.required.includes('year'))fail('اختر حقولًا معروفة؛ العام الدراسي إلزامي دائمًا');
 const before=certificateRequirementPolicy(db,sid);if(before.lockedFields.some(key=>!input.required.includes(key)))fail('لا يمكن إلغاء الحقول الأساسية ذات النجمة');if(input.revision!==before.revision)fail('تغيرت إعدادات الحقول؛ أعد فتحها');
 const after={required:[...input.required],revision:before.revision+1};
 db.prepare('INSERT INTO platform_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(setting(sid),JSON.stringify(after));
 db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,null,uid,'certificate.requirements.updated',sid,JSON.stringify({before,after}),new Date().toISOString());
 return getCertificateRequirements(db,uid,sid);
});}
export function missingCertificateFields(snapshot,policy){
 const c=snapshot.certificates?.[0]||{},s=c.student||{},p=snapshot.school?.profile||{};
 return policy.required.filter(key=>{
  if(key==='schoolNumber'&&String(s.gradeKey)==='0')return false;
  const value=key==='year'||key==='hijriYear'?snapshot[key]:key==='schoolName'?snapshot.school?.name:Object.hasOwn(s,key)?s[key]:Object.hasOwn(c.annotations||{},key)?c.annotations[key]:p[key];
  return value===undefined||value===null||String(value).trim()==='';
 }).map(key=>({key,label:certificateFields[key]}));
}
export function requireCertificateFields(snapshot,policy){
 const missing=missingCertificateFields(snapshot,policy);
 if(missing.length)fail('لم تُعتمد الشهادة: '+(snapshot.certificates?.[0]?.student?.name||'')+' — أكمل الحقول الإلزامية: '+missing.map(x=>x.label).join('، '));
}
