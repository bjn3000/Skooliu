import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer, request} from 'node:http';
import {fixture} from './monthly-marks.test.mjs';
import {createSchool} from '../src/modules/organization.mjs';
import {saveTenantSettings} from '../src/modules/tenants.mjs';
import {createApplication} from '../src/server/application.mjs';
import {schoolAppManifest, schoolOfflinePage} from '../src/modules/school-app.mjs';

test('school installation identity is scoped to the school and escapes its offline name', () => {
  const tenant = {mode:'school',school:{id:'a',name:'مدرسة <script>bad</script>'}};
  const manifest = schoolAppManifest(tenant);
  assert.equal(manifest.name, tenant.school.name);
  assert.equal(manifest.id, '/school-app/a');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.start_url, '/login?source=school-app');
  assert.ok(!schoolOfflinePage(tenant).includes('<script>bad'));
  assert.ok(schoolOfflinePage(tenant).includes('&lt;script&gt;'));
  assert.equal(schoolAppManifest({mode:'public'}), null);
  assert.equal(schoolAppManifest({mode:'platform'}), null);
});

test('public installation endpoints distinguish tenants and never require exposing session data', async () => {
  const f = fixture(); let handler;
  const server = createServer((req,res) => handler(req,res));
  await new Promise(r => server.listen(0,'127.0.0.1',r));
  const port = server.address().port;
  handler = createApplication({db:f.db,origin:'http://127.0.0.1:'+port,setupToken:''});
  const get = (host,path) => new Promise((resolve,reject) => {
    const req = request({hostname:'127.0.0.1',port,path,headers:{host:host+':'+port}}, res => {
      let body='';res.on('data',c=>body+=c);res.on('end',()=>resolve({status:res.statusCode,body,headers:res.headers}));
    });req.on('error',reject);req.end();
  });
  try {
    saveTenantSettings(f.db,f.owner,f.sid,{slug:'alpha'});
    const other = createSchool(f.db,f.owner,{name:'مدرسة ثانية'});
    saveTenantSettings(f.db,f.owner,other,{slug:'beta'});
    const a = await get('alpha.schoolio.localhost','/school-app.webmanifest');
    const b = await get('beta.schoolio.localhost','/school-app.webmanifest');
    assert.equal(a.status,200);assert.match(a.headers['content-type'],/manifest\+json/);
    assert.notEqual(JSON.parse(a.body).id,JSON.parse(b.body).id);
    assert.equal(JSON.parse(b.body).name,'مدرسة ثانية');
    assert.equal(a.headers['set-cookie'],undefined);
    for (const host of ['schoolio.localhost','admin.schoolio.localhost','missing.schoolio.localhost']) {
      for (const path of ['/school-app.webmanifest','/school-offline','/school-app-sw.js']) assert.equal((await get(host,path)).status,404);
    }
    assert.equal((await get('127.0.0.1','/school-app.webmanifest')).status,200);
    const offline = await get('beta.schoolio.localhost','/school-offline');
    assert.equal(offline.status,200);assert.ok(offline.body.includes('مدرسة ثانية'));
    assert.match(offline.headers['content-security-policy'],/script-src 'self'/);
    const sw = await get('beta.schoolio.localhost','/school-app-sw.js');
    assert.equal(sw.status,200);assert.equal(sw.headers['service-worker-allowed'],'/');
    assert.equal(sw.headers['cache-control'],'no-store');
  } finally { await new Promise(r=>server.close(r));f.db.close(); }
});
