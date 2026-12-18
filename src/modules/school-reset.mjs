import {createHash,randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync} from 'node:fs';
import {dirname,join,basename} from 'node:path';
import {actorFor,requireRole} from '../core/access.mjs';
import {DomainError} from '../core/errors.mjs';
import {transaction} from '../core/database.mjs';
const fail=message=>{throw new DomainError('INVALID_INPUT',message);};
// Ordered child-first. Identity, users and their branch permissions are preserved.
// Templates are static application files. Archive deletion is an explicit option.
const direct='school_id=?';
const plans=[
 ['fee_notices',direct,'إشعارات الرسوم'],
 ['staff_teaching_assignments','section_id IN(SELECT id FROM academic_sections WHERE school_id=?)','تكليفات التدريس من سجل الموظفين'],
 ['teacher_assignments','section_id IN(SELECT id FROM academic_sections WHERE school_id=?)','توزيع صفوف المعلمين وموادهم'],
 ['exam_secret_numbers',direct,'الأرقام السرية للاختبارات'],
 ['student_deliveries',direct,'تسليم الكتب والزي'],
 ['student_document_files',direct,'وثائق الطلاب والدراسة السابقة'],
 ['student_import_changes','batch_id IN(SELECT id FROM student_import_batches WHERE school_id=?)','سجل استيراد الطلاب'],
 ['student_import_baselines','student_id IN(SELECT id FROM students WHERE school_id=?)','مرجع استيراد الطلاب'],
 ['student_import_batches',direct,'دفعات استيراد الطلاب'],
 ['grade_change_requests',direct,'طلبات تعديل الدرجات'],
 ['certificate_first_prints','enrollment_id IN(SELECT id FROM student_enrollments WHERE school_id=?)','مرجع أول طباعة للشهادات الشهرية والنصفية'],
 ['monthly_marks','enrollment_id IN(SELECT id FROM student_enrollments WHERE school_id=?)','الدرجات الشهرية'],
 ['term_exam_marks','enrollment_id IN(SELECT id FROM student_enrollments WHERE school_id=?)','درجات الاختبارات'],
 ['exam_seats',direct,'أرقام الجلوس'],['exam_rooms',direct,'قاعات الاختبارات'],
 ['enrollment_subjects','enrollment_id IN(SELECT id FROM student_enrollments WHERE school_id=?)','مواد الطلاب'],
 ['student_enrollments',direct,'القيد السنوي'],
 ['students',direct,'الطلاب'],['guardian_accounts','guardian_id IN(SELECT id FROM guardians WHERE school_id=?)','ربط حسابات أولياء الأمور'],['guardians',direct,'أولياء الأمور'],
 ['certificate_teachers','section_id IN(SELECT id FROM academic_sections WHERE school_id=?)','أسماء مربي الصفوف'],
 ['school_study_settings',direct,'فترات دوام المدرسة'],['academic_sections',direct,'الصفوف والشعب'],['coursework_settings',direct,'إعدادات المحصلة'],['academic_rating_settings',direct,'إعدادات التقديرات'],
 ['subject_plans',direct,'خطط المواد'],['subject_catalog',direct,'دليل المواد'],['section_catalog',direct,'دليل الشعب'],
 ['fee_schedules',direct,'جداول الرسوم'],['bus_fees',direct,'خطوط النقل'],
 ['receipt_allocations','receipt_id IN(SELECT id FROM receipts WHERE school_id=?)','توزيع سندات القبض'],
 ['receipt_lines','receipt_id IN(SELECT id FROM receipts WHERE school_id=?)','بنود السندات'],['receipts',direct,'سندات القبض والصرف'],
 ['opening_lines','entry_id IN(SELECT id FROM opening_entries WHERE school_id=?)','بنود الأرصدة الافتتاحية'],['opening_entries',direct,'الأرصدة الافتتاحية'],
 ['daily_lines','entry_id IN(SELECT id FROM daily_entries WHERE school_id=?)','بنود القيود'],['daily_entries',direct,'القيود اليومية'],
 ['treasury_accounts',direct,'الخزائن والبنوك'],['accounts',direct,'دليل الحسابات'],['exchange_rates',direct,'أسعار الصرف'],['accounting_settings',direct,'إعدادات العملة'],
 ['workspace_sessions','branch_id IN(SELECT id FROM branches WHERE school_id=?)','سياق جلسات الدخول'],
 ['school_periods',direct,'السنوات والفترات']
];
const deleteLocks=['opening_no_delete','opening_line_locked_delete','allocation_delete','receipt_lock_delete','receipt_line_delete','daily_no_delete','daily_line_locked_delete'];
function authorize(db,uid,sid){const a=actorFor(db,uid);requireRole(a,['platform_owner']);const school=db.prepare('SELECT id,name FROM schools WHERE id=?').get(sid);if(!school)fail('المدرسة غير موجودة');return school;}
const archivePlans=[['certificate_archive_versions','archive_id IN(SELECT id FROM certificate_archive WHERE school_id=?)','نسخ الشهادات وتصحيحاتها'],['certificate_archive',direct,'أرشيف الشهادات لجميع السنوات']];
const groups=[
 {key:'grades',label:'الدرجات وطلبات تعديلها',requires:[],tables:['grade_change_requests','monthly_marks','term_exam_marks','certificate_first_prints']},
 {key:'exams',label:'قاعات الاختبارات وأرقام الجلوس',requires:[],tables:['exam_secret_numbers','exam_seats','exam_rooms']},
 {key:'enrollments',label:'القيد السنوي ومواد الطلاب ودفعات الاستيراد',requires:['grades','exams'],tables:['student_deliveries','student_import_changes','student_import_batches','enrollment_subjects','student_enrollments']},
 {key:'students',label:'ملفات الطلاب وأولياء الأمور',requires:['enrollments'],tables:['student_document_files','student_import_baselines','students','guardian_accounts','guardians']},
 {key:'academics',label:'المواد والشعب والمربون وإعدادات الدرجات',requires:['enrollments'],tables:['staff_teaching_assignments','teacher_assignments','school_study_settings','certificate_teachers','academic_sections','coursework_settings','academic_rating_settings','subject_plans','subject_catalog','section_catalog']},
 {key:'fees',label:'لوائح الرسوم وخطوط النقل',requires:['enrollments'],tables:['fee_schedules','bus_fees']},
 {key:'finance',label:'الحسابات والسندات والقيود والإعدادات المالية',requires:[],tables:['fee_notices','guardian_accounts','receipt_allocations','receipt_lines','receipts','opening_lines','opening_entries','daily_lines','daily_entries','treasury_accounts','accounts','exchange_rates','accounting_settings']},
 {key:'periods',label:'السنوات والفترات الدراسية والمالية',requires:['academics','fees','finance'],tables:['workspace_sessions','school_periods']},
 {key:'archive',label:'أرشيف الشهادات وجميع نسخه وتصحيحاته',requires:[],tables:['certificate_archive_versions','certificate_archive']}
];
function selectedGroups(input){
 if(!Array.isArray(input.groups)||!input.groups.length||input.groups.length>groups.length||new Set(input.groups).size!==input.groups.length||input.groups.some(k=>!groups.some(g=>g.key===k)))fail('حدد مجموعات البيانات المطلوب تصفيرها؛ حدّث الصفحة إذا لم تظهر مربعات الاختيار');
 const chosen=groups.filter(g=>input.groups.includes(g.key));
 for(const g of chosen)for(const key of g.requires)if(!input.groups.includes(key))fail('تصفير «'+g.label+'» يتطلب أيضًا «'+groups.find(x=>x.key===key).label+'»');
 return chosen;
}
function state(db,sid){const h=createHash('sha256');const rows=[...plans,...archivePlans].map(([table,where,label])=>{const records=db.prepare('SELECT * FROM '+table+' WHERE '+where).all(sid).map(r=>JSON.stringify(r)).sort();h.update(table+JSON.stringify(records));return {table,label,count:records.length,archive:table.startsWith('certificate_archive')};});return {rows,token:h.digest('hex')};}
export function schoolResetPreview(db,uid,sid){const school=authorize(db,uid,sid),snapshot=state(db,sid);return {school,...snapshot,groups:groups.map(({key,label,requires,tables})=>({key,label,requires,rows:snapshot.rows.filter(r=>tables.includes(r.table))})),preserved:['قوالب الشهادات والنماذج الأساسية','اسم المدرسة وشعارها ورابطها واشتراكها','المدير وجميع المستخدمين وكلمات المرور والصلاحيات وفروعهم','إتاحة التطبيقات وسجل الرقابة على الإجراءات'],notice:'ضع علامة على مجموعات البيانات التي تريد حذفها. البيانات التابعة تُحدد معها وتظهر قبل التأكيد. الأرشيف لا يُحذف إلا عند اختياره. يبدأ ترقيم البيانات المحذوفة من البداية، وتبقى بقية المجموعات محفوظة.'};}
export function resetBackup(db,sid){
 const file=db.prepare('PRAGMA database_list').all().find(r=>r.name==='main')?.file;if(!file)fail('النسخة الاحتياطية تحتاج قاعدة محفوظة على القرص');
 const folder=join(dirname(file),'backups');mkdirSync(folder,{recursive:true,mode:0o700});const target=join(folder,'before-school-reset-'+Date.now()+'-'+randomUUID()+'.sqlite');
 db.prepare('VACUUM INTO ?').run(target);const copy=new DatabaseSync(target,{readOnly:true});try{if(copy.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||copy.prepare('PRAGMA foreign_key_check').all().length)fail('فشل التحقق من النسخة الاحتياطية');if(state(copy,sid).token!==state(db,sid).token)fail('تغيرت البيانات أثناء النسخ؛ أعد المعاينة');}finally{copy.close();}return basename(target);
}
export function resetSchoolData(db,uid,sid,input,{backup=resetBackup}={}){
 const preview=schoolResetPreview(db,uid,sid);if(input.confirmName!==preview.school.name)fail('اكتب اسم المدرسة كما يظهر لتأكيد التصفير');
 if(typeof input.reason!=='string'||input.reason.trim().length<5||input.reason.length>1000)fail('اكتب سبب التصفير بوضوح');
 const chosen=selectedGroups(input),tables=new Set(chosen.flatMap(g=>g.tables)),includeArchive=tables.has('certificate_archive');
 if(input.token!==preview.token)fail('تغيرت البيانات؛ أعد معاينة التصفير');
 const backupFile=backup(db,sid);if(!backupFile)fail('لم تنشأ نسخة احتياطية؛ أُلغي التصفير');
 return transaction(db,()=>{
  authorize(db,uid,sid);if(state(db,sid).token!==input.token)fail('تغيرت البيانات؛ أعد معاينة التصفير');
  const triggers=[...(tables.has('accounts')?deleteLocks:[]),...(includeArchive?['certificate_archive_versions_no_delete']:[])].map(name=>db.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name=?").get(name));if(triggers.some(t=>!t))fail('قواعد الحماية غير مطابقة؛ أُلغي التصفير');
  // The schema lock and transaction make this exception atomic; immutable audit
  // triggers are never removed. Any failure rolls back data AND trigger changes.
  for(const t of triggers)db.exec('DROP TRIGGER '+t.name);
  for(const [table,where] of [...plans,...archivePlans])if(tables.has(table))db.prepare('DELETE FROM '+table+' WHERE '+where).run(sid);
  for(const t of triggers)db.exec(t.sql);
  if(db.prepare('PRAGMA foreign_key_check').all().length)fail('فشل فحص ترابط البيانات؛ أُلغي التصفير');
  db.prepare('DELETE FROM sessions WHERE user_id IN(SELECT id FROM users WHERE school_id=?)').run(sid);
  const deleted=preview.rows.filter(r=>tables.has(r.table)),preserved=[...preview.preserved,...groups.filter(g=>!input.groups.includes(g.key)).map(g=>(g.tables.some(t=>tables.has(t))?'باقي بيانات ':'')+g.label)];
  const id=randomUUID();db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(id,sid,null,uid,'school.operational_reset',sid,JSON.stringify({reason:input.reason.trim(),groups:chosen.map(g=>g.key),includeArchive,backup:backupFile,deleted,preserved}),new Date().toISOString());
  return {ok:true,backup:backupFile,deleted,preserved};
 });
}
