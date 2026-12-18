import {pendingGradeRequests} from './grade-requests.mjs';
import {randomUUID} from 'node:crypto';
import {actorFor,requireRole,requireSchool} from '../core/access.mjs';
import {DomainError} from '../core/errors.mjs';
import {transaction} from '../core/database.mjs';
import {compareAcademicStudents} from '../core/student-order.mjs';

export const applicationCatalog=Object.freeze([
 {key:'students',name:'الطلاب وأولياء الأمور',group:'الدراسة',description:'ملفات الطلاب وأولياء الأمور والقيد والصفوف والشعب.',ready:true,essential:true,dependencies:[]},
 {key:'academics',name:'الدرجات والشهادات',group:'الدراسة',description:'الرصد الشهري والفصلي وطلبات تعديل الدرجات والكشوف والشهادات.',ready:true,dependencies:['students']},
 {key:'exams',name:'كنترول الاختبارات',group:'الدراسة',description:'أرقام الجلوس والقاعات وتوزيع الطلاب وطباعة البطاقات.',ready:true,dependencies:['academics']},
 {key:'finance',name:'الحسابات والتحصيل',group:'المالية والخدمات',description:'دليل الحسابات والخزائن والسندات والقيود والتقارير المالية.',ready:true,dependencies:[]},
 {key:'transport',name:'النقل المدرسي',group:'المالية والخدمات',description:'خطوط الباصات ورسوم نقل الطلاب وربطها بالقيد السنوي.',ready:true,dependencies:['students']},
 {key:'attendance',name:'حضور الطلاب والموظفين',group:'تطبيقات قادمة',description:'حضور يدوي وإجازات ودوام؛ يحتاج تنفيذ قواعد الحضور.',ready:false,dependencies:['students']},
 {key:'payroll',name:'رواتب الموظفين',group:'تطبيقات قادمة',description:'عقود وبنود ومسيرات الرواتب؛ يحتاج تنفيذ قواعد الاعتماد والصرف.',ready:false,dependencies:[]},
 {key:'fingerprint',name:'ربط أجهزة البصمة',group:'تطبيقات قادمة',description:'إضافة مستقلة للحضور؛ تُحدد الأجهزة وطريقة المزامنة عند تجهيزها.',ready:false,dependencies:['attendance']}
]);
const fail=(code,message)=>{throw new DomainError(code,message);};
function authorize(db,uid,sid){const actor=actorFor(db,uid);requireSchool(actor,sid);if(!db.prepare('SELECT id FROM schools WHERE id=? AND active=1').get(sid))fail('NOT_FOUND','المدرسة غير متاحة');return actor;}
function configuration(db,sid){const saved=db.prepare('SELECT * FROM school_applications WHERE school_id=?').all(sid);return applicationCatalog.map(app=>{const r=saved.find(v=>v.app_key===app.key);return {...app,allowed:app.essential?true:r?!!r.allowed:app.ready,enabled:app.essential?true:r?!!r.enabled:app.ready,revision:r?.revision||0};});}
export function schoolApplications(db,uid,sid){const actor=authorize(db,uid,sid),apps=configuration(db,sid);function available(app){return app.ready&&app.allowed&&app.enabled&&app.dependencies.every(key=>available(apps.find(a=>a.key===key)));}return {schoolId:sid,canManage:actor.role==='school_admin'||actor.role==='platform_owner',canEntitle:actor.role==='platform_owner',apps:apps.map(app=>({...app,effective:available(app)}))};}
export function saveSchoolApplication(db,uid,sid,key,input){return transaction(db,()=>{
 const actor=authorize(db,uid,sid);requireRole(actor,['school_admin','platform_owner']);
 if(Object.keys(input).some(k=>!['revision','enabled','allowed'].includes(k)))fail('INVALID_INPUT','حقل غير معروف');
 if(!Number.isInteger(input.revision)||input.revision<0)fail('INVALID_INPUT','إصدار التطبيق غير صحيح');
 for(const k of ['enabled','allowed'])if(k in input&&typeof input[k]!=='boolean')fail('INVALID_INPUT','حالة التطبيق غير صحيحة');
 if('allowed' in input)requireRole(actor,['platform_owner']);
 if(!('allowed' in input)&&!('enabled' in input))fail('INVALID_INPUT','لا يوجد تعديل');
 const apps=configuration(db,sid),app=apps.find(a=>a.key===key);if(!app)fail('NOT_FOUND','التطبيق غير موجود');
 if(app.essential)fail('INVALID_INPUT','التطبيق الأساسي لا يُعطّل');
 if(!app.ready)fail('INVALID_INPUT','هذا التطبيق قيد التجهيز وغير متاح للتفعيل');
 if(app.revision!==input.revision)fail('CONFLICT','تغير إعداد التطبيق؛ حدّث القائمة ثم أعد المحاولة');
 const allowed=input.allowed??app.allowed,enabled=!allowed?false:(input.enabled??app.enabled);
 if(input.enabled&&!allowed&&input.allowed!==false)fail('FORBIDDEN','هذا التطبيق غير متاح للمدرسة؛ راجع إدارة المنصة');
 if(enabled&&app.dependencies.some(dep=>!schoolApplications(db,uid,sid).apps.find(a=>a.key===dep)?.effective))fail('INVALID_INPUT','فعّل التطبيقات المرتبطة أولًا');
 const changed=[{...app,allowed,enabled}];
 if(!enabled||!allowed){const disabled=new Set([key]);let added=true;while(added){added=false;for(const a of apps)if(!disabled.has(a.key)&&a.dependencies.some(k=>disabled.has(k))){disabled.add(a.key);added=true;if(a.enabled)changed.push({...a,enabled:false});}}}
 const now=new Date().toISOString();for(const a of changed){db.prepare(`INSERT INTO school_applications(school_id,app_key,allowed,enabled,revision,updated_by,updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(school_id,app_key) DO UPDATE SET allowed=excluded.allowed,enabled=excluded.enabled,revision=excluded.revision,updated_by=excluded.updated_by,updated_at=excluded.updated_at`).run(sid,a.key,+a.allowed,+a.enabled,a.revision+1,uid,now);}
 db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,null,uid,'applications.changed',key,JSON.stringify({changes:changed.map(a=>({key:a.key,before:apps.find(x=>x.key===a.key),allowed:a.allowed,enabled:a.enabled}))}),now);
 return schoolApplications(db,uid,sid);
 });}
