import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
function client(fetch){
 const script=source.slice(source.indexOf('async function api('),source.indexOf('function setPasswordVisible('));
 return runInNewContext(script+'\napi',{fetch,csrf:'',setTimeout:fn=>fn()});
}
test('workspace reads recover from interrupted connections and temporary gateway errors',async()=>{
 let calls=0;
 const api=client(async()=>{
  calls++;
  if(calls===1)throw new TypeError('Failed to fetch');
  if(calls===2)return new Response('unavailable',{status:503});
  return Response.json({ok:true});
 });
 assert.deepEqual(await api('/api/me'),{ok:true});
 assert.equal(calls,3);
});
test('workspace retries stop and never replay writes, logins or access denials',async()=>{
 let calls=0;
 const offline=client(async()=>{calls++;throw new TypeError('Failed to fetch');});
 await assert.rejects(offline('/api/tenant'),{connection:true});
 assert.equal(calls,3);
 await assert.rejects(offline('/api/workspace',{method:'POST',body:{}}),{connection:true});
 await assert.rejects(offline('/api/registration-login',{method:'POST'}),{connection:true});
 assert.equal(calls,5);
 const denied=client(async()=>{calls++;return Response.json({error:'login'},{status:401});});
 await assert.rejects(denied('/api/me'),{status:401});
 assert.equal(calls,6);
});
