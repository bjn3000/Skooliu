import {randomUUID,createHash,randomBytes} from 'node:crypto';
import {transaction} from '../core/database.mjs';
import {DomainError} from '../core/errors.mjs';
import {actorFor,requireRole} from '../core/access.mjs';
import {emailKey,hashPassword,digest,issueSession} from './auth.mjs';
import {initializeChart} from './accounts.mjs';
const fail=(code,message)=>{throw new DomainError(code,message);};
export const trialDays=14;
export function registrationSlug(value){const slug=String(value??'').trim().toLowerCase();if(slug.length<2||slug.length>50||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||/^(admin|www|api|mail|support|assets|static|register|login|status|alamoudi)$/.test(slug)||/^school-[0-9]+$/.test(slug))fail('INVALID_INPUT','اسم الرابط من حرفين إلى ٥٠ حرفًا إنجليزيًا أو رقمًا، ويمكن استخدام الشرطة بين الكلمات. اختر اسمًا غير محجوز.');return slug;}
export function signupThrottle(db,address,now=Date.now()) {transaction(db,()=>{db.prepare('DELETE FROM registration_limits WHERE expires_at<=?').run(now);const key=createHash('sha256').update(String(address)).digest('hex');const row=db.prepare('SELECT * FROM registration_limits WHERE key=?').get(key);if(row&&row.count>=5)fail('RATE_LIMIT','محاولات تسجيل كثيرة؛ حاول بعد ساعة.');db.prepare('INSERT INTO registration_limits VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET count=count+1').run(key,1,now+3600000);});}
export async function registerSchool(db,input,now=Date.now()){
 const allowed=['schoolName','managerName','email','phone','slug','password','confirmPassword','website'];if(Object.keys(input).some(k=>!allowed.includes(k)))fail('INVALID_INPUT','حقل تسجيل غير معروف');
 if(input.website)fail('INVALID_INPUT','تعذر إتمام التسجيل');
 const text=(key,max)=>{if(typeof input[key]!=='string'||input[key].trim().length<2||input[key].trim().length>max)fail('INVALID_INPUT','أكمل اسم المدرسة واسم المسؤول بصورة صحيحة');return input[key].trim();};
 const schoolName=text('schoolName',200),managerName=text('managerName',150),email=emailKey(input.email),slug=registrationSlug(input.slug),phone=String(input.phone??'').trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632));
 if(!/^\+?[0-9 ()-]{7,25}$/.test(phone)||phone.replace(/\D/g,'').length<7)fail('INVALID_INPUT','أدخل رقم جوال صحيحًا مع رمز الدولة');
 if(input.password!==input.confirmPassword)fail('INVALID_INPUT','كلمتا المرور غير متطابقتين');
 const unique=()=>{if(db.prepare('SELECT id FROM schools WHERE tenant_slug=?').get(slug))fail('CONFLICT','اسم رابط المدرسة مستخدم؛ اختر اسمًا آخر');if(db.prepare('SELECT user_id FROM credentials WHERE email=?').get(email))fail('CONFLICT','البريد مسجل بالفعل؛ استخدم حسابك الحالي أو بريدًا آخر');};unique();
 const hash=await hashPassword(input.password);
 return transaction(db,()=>{unique();const sid=randomUUID(),uid=randomUUID(),bid=randomUUID(),date=new Date(now).toISOString(),end=now+trialDays*86400000;
 db.prepare('INSERT INTO schools(id,name,created_at,tenant_slug,profile_json) VALUES(?,?,?,?,?)').run(sid,schoolName,date,slug,JSON.stringify({phone,email}));db.prepare('UPDATE schools SET login_code=CAST(rowid AS TEXT) WHERE id=?').run(sid);
 db.prepare('INSERT INTO branches(id,school_id,name,active,activation_note,created_at,number) VALUES(?,?,?,?,?,?,?)').run(bid,sid,'الفرع الرئيسي',1,'إنشاء المدرسة بالتسجيل',date,1);
 db.prepare('INSERT INTO users(id,school_id,name,role,created_at) VALUES(?,?,?,?,?)').run(uid,sid,managerName,'school_admin',date);
 db.prepare('INSERT INTO credentials VALUES(?,?,?)').run(uid,email,hash);
 const number=String(db.prepare('SELECT COALESCE(MAX(CAST(user_number AS INTEGER)),1000)+1 n FROM school_credentials').get().n);
 db.prepare('INSERT INTO school_credentials(user_id,school_id,user_number,password_hash,must_change) VALUES(?,?,?,?,0)').run(uid,sid,number,hash);
 db.prepare('INSERT INTO school_subscriptions(school_id,state,trial_started_at,trial_ends_at,contact_name,phone,email,revision,updated_by,updated_at,note) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(sid,'trial',now,end,managerName,phone,email,1,uid,now,'تجربة مجانية لمدة ١٤ يومًا');
 initializeChart(db,uid,sid);
 db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,null,uid,'school.self_registered',sid,JSON.stringify({slug,trialEndsAt:end}),date);
 const loginToken=randomBytes(32).toString('hex');db.prepare('INSERT INTO registration_logins VALUES(?,?,?,?)').run(digest(loginToken),uid,sid,now+15*60000);return {schoolId:sid,schoolName,slug,email,userNumber:number,trialEndsAt:end,loginToken};
 });
}
export function subscriptionStatus(db,sid,now=Date.now()){
 const s=db.prepare('SELECT * FROM school_subscriptions WHERE school_id=?').get(sid);
 if(!s)return {state:'active',effectiveState:'active',allowed:true,revision:0,trialEndsAt:null,paidUntil:null,daysRemaining:null};
 const expired=s.state==='trial'?now>=s.trial_ends_at:s.state==='active'&&s.paid_until!==null?now>=s.paid_until:false;
 const end=s.state==='trial'?s.trial_ends_at:s.paid_until;
 return {state:s.state,effectiveState:expired?'expired':s.state,allowed:s.state!=='suspended'&&!expired,revision:s.revision,trialEndsAt:s.trial_ends_at,paidUntil:s.paid_until,daysRemaining:end===null?null:Math.max(0,Math.ceil((end-now)/86400000))};
}
export function requireSubscription(db,actor,now=Date.now()) {if(actor.school_id&&!subscriptionStatus(db,actor.school_id,now).allowed)fail('SUBSCRIPTION_REQUIRED','انتهت التجربة أو توقف الاشتراك. تواصل مع إدارة المنصة لتفعيل اشتراك المدرسة؛ بياناتك محفوظة.');}
export function listSubscriptions(db,uid,now=Date.now()){requireRole(actorFor(db,uid),['platform_owner']);return db.prepare('SELECT s.id,s.name,s.tenant_slug,p.contact_name,p.phone,p.email,p.note,p.updated_at FROM schools s LEFT JOIN school_subscriptions p ON p.school_id=s.id ORDER BY s.created_at DESC,s.id').all().map(s=>({...s,...subscriptionStatus(db,s.id,now)}));}
export function saveSubscription(db,uid,sid,input,now=Date.now()){return transaction(db,()=>{const actor=actorFor(db,uid);requireRole(actor,['platform_owner']);if(!db.prepare('SELECT id FROM schools WHERE id=?').get(sid))fail('NOT_FOUND','المدرسة غير موجودة');if(Object.keys(input).some(k=>!['state','paidUntil','note','revision'].includes(k))||!['active','suspended'].includes(input.state))fail('INVALID_INPUT','حالة الاشتراك غير صحيحة');const before=subscriptionStatus(db,sid,now);if(!Number.isInteger(input.revision)||input.revision!==before.revision)fail('CONFLICT','تغير الاشتراك؛ حدّث القائمة ثم أعد المحاولة');if(typeof input.note!=='string'||input.note.trim().length<3||input.note.length>500)fail('INVALID_INPUT','اكتب مرجع السداد أو سبب تغيير الحالة');const until=input.paidUntil??null;if(until!==null&&(!Number.isSafeInteger(until)||until<=now||until>now+10*366*86400000))fail('INVALID_INPUT','تاريخ انتهاء التفعيل يجب أن يكون لاحقًا وفي حدود عشر سنوات');
 db.prepare(`INSERT INTO school_subscriptions(school_id,state,paid_until,note,revision,updated_by,updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(school_id) DO UPDATE SET state=excluded.state,paid_until=excluded.paid_until,note=excluded.note,revision=excluded.revision,updated_by=excluded.updated_by,updated_at=excluded.updated_at`).run(sid,input.state,until,input.note.trim(),before.revision+1,uid,now);
 const after=subscriptionStatus(db,sid,now);db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,null,uid,'subscription.updated',sid,JSON.stringify({before,after,note:input.note.trim()}),new Date(now).toISOString());return after;
});}

