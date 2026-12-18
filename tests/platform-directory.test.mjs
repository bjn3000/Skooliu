import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';
import {createSchool,requestBranch} from '../src/modules/organization.mjs';
import {listSchools} from '../src/modules/schools.mjs';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

test('subscription review uses normalized contact search and binds actions to the filtered schools',()=>{
  const read=file=>readFileSync(new URL('../public/'+file,import.meta.url),'utf8');
  const script=read('subscriptions-ui.js');
  const fields={'subscriptions-search':{value:'فاطمه'},'subscriptions-filter':{value:'expired'},
    'subscriptions-list':{},'subscriptions-count':{}};
  const subscriptionRows=[
    {id:'one',name:'مدرسة أحمد',effectiveState:'trial',contact_name:'فاطمة',phone:'0123'},
    {id:'two',name:'<اسم>',effectiveState:'expired',contact_name:'فَاطِمَة',tenant_slug:'north',email:'EXAMPLE@test'}
  ];
  const ctx={subscriptionRows,$:id=>fields[id]};
  runInNewContext(read('class-labels.js'),ctx);
  runInNewContext(script.slice(script.indexOf('const subLabels'),script.indexOf('let subscriptionRows'))+
    script.slice(script.indexOf('const subText'),script.indexOf('const subscriptionPanel'))+
    script.slice(script.indexOf('function matchingSubscriptions'),script.indexOf("$('subscriptions-search').oninput")),ctx);
  const render=(query,state='')=>{
    fields['subscriptions-search'].value=query;
    fields['subscriptions-filter'].value=state;
    ctx.renderSubscriptions();
    return fields['subscriptions-list'];
  };
  const result=render('فاطمه','expired').innerHTML;
  assert.match(result,/data-sub-id="two"/);
  assert.doesNotMatch(result,/data-sub-id="one"|<اسم>/);
  assert.match(result,/&lt;اسم&gt;/);
  for(const query of ['احمد','۰١٢۳'])assert.match(render(query).innerHTML,/data-sub-id="one"/);
  for(const query of ['example','NORTH'])assert.match(render(query).innerHTML,/data-sub-id="two"/);
  assert.match(render('احمد','active').textContent,/لا توجد مدارس/);
  assert.equal(subscriptionRows[0].name,'مدرسة أحمد');
});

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
