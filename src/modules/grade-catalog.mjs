import {randomUUID} from 'node:crypto';
import {actorFor,requireRole,requireSchool} from '../core/access.mjs';
import {DomainError} from '../core/errors.mjs';
import {transaction} from '../core/database.mjs';
import {gradeDefinitions} from '../core/grade-names.mjs';
const fail=message=>{throw new DomainError('INVALID_INPUT',message);};
function context(db,uid,sid){const actor=actorFor(db,uid);requireRole(actor,['school_admin','platform_owner']);requireSchool(actor,sid);const school=db.prepare('SELECT profile_json FROM schools WHERE id=?').get(sid);if(!school)fail('المدرسة غير متاحة');return {actor,profile:JSON.parse(school.profile_json)};}
export function gradeCatalog(db,uid,sid){const {profile}=context(db,uid,sid),stored=profile.gradeCatalog;return {revision:stored?.revision||0,rows:gradeDefinitions.map(row=>({...row,name:stored?.names?.[row.code]||row.name})),names:stored?.names||{}};}
export function saveGradeCatalog(db,uid,sid,input){return transaction(db,()=>{
 const {actor,profile}=context(db,uid,sid),current=gradeCatalog(db,uid,sid);
 if(!Number.isInteger(input.revision)||input.revision!==current.revision)fail('تغيرت مسميات الصفوف من نافذة أخرى؛ أعد تحميل القائمة قبل الحفظ');
 if(!Array.isArray(input.rows)||input.rows.length!==gradeDefinitions.length)fail('يجب حفظ جميع الصفوف دون إضافة أو حذف');
 const seen=new Set(),namesSeen=new Set(),rows=[];
 for(const row of input.rows){
  if(!row||Object.keys(row).some(k=>!['code','name'].includes(k))||!gradeDefinitions.some(g=>g.code===row.code)||seen.has(row.code))fail('رموز الصفوف ثابتة ولا يمكن تعديلها أو تكرارها');
  if(typeof row.name!=='string'||!row.name.trim()||row.name.trim().length>80||/[<>\p{Cc}]/u.test(row.name))fail('اكتب اسم صف واضحًا من 1 إلى 80 حرفًا دون أسطر أو علامات HTML');
  const name=row.name.trim(),key=name.normalize('NFKC');if(namesSeen.has(key))fail('اسم الصف مكرر؛ اختر اسمًا مميزًا لكل صف');
  seen.add(row.code);namesSeen.add(key);rows.push({code:row.code,name});
 }
 const changed=rows.filter(r=>current.rows.find(c=>c.code===r.code).name!==r.name);if(!changed.length)return current;
 const active=db.prepare("SELECT a.* FROM academic_sections a JOIN school_periods p ON p.id=a.period_id WHERE a.school_id=? AND p.state='active' AND p.kind='academic'").all(sid);
 const updates=new Map(changed.map(r=>[r.code,r.name])),keys=new Set();
 for(const section of active){const key=JSON.stringify([section.branch_id,section.period_id,updates.get(section.grade_code)||section.grade_name,section.section_name]);if(keys.has(key))fail('المسمى الجديد يتعارض مع صف وشعبة مسجلين؛ اختر مسمى مختلفًا');keys.add(key);}
 const names=Object.fromEntries(rows.filter(r=>r.name!==gradeDefinitions.find(g=>g.code===r.code).name).map(r=>[r.code,r.name]));
 profile.gradeCatalog={names,revision:current.revision+1};
 db.prepare('UPDATE schools SET profile_json=? WHERE id=?').run(JSON.stringify(profile),sid);
 // Rename only the display field of existing active-year sections; IDs, codes,
 // enrollments, subject plans, marks and archived documents stay unchanged.
 for(const section of active.filter(s=>updates.has(s.grade_code)))db.prepare('UPDATE academic_sections SET grade_name=? WHERE id=?').run('__rename_'+randomUUID(),section.id);
 for(const row of changed)db.prepare("UPDATE academic_sections SET grade_name=? WHERE school_id=? AND grade_code=? AND period_id IN(SELECT id FROM school_periods WHERE school_id=? AND state='active' AND kind='academic')").run(row.name,sid,row.code,sid);
 db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,null,actor.id,'academic.grade_names.saved',sid,JSON.stringify({changes:changed.map(r=>({code:r.code,before:current.rows.find(c=>c.code===r.code).name,after:r.name}))}),new Date().toISOString());
 return gradeCatalog(db,uid,sid);
});}
