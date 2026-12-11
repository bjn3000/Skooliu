import {yearEndTemplates,subjectKey,preparatoryOptionalSubjects} from './year-end-certificates.mjs';

const number=value=>value===null||value===undefined||String(value).trim()===''?null:Number.isFinite(Number(value))?Number(value):null;
// Project the original source onto the newly approved template. Never update an archive version here.
export function preparePreparatorySnapshot(snapshot){
 const c=snapshot.certificates?.[0];if(String(c?.student?.gradeKey)!=='0')return snapshot;
 const source=c.template==='preparatory'?c.rows:(snapshot.source?.allSubjectRows||c.rows||[]);
 const slots=yearEndTemplates.preparatory,issues=[];
 const rows=slots.map(name=>{
  const matches=source.filter(r=>subjectKey(r.name)===subjectKey(name));
  if(matches.length>1)issues.push('تكرار المادة: '+name);
  const r=matches[0];if(!r)return {name,active:false,first:null,second:null,total:null,twenty:null};
  const values={first:number(r.first),second:number(r.second),total:number(r.total),twenty:number(r.twenty)};
  // Legacy Excel formulas emitted zero totals even when both term inputs were blank.
  // Treat that empty optional subject as absent, while preserving an entered zero in either term.
  const optionalAbsent=preparatoryOptionalSubjects.includes(name)&&values.first===null&&values.second===null&&(values.total===null||(values.total===0&&!String(r.totalWords||'').trim()));
  if(optionalAbsent)return {...r,name,active:false,first:null,second:null,total:null,twenty:null,firstWords:'',secondWords:'',totalWords:'',twentyWords:''};
  const active=c.template==='preparatory'?r.active:Object.values(values).some(v=>v!==null);
  return {...r,name,...values,active};
 });
 for(const r of source)if(!slots.some(n=>subjectKey(n)===subjectKey(r.name))&&['first','second','total'].some(k=>number(r[k])!==null&&number(r[k])!==0))issues.push('مادة ذات درجات خارج القالب: '+r.name);
 const active=rows.filter(r=>r.active);
 if(!active.length)issues.push('درجات المواد غير مدخلة');
 for(const r of active){
  if(['first','second','total'].some(k=>r[k]===null))issues.push('درجات ناقصة: '+r.name);
  else if(r.first<0||r.first>50||r.second<0||r.second>50||r.total<0||r.total>100)issues.push('درجة خارج الحد: '+r.name);
  else if(Math.abs(r.first+r.second-r.total)>.001)issues.push('مجموع الحصتين لا يطابق محصلة المادة: '+r.name);
 }
 const total=number(c.total),percentage=number(c.percentage);
 if(total===null)issues.push('المجموع العام غير مدخل');
 else if(active.every(r=>r.total!==null)&&Math.abs(active.reduce((n,r)=>n+r.total,0)-total)>.001)issues.push('المجموع المحفوظ لا يساوي مجموع المواد');
 if(percentage===null)issues.push('النسبة غير مدخلة');else if(percentage<0||percentage>100)issues.push('النسبة خارج الحد');
 if(!String(c.result||'').trim())issues.push('النتيجة غير مدخلة');
 c.template='preparatory';c.rows=rows;c.readinessIssues=issues;c.complete=issues.length===0;
 snapshot.warnings=(snapshot.warnings||[]).filter(w=>!w.includes('لا يتوفر قالب شهادة معتمد لهذا الصف')&&!w.includes('التربية الفنية والبدنية غير موجودتين'));
 return snapshot;
}
