import test from 'node:test';import assert from 'node:assert/strict';import {createServer,request} from 'node:http';
import {fixture} from './monthly-marks.test.mjs';import {createSchool} from '../src/modules/organization.mjs';import {createApplication} from '../src/server/application.mjs';import {issueSession,digest} from '../src/modules/auth.mjs';import {saveTenantSettings} from '../src/modules/tenants.mjs';
test('tenant entrances bind sessions, reject cross-school access and preserve local login',async()=>{
 const f=fixture();let handler;const server=createServer((req,res)=>handler(req,res));
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port,origin='http://127.0.0.1:'+port;
 handler=createApplication({db:f.db,origin,setupToken:''});
 const get=(host,path,token)=>new Promise((resolve,reject)=>{const req=request({hostname:'127.0.0.1',port,path,headers:{host:host+':'+port,...(token?{cookie:'myschools_session='+token}:{})}},res=>{let body='';res.on('data',c=>body+=c);res.on('end',()=>resolve({status:res.statusCode,body}));});req.on('error',reject);req.end();});
 try{
  saveTenantSettings(f.db,f.owner,f.sid,{slug:'alpha'});const other=createSchool(f.db,f.owner,{name:'Other'});saveTenantSettings(f.db,f.owner,other,{slug:'beta'});
  assert.throws(()=>saveTenantSettings(f.db,f.owner,other,{slug:'alpha'}));assert.throws(()=>saveTenantSettings(f.db,f.uid,f.sid,{slug:'admin'}));
  assert.equal((await get('127.0.0.1','/api/tenant')).status,200);assert.equal((await get('127.0.0.1','/upgrade-ui.js')).status,200);
  assert.equal((await get('unknown.schoolio.localhost','/api/tenant')).status,404);
  const local=issueSession(f.db,f.uid);assert.equal((await get('127.0.0.1','/api/me',local.token)).status,200);assert.equal((await get('alpha.schoolio.localhost','/api/me',local.token)).status,401);
  const bound=issueSession(f.db,f.uid);f.db.prepare('INSERT INTO session_hosts VALUES(?,?)').run(digest(bound.token),'alpha.schoolio.localhost:'+port);
  assert.equal((await get('alpha.schoolio.localhost','/api/me',bound.token)).status,200);
  assert.equal((await get('beta.schoolio.localhost','/api/me',bound.token)).status,403);
  assert.equal((await get('admin.schoolio.localhost','/api/me',bound.token)).status,403);
  assert.equal((await get('127.0.0.1','/api/me',bound.token)).status,401);
 }finally{await new Promise(r=>server.close(r));f.db.close();}
});
