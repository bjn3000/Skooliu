import {createServer} from 'node:http';
import {mkdirSync,existsSync,readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {openDatabase} from '../core/database.mjs';
import {createApplication} from './application.mjs';
const root=new URL('../../',import.meta.url);mkdirSync(new URL('data/',root),{recursive:true});
const db=openDatabase(fileURLToPath(new URL('data/myschools.sqlite',root)));
const port=Number(process.env.PORT||4317);if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid port');
const origin=process.env.PUBLIC_ORIGIN||'http://127.0.0.1:'+port;const baseDomain=process.env.TENANT_BASE_DOMAIN||'schoolio.localhost';let setupToken='';const keyFile=new URL('data/setup.key',root),launchFile=new URL('data/first-run.html',root);
if(!db.prepare('SELECT id FROM users LIMIT 1').get()){setupToken=existsSync(keyFile)?readFileSync(keyFile,'utf8').trim():randomBytes(32).toString('hex');writeFileSync(keyFile,setupToken,{mode:0o600});const setupUrl=origin+'/setup/'+setupToken;writeFileSync(launchFile,'<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="refresh" content="0;url='+setupUrl+'"><title>تهيئة مدير المنصة</title><p><a href="'+setupUrl+'">فتح تهيئة حساب مدير المنصة</a></p></html>',{mode:0o600});}
const app=createApplication({db,origin,baseDomain,setupToken,trustProxy:process.env.TRUST_PROXY==='1',onSetup(){for(const file of [keyFile,launchFile])if(existsSync(file))unlinkSync(file);}});
const server=createServer(app);server.listen(port,'127.0.0.1',()=>console.log('Skoolio local: '+origin+' | First run: data/first-run.html'));
server.on('error',e=>{console.error('Server startup failed:',e.code);db.close();process.exitCode=1;});
function shutdown(){server.close(()=>{db.close();process.exit(0);});}process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
