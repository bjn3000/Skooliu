import {randomUUID,createHash} from 'node:crypto';
import {actorFor,requireDelegatedCapability,requireRole,requireSchool} from '../core/access.mjs';
import {transaction} from '../core/database.mjs';
import {effectiveTeacherAssignments} from './teacher-access.mjs';
import {DomainError,requiredText,deny} from '../core/errors.mjs';
import {roleBases,permissionCatalog,protectedPermissions,validatePermissions,profileFor,defaultProfile} from '../core/permission-policy.mjs';
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function admin(db,uid,sid){const a=actorFor(db,uid);if(!['school_admin','platform_owner'].includes(a.role))requireDelegatedCapability(a,'roles.delegate');requireSchool(a,sid);if(!db.prepare('SELECT id FROM schools WHERE id=?').get(sid))deny();return a;}
function log(db,a,sid,action,id,details){db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,null,a.id,action,id,JSON.stringify(details),new Date().toISOString());}
function members(db,id){return db.prepare('SELECT u.id,u.name,u.role,u.branch_id,u.active FROM users u JOIN access_user_roles a ON a.user_id=u.id WHERE a.role_id=? ORDER BY u.id').all(id);}
function role(db,sid,id){const r=db.prepare('SELECT * FROM access_roles WHERE id=? AND school_id=?').get(id,sid);if(!r)deny();const users=members(db,id),defaultId=defaultProfile(db,sid,r.base_role)?.id||null;return {...r,isDefault:defaultId===id,permissions:JSON.parse(r.permissions_json),users,token:hash([r,users,defaultId])};}
function userState(db,sid,id){const u=db.prepare(`SELECT u.id,u.name,u.role,u.branch_id,u.active,u.can_manage_branch_users,u.can_manage_chart,a.role_id,c.user_number FROM users u LEFT JOIN access_user_roles a ON a.user_id=u.id LEFT JOIN school_credentials c ON c.user_id=u.id WHERE u.id=? AND u.school_id=?`).get(id,sid);if(!u)deny();return {...u,token:hash(u)};}
function clean(db,sid,input){
 const old=input.id?role(db,sid,input.id):null;
 if(old&&old.token!==input.token)throw new DomainError('CONFLICT','تغير الدور أو مستخدموه؛ أعد فتحه وراجع الأثر');
 const name=requiredText(input.name,'اسم الدور مطلوب');
 if(['مدير النظام','مدير المنصة','school_admin','platform_owner'].includes(name))throw new DomainError('INVALID_INPUT','هذا الاسم محجوز لدور محمي');
 if(db.prepare('SELECT id FROM access_roles WHERE school_id=? AND name=? AND id<>?').get(sid,name,old?.id||''))throw new DomainError('INVALID_INPUT','اسم الدور موجود؛ اختر اسمًا مختلفًا');
 const base=old?.base_role||input.baseRole;
 if(old&&input.baseRole!==base)throw new DomainError('INVALID_INPUT','أساس الدور ثابت؛ أنشئ دورًا آخر ثم راجع إسناده');
 const permissions=validatePermissions(base,input.permissions),description=String(input.description||'').trim();if(description.length>500)throw new DomainError('INVALID_INPUT','الوصف طويل');
 const previousDefault=defaultProfile(db,sid,base),makeDefault=old?.isDefault||input.makeDefault===true;
 const linked=old?.users||[];
 const inherited=makeDefault?db.prepare(`SELECT u.id,u.name,u.role,u.branch_id,u.active FROM users u LEFT JOIN access_user_roles a ON a.user_id=u.id WHERE u.school_id=? AND u.role=? AND (a.user_id IS NULL OR a.role_id=?) ORDER BY u.id`).all(sid,base,previousDefault?.id||''):[];
 const affected=[...new Map([...linked,...inherited].map(u=>[u.id,u])).values()];
 const defaultToken=hash([previousDefault?.id||null,inherited]);
 if(input.defaultToken&&input.defaultToken!==defaultToken)throw new DomainError('CONFLICT','تغير مستخدمو الدور؛ أعد معاينة التغييرات');
 return {old,name,description,base,permissions,makeDefault,previousDefault,inherited,affected,defaultToken};
}

