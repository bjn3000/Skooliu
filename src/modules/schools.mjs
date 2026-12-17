import {subscriptionStatus} from './subscriptions.mjs';
import {initializeChart} from './accounts.mjs';
import {randomUUID} from 'node:crypto';
import {actorFor,requireRole,requireSchool} from '../core/access.mjs';
import {requiredText,DomainError,deny} from '../core/errors.mjs';
import {transaction} from '../core/database.mjs';
import {createSchool} from './organization.mjs';
const fields=['country','ministry','educationOffice','district','address','phone','email','license','licenseDate','establishedDate','governorate','principalName','districtSpecialist','districtExamHead','districtEducationDirector','governorateSpecialist','governorateExamDirector','governorateEducationDirector','generalExamDirector','attestationDirector'];
function profile(value){if(!value||typeof value!=='object'||Array.isArray(value))throw new DomainError('INVALID_INPUT','بيانات المدرسة غير صحيحة');const result={};for(const key of Object.keys(value)){if(!fields.includes(key))throw new DomainError('INVALID_INPUT','حقل غير معروف');if(typeof value[key]!=='string'||value[key].length>500)throw new DomainError('INVALID_INPUT','بيانات طويلة أو غير صحيحة');const text=value[key].trim();if(['licenseDate','establishedDate'].includes(key)&&text){const d=new Date(text+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(text)||Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==text)throw new DomainError('INVALID_INPUT','التاريخ غير صحيح');}result[key]=text;}return result;}
export function validateSchoolImage(value){
 if(value===null||value==='')return null;
 if(typeof value!=='string'||value.length>1500000)throw new DomainError('INVALID_INPUT','حجم الشعار أكبر من المسموح');
 const match=new RegExp('^data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$').exec(value);
 if(!match)throw new DomainError('INVALID_INPUT','الشعار يجب أن يكون صورة PNG أو JPEG أو WebP');
 const b=Buffer.from(match[2],'base64');
 const valid=match[1]==='png'?b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):match[1]==='jpeg'?b[0]===255&&b[1]===216&&b[2]===255:b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP';
 if(!valid||b.length>1048576)throw new DomainError('INVALID_INPUT','ملف الشعار غير صالح أو يتجاوز ميغابايت');return value;
}
function view(row){return{id:row.id,loginCode:row.login_code,tenantSlug:row.tenant_slug,name:row.name,nameEn:row.name_en,logo:row.logo,republicLogo:row.republic_logo,educationLogo:row.education_logo,active:!!row.active,createdAt:row.created_at,profile:JSON.parse(row.profile_json)};}
function schoolAudit(db,a,id,keys){db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),id,null,a.id,'school.profile_updated',id,JSON.stringify({fields:keys,actorRole:a.role,platformSupport:a.role==='platform_owner'}),new Date().toISOString());}
export function listSchools(db,actorId){
 const a=actorFor(db,actorId);
 requireRole(a,['platform_owner','school_admin','general_accountant','branch_accountant','branch_manager','deputy','student_affairs','teacher','administrative']);
 if(a.role!=='platform_owner')return db.prepare('SELECT * FROM schools WHERE id=?').all(a.school_id).map(view);
 const now=Date.now();
 const rows=db.prepare(`SELECT s.*,
   (SELECT count(*) FROM branches WHERE school_id=s.id AND active=1) branch_count,
   (SELECT count(*) FROM users WHERE school_id=s.id AND active=1) user_count,
   (SELECT count(*) FROM students WHERE school_id=s.id AND active=1) student_count,
   (SELECT max(created_at) FROM audit_events WHERE school_id=s.id) last_activity
   FROM schools s ORDER BY s.created_at DESC,s.id`).all();
 return rows.map(row=>{
   const {effectiveState,daysRemaining}=subscriptionStatus(db,row.id,now);
   return {...view(row),overview:{effectiveState,daysRemaining,branches:row.branch_count,
     students:row.student_count,users:row.user_count,lastActivity:row.last_activity}};
 });
}
export function updateSchool(db,actorId,id,changes){return transaction(db,()=>{const a=actorFor(db,actorId);requireRole(a,['platform_owner','school_admin']);requireSchool(a,id);const row=db.prepare('SELECT * FROM schools WHERE id=?').get(id);if(!row)deny();if(!changes||typeof changes!=='object'||Array.isArray(changes))throw new DomainError('INVALID_INPUT','بيانات غير صحيحة');if(Object.keys(changes).some(k=>!['name','nameEn','logo','republicLogo','educationLogo','profile'].includes(k)))throw new DomainError('INVALID_INPUT','حقل غير معروف');const identity=['name','nameEn','logo','republicLogo','educationLogo'].some(k=>Object.hasOwn(changes,k));if(identity&&a.role!=='platform_owner')deny();const next={...row};if(Object.hasOwn(changes,'name'))next.name=requiredText(changes.name,'اسم المدرسة مطلوب');if(Object.hasOwn(changes,'nameEn')){if(typeof changes.nameEn!=='string'||changes.nameEn.length>200)throw new DomainError('INVALID_INPUT','الاسم الإنجليزي غير صحيح');next.name_en=changes.nameEn.trim();}if(Object.hasOwn(changes,'logo'))next.logo=validateSchoolImage(changes.logo);if(Object.hasOwn(changes,'republicLogo'))next.republic_logo=validateSchoolImage(changes.republicLogo);if(Object.hasOwn(changes,'educationLogo'))next.education_logo=validateSchoolImage(changes.educationLogo);if(Object.hasOwn(changes,'profile'))next.profile_json=JSON.stringify({...JSON.parse(row.profile_json),...profile(changes.profile)});db.prepare('UPDATE schools SET name=?,name_en=?,logo=?,profile_json=?,republic_logo=?,education_logo=? WHERE id=?').run(next.name,next.name_en,next.logo,next.profile_json,next.republic_logo,next.education_logo,id);schoolAudit(db,a,id,Object.keys(changes));return view(next);});}
export function addSchool(db,actorId,values){return transaction(db,()=>{const a=actorFor(db,actorId);requireRole(a,['platform_owner']);const id=createSchool(db,actorId,{name:values.name});const school=updateSchool(db,actorId,id,values);initializeChart(db,actorId,id);return school;});}
