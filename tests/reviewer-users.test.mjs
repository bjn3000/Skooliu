import test from 'node:test';import assert from 'node:assert/strict';
import {broadFixture} from './bounded-assistant.test.mjs';
import {accessOverview,accessUserPreview,previewAccessAssignment} from '../src/modules/access-control.mjs';
import {createUser,requestBranch,activateBranch,createSchool} from '../src/modules/organization.mjs';
test('staff listing shows every employee in school except protected administrators while edit scope stays bounded',()=>{
 const f=broadFixture();try{
  const branch=requestBranch(f.db,f.owner,f.sid,{name:'فرع آخر'});activateBranch(f.db,f.owner,branch,'اختبار');
  const other=createUser(f.db,f.uid,{schoolId:f.sid,branchId:branch,role:'student_affairs',name:'موظف الفرع الآخر'});
  const accountant=createUser(f.db,f.uid,{schoolId:f.sid,role:'general_accountant',name:'المحاسب'});
  const sid=createSchool(f.db,f.owner,{name:'مدرسة أخرى'}),foreign=createUser(f.db,f.owner,{schoolId:sid,role:'school_admin',name:'مدير مدرسة أخرى'});
  const admin=accessOverview(f.db,f.uid,f.sid),owner=admin.users.find(u=>u.id===f.uid);
  assert.equal(owner.scopeLabel,'جميع الأقسام والفروع');assert.equal(owner.managementLabel,'صلاحية كاملة — جميع الأقسام والفروع');assert.equal(owner.canAssign,false);
  const view=accessOverview(f.db,f.assistant,f.sid);assert(!view.users.some(u=>u.id===f.uid||u.id===foreign));
  for(const id of [f.assistant,other,accountant]){const row=view.users.find(u=>u.id===id);assert(row);assert.equal(row.canAssign,false);assert(row.readonlyReason);}
  assert.equal(view.users.find(u=>u.id===f.assistant).managementLabel,'مفوّض ضمن صلاحيات دوره');
  assert.equal(view.users.find(u=>u.id===other).scopeLabel,'فرع آخر');
  const role=admin.roles.find(r=>r.id===f.role.id);for(const id of [f.uid,f.assistant,other,accountant]){const u=admin.users.find(u=>u.id===id);assert.throws(()=>previewAccessAssignment(f.db,f.assistant,f.sid,{userId:id,userToken:u.token,roleId:role.id,roleToken:role.token}));assert.throws(()=>accessUserPreview(f.db,f.assistant,f.sid,id));}
 }finally{f.db.close();}
});
