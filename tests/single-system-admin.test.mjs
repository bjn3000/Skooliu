import test from 'node:test';import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';import {createUser,updateSchoolUser} from '../src/modules/organization.mjs';
test('only one system administrator per school, including account creation and promotion',()=>{
 const f=fixture();try{
  assert.throws(()=>createUser(f.db,f.owner,{schoolId:f.sid,name:'Second',role:'school_admin'}),/مدير نظام/);
  const staff=createUser(f.db,f.uid,{schoolId:f.sid,branchId:f.bid,name:'Staff',role:'student_affairs'});
  assert.throws(()=>updateSchoolUser(f.db,f.owner,f.sid,{id:staff,name:'Staff',role:'school_admin'}),/مدير نظام/);
  updateSchoolUser(f.db,f.owner,f.sid,{id:f.uid,name:'System admin',role:'school_admin'});
  assert.equal(f.db.prepare("select count(*) n from users where school_id=? and role='school_admin'").get(f.sid).n,1);
  assert.equal(f.db.prepare('select role from users where id=?').get(staff).role,'student_affairs');
 }finally{f.db.close();}
});
