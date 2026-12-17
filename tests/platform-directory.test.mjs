import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {createSchool,requestBranch} from '../src/modules/organization.mjs';
import {listSchools} from '../src/modules/schools.mjs';

test('only the platform owner receives school activity, active counts and subscription summaries',t=>{
  const {db,uid,sid,owner}=fixture();
  t.after(()=>db.close());
  const other=createSchool(db,owner,{name:'Secondary fixture'});
  requestBranch(db,owner,sid,{name:'Pending branch'});
  const now=Date.now();
  db.prepare("INSERT INTO school_subscriptions(school_id,state,trial_started_at,trial_ends_at,updated_at) VALUES(?, 'trial', ?, ?, ?)").run(other,now-10000,now-100,now);
  const rows=listSchools(db,owner);
  const info=rows.find(s=>s.id===sid).overview;
  assert.equal(info.effectiveState,'active');
  // The default branch and the fixture's activated branch count. The pending one does not.
  assert.equal(info.branches,2);
  assert.equal(info.students,1);
  assert.equal(info.users,1);
  assert.ok(info.lastActivity);
  const expired=rows.find(s=>s.id===other).overview;
  assert.equal(expired.effectiveState,'expired');
  assert.equal(expired.daysRemaining,0);
  assert.equal(expired.students,0);
  const own=listSchools(db,uid);
  assert.deepEqual(own.map(s=>s.id),[sid]);
  assert.equal('overview' in own[0],false);
  db.prepare('UPDATE students SET active=0 WHERE school_id=?').run(sid);
  assert.equal(listSchools(db,owner).find(s=>s.id===sid).overview.students,0);
});
