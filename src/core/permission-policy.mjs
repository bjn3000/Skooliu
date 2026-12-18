import {DomainError} from './errors.mjs';

// Custom roles narrow a supported operational role. Legacy domain/school/branch
// and teacher-assignment checks remain authoritative; no impersonation occurs.
const academic=['branch_manager','student_affairs'];
const records=[...academic,'deputy','administrative'];
const finance=['general_accountant','branch_accountant'];
const delegatedFinance=[...finance,'branch_manager'];
const students=[...records,...finance];
export const roleBases={teacher:'المعلم',branch_manager:'مشرف الفرع',deputy:'الوكيل',student_affairs:'شؤون الطلاب',administrative:'إداري',general_accountant:'المحاسب العام',branch_accountant:'محاسب الفرع'};
export const permissionCatalog=[];
function add(key,label,group,bases,requires=[]){permissionCatalog.push({key,label,group,bases,requires});}
add('dashboard.read','عرض لوحة المتابعة','المتابعة',Object.keys(roleBases));
add('students.read','عرض ملفات الطلاب وأولياء الأمور','الطلاب',students);
add('students.write','إضافة وتعديل بيانات الطلاب وأولياء الأمور','الطلاب',academic,['students.read']);
add('enrollments.write','تعديل القيد والشعبة والتسجيل السنوي','الطلاب',academic,['students.read']);
add('students.import','استيراد وتحديث الطلاب','الطلاب',academic,['students.write']);
add('students.export','تصدير كشف الطلاب من الواجهة','الطلاب',students,['students.read']);
add('students.print','طباعة كشوف عناوين الطلاب وبياناتهم','الطلاب',students,['students.read']);
add('documents.read','عرض الوثائق والتسليم','الوثائق',records);
add('documents.write','تسجيل الوثائق والتسليم','الوثائق',academic,['documents.read']);
add('documents.print','طباعة كشف الوثائق من الواجهة','الوثائق',records,['documents.read']);
add('documents.export','تصدير كشف الوثائق من الواجهة','الوثائق',records,['documents.read']);
add('grades.read','عرض الدرجات والطلبات','الدرجات',[...academic,'teacher']);
add('grades.draft','حفظ وتعديل مسودات الدرجات','الدرجات',[...academic,'teacher'],['grades.read']);
add('grades.submit','إرسال طلب المعلم للمراجعة','الدرجات',['teacher'],['grades.draft']);
add('grades.cancel','إلغاء طلب غير مرحّل','الدرجات',[...academic,'teacher'],['grades.read']);
add('grades.approve','اعتماد طلبات الدرجات','الدرجات',['branch_manager'],['grades.read']);
add('grades.direct','اعتماد الإدخال الشخصي عند الحفظ','الدرجات',['branch_manager'],['grades.draft','grades.approve']);
add('grades.copy','نسخ الدرجات بين الأشهر','الدرجات',['branch_manager'],['grades.direct']);
add('roles.delegate','إدارة صلاحيات موظفي الفرع ضمن التفويض','الإدارة',['branch_manager']);
add('grades.revert','التراجع عن طلب مرحّل','الدرجات',['branch_manager'],['grades.read']);
add('grades.settings','ضبط احتساب الدرجات والتقديرات','الدرجات',['branch_manager'],['grades.read']);
add('certificates.print','إعداد الشهادات وكشوف الرصد للطباعة','الشهادات',academic,['grades.read']);
add('archive.read','عرض أرشيف الشهادات','الشهادات',academic);
add('archive.print','طباعة الشهادة المعروضة من الأرشيف','الشهادات',academic,['archive.read']);
add('teachers.assign','توزيع صفوف المعلمين وموادهم','الإدارة',['branch_manager']);
add('exams.read','عرض القاعات وأرقام الجلوس','الكنترول',academic,['grades.read']);
add('exams.write','تعديل القاعات وأرقام الجلوس والتوزيع','الكنترول',['branch_manager'],['exams.read']);
add('exams.print','إعداد كشوف القاعات وبطاقات الجلوس','الكنترول',['branch_manager'],['exams.read']);
add('exams.secrets','إدارة وطباعة الأرقام السرية','الكنترول',['branch_manager'],['exams.read']);
add('transport.write','تعديل اشتراك النقل','النقل',academic,['students.read']);
add('finance.read','عرض الحسابات والسندات والقيود والخزائن','المالية',delegatedFinance);
add('finance.chart','تعديل دليل حسابات الفرع','المالية',['general_accountant','branch_manager'],['finance.read']);
for(const [key,label] of [['receipts','سند القبض'],['payments','سند الصرف'],['daily','القيد اليومي'],['opening','الرصيد الافتتاحي']]){
 add(key+'.write','إدخال '+label,'المالية',delegatedFinance,['finance.read']);
 add(key+'.post','اعتماد '+label,'المالية',delegatedFinance,['finance.read']);
}
add('finance.reports','عرض التقارير المالية','المالية',delegatedFinance,['finance.read']);
add('finance.print','الطباعة المالية من الواجهة','المالية',delegatedFinance,['finance.read']);
add('finance.settings','إعداد الخزائن والعملات وأسعار الصرف','المالية',['general_accountant'],['finance.read']);
export const protectedPermissions=[{key:'roles.manage',label:'إدارة الأدوار ومنح الصلاحيات'},{key:'offline.use',label:'العمل دون اتصال بالنطاق الحالي'}];
export function validatePermissions(base,values){
 if(!roleBases[base]||!Array.isArray(values)||values.some(v=>typeof v!=='string'))throw new DomainError('INVALID_INPUT','اختر أساس الدور وصلاحياته');
 const chosen=[...new Set(values)].sort();
 for(const key of chosen){const p=permissionCatalog.find(p=>p.key===key);if(!p||!p.bases.includes(base))throw new DomainError('INVALID_INPUT','صلاحية غير متاحة لهذا الدور');for(const dependency of p.requires)if(!chosen.includes(dependency))throw new DomainError('INVALID_INPUT','فعّل صلاحية العرض أو الإجراء المطلوب أولًا: '+dependency);}
 return chosen;
}
export function defaultProfile(db,schoolId,base){
 return db.prepare('SELECT r.* FROM access_role_defaults d JOIN access_roles r ON r.id=d.role_id AND r.school_id=d.school_id WHERE d.school_id=? AND d.base_role=?').get(schoolId,base);
}
// Called inside the account transaction. The default is selected by ID, never by its display name.
export function bindDefaultProfile(db,user){
 const row=defaultProfile(db,user.school_id,user.role);if(!row)return null;
 if(!row.active||row.base_role!==user.role)throw new DomainError('FORBIDDEN','إعداد صلاحيات الدور غير صالح؛ راجع مدير النظام');
 db.prepare('INSERT INTO access_user_roles(user_id,school_id,role_id) VALUES(?,?,?) ON CONFLICT(user_id) DO NOTHING').run(user.id,user.school_id,row.id);
 return row.id;
}
export function profileFor(db,user){
 const row=db.prepare(`SELECT r.* FROM access_user_roles a JOIN access_roles r ON r.id=a.role_id AND r.school_id=a.school_id WHERE a.user_id=?`).get(user.id)||defaultProfile(db,user.school_id,user.role);
 if(!row)return null;
 if(row.school_id!==user.school_id||row.base_role!==user.role||!row.active)throw new DomainError('FORBIDDEN','الدور المخصص غير صالح؛ راجع مدير النظام');
 return {id:row.id,name:row.name,revision:row.revision,permissions:JSON.parse(row.permissions_json)};
}
export function checkProfilePermission(db,user,key){
 if(['school_admin','platform_owner'].includes(user.role))return;
 const profile=profileFor(db,user);if(!profile)return;
 if(!profile.permissions.includes(key))throw new DomainError('FORBIDDEN','هذه العملية غير مسموحة في دورك المخصص');
}

