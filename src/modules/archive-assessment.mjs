import {DomainError} from '../core/errors.mjs';
const fail=m=>{throw new DomainError('INVALID_INPUT',m);};
const labels={first:'الفصل الأول',second:'الفصل الثاني',total:'المحصلة',twenty:'من عشرين',percentage:'النسبة',result:'النتيجة',ranking:'الترتيب'};
export function correctArchivedAssessment(c,input,changes){
 if(input===undefined)return;
 if(!input||input.confirmReviewed!==true||!Array.isArray(input.rows)||input.rows.length!==c.rows.length||!input.summary)fail('راجع درجات المواد والمجموع والنسبة والنتيجة واعتمد مطابقتها للوثيقة');
 const set=(target,key,value,label)=>{const before=target[key]??null;if(before===null&&value==='')return;if(before!==value){target[key]=value;changes.push({field:label,before,after:value});if(['first','second','total','twenty'].includes(key))delete target[key+'Words'];}};
 const number=(v,max)=>{if(v===null||v==='')return null;if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>max)fail('درجة أو مجموع خارج الحدود المسموحة');return v;};
 for(let i=0;i<c.rows.length;i++){const row=c.rows[i],edit=input.rows[i];if(!edit||edit.name!==row.name||typeof edit.active!=='boolean'||Object.keys(edit).some(k=>!['name','active','first','second','total','twenty'].includes(k)))fail('قائمة المواد لا تطابق قالب الشهادة');
  set(row,'active',edit.active,'احتساب '+row.name);
  for(const key of ['first','second','total','twenty'])set(row,key,number(edit[key],key==='total'?100:key==='twenty'?20:50),row.name+' — '+labels[key]);
 }
 const s=input.summary;if(Object.keys(s).some(k=>!['total','percentage','result','ranking'].includes(k)))fail('حقول المحصلة غير صحيحة');
 set(c,'total',number(s.total,c.rows.length*100),'المجموع العام');set(c,'percentage',number(s.percentage,100),'النسبة');
 for(const key of ['result','ranking']){if(typeof s[key]!=='string'||s[key].length>80)fail('النتيجة أو الترتيب غير صحيح');set(c,key,s[key].trim(),labels[key]);}
 const complete=c.total!==null&&c.percentage!==null&&!!c.result&&c.rows.some(r=>r.active)&&c.rows.filter(r=>r.active).every(r=>r.total!==null);
 set(c,'complete',complete,'اكتمال المحصلة');
}