const delegated=a=>!['school_admin','platform_owner'].includes(a.role);
function assertUser(db,a,sid,u){
 if(!delegated(a))return;
 const profile=profileFor(db,{...u,school_id:sid});
 if(u.id===a.id||u.branch_id!==a.branch_id||['school_admin','platform_owner','general_accountant'].includes(u.role)||u.can_manage_branch_users||u.can_manage_chart||profile?.permissions.includes('roles.delegate'))deny();
 // Do not use a lower-level account to change a stronger employee's access.
 const effective=profile?.permissions||permissionCatalog.filter(p=>p.bases.includes(u.role)&&!['roles.delegate','grades.direct','grades.copy'].includes(p.key)&&!p.group.includes('المالية')).map(p=>p.key);
 if(effective.some(k=>!a.accessProfile.permissions.includes(k)))deny();
}
function assertRole(db,a,sid,r,{editing=false}={}){
 if(!delegated(a))return;
 if(r.id===a.accessProfile.id||r.base_role==='general_accountant'||r.permissions.some(k=>k==='roles.delegate'||!a.accessProfile.permissions.includes(k)))deny();
 if(editing){if(r.isDefault)deny();for(const u of r.users)assertUser(db,a,sid,userState(db,sid,u.id));}
}
function boundedClean(db,a,sid,input){
 const c=clean(db,sid,input);if(!delegated(a))return c;
 if(c.makeDefault||c.base==='general_accountant')deny();
 if(c.old)assertRole(db,a,sid,c.old,{editing:true});
 assertRole(db,a,sid,{base_role:c.base,permissions:c.permissions});
 for(const u of c.affected)assertUser(db,a,sid,userState(db,sid,u.id));
 return c;
}
function boundedAssignment(db,a,sid,input){
 const c=assignment(db,sid,input);if(delegated(a)){assertUser(db,a,sid,c.u);assertRole(db,a,sid,c.r);if(c.branchId!==a.branch_id)deny();}return c;
}
function userPresentation(db,a,sid,u,allRoles,branches){
 const protectedAccount=['school_admin','platform_owner'].includes(u.role),profileId=u.role_id||defaultProfile(db,sid,u.role)?.id,profile=allRoles.find(r=>r.id===profileId);
 const canAssign=!protectedAccount&&allowed(()=>assertUser(db,a,sid,u));
 const readonlyReason=protectedAccount?'مدير النظام — محمي':u.id===a.id?'حسابك — لا يمكنك تعديل صلاحياتك':u.branch_id!==a.branch_id?'خارج نطاق تفويضك':'يتطلب تعديل هذا الحساب مدير النظام';
 return {...u,access_role_name:profile?.name||null,profileSource:protectedAccount?'صلاحيات كاملة':profile?(profile.isDefault?'الدور المعتمد للوظيفة':'دور مخصص'):'صلاحيات أساسية — لم يخصص الدور بعد',
 scopeLabel:protectedAccount?'جميع الأقسام والفروع':branches.find(b=>b.id===u.branch_id)?.name||'جميع فروع المدرسة',
 managementLabel:protectedAccount?'صلاحية كاملة — جميع الأقسام والفروع':profile?.permissions.includes('roles.delegate')?'مفوّض ضمن صلاحيات دوره':u.can_manage_branch_users?'مفوّض لإدارة مستخدمي فرعه':'غير مفوّض',canAssign,readonlyReason:canAssign?'':readonlyReason};
}
const allowed=fn=>{try{fn();return true;}catch{return false;}};

function changes(old,permissions){const before=old?.permissions||[];return {added:permissions.filter(p=>!before.includes(p)),removed:before.filter(p=>!permissions.includes(p))};}
export function accessOverview(db,uid,sid){const a=admin(db,uid,sid);const result={
 catalog:permissionCatalog,protectedPermissions,bases:roleBases,
 roles:db.prepare('SELECT id FROM access_roles WHERE school_id=? ORDER BY name').all(sid).map(r=>role(db,sid,r.id)),
 users:db.prepare('SELECT id FROM users WHERE school_id=? ORDER BY name').all(sid).map(u=>userState(db,sid,u.id)),
 branches:db.prepare('SELECT id,name,active FROM branches WHERE school_id=? ORDER BY number').all(sid),
 events:db.prepare("SELECT e.actor_id AS actorId,e.action,e.details,e.created_at,u.name AS actorName FROM audit_events e JOIN users u ON u.id=e.actor_id WHERE e.school_id=? AND e.action LIKE 'access.%' ORDER BY e.created_at DESC,e.id DESC LIMIT 100").all(sid)
 };
 result.users=result.users.map(u=>userPresentation(db,a,sid,u,result.roles,result.branches));
 if(delegated(a)){result.delegated=true;result.catalog=permissionCatalog.filter(p=>p.key!=='roles.delegate'&&a.accessProfile.permissions.includes(p.key));result.bases={...roleBases};delete result.bases.general_accountant;result.roles=result.roles.filter(r=>allowed(()=>assertRole(db,a,sid,r))).map(r=>({...r,canEdit:allowed(()=>assertRole(db,a,sid,r,{editing:true})),users:r.users.filter(u=>u.branch_id===a.branch_id&&u.id!==a.id)}));result.users=result.users.filter(u=>!['school_admin','platform_owner'].includes(u.role));result.branches=result.branches.filter(b=>b.id===a.branch_id);result.events=result.events.filter(e=>e.actorId===a.id);}
 return result;}