// Every profiled HTTP request is classified. Unknown/new endpoints fail closed.
export function routePermission(method,path){
 const read=method==='GET';
 if((path==='/api/personal-memos'&&['GET','POST'].includes(method))||(/^\/api\/personal-memos\/[a-f0-9-]{36}$/.test(path)&&method==='POST'))return null;
 if(['/api/me','/api/logout','/api/first-login','/api/workspace','/api/subscription'].includes(path))return null;
 if(path==='/api/schools'&&read)return null;
 if(path==='/api/branch-requests'&&read)return null;
 if(path==='/api/opening-template'&&read)return 'opening.write';
 const match=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/(.+)$/);if(!match)return '!';
 const [,sid,tail]=match;const [resource,...parts]=tail.split('/'),last=parts.at(-1);
 if(resource==='access-control')return 'roles.delegate';
 if(resource==='monthly-copy')return 'grades.copy';
 if(resource==='applications'&&read)return null;
 if(resource==='dashboard'&&read)return 'dashboard.read';
 if(resource==='student-directory'&&read)return 'students.read';
 if(resource==='student-contact-report')return ['GET','POST'].includes(method)?'students.print':'!';
 if(resource==='student-cell')return '@student-cell';
 if(['students','guardians','student-guardian'].includes(resource))return read?'students.read':'students.write';
 if(['enrollments','academic-sections','enrollment-corrections'].includes(resource))return read?'students.read':'enrollments.write';
 if(resource==='student-import')return 'students.import';
 if(resource==='student-records')return read?'documents.read':last==='requirements'?'!':'documents.write';
 if(resource==='teacher-assignments')return 'teachers.assign';
 if(resource==='teacher-workspace')return 'grades.read'; // POST selects a roster, it does not mutate it.
 if(resource==='grade-requests'&&parts[0]==='notifications')return read||method==='POST'&&last==='read'?'grades.read':'!';
 if(resource==='grade-requests')return read?'grades.read':({post:'grades.approve',revert:'grades.revert',submit:'grades.submit',cancel:'grades.cancel'}[last]||'grades.draft');
 if(['monthly-marks','student-monthly-marks','class-term-exams','student-term-exams'].includes(resource))return read?'grades.read':'grades.draft';
 if(['academic-portal','student-grade-summary'].includes(resource)&&read)return 'grades.read';
 if(['coursework-settings','academic-rating-settings','certificate-teachers'].includes(resource))return read?'grades.read':'grades.settings';
 if(resource==='monthly-fill')return 'grades.draft';
 if(['certificate-preview','student-transfer-certificate','academic-roster-report'].includes(resource))return 'certificates.print';
 if(resource==='certificate-archive')return read?'archive.read':'!';
 if(resource==='certificate-requirements'&&read)return 'archive.read';
 if(resource==='exam-secrets')return 'exams.secrets';
 if(['exam-rooms','exam-room-delete','exam-seats','exam-seat-clear','exam-seat-room'].includes(resource))return read?'exams.read':'exams.write';
 if(resource==='exam-seat-preview')return 'exams.read';
 if(['exam-seat-cards','exam-room-report'].includes(resource))return 'exams.print';
 if(resource==='study-shifts')return read?'exams.read':'!';
 if(resource==='enrollment-transport')return 'transport.write';
 if(resource==='bus-fees'&&read)return 'transport.write';
 if(['receipts','payments','daily','opening'].includes(resource))return read?'finance.read':last==='post'?resource+'.post':resource+'.write';
 if(resource==='opening-import')return 'opening.write';
 if(['accounts','account-next-code'].includes(resource))return read?'finance.read':'finance.chart';
 if(resource==='guardian-account')return 'finance.chart';
 if(resource==='financial-report'||resource==='fee-notices'||resource==='cash-monitor')return ['GET','POST'].includes(method)?'finance.reports':'!';
 if(['treasury','currency','exchange-rates'].includes(resource))return read?'finance.read':'finance.settings';
 if(resource==='periods'&&read)return 'finance.read';
 return '!';
}
export function enforceProfileRoute(db,user,method,path){
 if(['school_admin','platform_owner'].includes(user.role))return;
 const profile=profileFor(db,user);if(!profile)return;
 const sid=path.match(/^\/api\/schools\/([a-f0-9-]{36})/)?.[1];
 if(sid&&sid!==user.school_id)throw new DomainError('FORBIDDEN','المدرسة خارج نطاق الحساب');
 const key=routePermission(method,path);
 if(key==='@student-cell'&&profile.permissions.some(p=>['students.write','enrollments.write'].includes(p)))return;
 if(key!==null&&!profile.permissions.includes(key))throw new DomainError('FORBIDDEN','هذا الإجراء غير متاح لدورك المخصص');
}
