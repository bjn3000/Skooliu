import {deliverMemoAnnouncements} from './memo-announcements.mjs';
import {randomUUID} from 'node:crypto';
import {actorFor} from '../core/access.mjs';
import {workspaceScope} from '../core/workspace-scope.mjs';
import {transaction} from '../core/database.mjs';
import {DomainError,deny} from '../core/errors.mjs';

const invalid=message=>{throw new DomainError('INVALID_INPUT',message);};
const conflict=()=>{throw new DomainError('CONFLICT','تغيرت المذكرة في نافذة أخرى؛ حدّث القائمة وراجعها قبل الحفظ.');};
const uuid=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/.test(value);
function context(db,uid){
 const a=actorFor(db,uid),c=workspaceScope.getStore();
 if(!a.school_id||a.role==='parent'||!c||c.userId!==uid||c.schoolId!==a.school_id||!c.branchId)deny();
 const raw=db.prepare('SELECT branch_id FROM users WHERE id=?').get(uid);
 if(raw.branch_id&&raw.branch_id!==c.branchId)deny();
 if(!db.prepare('SELECT id FROM branches WHERE id=? AND school_id=? AND active=1').get(c.branchId,a.school_id))deny();
 return {schoolId:a.school_id,branchId:c.branchId};
}
function fields(input){
 if(!input||typeof input!=='object')invalid('بيانات المذكرة غير صحيحة.');
 if(typeof input.title!=='string'||!input.title.trim()||input.title.length>160)invalid('اكتب عنوانًا للمذكرة لا يزيد على ١٦٠ حرفًا.');
 if(typeof input.body!=='string'||input.body.length>4000)invalid('تفاصيل المذكرة لا تزيد على ٤٠٠٠ حرف.');
 let due=null;
 if(input.remindAt){
  if(typeof input.remindAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(input.remindAt)||!Number.isFinite(Date.parse(input.remindAt)))invalid('اختر تاريخًا ووقتًا صحيحين للتذكير.');
  due=new Date(input.remindAt).toISOString();
 }
 return {title:input.title.trim(),body:input.body.trim(),due};
}
function recipients(db,uid,c){
 return db.prepare(`SELECT u.id,u.name,u.role,sc.user_number AS number FROM users u
 LEFT JOIN school_credentials sc ON sc.user_id=u.id
 WHERE u.school_id=? AND u.active=1 AND u.role NOT IN ('parent','platform_owner') AND u.id<>?
 AND (u.branch_id IS NULL OR u.branch_id=?) ORDER BY u.name,u.id`).all(c.schoolId,uid,c.branchId);
}
function owned(db,uid,c,id){
 const r=db.prepare('SELECT * FROM personal_memos WHERE id=? AND school_id=? AND (branch_id=? OR announcement_id IS NOT NULL) AND (sender_id=? OR recipient_id=?)').get(id,c.schoolId,c.branchId,uid,uid);
 if(!r)deny();return r;
}
export function listMemos(db,uid){
 const c=context(db,uid);deliverMemoAnnouncements(db,uid);
 const rows=db.prepare(`SELECT m.*,s.name AS sender_name,r.name AS recipient_name FROM personal_memos m
 JOIN users s ON s.id=m.sender_id JOIN users r ON r.id=m.recipient_id
 WHERE m.school_id=? AND (m.branch_id=? OR m.announcement_id IS NOT NULL) AND (m.sender_id=? OR m.recipient_id=?)
 ORDER BY m.created_at DESC,m.id`).all(c.schoolId,c.branchId,uid,uid);
 return {rows,recipients:recipients(db,uid,c),serverTime:new Date().toISOString()};
}
export function createMemo(db,uid,input){return transaction(db,()=>{
 const c=context(db,uid),f=fields(input),recipient=input.recipientId||uid,id=input.id||randomUUID();
 if(!uuid(id)||!uuid(recipient))invalid('بيانات المذكرة غير صحيحة.');
 if(recipient!==uid&&!recipients(db,uid,c).some(u=>u.id===recipient))deny();
 const existing=db.prepare('SELECT * FROM personal_memos WHERE id=?').get(id);
 if(existing){
  if(existing.sender_id!==uid||existing.school_id!==c.schoolId||existing.branch_id!==c.branchId)deny();
  if(existing.title!==f.title||existing.body!==f.body||existing.remind_at!==f.due||existing.recipient_id!==recipient)conflict();
  return existing; // Retrying an interrupted request cannot send the same message twice.
 }
 const now=new Date().toISOString();
 db.prepare(`INSERT INTO personal_memos(id,school_id,branch_id,sender_id,recipient_id,title,body,remind_at,created_at,updated_at)
 VALUES(?,?,?,?,?,?,?,?,?,?)`).run(id,c.schoolId,c.branchId,uid,recipient,f.title,f.body,f.due,now,now);
 return owned(db,uid,c,id);
});}
export function changeMemo(db,uid,id,input){return transaction(db,()=>{
 const c=context(db,uid),r=owned(db,uid,c,id),now=new Date().toISOString();
 if(!input||typeof input!=='object')invalid('بيانات المذكرة غير صحيحة.');
 if(input.action==='read'){
  if(r.recipient_id!==uid)deny();
  db.prepare('UPDATE personal_memos SET read_at=COALESCE(read_at,?) WHERE id=?').run(now,id);
  return owned(db,uid,c,id);
 }
 if(!Number.isInteger(input.revision)||input.revision!==r.revision)conflict();
 if(input.action==='edit'){
  if(r.sender_id!==uid||r.recipient_id!==uid)deny();
  const f=fields(input);
  db.prepare('UPDATE personal_memos SET title=?,body=?,remind_at=?,revision=revision+1,updated_at=? WHERE id=?').run(f.title,f.body,f.due,now,id);
 }else if(['complete','reopen'].includes(input.action)){
  if(r.recipient_id!==uid)deny();
  db.prepare('UPDATE personal_memos SET completed_at=?,read_at=COALESCE(read_at,?),revision=revision+1,updated_at=? WHERE id=?').run(input.action==='complete'?now:null,now,now,id);
 }else if(input.action==='snooze'){
  if(r.recipient_id!==uid||r.completed_at)deny();
  db.prepare('UPDATE personal_memos SET remind_at=?,revision=revision+1,updated_at=? WHERE id=?').run(new Date(Date.now()+10*60*1000).toISOString(),now,id);
 }else if(input.action==='delete'){
  if(r.sender_id!==uid||r.recipient_id!==uid)deny();
  db.prepare('DELETE FROM personal_memos WHERE id=?').run(id);return {deleted:true};
 }else invalid('الإجراء غير معروف.');
 return owned(db,uid,c,id);
});}
