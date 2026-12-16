import {randomUUID} from 'node:crypto';
import {actorFor,requireRole,requireSchool} from '../core/access.mjs';
import {transaction} from '../core/database.mjs';
import {DomainError} from '../core/errors.mjs';
import {cleanDesign} from '../../public/certificate-design-model.mjs';
const fail=m=>{throw new DomainError('INVALID_INPUT',m);};
const get=(db,key)=>{const row=db.prepare('SELECT value FROM platform_settings WHERE key=?').get(key);return row?JSON.parse(row.value):null;};
function put(db,key,value){db.prepare('INSERT INTO platform_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,JSON.stringify(value));}
function audit(db,uid,sid,action,details){db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,null,uid,action,sid||'platform-branding',JSON.stringify(details),new Date().toISOString());}
export function platformBranding(db){return get(db,'platform_branding')||{ar:'سكوليو — منصة إدارة المدارس السحابية',en:'Skooliu — Cloud School Management Platform',revision:0};}
export function savePlatformBranding(db,uid,input){requireRole(actorFor(db,uid),['platform_owner']);return transaction(db,()=>{const old=platformBranding(db);if(input.revision!==old.revision)fail('تغير نص المنصة؛ أعد تحميل الإعداد');for(const k of ['ar','en'])if(typeof input[k]!=='string'||!input[k].trim()||input[k].trim().length>160)fail('أدخل عبارتين لا تتجاوز كل منهما ١٦٠ حرفًا');const next={ar:input.ar.trim(),en:input.en.trim(),revision:old.revision+1};put(db,'platform_branding',next);audit(db,uid,null,'platform.branding.saved',{before:old,after:next});return next;});}
function designKey(sid,kind){
 if(kind==='monthly')return 'certificate_design:'+sid;
 if(kind==='mid')return 'certificate_design:mid:'+sid;
 fail('نوع تصميم الشهادة غير متاح');
}
export function readCertificateDesign(db,sid,kind='monthly'){
 return get(db,designKey(sid,kind))||{revision:0,draft:{parts:{}},published:{parts:{}},previous:null};
}
export function certificateDesignSettings(db,uid,sid,kind='monthly'){const a=actorFor(db,uid);requireSchool(a,sid);requireRole(a,['school_admin','platform_owner']);const school=db.prepare('SELECT name,logo,profile_json FROM schools WHERE id=? AND active=1').get(sid);if(!school)fail('المدرسة غير متاحة');return {kind,...readCertificateDesign(db,sid,kind),school:{name:school.name,logo:school.logo,profile:JSON.parse(school.profile_json)},branding:platformBranding(db)};}
export function saveCertificateDesign(db,uid,sid,input){const {kind='monthly'}=input;certificateDesignSettings(db,uid,sid,kind);return transaction(db,()=>{const old=readCertificateDesign(db,sid,kind);if(input.revision!==old.revision)fail('تغير التصميم في جلسة أخرى؛ أغلق المصمم وافتحه مجددًا');const next={...old,revision:old.revision+1};
 if(input.action==='restore'){if(!old.previous)fail('لا توجد نسخة معتمدة سابقة');next.published=old.previous;next.previous=old.published;next.draft=next.published;}
 else if(['draft','publish'].includes(input.action)){if(!input.design)fail('أرسل إعدادات التصميم');let design;try{design=cleanDesign(input.design);}catch(e){fail(e.message);}next.draft=design;if(input.action==='publish'){next.previous=old.published;next.published=design;}}
 else fail('إجراء التصميم غير صحيح');
 put(db,designKey(sid,kind),next);audit(db,uid,sid,'certificate.design.'+input.action,{kind,revision:next.revision,before:old.published,after:next.published});return certificateDesignSettings(db,uid,sid,kind);
 });}
