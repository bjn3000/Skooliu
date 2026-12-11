import {profileFor} from './permission-policy.mjs';
import {workspaceScope} from './workspace-scope.mjs';
import {deny} from './errors.mjs';
export const roles=Object.freeze(['platform_owner','school_admin','general_accountant','branch_manager','deputy','branch_accountant','student_affairs','teacher','parent','administrative']);
export function actorFor(db,id){
 const actor=db.prepare('SELECT * FROM users WHERE id=? AND active=1').get(id);
 if(!actor)deny();
 if(actor.school_id&&!db.prepare('SELECT id FROM schools WHERE id=? AND active=1').get(actor.school_id))deny();
 if(actor.branch_id&&!db.prepare('SELECT id FROM branches WHERE id=? AND school_id=? AND active=1').get(actor.branch_id,actor.school_id))deny();
 const context=workspaceScope.getStore();if(context&&context.userId===id&&actor.school_id===context.schoolId){actor.branch_id=context.branchId;actor.academic_period_id=context.periodId;}
 actor.accessProfile=profileFor(db,actor);
 return actor;
}
export function requireRole(actor,allowed){if(!allowed.includes(actor.role))deny();}
export function requireSchool(actor,schoolId){if(actor.role!=='platform_owner'&&actor.school_id!==schoolId)deny();}
export function requireBranch(db,actor,branchId){const b=db.prepare('SELECT * FROM branches WHERE id=?').get(branchId);if(!b)deny();requireSchool(actor,b.school_id);if(actor.branch_id&&actor.branch_id!==b.id)deny();return b;}

// Financial delegation is explicit and remains bounded to the assistant's branch.
export function requireFinance(actor,key='finance.read'){
 if(actor.role==='branch_manager'){
  if(!actor.branch_id||!['finance.read','finance.reports'].includes(key)||!actor.accessProfile?.permissions.includes(key))deny();
  return;
 }
 requireRole(actor,['platform_owner','school_admin','general_accountant','branch_accountant']);
 if(actor.accessProfile&&!actor.accessProfile.permissions.includes(key))deny();
}

// New sensitive capabilities always require explicit opt-in; legacy roles do not inherit them.
export function requireDelegatedCapability(actor,key){
 if(actor.role==='school_admin')return;
 if(actor.role!=='branch_manager'||!actor.branch_id||!actor.accessProfile?.permissions.includes(key))deny();
}
export function requireFinancialRecord(actor,type){
 requireFinance(actor);
 if(actor.role==='branch_manager'&&!actor.accessProfile.permissions.some(k=>k===type+'.write'||k===type+'.post'))deny();
}
