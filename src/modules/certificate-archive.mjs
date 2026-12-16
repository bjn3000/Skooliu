import {ahmedFilter} from '../core/ahmed-filter.mjs';
import {preparePreparatorySnapshot} from './preparatory-certificate.mjs';
import {archiveCertificatePolicy,certificateRequirementPolicy,missingCertificateFields,requireCertificateFields} from './certificate-requirements.mjs';
import {correctArchivedAssessment} from './archive-assessment.mjs';
import {randomUUID,createHash} from 'node:crypto';
import {actorFor,requireRole,requireSchool} from '../core/access.mjs';
import {workspaceScope} from '../core/workspace-scope.mjs';
import {DomainError} from '../core/errors.mjs';
import {transaction} from '../core/database.mjs';
import {templateForGrade} from './year-end-certificates.mjs';
import {certificatePreview} from './monthly-marks.mjs';
const fail=message=>{throw new DomainError('INVALID_INPUT',message);};
export const archiveDigest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const normalize=value=>String(value||'').normalize('NFKC').replace(/[\u064b-\u065f\u0670ـ]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').trim();
function authorize(db,uid,sid,write=false){const a=actorFor(db,uid);requireSchool(a,sid);requireRole(a,write?['platform_owner','school_admin']:['platform_owner','school_admin','branch_manager','student_affairs']);return a;}
function branchScope(db,a){if(['platform_owner','school_admin'].includes(a.role))return null;const b=db.prepare('SELECT number FROM branches WHERE id=? AND school_id=?').get(a.branch_id,a.school_id);if(!b)fail('حدد الفرع');return String(b.number);}
function record(db,uid,sid,id,write=false){const a=authorize(db,uid,sid,write),row=db.prepare('SELECT * FROM certificate_archive WHERE id=? AND school_id=?').get(id,sid);if(!row||branchScope(db,a)!==null&&row.source_branch!==branchScope(db,a))fail('الشهادة غير متاحة');return {a,row};}
function current(db,row){return preparePreparatorySnapshot(JSON.parse(db.prepare('SELECT snapshot_json FROM certificate_archive_versions WHERE archive_id=? AND revision=?').get(row.id,row.revision).snapshot_json));}
export function archiveEnrollmentStatus(snapshot){const cell=Object.values(snapshot.source?.original||{}).find(v=>v&&String(v.header||'').trim()==='التصنيف');const classification=cell?String(cell.value??'').trim():null;return {classification,active:classification===null?null:classification==='مستمر'};}
function audit(db,uid,sid,action,id,details){db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,null,uid,action,id,JSON.stringify(details),new Date().toISOString());}
export function archiveSearch(db,uid,sid,input={}){
 const a=authorize(db,uid,sid),branch=branchScope(db,a);const args=[sid],where=['school_id=?'];if(branch!==null){where.push('source_branch=?');args.push(branch);}
 const base=where.join(' AND '),baseArgs=[...args];
 const years=db.prepare('SELECT year_key AS key,year_label AS label,COUNT(*) AS count FROM certificate_archive WHERE '+base+' GROUP BY year_key,year_label ORDER BY year_key DESC').all(...args);
 const grades=db.prepare('SELECT grade_code AS code,MIN(grade_name) AS name FROM certificate_archive WHERE '+base+' GROUP BY grade_code ORDER BY CAST(grade_code AS INTEGER),grade_code').all(...args);
 const sections=db.prepare("SELECT DISTINCT section FROM certificate_archive WHERE "+base+" AND TRIM(COALESCE(section,''))<>'' ORDER BY section").all(...baseArgs).map(r=>r.section);
 if(input.year){where.push('year_key=?');args.push(String(input.year));}if(input.grade){where.push('grade_code=?');args.push(String(input.grade));}if(input.section){where.push('section=?');args.push(String(input.section));}
 if(input.q){
  const q=ahmedFilter(input.q);
  if(q.length>200)fail('نص البحث طويل');
  // Match old and new snapshots before counting and paging. Keep numbers exact and wildcards literal.
  if(q){where.push('(instr(ahmed_filter(name),?)>0 OR ahmed_filter(student_number)=?)');args.push(q,q);}
 }
 const all=input.all==='1'||input.all===true;
 const page=all?1:Math.max(1,Math.min(100000,Number(input.page)||1));if(!Number.isInteger(page))fail('رقم الصفحة غير صحيح');
 const total=db.prepare('SELECT COUNT(*) n FROM certificate_archive WHERE '+where.join(' AND ')).get(...args).n;
 const rows=db.prepare('SELECT id,year_key AS yearKey,year_label AS year,source_branch AS branch,student_number AS number,name,grade_name AS grade,grade_code AS gradeCode,section,revision,source_kind AS source FROM certificate_archive WHERE '+where.join(' AND ')+' ORDER BY year_key DESC,CAST(grade_code AS INTEGER),section,name,id'+(all?'':' LIMIT 50 OFFSET ?')).all(...args,...(all?[]:[(page-1)*50]));
 const policy=certificateRequirementPolicy(db,sid);
 const getSnapshot=db.prepare('SELECT snapshot_json FROM certificate_archive_versions WHERE archive_id=? AND revision=?');
 for(const r of rows){const snapshot=preparePreparatorySnapshot(JSON.parse(getSnapshot.get(r.id,r.revision).snapshot_json)),c=snapshot.certificates[0];r.fields={...c.student,schoolName:snapshot.school.name,...snapshot.school.profile,...c.annotations,hijriYear:snapshot.hijriYear};Object.assign(r,archiveEnrollmentStatus(snapshot));r.subjects=c.rows;r.summary={total:c.total,percentage:c.percentage,result:c.result,ranking:c.ranking};r.readinessIssues=c.readinessIssues||[];r.missingRequired=missingCertificateFields(snapshot,archiveCertificatePolicy(policy,r.yearKey));r.printable=!!c.template&&c.complete&&!r.missingRequired.length;}
 return {years,grades,sections,rows,total,page,pageSize:all?total:50,all,canEdit:['platform_owner','school_admin'].includes(a.role)};
}
export function archiveDetail(db,uid,sid,id,revision=null){
 const {row}=record(db,uid,sid,id);const rev=revision===null?row.revision:Number(revision);if(!Number.isInteger(rev)||rev<1)fail('رقم النسخة غير صحيح');
 const saved=db.prepare('SELECT snapshot_json FROM certificate_archive_versions WHERE archive_id=? AND revision=?').get(id,rev);if(!saved)fail('النسخة غير موجودة');
 const history=db.prepare('SELECT v.revision,v.reason,v.created_at AS createdAt,u.name AS actor,v.changes_json AS changes FROM certificate_archive_versions v JOIN users u ON u.id=v.actor_id WHERE v.archive_id=? ORDER BY v.revision DESC').all(id).map(v=>({...v,changes:JSON.parse(v.changes)}));
 const snapshot=preparePreparatorySnapshot(JSON.parse(saved.snapshot_json)),policy=archiveCertificatePolicy(certificateRequirementPolicy(db,sid),row.year_key);return {...archiveEnrollmentStatus(snapshot),missingRequired:missingCertificateFields(snapshot,policy),requirements:policy,id,revision:rev,currentRevision:row.revision,year:row.year_label,branch:row.source_branch,number:row.student_number,snapshot,history};
}
function addRecord(db,uid,sid,entry,sourceKind){
 const now=new Date().toISOString(),id=randomUUID(),c=entry.snapshot.certificates[0],s=c.student;
 db.prepare('INSERT INTO certificate_archive(id,school_id,year_key,year_label,source_branch,student_number,name,search_name,grade_code,grade_name,section,revision,source_kind,source_key,source_digest,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,sid,entry.yearKey,entry.snapshot.year,String(entry.branch),String(entry.number),s.name,normalize(s.name),String(s.gradeKey),s.grade,s.section||'',1,sourceKind,entry.key,entry.digest,now,now);
 db.prepare('INSERT INTO certificate_archive_versions VALUES(?,?,?,?,?,?,?)').run(id,1,JSON.stringify(entry.snapshot),entry.reason||'استيراد المرجع الأصلي',uid,now,JSON.stringify([]));return id;
}
export function importArchiveEntries(db,uid,sid,entries,{sourceName,fileDigest}={}){authorize(db,uid,sid,true);if(!Array.isArray(entries)||!entries.length||entries.length>20000)fail('دفعة الأرشيف غير صحيحة');
 return transaction(db,()=>{let added=0,skipped=0;const conflicts=[],seen=new Set();
  for(const e of entries){if(!e.key||seen.has(e.key)||!/^\d{4}-\d{4}$/.test(e.yearKey)||!e.snapshot?.certificates?.[0]?.student?.name)fail('سجل أرشيف ناقص أو مكرر');seen.add(e.key);const old=db.prepare('SELECT id,source_digest FROM certificate_archive WHERE school_id=? AND source_key=?').get(sid,e.key);if(old){if(old.source_digest===e.digest)skipped++;else conflicts.push({key:e.key,row:e.snapshot.source?.row});continue;}requireCertificateFields(e.snapshot,archiveCertificatePolicy(certificateRequirementPolicy(db,sid),e.yearKey));addRecord(db,uid,sid,e,'excel');added++;}
  if(conflicts.length)fail('يوجد '+conflicts.length+' سجلًا محفوظًا بقيم مختلفة؛ لم يتم استبداله. راجع التصحيحات من الأرشيف.');
  audit(db,uid,sid,'certificate_archive.imported',randomUUID(),{sourceName,fileDigest,added,skipped});return {added,skipped};
 });
}
export function archiveLivePreview(db,uid,sid,input){authorize(db,uid,sid,true);const data=certificatePreview(db,uid,sid,{...input,kind:'final'});if(!data.certificates.length||data.certificates.some(c=>!c.complete))fail('أكمل الدرجات الرسمية لجميع الطلاب المحددين قبل الترحيل للأرشيف');const policy=certificateRequirementPolicy(db,sid);for(const c of data.certificates)requireCertificateFields({...data,certificates:[c]},policy);return {data,token:archiveDigest({data,policy})};}
export function archiveLiveCommit(db,uid,sid,input){return transaction(db,()=>{const {data,token}=archiveLivePreview(db,uid,sid,input);if(token!==input.token)fail('تغيرت بيانات الشهادات؛ أعد المعاينة قبل الترحيل');const context=workspaceScope.getStore(),period=db.prepare('SELECT * FROM school_periods WHERE id=?').get(context.periodId),branch=db.prepare('SELECT number FROM branches WHERE id=?').get(context.branchId);const yearKey=period.start_date.slice(0,4)+'-'+period.end_date.slice(0,4);const ids=[];
 for(const c of data.certificates){const number=String(c.student.number),key=yearKey+'|'+branch.number+'|'+number;if(db.prepare('SELECT id FROM certificate_archive WHERE school_id=? AND source_key=?').get(sid,key))fail('توجد شهادة مؤرشفة لأحد الطلاب في هذه السنة؛ استخدم التصحيح المراقب بدل استبدالها');const snapshot={kind:'final',archived:true,year:data.year,hijriYear:data.hijriYear,school:data.school,certificates:[c],source:{kind:'live',periodId:period.id,enrollmentId:c.student.enrollmentId}};ids.push(addRecord(db,uid,sid,{key,yearKey,branch:branch.number,number,snapshot,digest:archiveDigest(snapshot),reason:'ترحيل شهادة نهاية العام من الدرجات الرسمية'},'live'));}
 audit(db,uid,sid,'certificate_archive.archived',randomUUID(),{year:data.year,count:ids.length,ids});return {added:ids.length};});}
const editFields={certificateName:'اسم الطالب الرباعي',surname:'اللقب',birthDate:'تاريخ الميلاد',birthPlace:'محل الميلاد',gender:'الجنس',nationality:'الجنسية',section:'الشعبة',schoolNumber:'الرقم المدرسي',teacherName:'مربي الصف',gradeKey:'الصف'};
const annotationFields={attendanceDays:'عدد أيام الحضور',teacherRemarks:'ملاحظات مربي الصف',principalRemarks:'ملاحظات مدير المدرسة',guardianRemarks:'ملاحظات ولي الأمر'};
const schoolFields={schoolName:'اسم المدرسة',governorate:'المحافظة',district:'المديرية',principalName:'مدير المدرسة',districtSpecialist:'مختص المديرية',districtExamHead:'رئيس قسم الاختبارات بالمديرية',districtEducationDirector:'مدير التربية بالمديرية',governorateSpecialist:'مختص المحافظة',governorateExamDirector:'مدير الاختبارات بالمحافظة',governorateEducationDirector:'مدير التربية بالمحافظة',generalExamDirector:'مدير عام الاختبارات',attestationDirector:'مدير التصديقات'};
const gradeNames={'0':'التمهيدي','1':'الأول','2':'الثاني','3':'الثالث','4':'الرابع','5':'الخامس','6':'السادس','7':'السابع','8':'الثامن','9':'التاسع','10':'الأول الثانوي','11S':'الثاني الثانوي علمي','11L':'الثاني الثانوي أدبي','12S':'الثالث الثانوي علمي','12L':'الثالث الثانوي أدبي'};
export function correctArchivedCertificate(db,uid,sid,id,input){return transaction(db,()=>{
 const {row}=record(db,uid,sid,id,true);if(input.revision!==row.revision)fail('تغيرت الشهادة؛ افتح أحدث نسخة قبل التعديل');if(typeof input.reason!=='string'||input.reason.trim().length<5||input.reason.length>1000)fail('سبب التصحيح مطلوب');if(!input.fields||Object.keys(input.fields).some(k=>!Object.hasOwn(editFields,k)&&!Object.hasOwn(schoolFields,k)&&!Object.hasOwn(annotationFields,k)))fail('حقول التصحيح غير صحيحة');
 const snapshot=current(db,row),c=snapshot.certificates[0],s=c.student,changes=[];
 for(const [key,value] of Object.entries(input.fields)){if(typeof value!=='string'||value.length>200)fail('قيمة الحقل غير صحيحة');const v=value.trim();if(['certificateName','schoolName'].includes(key)&&!v)fail('الاسم مطلوب');if(key==='gender'&&!['','male','female'].includes(v))fail('الجنس غير صحيح');if(key==='gradeKey'){if(!Object.hasOwn(gradeNames,v))fail('الصف غير صحيح');if(templateForGrade(v)!==c.template)fail('تغيير الصف إلى قالب مختلف يحتاج مطابقة المواد والدرجات أولًا');}if(Object.hasOwn(annotationFields,key)){if(key==='attendanceDays'&&v&&!/^(0|[1-9]\d{0,2})$/.test(v))fail('عدد أيام الحضور عدد صحيح');if(key==='attendanceDays'&&Number(v)>366)fail('عدد أيام الحضور يتجاوز السنة');if(key!=='attendanceDays'&&v.length>40)fail('الملاحظة لا تتجاوز 40 حرفًا لتناسب خانة الشهادة');}const target=Object.hasOwn(annotationFields,key)?(c.annotations??={}):key==='schoolName'?snapshot.school:Object.hasOwn(schoolFields,key)?(snapshot.school.profile??={}):s,field=key==='schoolName'?'name':key;const old=String(target[field]??'');if(old!==v){changes.push({field:editFields[key]||schoolFields[key]||annotationFields[key],before:old,after:v});target[field]=v;}}
 correctArchivedAssessment(c,input.assessment,changes);
 if(!changes.length)fail('لا يوجد تغيير للحفظ');s.name=[s.certificateName,s.surname].filter(Boolean).join(' ');if('gradeKey' in input.fields)s.grade=gradeNames[s.gradeKey];
 const revision=row.revision+1,now=new Date().toISOString();db.prepare('INSERT INTO certificate_archive_versions VALUES(?,?,?,?,?,?,?)').run(id,revision,JSON.stringify(snapshot),input.reason.trim(),uid,now,JSON.stringify(changes));
 db.prepare('UPDATE certificate_archive SET name=?,search_name=?,grade_code=?,grade_name=?,section=?,revision=?,updated_at=? WHERE id=?').run(s.name,normalize(s.name),s.gradeKey,s.grade,s.section||'',revision,now,id);audit(db,uid,sid,'certificate_archive.corrected',id,{revision,reason:input.reason.trim(),changes});return archiveDetail(db,uid,sid,id);
});}