export function consumeRegistrationLogin(db,tenant,token,now=Date.now()){if(tenant.mode!=='school'||typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))fail('LOGIN_FAILED','رابط بدء التجربة غير صالح؛ سجل الدخول بالبريد وكلمة المرور');return transaction(db,()=>{const row=db.prepare('SELECT * FROM registration_logins WHERE token_hash=? AND school_id=? AND expires_at>?').get(digest(token),tenant.school.id,now);if(!row)fail('LOGIN_FAILED','انتهت صلاحية رابط بدء التجربة؛ سجل الدخول بالبريد وكلمة المرور');requireSubscription(db,actorFor(db,row.user_id),now);db.prepare('DELETE FROM registration_logins WHERE token_hash=? OR expires_at<=?').run(digest(token),now);const session=issueSession(db,row.user_id);db.prepare('INSERT INTO session_hosts VALUES(?,?)').run(digest(session.token),tenant.host);return session;});}
export function publicContact(db){return {whatsapp:db.prepare("SELECT value FROM platform_settings WHERE key='whatsapp'").get()?.value||'967777185002'};}
export function savePublicContact(db,uid,input){const a=actorFor(db,uid);requireRole(a,['platform_owner']);const phone=String(input.whatsapp||'').replace(/^00/,'').replace(/[^0-9]/g,'');if(!/^[1-9][0-9]{8,14}$/.test(phone))fail('INVALID_INPUT','أدخل رقم واتساب مع رمز الدولة');return transaction(db,()=>{db.prepare("INSERT INTO platform_settings VALUES('whatsapp',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(phone);db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),null,null,uid,'platform.contact.updated','whatsapp',JSON.stringify({whatsapp:phone}),new Date().toISOString());return publicContact(db);});}