export function applicationForRoute(resource){
 if(/^(bus-fees|enrollment-transport)(\/|$)/.test(resource))return 'transport';
 if(/^(exam-room-report|exam-secrets|exam-seats|exam-rooms|exam-room-delete|exam-seat-clear|exam-seat-room|exam-seat-cards|exam-seat-preview)(\/|$)/.test(resource))return 'exams';
 if(/^(teacher-workspace|teacher-assignments|grade-requests|academic-portal|certificate-archive|certificate-teachers|certificate-preview|student-transfer-certificate|certificate-design|academic-roster-report|class-term-exams|student-term-exams|student-monthly-marks|academic-rating-settings|coursework-settings|monthly-fill|monthly-copy|student-grade-summary|monthly-marks)(\/|$)/.test(resource))return 'academics';
 if(/^(accounts|account-next-code|opening|opening-import|payments|daily|financial-report|fee-notices|cash-monitor|currency|exchange-rates|guardian-account|receipts|treasury)(\/|$)/.test(resource))return 'finance';
 return null;
}
export function requireApplication(db,uid,sid,key){if(!key)return;const app=schoolApplications(db,uid,sid).apps.find(a=>a.key===key);if(!app?.effective)fail('FORBIDDEN','التطبيق «'+(app?.name||key)+'» غير مفعّل لهذه المدرسة. البيانات السابقة محفوظة.');}

