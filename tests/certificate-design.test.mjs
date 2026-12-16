import test from 'node:test';import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';import {createSchool} from '../src/modules/organization.mjs';
import {platformBranding,savePlatformBranding,readCertificateDesign,certificateDesignSettings,saveCertificateDesign} from '../src/modules/certificate-design.mjs';
import {cleanDesign,designCss} from '../public/certificate-design-model.mjs';
test('design draft, publish and restore are revisioned and never change marks',()=>{const f=fixture();try{
 const before=f.db.prepare('SELECT * FROM monthly_marks').all(),design={parts:{school:{font:'Tahoma',size:18,color:'#123456'},logo:{x:2,y:-1,width:16}}};
 let d=saveCertificateDesign(f.db,f.uid,f.sid,{revision:0,action:'draft',design});assert.deepEqual(d.published,{parts:{}});assert.deepEqual(d.draft,design);
 assert.throws(()=>saveCertificateDesign(f.db,f.uid,f.sid,{revision:0,action:'publish',design}),/تغير/);
 d=saveCertificateDesign(f.db,f.uid,f.sid,{revision:d.revision,action:'publish',design});assert.deepEqual(readCertificateDesign(f.db,f.sid).published,design);
 d=saveCertificateDesign(f.db,f.uid,f.sid,{revision:d.revision,action:'restore'});assert.deepEqual(d.published,{parts:{}});assert.deepEqual(d.previous,design);assert.deepEqual(f.db.prepare('SELECT * FROM monthly_marks').all(),before);
 assert.equal(f.db.prepare("SELECT COUNT(*) n FROM audit_events WHERE action LIKE 'certificate.design.%'").get().n,3);
 }finally{f.db.close();}});
test('school design isolation and platform-wide branding authorization',()=>{const f=fixture();try{const sid=createSchool(f.db,f.owner,{name:'Other School'});assert.throws(()=>certificateDesignSettings(f.db,f.uid,sid));assert.throws(()=>savePlatformBranding(f.db,f.uid,{revision:0,ar:'غير مسموح',en:'Denied'}));
 const text={ar:'سكوليو — عبارة معدلة',en:'Skooliu — Updated platform',revision:0};const result=savePlatformBranding(f.db,f.owner,text);assert.equal(result.revision,1);assert.equal(certificateDesignSettings(f.db,f.uid,f.sid).branding.ar,text.ar);assert.equal(certificateDesignSettings(f.db,f.owner,sid).branding.ar,text.ar);assert.throws(()=>savePlatformBranding(f.db,f.owner,text),/تغير/);assert.equal(platformBranding(f.db).ar,text.ar);
 f.db.prepare("UPDATE users SET role='branch_manager',branch_id=? WHERE id=?").run(f.bid,f.uid);assert.throws(()=>saveCertificateDesign(f.db,f.uid,f.sid,{revision:0,action:'draft',design:{parts:{}}}));
 }finally{f.db.close();}});
test('style model rejects arbitrary CSS, unsafe properties, invalid dimensions and inherited keys',()=>{
 for(const input of [{parts:{logo:{x:99}}},{parts:{school:{font:'url(https://evil.test)'}}},{parts:{school:{color:'red;display:none'}}},{parts:{school:{html:'<script>'}}},{parts:{unknown:{}}},JSON.parse('{"parts":{"__proto__":{"x":1}}}')])assert.throws(()=>cleanDesign(input));
 assert.match(designCss({parts:{logo:{width:17,x:1.5,y:-2},school:{font:'Arial',size:20,bold:true}}}),/translate\(1.5mm,-2mm\)/);assert.match(designCss({parts:{school:{size:20}}}),/font-size:20px/);
});

test('midyear designs keep independent drafts, revisions, publication and rollback per school',()=>{
 const f=fixture();
 try{
  const args=[f.db,f.uid,f.sid];
  const monthly={parts:{school:{size:14}}},mid={parts:{title:{size:19},logo:{x:1}}};
  saveCertificateDesign(...args,{action:'publish',revision:0,design:monthly});
  const initial=readCertificateDesign(f.db,f.sid);
  const read=()=>certificateDesignSettings(...args,'mid');
  const save=(action,revision,design)=>saveCertificateDesign(...args,{kind:'mid',action,revision,design});
  assert.equal(read().revision,0);
  assert.deepEqual(save('draft',0,mid).draft,mid);
  assert.deepEqual(read().published,{parts:{}});
  assert.throws(()=>save('publish',0,mid),/تغير/);
  assert.deepEqual(save('publish',1,mid).published,mid);
  assert.deepEqual(save('restore',2).published,{parts:{}});
  assert.deepEqual(read().previous,mid);
  assert.deepEqual(save('restore',3).published,mid);
  assert.deepEqual(readCertificateDesign(f.db,f.sid),initial);
  const other=createSchool(f.db,f.owner,{name:'Other School'});
  assert.deepEqual(readCertificateDesign(f.db,other,'mid').published,{parts:{}});
  assert.throws(()=>certificateDesignSettings(f.db,f.uid,other,'mid'));
  for(const kind of ['final','',null,'unknown']){
   assert.throws(()=>certificateDesignSettings(...args,kind));
   assert.throws(()=>saveCertificateDesign(...args,{kind,revision:0,action:'publish',design:mid}));
  }
  f.db.prepare("UPDATE users SET role='branch_manager',branch_id=? WHERE id=?").run(f.bid,f.uid);
  assert.throws(read);
  assert.throws(()=>save('publish',4,mid));
 }finally{f.db.close();}
});
