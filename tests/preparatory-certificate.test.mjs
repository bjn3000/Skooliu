import test from 'node:test';
import assert from 'node:assert/strict';
import {preparePreparatorySnapshot} from '../src/modules/preparatory-certificate.mjs';
import {archiveSearch,archiveDetail,importArchiveEntries,archiveEnrollmentStatus} from '../src/modules/certificate-archive.mjs';
import {saveCertificateRequirements} from '../src/modules/certificate-requirements.mjs';
import {fixture} from './monthly-marks.test.mjs';
import {buildYearEndCertificates,preparatoryOptionalSubjects} from '../src/modules/year-end-certificates.mjs';
const source=()=>({year:'2025/2026',school:{name:'School'},certificates:[{template:null,student:{name:'طالب تجريبي',gradeKey:'0',grade:'التمهيدي',section:'أ'},rows:[],total:90,percentage:90,result:'ناجح',complete:true}],source:{allSubjectRows:[{name:'الرياضيات',first:50,second:40,total:90,totalWords:'تسعون',twenty:18},{name:'الفيزياء',first:'',second:'',total:0}]}});

test('absent optional preparatory subjects are blank and printable, entered zero and mismatches are preserved',()=>{
 const snapshot=source();snapshot.source.allSubjectRows.push(...preparatoryOptionalSubjects.map(name=>({name,active:true,first:'',second:'',total:0,totalWords:'',twenty:0})));
 const original=JSON.stringify(snapshot.source),c=preparePreparatorySnapshot(snapshot).certificates[0];
 assert.equal(c.complete,true);assert.equal(JSON.stringify(snapshot.source),original);
 for(const name of preparatoryOptionalSubjects){const r=c.rows.find(r=>r.name===name);assert.equal(r.active,false);assert.equal(r.total,null);assert.equal(r.totalWords,'');}
 const zero=source();zero.source.allSubjectRows.push({name:'الحاسوب',first:0,second:0,total:0,totalWords:'صفر'});
 const z=preparePreparatorySnapshot(zero).certificates[0];assert.equal(z.complete,true);assert.equal(z.rows.find(r=>r.name==='الحاسوب').active,true);assert.equal(z.rows.find(r=>r.name==='الحاسوب').total,0);
 const partial=source();partial.source.allSubjectRows.push({name:'الحاسوب',first:20,second:null,total:null});assert.equal(preparePreparatorySnapshot(partial).certificates[0].complete,false);
 const mismatch=source();mismatch.source.allSubjectRows.push({name:'العلوم والصحة',first:50,second:50,total:100});assert.ok(preparePreparatorySnapshot(mismatch).certificates[0].readinessIssues.includes('المجموع المحفوظ لا يساوي مجموع المواد'));
});

test('live preparatory printing excludes wholly unentered optional subjects from the result',()=>{
 const data=buildYearEndCertificates({report:{school:{name:'School'},groups:[{gradeKey:'0',grade:'التمهيدي',section:'أ',students:[{enrollmentId:'one',name:'طالب'}]}]},input:{mode:'class'},studentDetails:()=>({}),summaryFor:()=>({rows:[{name:'الرياضيات',kind:1,term1:50,term2:40,first:{},second:{}},...preparatoryOptionalSubjects.map(name=>({name,kind:1,term1:null,term2:null,first:{},second:{}}))]})});
 const c=data.certificates[0];assert.equal(c.complete,true);assert.equal(c.total,90);assert.equal(c.maximum,100);assert.equal(c.rows.filter(r=>r.active).length,1);
});
test('preparatory mapping matches subjects, preserves zero and rejects missing or inconsistent results',()=>{
 let s=source();const c=preparePreparatorySnapshot(s).certificates[0];assert.equal(c.template,'preparatory');assert.equal(c.rows.length,8);assert.equal(c.rows[4].total,90);assert.equal(c.complete,true);
 s=source();s.source.allSubjectRows[0].first=0;s.source.allSubjectRows[0].total=40;s.certificates[0].total=40;assert.equal(preparePreparatorySnapshot(s).certificates[0].complete,true);
 s=source();s.certificates[0].total=89;assert.ok(preparePreparatorySnapshot(s).certificates[0].readinessIssues.includes('المجموع المحفوظ لا يساوي مجموع المواد'));
 s=source();s.source.allSubjectRows[0].first='';assert.equal(preparePreparatorySnapshot(s).certificates[0].complete,false);
 s=source();s.source.allSubjectRows[1].total=10;assert.ok(preparePreparatorySnapshot(s).certificates[0].readinessIssues.some(x=>x.includes('خارج القالب')));
 s=source();s.certificates[0].percentage=null;assert.ok(preparePreparatorySnapshot(s).certificates[0].readinessIssues.includes('النسبة غير مدخلة'));
});
test('archive read and print projection supplies preparatory template without mutating stored versions',()=>{
 const f=fixture();try{saveCertificateRequirements(f.db,f.uid,f.sid,{revision:0,required:['year','schoolNumber']});
 const snapshot=source();importArchiveEntries(f.db,f.uid,f.sid,[{key:'prep',yearKey:'2025-2026',branch:'1',number:'1',digest:'test',snapshot}]);
 const row=archiveSearch(f.db,f.uid,f.sid,{all:true}).rows[0];assert.equal(row.printable,true);assert.equal(row.subjects.length,8);
 const detail=archiveDetail(f.db,f.uid,f.sid,row.id);assert.equal(detail.snapshot.certificates[0].template,'preparatory');assert.deepEqual(detail.missingRequired,[]);
 const saved=JSON.parse(f.db.prepare('SELECT snapshot_json FROM certificate_archive_versions WHERE archive_id=?').get(row.id).snapshot_json);assert.deepEqual(saved,snapshot);
 }finally{f.db.close();}
});

test('archive activity derives from the exact source classification and does not infer missing classifications',()=>{
 const snap=value=>({source:{original:{A:{header:'التصنيف',value}}}});
 assert.equal(archiveEnrollmentStatus(snap('مستمر')).active,true);
 for(const value of ['سحب','منقطع','انتظار','مستمع',''])assert.equal(archiveEnrollmentStatus(snap(value)).active,false);
 assert.equal(archiveEnrollmentStatus({}).active,null);
});