export function previewAccessRole(db,uid,sid,input){const a=admin(db,uid,sid),c=boundedClean(db,a,sid,input);return {name:c.name,...changes(c.old,c.permissions),users:c.affected,makeDefault:c.makeDefault,defaultToken:c.defaultToken,sessionsRevokedOnSave:true};}
export function saveAccessRole(db,uid,sid,input){return transaction(db,()=>{
 const a=admin(db,uid,sid),reason=requiredText(input.reason,'سبب تغيير الصلاحيات مطلوب'),c=boundedClean(db,a,sid,input),id=c.old?.id||randomUUID();
 if(c.old)db.prepare('UPDATE access_roles SET name=?,description=?,permissions_json=?,revision=revision+1,updated_by=?,updated_at=? WHERE id=?').run(c.name,c.description,JSON.stringify(c.permissions),uid,new Date().toISOString(),id);
 else db.prepare('INSERT INTO access_roles(id,school_id,name,description,base_role,permissions_json,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,?)').run(id,sid,c.name,c.description,c.base,JSON.stringify(c.permissions),uid,new Date().toISOString());
 if(c.makeDefault){
  db.prepare('INSERT INTO access_role_defaults VALUES(?,?,?) ON CONFLICT(school_id,base_role) DO UPDATE SET role_id=excluded.role_id').run(sid,c.base,id);
  for(const u of c.inherited)db.prepare('INSERT INTO access_user_roles VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET role_id=excluded.role_id,school_id=excluded.school_id').run(u.id,sid,id);
 }
 db.prepare('DELETE FROM sessions WHERE user_id IN(SELECT user_id FROM access_user_roles WHERE role_id=?)').run(id);
 log(db,a,sid,'access.role.saved',id,{reason,before:c.old?{name:c.old.name,permissions:c.old.permissions,revision:c.old.revision}:null,after:{name:c.name,baseRole:c.base,permissions:c.permissions,makeDefault:c.makeDefault},previousDefaultId:c.previousDefault?.id||null,affectedUsers:c.affected.map(u=>u.id),sessionsRevoked:true});return role(db,sid,id);
 });}
function assignment(db,sid,input){
 const u=userState(db,sid,input.userId);if(u.token!==input.userToken)throw new DomainError('CONFLICT','تغير المستخدم؛ حدّث القائمة');
 if(['school_admin','platform_owner'].includes(u.role))throw new DomainError('INVALID_INPUT','حساب مدير النظام محمي ولا يُسند إليه دور مخصص');
 const r=role(db,sid,input.roleId);if(r.token!==input.roleToken)throw new DomainError('CONFLICT','تغير الدور؛ راجع الإسناد مجددًا');
 let branchId=u.branch_id||input.branchId;
 if(r.base_role==='general_accountant')branchId=null;
 else if(!branchId||!db.prepare('SELECT id FROM branches WHERE id=? AND school_id=? AND active=1').get(branchId,sid))throw new DomainError('INVALID_INPUT','حدد فرعًا فعالًا لهذا المستخدم');
 return {u,r,branchId,clearAssignments:u.role!==r.base_role||u.branch_id!==branchId};
}
export function previewAccessAssignment(db,uid,sid,input){const a=admin(db,uid,sid),c=boundedAssignment(db,a,sid,input);return {user:c.u.name,previousRole:c.u.role,role:c.r.name,baseRole:c.r.base_role,branchId:c.branchId,clearTeacherAssignments:c.clearAssignments,permissions:c.r.permissions,sessionsRevoked:true};}
export function assignAccessRole(db,uid,sid,input){return transaction(db,()=>{
 const a=admin(db,uid,sid),reason=requiredText(input.reason,'سبب إسناد الدور مطلوب'),c=boundedAssignment(db,a,sid,input);
 db.prepare('UPDATE users SET role=?,branch_id=?,can_manage_branch_users=0,can_manage_chart=0 WHERE id=?').run(c.r.base_role,c.branchId,c.u.id);
 db.prepare('INSERT INTO access_user_roles VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET school_id=excluded.school_id,role_id=excluded.role_id').run(c.u.id,sid,c.r.id);
 if(c.clearAssignments)db.prepare('DELETE FROM teacher_assignments WHERE user_id=?').run(c.u.id);
 db.prepare('DELETE FROM sessions WHERE user_id=?').run(c.u.id);
 log(db,a,sid,'access.user.assigned',c.u.id,{reason,before:c.u,after:{roleId:c.r.id,baseRole:c.r.base_role,branchId:c.branchId,permissions:c.r.permissions},sessionsRevoked:true,teacherAssignmentsCleared:c.clearAssignments});
 return userState(db,sid,c.u.id);
 });}
export function accessUserPreview(db,uid,sid,id){const a=admin(db,uid,sid),u=userState(db,sid,id);assertUser(db,a,sid,u);const profile=profileFor(db,{...u,school_id:sid});return {user:u,profile,scope:u.role==='teacher'?'الفرع والسنة والصفوف والمواد المسندة فقط':u.branch_id?'الفرع المسند والعام المختار':'المدرسة والفروع المسموح بها',assignments:db.prepare(`SELECT s.grade_code,s.section_name,s.period_id,t.subject_name FROM ${effectiveTeacherAssignments} t JOIN academic_sections s ON s.id=t.section_id WHERE t.user_id=? AND s.school_id=?`).all(id,sid),note:profile?'الأذونات المحددة لا تتجاوز نطاق الحساب أو التطبيق أو حالة السجل':'الحساب يستخدم سياسة الدور النظامي الحالية؛ لا يوجد دور مخصص مسند'};}