export function schoolDashboard(db,uid,sid,input={}){
 const actor=authorize(db,uid,sid),apps=schoolApplications(db,uid,sid).apps;
 const enabled=key=>apps.some(a=>a.key===key&&a.effective);
 const permitted=key=>!actor.accessProfile||actor.accessProfile.permissions.includes(key);
 const canStudy=permitted('students.read')&&['school_admin','branch_manager','deputy','student_affairs','general_accountant','branch_accountant'].includes(actor.role);
 const canGrade=permitted('grades.read')&&['school_admin','branch_manager','student_affairs'].includes(actor.role);
 const canApprove=canGrade&&permitted('grades.approve')&&['school_admin','branch_manager'].includes(actor.role);
 const canFinance=permitted('finance.read')&&['school_admin','general_accountant','branch_accountant'].includes(actor.role);
 const department=input.department||'';if(!['','boys','girls'].includes(department))fail('INVALID_INPUT','القسم غير صحيح');
 const result={canStudy,canGrade,canApprove,canFinance,periodId:actor.academic_period_id||null,branchId:actor.branch_id||null,department,generatedAt:new Date().toISOString(),metrics:{},collections:[],grades:[],sections:[],applications:apps.filter(a=>a.effective).map(a=>a.key)};
 if(!actor.academic_period_id||!actor.branch_id)return result;
 const args=[sid,actor.branch_id,actor.academic_period_id,department,department];
 const from=` FROM student_enrollments e JOIN students s ON s.id=e.student_id LEFT JOIN academic_sections sec ON sec.id=e.section_id LEFT JOIN section_catalog cat ON cat.school_id=e.school_id AND cat.name_ar=sec.section_name WHERE e.school_id=? AND s.branch_id=? AND e.period_id=? AND s.active=1 AND (?='' OR cat.department=?)`;
 if(canStudy){result.metrics.students=db.prepare('SELECT COUNT(*) n'+from).get(...args).n;result.sections=db.prepare("SELECT sec.grade_code,COALESCE(sec.grade_name,'غير موزع') grade,COALESCE(sec.section_name,'—') section,cat.number AS sectionNumber,COUNT(*) count"+from+' GROUP BY sec.id ORDER BY sec.grade_code,sec.section_name').all(...args).sort(compareAcademicStudents);}
 if(canGrade&&enabled('academics')){if(canApprove)result.metrics.pendingGradeRequests=pendingGradeRequests(db,uid,sid).count;else result.metrics.draftRequests=db.prepare(`SELECT COUNT(*) n FROM grade_change_requests WHERE school_id=? AND branch_id=? AND period_id=? AND status='draft'`).get(sid,actor.branch_id,actor.academic_period_id).n;result.metrics.markRecords=db.prepare('SELECT COUNT(*) n FROM monthly_marks m WHERE m.enrollment_id IN(SELECT e.id'+from+')').get(...args).n;}
 if(canGrade&&enabled('exams')){result.metrics.withoutSeats=db.prepare('SELECT COUNT(*) n'+from+' AND NOT EXISTS(SELECT 1 FROM exam_seats x WHERE x.enrollment_id=e.id AND x.seat_number IS NOT NULL)').get(...args).n;result.metrics.withoutRooms=db.prepare('SELECT COUNT(*) n'+from+' AND NOT EXISTS(SELECT 1 FROM exam_seats x WHERE x.enrollment_id=e.id AND x.room_id IS NOT NULL)').get(...args).n;}
 if(canFinance&&enabled('finance')){const p=db.prepare('SELECT start_date,end_date FROM school_periods WHERE id=?').get(actor.academic_period_id);result.collections=db.prepare(`SELECT voucher_kind,currency,COUNT(*) count,SUM(amount) amount FROM receipts WHERE school_id=? AND branch_id=? AND state='posted' AND entry_date BETWEEN ? AND ? GROUP BY voucher_kind,currency`).all(sid,actor.branch_id,p.start_date,p.end_date);result.metrics.draftVouchers=db.prepare(`SELECT COUNT(*) n FROM receipts WHERE school_id=? AND branch_id=? AND state='draft' AND entry_date BETWEEN ? AND ?`).get(sid,actor.branch_id,p.start_date,p.end_date).n;}
 return result;
}
