import {randomBytes,createHash,scrypt as scryptCb,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {DomainError} from '../core/errors.mjs';
import {actorFor,requireSchool,requireRole} from '../core/access.mjs';
import {transaction} from '../core/database.mjs';
import {provisionPlatformOwner,createUser} from './organization.mjs';
const scrypt=promisify(scryptCb);const options={N:32768,r:8,p:1,maxmem:64*1024*1024};
export const digest=value=>createHash('sha256').update(value).digest('hex');
export function emailKey(value){if(typeof value!=='string'||value.length>254||!/^\S+@\S+\.\S+$/.test(value.trim()))throw new DomainError('INVALID_INPUT','أدخل بريدًا إلكترونيًا صحيحًا');return value.trim().toLowerCase();}
export async function hashPassword(password,temporary=false,minLength=12){if(typeof password!=='string'||(!temporary&&password.length<minLength)||password.length>128)throw new DomainError('INVALID_INPUT','كلمة المرور بين '+minLength+' و128 خانة');const salt=randomBytes(16).toString('hex');const key=await scrypt(password,salt,64,options);return salt+':'+key.toString('hex');}
async function verify(password,stored){if(typeof password!=='string'||password.length>128)return false;const [salt,hex]=stored.split(':');const key=await scrypt(password,salt,64,options);const expected=Buffer.from(hex,'hex');return key.length===expected.length&&timingSafeEqual(key,expected);}
export async function setupOwner(db,{name,email,password}){const normalized=emailKey(email);const hash=await hashPassword(password);return transaction(db,()=>{const userId=provisionPlatformOwner(db,name);db.prepare('INSERT INTO credentials VALUES(?,?,?)').run(userId,normalized,hash);return userId;});}
const dummy='00000000000000000000000000000000:'+('00'.repeat(64));
export async function authenticate(db,email,password){let normalized;try{normalized=emailKey(email);}catch{normalized='invalid';}const row=db.prepare('SELECT * FROM credentials WHERE email=?').get(normalized);const valid=await verify(password,row?.password_hash||dummy);if(!row||!valid)throw new DomainError('LOGIN_FAILED','البريد أو كلمة المرور غير صحيحين أو الحساب غير متاح');try{return actorFor(db,row.user_id);}catch{throw new DomainError('LOGIN_FAILED','البريد أو كلمة المرور غير صحيحين أو الحساب غير متاح');}}
export function publicActor(a){return{id:a.id,name:a.name,role:a.role,schoolId:a.school_id,branchId:a.branch_id,canManageBranchUsers:!!a.can_manage_branch_users,accessProfile:a.accessProfile||null};}
export function issueSession(db,userId){const token=randomBytes(32).toString('hex');const csrf=randomBytes(32).toString('hex');const expires=Date.now()+8*60*60*1000;db.prepare('DELETE FROM sessions WHERE expires_at<=?').run(Date.now());db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(digest(token),userId,csrf,expires);return{token,csrf,actor:publicActor(actorFor(db,userId))};}
export function resolveSession(db,token){if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw new DomainError('UNAUTHENTICATED','يرجى تسجيل الدخول');const session=db.prepare('SELECT * FROM sessions WHERE token_hash=? AND expires_at>?').get(digest(token),Date.now());if(!session)throw new DomainError('UNAUTHENTICATED','يرجى تسجيل الدخول');try{return{actor:actorFor(db,session.user_id),csrf:session.csrf_token};}catch{db.prepare('DELETE FROM sessions WHERE token_hash=?').run(digest(token));throw new DomainError('UNAUTHENTICATED','الحساب غير متاح');}}
export function revokeSession(db,token){db.prepare('DELETE FROM sessions WHERE token_hash=?').run(digest(token));}

const numberKey=value=>{const text=String(value??'').trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632));if(!/^[1-9][0-9]{0,11}$/.test(text))throw new DomainError('INVALID_INPUT','رقم المستخدم موجب، والصفر محجوز للدعم الفني');return text;};
export function needsPasswordChange(db,id){return !!db.prepare('SELECT must_change FROM school_credentials WHERE user_id=?').get(id)?.must_change;}
// Keep credential creation and any dependent links inside the caller's write transaction.
export function insertSchoolAccount(db,actorId,input,hash){
 if(!db.isTransaction)throw Error('Account creation requires a transaction');
 const number=numberKey(input.userNumber);
 const a=actorFor(db,actorId);requireSchool(a,input.schoolId);
 if(db.prepare('SELECT user_id FROM school_credentials WHERE user_number=?').get(number))throw new DomainError('INVALID_INPUT','رقم المستخدم مستخدم بالفعل، اختر رقمًا آخر');
 const id=createUser(db,actorId,{...input,name:input.name?.trim()||'مستخدم '+number});
 db.prepare('INSERT INTO school_credentials(user_id,school_id,user_number,password_hash) VALUES(?,?,?,?)').run(id,input.schoolId,number,hash);
 return {id,userNumber:number,mustChangePassword:true};
}
export async function createSchoolAccount(db,actorId,input){
 const userNumber=numberKey(input.userNumber);
 const hash=await hashPassword('1',true);
 return transaction(db,()=>insertSchoolAccount(db,actorId,{...input,userNumber},hash));
}
export async function authenticateNumber(db,userNumber,password){let row;if(String(userNumber)==='0'){row=db.prepare("SELECT c.* FROM credentials c JOIN users u ON u.id=c.user_id WHERE u.role='platform_owner' ORDER BY u.created_at LIMIT 1").get();}else{row=db.prepare('SELECT c.* FROM school_credentials c WHERE c.user_number=?').get(String(userNumber||'').trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)));}const valid=await verify(password,row?.password_hash||dummy);if(!row||!valid)throw new DomainError('LOGIN_FAILED','بيانات الدخول غير صحيحة أو الحساب غير متاح');try{return actorFor(db,row.user_id);}catch{throw new DomainError('LOGIN_FAILED','بيانات الدخول غير صحيحة أو الحساب غير متاح');}}
export async function completeFirstLogin(db,userId,{name,password}){if(typeof name!=='string'||!name.trim()||name.length>200)throw new DomainError('INVALID_INPUT','الاسم مطلوب');const hash=await hashPassword(password,false,6);return transaction(db,()=>{const a=actorFor(db,userId);if(!needsPasswordChange(db,userId))throw new DomainError('INVALID_INPUT','تم إكمال الدخول الأول سابقًا');db.prepare('UPDATE school_credentials SET password_hash=?,must_change=0 WHERE user_id=? AND must_change=1').run(hash,userId);db.prepare('UPDATE users SET name=? WHERE id=?').run(name.trim(),userId);db.prepare('DELETE FROM sessions WHERE user_id=?').run(userId);});}
