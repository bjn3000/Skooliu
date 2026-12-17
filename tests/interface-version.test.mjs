import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {fixture} from './monthly-marks.test.mjs';
import {createApplication} from '../src/server/application.mjs';

test('school UI pins every local stylesheet and script and rejects stale versions', async t=>{
 const f=fixture();
 let handler;
 const server=createServer((req,res)=>handler(req,res));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(async()=>{await new Promise(resolve=>server.close(resolve));f.db.close();});
 const origin='http://127.0.0.1:'+server.address().port;
 handler=createApplication({db:f.db,origin});
 const page=await fetch(origin+'/login');
 assert.equal(page.status,200);
 assert.equal(page.headers.get('cache-control'),'no-store');
 const html=await page.text();
 const sources=new Map();
 for(const [tag,path] of html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="(\/[^"]+\.(?:css|js)(?:\?[^"]*)?)"[^>]*>/g)){
  const url=new URL(path,origin);
  const res=await fetch(url);
  assert.equal(res.status,200,path);
  const bytes=Buffer.from(await res.arrayBuffer());
  const hash=createHash('sha256').update(bytes).digest();
  assert.equal(url.searchParams.get('ui'),hash.toString('hex'),path);
  assert.ok(tag.includes('integrity="sha256-'+hash.toString('base64')+'"'),path);
  sources.set(url.pathname,bytes.toString());
 }
 for(const path of ['/interface-loader.js','/class-labels.js','/student-sheet.js','/student-records.js','/app.js','/design/visual-refresh.css']){
  assert.ok(sources.has(path),path);
  assert.equal((await fetch(origin+path+'?ui=old')).status,409);
 }
 // The installed offline workbench also needs the original unversioned URL.
 assert.equal(await (await fetch(origin+'/class-labels.js')).text(),sources.get('/class-labels.js'));
 const css=sources.get('/design/visual-refresh.css');
 assert.match(css,/@layer ahmed-defaults\s*\{\s*@media screen\s*\{/);
 assert.match(css,/\.ahmed-tools\)\s*\{[^}]*flex-wrap:wrap/);
 assert.match(css,/\.ahmed-table[^{}]*\{[^}]*max-width:100%[^}]*overflow:auto/);
 assert.match(css,/#seat-table \.seat-grid\s*\{[^}]*\bwidth:900px/);
 assert.match(css,/#certificate-students th:nth-child\(3\)\{[^}]*260px/);
 assert.match(css,/#daily-form \.daily-grid\{width:960px/);
});
