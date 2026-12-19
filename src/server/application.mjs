import {listMemos,createMemo,changeMemo} from '../modules/personal-memos.mjs';
import {primaryRosterReport} from '../modules/monthly-marks.mjs';
import {saveStudentForm} from '../modules/student-form.mjs';
import {enforceProfileRoute} from '../core/permission-policy.mjs';
import {accessOverview,previewAccessRole,saveAccessRole,previewAccessAssignment,assignAccessRole,accessUserPreview} from '../modules/access-control.mjs';
import {platformBranding,savePlatformBranding,readCertificateDesign,certificateDesignSettings,saveCertificateDesign} from '../modules/certificate-design.mjs';
import {designCss} from '../../public/certificate-design-model.mjs';
import {previewMonthlyCopy,commitMonthlyCopy} from '../modules/monthly-copy.mjs';
import {registerOfflineDevice,offlineSnapshot,syncOfflineOperation} from '../modules/offline-sync.mjs';
import {schoolAppManifest,schoolOfflinePage} from '../modules/school-app.mjs';
import {studyShifts,saveStudyShifts} from '../modules/study-shifts.mjs';
import {saveStudentGuardian} from '../modules/student-guardian.mjs';
import {saveStudentCell} from '../modules/student-cell.mjs';
import {getCertificateRequirements,saveCertificateRequirements} from '../modules/certificate-requirements.mjs';
import {correctEnrollment} from '../modules/student-corrections.mjs';
import {examSecretPreview,saveExamSecrets,examSecretReport} from '../modules/exam-secrets.mjs';
import {studentRecords,studentRecordDetail,saveStudentRecord,saveStudentDelivery,documentRequirements,saveDocumentRequirements} from '../modules/student-records.mjs';
import {archiveSearch,archiveDetail,correctArchivedCertificate,archiveLivePreview,archiveLiveCommit} from '../modules/certificate-archive.mjs';
import {schoolResetPreview,resetSchoolData} from '../modules/school-reset.mjs';
import {consumeRegistrationLogin,publicContact,savePublicContact,registerSchool,signupThrottle,registrationSlug,subscriptionStatus,requireSubscription,listSubscriptions,saveSubscription} from '../modules/subscriptions.mjs';
import {schoolApplications,saveSchoolApplication,schoolDashboard,requireApplication,applicationForRoute} from '../modules/applications.mjs';
import {gradeRequestUpdates,markGradeRequestUpdatesRead} from '../modules/grade-request-notifications.mjs';
import {pendingGradeRequests,gradeRequests,saveGradeRequest,transitionGradeRequest,postReviewedGradeRequests,legacyGradeDraft} from '../modules/grade-requests.mjs';
import {resolveTenantHost,tenantSettings,saveTenantSettings,checkTenantActor} from '../modules/tenants.mjs';
import {examRoomReport,examSeatPreview,examSeatCards,saveExamSeats,examRooms,saveExamRoom,deleteExamRoom,assignExamRoom,clearExamAssignments} from '../modules/monthly-marks.mjs';
import {academicRatingSettings,saveAcademicRatingSettings} from '../modules/monthly-marks.mjs';
import {compareMonthlyMarks,previewMonthlyFill,commitMonthlyFill,draftMonthlyFill} from '../modules/monthly-fill.mjs';
import {certificateTeachers,saveCertificateTeachers,confirmCertificatePrint,certificatePreview,academicRosterReport,classTermExams,saveClassTermExams,studentTermExams,saveStudentTermExams,studentGradeSummary,studentTransferCertificate,courseworkSettings,saveCourseworkSettings,studentMonthlyRoster,saveStudentMonthlyMarks,academicPortal,monthlyOptions,monthlyRoster,monthlyRangeRoster,monthlyMissingReport,saveMonthlyMarks} from '../modules/monthly-marks.mjs';
import {previewStudentFile,commitStudentImport,studentImportHistory,authorizeStudentTemplate} from '../modules/student-import.mjs';
import {linkGuardianAccount} from '../modules/guardian-accounts.mjs';
import {updateSchoolUser,listSchoolUsers,setBranchUserManagement} from '../modules/organization.mjs';
import {listBranchRequests,submitBranchRequest,approveBranchRequest} from '../modules/branch-requests.mjs';
import {workspaceScope} from '../core/workspace-scope.mjs';
import {resolveWorkspace,selectWorkspace,workspaceOptions} from '../modules/workspace.mjs';
import {assignEnrollmentBus,busFees,saveBusFees,feeSchedule,saveFeeSchedule,sectionCatalog,saveSectionCatalog,subjectPlan,saveSubjectPlan,saveAcademicSection,saveEnrollment,studentDirectory,saveGuardian,saveStudent} from '../modules/students.mjs';
import {currencySettings,setCurrency,listRates,saveRate} from '../modules/currency.mjs';
import {studentContactOptions,studentContactReport} from '../modules/student-contact-report.mjs';
import {cashMonitorOptions,cashMonitor} from '../modules/cash-monitor.mjs';
import {staffDirectory,saveStaffRecord} from '../modules/staff.mjs';
import {feeNoticeOptions,feeNotice} from '../modules/fee-notices.mjs';
import {financialReport,reportPeriods} from '../modules/reports.mjs';
import {studentStatements} from '../modules/student-statements.mjs';
import {listDailys,saveDaily,postDaily} from '../modules/daily.mjs';
import {listReceipts,saveReceipt,postReceipt} from '../modules/receipts.mjs';
import {receiptFamily} from '../modules/receipt-allocations.mjs';
import {listTreasury,saveTreasury} from '../modules/treasury.mjs';
import {previewOpeningImport} from '../modules/opening-import.mjs';
import {listOpenings,saveOpening,postOpening} from '../modules/opening.mjs';
import {suggestAccountCode,listAccounts,initializeChart,addAccount,updateAccount} from '../modules/accounts.mjs';
import {listPeriods,createPeriods,updatePeriod} from '../modules/periods.mjs';
import {readFileSync} from 'node:fs';
import {timingSafeEqual,randomUUID,createHash} from 'node:crypto';
import {DomainError} from '../core/errors.mjs';
import {digest,needsPasswordChange,createSchoolAccount,authenticateNumber,completeFirstLogin,setupOwner,authenticate,issueSession,resolveSession,revokeSession,publicActor} from '../modules/auth.mjs';
import {teacherOptions,teacherRoster,teacherAssignmentOptions,saveTeacherAssignments,createStaffTeacherAccount} from '../modules/teacher-access.mjs';
import {gradeCatalog,saveGradeCatalog} from '../modules/grade-catalog.mjs';
import {listSchools,addSchool,updateSchool} from '../modules/schools.mjs';
const staticFiles={
 '/transfer-emblem.jpg':['transfer-emblem.jpg','image/jpeg'],
 '/staff.js':['staff.js','text/javascript; charset=utf-8'],
 '/primary-roster.js':['primary-roster.js','text/javascript; charset=utf-8'],
 '/primary-roster.css':['primary-roster.css','text/css; charset=utf-8'],
 '/fee-notices.js':['fee-notices.js','text/javascript; charset=utf-8'],
 '/fee-notice.css':['fee-notice.css','text/css; charset=utf-8'],
 '/transfer-certificate.js':['transfer-certificate.js','text/javascript; charset=utf-8'],
 '/transfer-certificate.css':['transfer-certificate.css','text/css; charset=utf-8'],
 '/class-labels.js':['class-labels.js','text/javascript; charset=utf-8'],'/finance-entry.js':['finance-entry.js','text/javascript; charset=utf-8'],'/finance-entry.css':['finance-entry.css','text/css; charset=utf-8'],'/cash-monitor.js':['cash-monitor.js','text/javascript; charset=utf-8'],'/cash-monitor.css':['cash-monitor.css','text/css; charset=utf-8'],'/personal-memos.js':['personal-memos.js','text/javascript; charset=utf-8'],'/personal-memos.css':['personal-memos.css','text/css; charset=utf-8'],'/grade-catalog.js':['grade-catalog.js','text/javascript; charset=utf-8'],'/grade-catalog.css':['grade-catalog.css','text/css; charset=utf-8'],"/monthly-missing.js":["monthly-missing.js","text/javascript; charset=utf-8"],"/monthly-missing.css":["monthly-missing.css","text/css; charset=utf-8"],"/design/tailwind-utilities-2.2.19.min.css":["design/tailwind-utilities-2.2.19.min.css","text/css; charset=utf-8"],"/design/tailwind-LICENSE.txt":["design/tailwind-LICENSE.txt","text/plain; charset=utf-8"],"/design/lucide-0.468.0.min.js":["design/lucide-0.468.0.min.js","text/javascript; charset=utf-8"],"/design/lucide-LICENSE.txt":["design/lucide-LICENSE.txt","text/plain; charset=utf-8"],"/design/fonts/6c9f4bab97d6bc5f.woff2":["design/fonts/6c9f4bab97d6bc5f.woff2","font/woff2"],"/design/fonts/e8fc56ad5aa556a1.woff2":["design/fonts/e8fc56ad5aa556a1.woff2","font/woff2"],"/design/fonts/3270f0cb47fdabc3.woff2":["design/fonts/3270f0cb47fdabc3.woff2","font/woff2"],"/design/fonts/41f1e64ff8dbfd64.woff2":["design/fonts/41f1e64ff8dbfd64.woff2","font/woff2"],"/design/fonts/3a67cf2b96d068f8.woff2":["design/fonts/3a67cf2b96d068f8.woff2","font/woff2"],"/design/fonts/e613bad269e158ab.woff2":["design/fonts/e613bad269e158ab.woff2","font/woff2"],"/design/fonts/686b114874710936.woff2":["design/fonts/686b114874710936.woff2","font/woff2"],"/design/fonts/d0c935d94fc74ce0.woff2":["design/fonts/d0c935d94fc74ce0.woff2","font/woff2"],"/design/fonts/dcc9886568f2342d.woff2":["design/fonts/dcc9886568f2342d.woff2","font/woff2"],"/design/fonts/e493f5fa912cdecf.woff2":["design/fonts/e493f5fa912cdecf.woff2","font/woff2"],"/design/fonts/689a46e3c1cad404.woff2":["design/fonts/689a46e3c1cad404.woff2","font/woff2"],"/design/fonts/50d246d60cbee4fd.woff2":["design/fonts/50d246d60cbee4fd.woff2","font/woff2"],"/design/fonts/468493a3b9dd5289.woff2":["design/fonts/468493a3b9dd5289.woff2","font/woff2"],"/design/fonts/0930d8c09d9997dc.woff2":["design/fonts/0930d8c09d9997dc.woff2","font/woff2"],"/design/fonts/632518d8547284aa.woff2":["design/fonts/632518d8547284aa.woff2","font/woff2"],"/design/fonts/bf43e79904fc533e.woff2":["design/fonts/bf43e79904fc533e.woff2","font/woff2"],"/design/fonts/ce013ebebfbf3227.woff2":["design/fonts/ce013ebebfbf3227.woff2","font/woff2"],"/design/fonts/238ad63b7ac80140.woff2":["design/fonts/238ad63b7ac80140.woff2","font/woff2"],"/design/fonts/6f58c7351ca14ecf.woff2":["design/fonts/6f58c7351ca14ecf.woff2","font/woff2"],"/design/fonts.css":["design/fonts.css","text/css; charset=utf-8"],"/design/fonts/Cairo-OFL.txt":["design/fonts/Cairo-OFL.txt","text/plain; charset=utf-8"],"/design/fonts/IBM-Plex-Sans-Arabic-OFL.txt":["design/fonts/IBM-Plex-Sans-Arabic-OFL.txt","text/plain; charset=utf-8"],"/design/visual-refresh.css":["design/visual-refresh.css","text/css; charset=utf-8"],"/design/platform-directory.js":["design/platform-directory.js","text/javascript; charset=utf-8"],"/design/platform-directory.css":["design/platform-directory.css","text/css; charset=utf-8"],"/design/landing-studio.css":["design/landing-studio.css","text/css; charset=utf-8"],"/design/visual-refresh.js":["design/visual-refresh.js","text/javascript; charset=utf-8"],'/student-contact-print.css':['student-contact-print.css','text/css; charset=utf-8'],'/student-contact-report.js':['student-contact-report.js','text/javascript; charset=utf-8'],'/student-form-print.js':['student-form-print.js','text/javascript; charset=utf-8'],'/guardian-suggestions.js':['guardian-suggestions.js','text/javascript; charset=utf-8'],'/student-form-print.css':['student-form-print.css','text/css; charset=utf-8'],'/access-control.js':['access-control.js','text/javascript; charset=utf-8'],'/access-control.css':['access-control.css','text/css; charset=utf-8'],'/platform-print.js':['platform-print.js','text/javascript; charset=utf-8'],'/platform-print.css':['platform-print.css','text/css; charset=utf-8'],'/interface-loader.js':['interface-loader.js','text/javascript; charset=utf-8'],"/certificate-designer.js":["certificate-designer.js","text/javascript; charset=utf-8"],"/certificate-designer.css":["certificate-designer.css","text/css; charset=utf-8"],"/certificate-design-model.mjs":["certificate-design-model.mjs","text/javascript; charset=utf-8"],"/platform-branding.js":["platform-branding.js","text/javascript; charset=utf-8"],"/platform-branding.css":["platform-branding.css","text/css; charset=utf-8"],'/monthly-copy.js':['monthly-copy.js','text/javascript; charset=utf-8'],'/monthly-copy.css':['monthly-copy.css','text/css; charset=utf-8'],'/user-guide.js':['user-guide.js','text/javascript; charset=utf-8'],'/user-guide.css':['user-guide.css','text/css; charset=utf-8'],"/school-workbench":["school-workbench.html","text/html; charset=utf-8"],"/school-workbench.js":["school-workbench.js","text/javascript; charset=utf-8"],"/school-workbench-store.js":["school-workbench-store.js","text/javascript; charset=utf-8"],"/school-workbench.css":["school-workbench.css","text/css; charset=utf-8"],"/school-app.js":["school-app.js","text/javascript; charset=utf-8"],"/school-app.css":["school-app.css","text/css; charset=utf-8"],"/school-offline.js":["school-offline.js","text/javascript; charset=utf-8"],'/role-access.js':['role-access.js','text/javascript; charset=utf-8'],'/role-access.css':['role-access.css','text/css; charset=utf-8'],'/study-shifts.js':['study-shifts.js','text/javascript; charset=utf-8'],'/exam-room-report.js':['exam-room-report.js','text/javascript; charset=utf-8'],'/exam-room-report.css':['exam-room-report.css','text/css; charset=utf-8'],'/year-end/preparatory-1.jpg':['year-end/preparatory-1.jpg','image/jpeg'],'/student-cell.js':['student-cell.js','text/javascript; charset=utf-8'],'/workspace-groups.js':['workspace-groups.js','text/javascript; charset=utf-8'],'/workspace-groups.css':['workspace-groups.css','text/css; charset=utf-8'],'/student-sheet.js':['student-sheet.js','text/javascript; charset=utf-8'],'/archive-readiness.js':['archive-readiness.js','text/javascript; charset=utf-8'],'/exam-secrets.js':['exam-secrets.js','text/javascript; charset=utf-8'],'/student-records.js':['student-records.js','text/javascript; charset=utf-8'],'/student-records.css':['student-records.css','text/css; charset=utf-8'],'/archive-table-view.js':['archive-table-view.js','text/javascript; charset=utf-8'],'/record-editing.js':['record-editing.js','text/javascript; charset=utf-8'],'/certificate-calibration.js':['certificate-calibration.js','text/javascript; charset=utf-8'],'/certificate-archive.js':['certificate-archive.js','text/javascript; charset=utf-8'],'/certificate-archive.css':['certificate-archive.css','text/css; charset=utf-8'],'/school-reset.js':['school-reset.js','text/javascript; charset=utf-8'],'/certificate-teachers.js':['certificate-teachers.js','text/javascript; charset=utf-8'],'/year-end/1-6-1.jpg':['year-end/1-6-1.jpg','image/jpeg'],'/year-end/1-6-2.jpg':['year-end/1-6-2.jpg','image/jpeg'],'/year-end/7-8-1.jpg':['year-end/7-8-1.jpg','image/jpeg'],'/year-end/7-8-2.jpg':['year-end/7-8-2.jpg','image/jpeg'],'/year-end/10-1.jpg':['year-end/10-1.jpg','image/jpeg'],'/year-end/10-2.jpg':['year-end/10-2.jpg','image/jpeg'],'/year-end/12S-1.jpg':['year-end/12S-1.jpg','image/jpeg'],'/year-end/12S-2.jpg':['year-end/12S-2.jpg','image/jpeg'],'/year-end-certificates.js':['year-end-certificates.js','text/javascript; charset=utf-8'],'/year-end-certificates.css':['year-end-certificates.css','text/css; charset=utf-8'],'/register':['register.html','text/html; charset=utf-8'],'/school-login':['school-login.html','text/html; charset=utf-8'],'/public-registration.js':['public-registration.js','text/javascript; charset=utf-8'],'/public-registration.css':['public-registration.css','text/css; charset=utf-8'],'/subscriptions-ui.js':['subscriptions-ui.js','text/javascript; charset=utf-8'],'/subscriptions-ui.css':['subscriptions-ui.css','text/css; charset=utf-8'],'/school-shell.js':['school-shell.js','text/javascript; charset=utf-8'],'/school-shell.css':['school-shell.css','text/css; charset=utf-8'],'/platform-skooliu.jpg':['platform-skooliu.jpg','image/jpeg'],'/upgrade-ui.js':['upgrade-ui.js','text/javascript; charset=utf-8'],'/exam-seat-cards.js':['exam-seat-cards.js','text/javascript; charset=utf-8'],'/exam-seat-cards.css':['exam-seat-cards.css','text/css; charset=utf-8'],'/exam-card-reference.jpg':['exam-card-reference.jpg','image/jpeg'],'/certificate-preview.js':['certificate-preview.js','text/javascript; charset=utf-8'],'/certificate-preview.css':['certificate-preview.css','text/css; charset=utf-8'],'/republic-calligraphy.png':['republic-calligraphy.png','image/png'],'/roster-base.css':['roster-base.css','text/css; charset=utf-8'],'/roster-matrix.css':['roster-matrix.css','text/css; charset=utf-8'],'/monthly-roster.js':['monthly-roster.js','text/javascript; charset=utf-8'],'/platform-logo.png':['platform-logo.png','image/png'],'/platform-symbol.png':['platform-symbol.png','image/png'],'/':['landing.html','text/html; charset=utf-8'],'/login':['index.html','text/html; charset=utf-8'],'/landing.css':['landing.css','text/css; charset=utf-8'],'/landing.js':['landing.js','text/javascript; charset=utf-8'],'/grade-request-updates.js':['grade-request-updates.js','text/javascript; charset=utf-8'],'/monthly-navigation.js':['monthly-navigation.js','text/javascript; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
// Take one snapshot per server instance so a page cannot mix releases mid-load.
// Only application-owned, static JS/CSS referenced by the school shell is pinned.
function schoolInterface(publicDir){
 const assets=new Map();
 const html=readFileSync(new URL('index.html',publicDir),'utf8').replace(
  /<(?:script|link)\b[^>]*?\b(?:src|href)="(\/[^"?]+\.(?:css|js))"[^>]*>/g,
  (tag,path)=>{
   const [file]=staticFiles[path];
   const content=readFileSync(new URL(file,publicDir));
   const hash=createHash('sha256').update(content).digest();
   const version=hash.toString('hex');
   assets.set(path,{version,content});
   return tag.replace('"'+path+'"','"'+path+'?ui='+version+'" integrity="sha256-'+hash.toString('base64')+'"');
  });
 return {html,assets};
}
function equal(a,b){if(typeof a!=='string'||typeof b!=='string')return false;const aa=Buffer.from(a),bb=Buffer.from(b);return aa.length===bb.length&&timingSafeEqual(aa,bb);}
function cookie(req){return(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('myschools_session='))?.slice(18)||'';}
async function body(req){if(!req.headers['content-type']?.startsWith('application/json'))throw new DomainError('INVALID_INPUT','يلزم إرسال JSON');let chunks=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>4500000)throw new DomainError('INVALID_INPUT','حجم الطلب كبير');chunks.push(chunk);}try{const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!value||typeof value!=='object'||Array.isArray(value))throw Error();const context=workspaceScope.getStore();if(context){if(value.branchId&&value.branchId!==context.branchId)throw new DomainError('INVALID_INPUT','الفرع مختلف عن نطاق الدخول');if('branchId' in value)value.branchId=context.branchId;if(value.periodId){const p=context.db.prepare('SELECT * FROM school_periods WHERE id=? AND school_id=?').get(value.periodId,context.schoolId);if(!p)throw new DomainError('INVALID_INPUT','الفترة غير متاحة');if(p.kind==='academic'&&p.id!==context.periodId)throw new DomainError('INVALID_INPUT','العام مختلف عن نطاق الدخول');if(p.kind==='financial'&&context.periodId&&(p.start_date<context.startDate||p.end_date>context.endDate))throw new DomainError('INVALID_INPUT','الفترة المالية خارج العام المحدد');}}return value;}catch(e){if(e instanceof DomainError)throw e;throw new DomainError('INVALID_INPUT','طلب غير صحيح');}}
function loginAudit(db,id,action){const a=db.prepare('SELECT * FROM users WHERE id=?').get(id);db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),a.school_id,a.branch_id,id,action,id,JSON.stringify({actorRole:a.role}),new Date().toISOString());}
export function createApplication({db,origin,setupToken,onSetup=()=>{},baseDomain='schoolio.localhost',trustProxy=false,publicDir=new URL('../../public/',import.meta.url)}){
 const shell=schoolInterface(publicDir);
 const attempts=new Map(),domainChecks=new Map();
 function throttle(key){const now=Date.now();let entry=attempts.get(key);if(!entry||entry.until<now){entry={count:0,until:now+15*60*1000};attempts.set(key,entry);}if(attempts.size>1000){for(const [k,v] of attempts)if(v.until<now)attempts.delete(k);if(attempts.size>1000)throw new DomainError('RATE_LIMIT','محاولات كثيرة، حاول لاحقًا');}if(++entry.count>8)throw new DomainError('RATE_LIMIT','محاولات كثيرة، حاول بعد ربع ساعة');}
 return async(req,res)=>{
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; img-src 'self' data:; style-src 'self' https://cdn.jsdelivr.net/npm/tailwindcss@2.2.19/dist/utilities.min.css; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"};
 const send=(status,value,extra={})=>{res.writeHead(status,{...headers,'Content-Type':'application/json; charset=utf-8',...extra});res.end(JSON.stringify(value));};
 const setCookie=token=>'myschools_session='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800'+(new URL(origin).protocol==='https:'?'; Secure':'');
 try{
  let tenant;try{tenant=resolveTenantHost(db,req.headers.host,origin,baseDomain);}catch(e){send(e.code==='NOT_FOUND'?404:403,{error:e.message});return;}
  const url=new URL(req.url,tenant.origin),path=url.pathname;const write=!['GET','HEAD'].includes(req.method);
  if(write&&req.headers.origin!==tenant.origin){send(403,{error:'مصدر الطلب غير مسموح'});return;}
  if(['/school-app.webmanifest','/school-offline','/school-app-sw.js'].includes(path)){
    const manifest=schoolAppManifest(tenant);
    if(req.method!=='GET'||!manifest){send(404,{error:'التطبيق متاح من رابط المدرسة فقط'});return;}
    if(path==='/school-app.webmanifest'){send(200,manifest,{'Content-Type':'application/manifest+json; charset=utf-8'});return;}
    res.writeHead(200,{...headers,'Content-Type':path==='/school-offline'?'text/html; charset=utf-8':'text/javascript; charset=utf-8',...(path==='/school-app-sw.js'?{'Service-Worker-Allowed':'/'}:{})});
    res.end(path==='/school-offline'?schoolOfflinePage(tenant):readFileSync(new URL('school-app-sw.js',publicDir)));return;
  }
  if(path==='/certificate-design-style.css'&&req.method==='GET'){let css;try{const raw=url.searchParams.get('design')||'{}';if(raw.length>12000)throw Error();css=designCss(JSON.parse(raw));}catch{throw new DomainError('INVALID_INPUT','تصميم غير صحيح');}res.writeHead(200,{...headers,'Content-Type':'text/css; charset=utf-8'});res.end(css);return;}
  const publicHost=['public','legacy'].includes(tenant.mode);
  const publicOrigin=new URL(origin).protocol+'//'+baseDomain+(new URL(origin).port?':'+new URL(origin).port:'');
  const schoolUrl=slug=>new URL(origin).protocol+'//'+slug+'.'+baseDomain+(new URL(origin).port?':'+new URL(origin).port:'')+'/login';
  if(path==='/login'&&tenant.mode==='public'){res.writeHead(303,{...headers,Location:'/school-login'});res.end();return;}
  if(['/register','/school-login'].includes(path)&&!publicHost){res.writeHead(303,{...headers,Location:publicOrigin+path});res.end();return;}
  if(path==='/api/register'&&req.method==='POST'){if(!publicHost){send(403,{error:'التسجيل من الموقع الرئيسي فقط'});return;}const address=trustProxy&&['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)?String(req.headers['x-forwarded-for']||req.socket.remoteAddress).split(',').at(-1).trim():req.socket.remoteAddress;signupThrottle(db,address);const school=await registerSchool(db,await body(req));send(201,{...school,url:schoolUrl(school.slug)});return;}
  if(path==='/api/school-link'&&req.method==='GET'&&publicHost){const slug=String(url.searchParams.get('slug')||'').trim().toLowerCase();if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)){send(400,{error:'اسم رابط المدرسة غير صحيح'});return;}const found=db.prepare('SELECT id FROM schools WHERE tenant_slug=? AND active=1').get(slug);send(200,{exists:!!found,url:found?schoolUrl(slug):null});return;}
  if(path==='/api/public-config'&&req.method==='GET'){send(200,{...publicContact(db),branding:platformBranding(db),trialDays:14,baseDomain});return;}
  if(path==='/api/registration-login'&&req.method==='POST'){const input=await body(req);const session=consumeRegistrationLogin(db,tenant,input.token);send(200,{actor:session.actor,csrf:session.csrf,mustChangePassword:false},{'Set-Cookie':setCookie(session.token)});return;}
  if(path==='/api/domain-ready'&&req.method==='GET'&&(publicHost||tenant.mode==='platform')){const slug=String(url.searchParams.get('slug')||'');if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||!db.prepare('SELECT id FROM schools WHERE tenant_slug=? AND active=1').get(slug)){send(404,{ready:false});return;}if(new URL(origin).protocol!=='https:'){send(200,{ready:true});return;}let cached=domainChecks.get(slug);if(cached&&cached.expires>Date.now()){send(200,await cached.result);return;}const result=(async()=>{try{const response=await fetch(schoolUrl(slug).replace(/\/login$/,'/api/health'),{signal:AbortSignal.timeout(2500),redirect:'error'});const health=await response.json();return {ready:response.ok&&health.status==='ok'};}catch{return {ready:false};}})();if(domainChecks.size>1000)domainChecks.clear();domainChecks.set(slug,{expires:Date.now()+3000,result});send(200,await result);return;}
  if(tenant.mode==='public'&&path.startsWith('/api/')&&!['/api/tenant','/api/health'].includes(path)){send(403,{error:'استخدم مدخل إدارة المنصة أو رابط مدرستك'});return;}
  if(path==='/api/tenant'&&req.method==='GET'){send(200,{mode:tenant.mode,school:tenant.school?{name:tenant.school.name,logo:tenant.school.logo,background:tenant.school.login_background}:null,baseDomain,adminUrl:new URL(origin).protocol+'//admin.'+baseDomain+(new URL(origin).port?':'+new URL(origin).port:'')});return;}
  if(req.method==='GET'&&staticFiles[path]){
   const [file,type]=path==='/'&&!publicHost?['index.html','text/html; charset=utf-8']:staticFiles[path];
   let content;
   if(file==='index.html'){
    content=shell.html;
    if(!['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname)){
     content=content.replace('نسخة محلية على جهازك','منصة سكوليو السحابية').replace('تشغيل محلي فقط','اتصال مشفّر');
    }
   }else if(url.searchParams.has('ui')&&shell.assets.has(path)){
    const asset=shell.assets.get(path);
    if(url.searchParams.get('ui')!==asset.version){
     res.writeHead(409,headers);res.end();return;
    }
    content=asset.content;
   }else content=readFileSync(new URL(file,publicDir));
   res.writeHead(200,{...headers,'Content-Type':type});res.end(content);return;
  }
  if(req.method==='GET'&&path==='/api/health'){send(200,{status:'ok',phase:'schools',schemaVersion:db.prepare('PRAGMA user_version').get().user_version,authentication:'sessions',localOnly:['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname)});return;}
  if(req.method==='GET'&&path.startsWith('/setup/')){if(tenant.mode==='school'){send(403,{error:'تهيئة المنصة غير متاحة من رابط المدرسة'});return;}const key=path.slice(7);if(!equal(key,setupToken)||db.prepare('SELECT id FROM users LIMIT 1').get()){send(403,{error:'رابط التهيئة غير صالح أو تم استخدامه'});return;}res.writeHead(303,{...headers,Location:'/login', 'Set-Cookie':'myschools_setup='+setupToken+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=1800'});res.end();return;}
  const setupCookie=(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('myschools_setup='))?.slice(16)||'';
  const setupAllowed=!!setupToken&&equal(setupCookie,setupToken);
  if(req.method==='GET'&&path==='/api/setup'){send(200,{needed:!db.prepare('SELECT id FROM users LIMIT 1').get(),allowed:setupAllowed});return;}
  if(req.method==='POST'&&path==='/api/setup'){if(tenant.mode==='school'){send(403,{error:'تهيئة المنصة غير متاحة من رابط المدرسة'});return;}const input=await body(req);if((!setupAllowed&&!equal(input.token,setupToken))||db.prepare('SELECT id FROM users LIMIT 1').get()){send(403,{error:'التهيئة غير متاحة أو رمزها غير صحيح'});return;}throttle('setup');const id=await setupOwner(db,input);const session=issueSession(db,id);db.prepare('INSERT INTO session_hosts VALUES(?,?)').run(digest(session.token),tenant.host);loginAudit(db,id,'auth.initial_setup');await onSetup();send(201,{actor:session.actor,mustChangePassword:needsPasswordChange(db,session.actor.id),csrf:session.csrf},{'Set-Cookie':[setCookie(session.token),'myschools_setup=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0']});return;}
  if(req.method==='POST'&&path==='/api/login'){const input=await body(req);throttle('login:'+tenant.host+':'+String(input.userNumber!==undefined?String(input.userNumber).trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)):input.email).trim().toLowerCase());const actor=input.userNumber!==undefined?(String(input.userNumber).includes('@')?await authenticate(db,input.userNumber,input.password):await authenticateNumber(db,input.userNumber,input.password)):await authenticate(db,input.email,input.password);checkTenantActor(tenant,actor);const session=issueSession(db,actor.id);db.prepare('INSERT INTO session_hosts VALUES(?,?)').run(digest(session.token),tenant.host);loginAudit(db,actor.id,'auth.login');send(200,{actor:session.actor,mustChangePassword:needsPasswordChange(db,session.actor.id),csrf:session.csrf},{'Set-Cookie':setCookie(session.token)});return;}
  const token=cookie(req),session=resolveSession(db,token);checkTenantActor(tenant,session.actor);const boundHost=db.prepare('SELECT host FROM session_hosts WHERE token_hash=?').get(digest(token))?.host;if((boundHost&&boundHost!==tenant.host)||(!boundHost&&tenant.mode!=='legacy')){send(401,{error:'سجل الدخول من رابط المدرسة أو المنصة الصحيح'});return;}if(tenant.mode==='school'){const target=path.match(/^\/api\/schools\/([a-f0-9-]{36})/);if(target&&target[1]!==tenant.school.id){send(403,{error:'بيانات المدرسة الأخرى غير متاحة'});return;}}
  if(write&&!equal(req.headers['x-csrf-token'],session.csrf)){send(403,{error:'انتهت صلاحية الطلب، حدّث الصفحة'});return;}
  if(req.method==='GET'&&path==='/api/me'){send(200,{actor:publicActor(session.actor),mustChangePassword:needsPasswordChange(db,session.actor.id),csrf:session.csrf});return;}
  if(req.method==='POST'&&path==='/api/logout'){revokeSession(db,token);send(200,{ok:true},{'Set-Cookie':'myschools_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'});return;}
  if(req.method==='POST'&&path==='/api/first-login'){await completeFirstLogin(db,session.actor.id,await body(req));loginAudit(db,session.actor.id,'auth.first_password_changed');const fresh=issueSession(db,session.actor.id);db.prepare('INSERT INTO session_hosts VALUES(?,?)').run(digest(fresh.token),tenant.host);send(200,{actor:fresh.actor,csrf:fresh.csrf,mustChangePassword:false},{'Set-Cookie':setCookie(fresh.token)});return;}
  if(needsPasswordChange(db,session.actor.id)){send(403,{error:'يجب تغيير كلمة المرور وإكمال الاسم أولًا',code:'PASSWORD_CHANGE_REQUIRED'});return;}
  enforceProfileRoute(db,session.actor,req.method,path);
  if(path==='/api/subscription'&&req.method==='GET'){send(200,session.actor.school_id?subscriptionStatus(db,session.actor.school_id):{allowed:true,state:'active',effectiveState:'active'});return;}
  if(path==='/api/platform/branding'&&req.method==='POST'){send(200,savePlatformBranding(db,session.actor.id,await body(req)));return;}
  if(path==='/api/platform/contact'&&req.method==='POST'){send(200,savePublicContact(db,session.actor.id,await body(req)));return;}
  if(path==='/api/platform/subscriptions'&&req.method==='GET'){send(200,{schools:listSubscriptions(db,session.actor.id)});return;}
  const subscriptionPath=path.match(/^\/api\/platform\/subscriptions\/([a-f0-9-]{36})$/);
  if(subscriptionPath&&req.method==='POST'){send(200,saveSubscription(db,session.actor.id,subscriptionPath[1],await body(req)));return;}
  requireSubscription(db,session.actor);
  if(path==='/api/workspace'&&req.method==='GET'){send(200,{context:resolveWorkspace(db,token,session.actor.id),...workspaceOptions(db,session.actor.id)});return;}
  if(path==='/api/workspace'&&req.method==='POST'){send(200,{context:selectWorkspace(db,token,session.actor.id,await body(req))});return;}
  if(path==='/api/branch-requests'&&req.method==='GET'){send(200,{requests:listBranchRequests(db,session.actor.id)});return;}
  if(path==='/api/branch-requests'&&req.method==='POST'){const input=await body(req);send(201,{id:submitBranchRequest(db,session.actor.id,input.schoolId,input)});return;}
  const approval=path.match(/^\/api\/branch-requests\/([a-f0-9-]{36})\/approve$/);if(approval&&req.method==='POST'){send(200,{id:approveBranchRequest(db,session.actor.id,approval[1])});return;}
  const workspace=resolveWorkspace(db,token,session.actor.id);
  if(session.actor.school_id&&!workspace){send(400,{error:'حدد الفرع والعام الدراسي عند الدخول',code:'WORKSPACE_REQUIRED'});return;}
  return await workspaceScope.run(workspace?{...workspace,db}:null,async()=>{
  if(path==='/api/personal-memos'){if(req.method==='GET'){send(200,listMemos(db,session.actor.id));return;}if(req.method==='POST'){send(201,createMemo(db,session.actor.id,await body(req)));return;}}
  const memoPath=path.match(/^\/api\/personal-memos\/([a-f0-9-]{36})$/);
  if(memoPath&&req.method==='POST'){send(200,changeMemo(db,session.actor.id,memoPath[1],await body(req)));return;}
  const accessPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/access-control(?:\/(preview|save|assignment-preview|assign|user))?$/);
  if(accessPath){const [,sid,action]=accessPath;if(req.method==='GET'&&!action){send(200,accessOverview(db,session.actor.id,sid));return;}if(req.method==='GET'&&action==='user'){send(200,accessUserPreview(db,session.actor.id,sid,url.searchParams.get('id')));return;}if(req.method==='POST'&&action){const fn={preview:previewAccessRole,save:saveAccessRole,'assignment-preview':previewAccessAssignment,assign:assignAccessRole}[action];if(fn){send(200,fn(db,session.actor.id,sid,await body(req)));return;}}}
  const applicationPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/applications(?:\/([a-z-]+))?$/);
  if(applicationPath){const [,sid,key]=applicationPath;if(req.method==='GET'&&!key){send(200,schoolApplications(db,session.actor.id,sid));return;}if(req.method==='POST'&&key){send(200,saveSchoolApplication(db,session.actor.id,sid,key,await body(req)));return;}}
  const dashboardPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/dashboard$/);
  if(dashboardPath&&req.method==='GET'){send(200,schoolDashboard(db,session.actor.id,dashboardPath[1],Object.fromEntries(url.searchParams)));return;}
  const appScopePath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/(.+)$/);
  if(appScopePath)requireApplication(db,session.actor.id,appScopePath[1],applicationForRoute(appScopePath[2]));
  if(path==='/api/opening-template'&&session.actor.school_id)requireApplication(db,session.actor.id,session.actor.school_id,'finance');
  const tenantPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/tenant-settings$/);
  if(tenantPath){const sid=tenantPath[1];const value=req.method==='GET'?tenantSettings(db,session.actor.id,sid):req.method==='POST'?saveTenantSettings(db,session.actor.id,sid,await body(req)):null;if(value){send(200,{...value,url:new URL(origin).protocol+'//'+value.slug+'.'+baseDomain+(new URL(origin).port?':'+new URL(origin).port:'')});return;}}
  const offlinePath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/offline-(devices|snapshot|sync)$/);
  if(offlinePath){const [,sid,resource]=offlinePath;if(resource==='devices'&&req.method==='POST'){send(201,registerOfflineDevice(db,session.actor.id,sid,await body(req)));return;}if(resource==='snapshot'&&req.method==='GET'){send(200,offlineSnapshot(db,session.actor.id,sid,Object.fromEntries(url.searchParams)));return;}if(resource==='sync'&&req.method==='POST'){send(200,syncOfflineOperation(db,session.actor.id,sid,await body(req)));return;}}
  const teacherAccessPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/(teacher-assignments|teacher-workspace)$/);
  if(teacherAccessPath){const [,sid,resource]=teacherAccessPath;if(resource==='teacher-assignments'){if(req.method==='GET'){send(200,teacherAssignmentOptions(db,session.actor.id,sid));return;}if(req.method==='POST'){send(200,saveTeacherAssignments(db,session.actor.id,sid,await body(req)));return;}}else {if(req.method==='GET'){send(200,teacherOptions(db,session.actor.id,sid));return;}if(req.method==='POST'){send(200,teacherRoster(db,session.actor.id,sid,await body(req)));return;}}}
  const notificationPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/grade-requests\/notifications(?:\/(read))?$/);
  if(notificationPath){const [,sid,read]=notificationPath;if(req.method==='GET'&&!read){send(200,gradeRequestUpdates(db,session.actor.id,sid));return;}if(req.method==='POST'&&read){send(200,markGradeRequestUpdatesRead(db,session.actor.id,sid,await body(req)));return;}}
  const batchPost=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/grade-requests\/batch\/post$/);
  if(batchPost&&req.method==='POST'){const input=await body(req);send(200,postReviewedGradeRequests(db,session.actor.id,batchPost[1],input));return;}
  const changesPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/grade-requests(?:\/([a-f0-9-]{36})(?:\/(post|revert|cancel|submit))?)?$/);
  if(changesPath){const [,sid,id,action]=changesPath;if(req.method==='GET'&&!action){send(200,!id&&['pending','all'].includes(url.searchParams.get('summary'))?pendingGradeRequests(db,session.actor.id,sid,url.searchParams.get('summary')==='all'):gradeRequests(db,session.actor.id,sid,id,!id&&url.searchParams.get('status')==='review',!id&&url.searchParams.get('status')==='all',{draftOnly:!id&&url.searchParams.get('status')==='draft'}));return;}if(req.method==='POST'){const input=await body(req);send(200,action?transitionGradeRequest(db,session.actor.id,sid,id,action,input):saveGradeRequest(db,session.actor.id,sid,{...input,...(id?{id}:{})}));return;}}
  const portalPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/academic-portal$/);
  if(portalPath&&req.method==='GET'){send(200,academicPortal(db,session.actor.id,portalPath[1],{includeInactive:true}));return;}
  const requirementPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/certificate-requirements$/);
  if(requirementPath){const sid=requirementPath[1];if(req.method==='GET'){send(200,getCertificateRequirements(db,session.actor.id,sid));return;}if(req.method==='POST'){send(200,saveCertificateRequirements(db,session.actor.id,sid,await body(req)));return;}}
  const archivePath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/certificate-archive(?:\/(live-preview|live-commit|[a-f0-9-]{36}))?$/);
  if(archivePath){const [,sid,id]=archivePath;if(req.method==='GET'){send(200,id?archiveDetail(db,session.actor.id,sid,id,url.searchParams.get('revision')):archiveSearch(db,session.actor.id,sid,Object.fromEntries(url.searchParams)));return;}if(req.method==='POST'&&id){const input=await body(req);send(200,id==='live-preview'?archiveLivePreview(db,session.actor.id,sid,input):id==='live-commit'?archiveLiveCommit(db,session.actor.id,sid,input):correctArchivedCertificate(db,session.actor.id,sid,id,input));return;}}
  const resetPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/reset-data$/);
  if(resetPath){if(req.method==='GET'){send(200,schoolResetPreview(db,session.actor.id,resetPath[1]));return;}if(req.method==='POST'){send(200,resetSchoolData(db,session.actor.id,resetPath[1],await body(req)));return;}}
  const teacherPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/certificate-teachers$/);
  if(teacherPath){if(req.method==='GET'){send(200,certificateTeachers(db,session.actor.id,teacherPath[1]));return;}if(req.method==='POST'){send(200,saveCertificateTeachers(db,session.actor.id,teacherPath[1],await body(req)));return;}}
  const designPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/certificate-design$/);
  if(designPath){if(req.method==='GET'){send(200,certificateDesignSettings(db,session.actor.id,designPath[1],url.searchParams.get('kind')??'monthly'));return;}if(req.method==='POST'){send(200,saveCertificateDesign(db,session.actor.id,designPath[1],await body(req)));return;}}
  const printConfirmation=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/certificate-preview\/confirm-print$/);
  if(printConfirmation&&req.method==='POST'){send(200,confirmCertificatePrint(db,session.actor.id,printConfirmation[1],await body(req)));return;}
  const certificatePath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/certificate-preview$/);
  if(certificatePath&&req.method==='POST'){const result=certificatePreview(db,session.actor.id,certificatePath[1],await body(req));send(200,{...result,branding:platformBranding(db),design:['monthly','mid'].includes(result.kind)?readCertificateDesign(db,certificatePath[1],result.kind).published:{parts:{}}});return;}
  const contactReportPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/student-contact-report$/);
  if(contactReportPath){if(req.method==='GET'){send(200,studentContactOptions(db,session.actor.id,contactReportPath[1]));return;}if(req.method==='POST'){send(200,studentContactReport(db,session.actor.id,contactReportPath[1],await body(req)));return;}}
  const rosterReportPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/academic-roster-report$/);
  if(rosterReportPath&&req.method==='POST'){
   const input=await body(req);
   const generate=input.official===true?primaryRosterReport:academicRosterReport;
   send(200,generate(db,session.actor.id,rosterReportPath[1],input));return;
  }
  const classTermPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/class-term-exams$/);
  if(classTermPath){if(req.method==='GET'){send(200,classTermExams(db,session.actor.id,classTermPath[1],Object.fromEntries(url.searchParams)));return;}if(req.method==='POST'){send(200,legacyGradeDraft(db,session.actor.id,classTermPath[1],'class-term',await body(req)));return;}}
  const termPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/student-term-exams$/);
  if(termPath){if(req.method==='GET'){send(200,studentTermExams(db,session.actor.id,termPath[1],Object.fromEntries(url.searchParams)));return;}if(req.method==='POST'){send(200,legacyGradeDraft(db,session.actor.id,termPath[1],'student-term',await body(req)));return;}}
  const studentMarksPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/student-monthly-marks$/);
  if(studentMarksPath){if(req.method==='GET'){send(200,studentMonthlyRoster(db,session.actor.id,studentMarksPath[1],Object.fromEntries(url.searchParams)));return;}if(req.method==='POST'){send(200,legacyGradeDraft(db,session.actor.id,studentMarksPath[1],'student-monthly',await body(req)));return;}}
  const secretsPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/exam-secrets\/(preview|save|report)$/);
  if(secretsPath&&req.method==='POST'){const [,sid,kind]=secretsPath,input=await body(req);send(200,(kind==='save'?saveExamSecrets:kind==='report'?examSecretReport:examSecretPreview)(db,session.actor.id,sid,input));return;}
  const studyPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/study-shifts$/);if(studyPath){if(req.method==='GET'){send(200,studyShifts(db,session.actor.id,studyPath[1]));return;}if(req.method==='POST'){send(200,saveStudyShifts(db,session.actor.id,studyPath[1],await body(req)));return;}}
  const roomReportPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/exam-room-report$/);if(roomReportPath&&req.method==='POST'){send(200,examRoomReport(db,session.actor.id,roomReportPath[1],await body(req)));return;}
  const examWritePath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/(exam-seats|exam-rooms|exam-room-delete|exam-seat-room|exam-seat-clear)$/);
  if(examWritePath){if(req.method==='GET'&&examWritePath[2]==='exam-rooms'){send(200,examRooms(db,session.actor.id,examWritePath[1]));return;}if(req.method==='POST'){const fn=examWritePath[2]==='exam-seats'?saveExamSeats:examWritePath[2]==='exam-rooms'?saveExamRoom:examWritePath[2]==='exam-room-delete'?deleteExamRoom:examWritePath[2]==='exam-seat-clear'?clearExamAssignments:assignExamRoom;send(200,fn(db,session.actor.id,examWritePath[1],await body(req)));return;}}
  const seatCardsPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/exam-seat-cards$/);
  if(seatCardsPath&&req.method==='POST'){send(200,examSeatCards(db,session.actor.id,seatCardsPath[1],await body(req)));return;}
  const seatPreviewPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/exam-seat-preview$/);
  if(seatPreviewPath&&req.method==='POST'){send(200,examSeatPreview(db,session.actor.id,seatPreviewPath[1],await body(req)));return;}
  const ratingPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/academic-rating-settings$/);
  if(ratingPath&&req.method==='GET'){send(200,academicRatingSettings(db,session.actor.id,ratingPath[1]));return;}
  if(ratingPath&&req.method==='POST'){send(200,saveAcademicRatingSettings(db,session.actor.id,ratingPath[1],await body(req)));return;}
  const courseworkPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/coursework-settings$/);
  if(courseworkPath&&req.method==='GET'){send(200,courseworkSettings(db,session.actor.id,courseworkPath[1]));return;}
  if(courseworkPath&&req.method==='POST'){send(200,saveCourseworkSettings(db,session.actor.id,courseworkPath[1],await body(req)));return;}
  const copyPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/monthly-copy\/(preview|commit)$/);
  if(copyPath&&req.method==='POST'){send(200,(copyPath[2]==='preview'?previewMonthlyCopy:commitMonthlyCopy)(db,session.actor.id,copyPath[1],await body(req)));return;}
  const fillPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/monthly-fill\/(preview|commit|compare)$/);
  if(fillPath&&req.method==='POST'){send(200,(fillPath[2]==='preview'?previewMonthlyFill:fillPath[2]==='compare'?compareMonthlyMarks:draftMonthlyFill)(db,session.actor.id,fillPath[1],await body(req)));return;}
  const transferPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/student-transfer-certificate$/);
  if(transferPath&&req.method==='GET'){send(200,studentTransferCertificate(db,session.actor.id,transferPath[1],{enrollmentId:url.searchParams.get('enrollmentId')}));return;}
  if(transferPath&&req.method==='POST'){send(200,studentTransferCertificate(db,session.actor.id,transferPath[1],await body(req)));return;}
  const summaryPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/student-grade-summary$/);
  if(summaryPath&&req.method==='GET'){send(200,studentGradeSummary(db,session.actor.id,summaryPath[1],url.searchParams.get('enrollmentId')));return;}
  const marksPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/monthly-marks$/);
  if(marksPath){const sid=marksPath[1];if(req.method==='GET'){const input=Object.fromEntries(url.searchParams);send(200,input.report==='missing'?monthlyMissingReport(db,session.actor.id,sid,input):(input.sectionIds!==undefined||input.sectionId)?(input.sectionIds!==undefined||input.sectionToId?monthlyRangeRoster:monthlyRoster)(db,session.actor.id,sid,input):monthlyOptions(db,session.actor.id,sid));return;}if(req.method==='POST'){send(200,legacyGradeDraft(db,session.actor.id,sid,'class-monthly',await body(req)));return;}}
  const usersPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/users$/);if(usersPath&&req.method==='GET'){send(200,{users:listSchoolUsers(db,session.actor.id,usersPath[1])});return;}
  if(usersPath&&req.method==='PATCH'){send(200,{id:updateSchoolUser(db,session.actor.id,usersPath[1],await body(req))});return;}
  if(path==='/api/branch-user-permission'&&req.method==='POST'){const input=await body(req);setBranchUserManagement(db,session.actor.id,input.userId,input.enabled);send(200,{ok:true});return;}
  if(req.method==='POST'&&path==='/api/school-accounts'){const input=await body(req);if(['school_admin','general_accountant'].includes(input.role))input.branchId=null;const account=await createSchoolAccount(db,session.actor.id,input);send(201,{account});return;}
  if(req.method==='GET'&&path==='/api/schools'){send(200,{schools:listSchools(db,session.actor.id)});return;}
  if(req.method==='POST'&&path==='/api/schools'){send(201,{school:addSchool(db,session.actor.id,await body(req))});return;}
  if(req.method==='GET'&&path==='/api/opening-template'){if(!['platform_owner','school_admin','general_accountant','branch_accountant'].includes(session.actor.role)){send(403,{error:'غير مخول'});return;}res.writeHead(200,{...headers,'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="opening-balances.xlsx"'});res.end(readFileSync(new URL('../../templates/opening-balances.xlsx',import.meta.url)));return;}
  const importPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/opening-import$/);
  if(req.method==='POST'&&importPath){const input=await body(req);send(200,await previewOpeningImport(db,session.actor.id,importPath[1],input.file));return;}
  const openingPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/opening(?:\/([a-f0-9-]{36})\/post)?$/);
  if(openingPath){const sid=openingPath[1],id=openingPath[2];if(req.method==='GET'&&!id){send(200,listOpenings(db,session.actor.id,sid));return;}if(req.method==='POST'&&!id){send(201,{id:saveOpening(db,session.actor.id,sid,await body(req))});return;}if(req.method==='POST'&&id){send(200,{id:postOpening(db,session.actor.id,sid,id)});return;}}
  const nextCodePath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/account-next-code$/);
  if(req.method==='GET'&&nextCodePath){send(200,{code:suggestAccountCode(db,session.actor.id,nextCodePath[1],url.searchParams.get('parentId'))});return;}
  const paymentPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/payments(?:\/([a-f0-9-]{36})\/post)?$/);
  if(paymentPath){const sid=paymentPath[1],id=paymentPath[2];if(req.method==='GET'&&!id){send(200,{items:listReceipts(db,session.actor.id,sid,'payment')});return;}if(req.method==='POST'){send(200,{id:id?postReceipt(db,session.actor.id,sid,id,'payment'):saveReceipt(db,session.actor.id,sid,await body(req),'payment')});return;}}
  const dailyPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/daily(?:\/([a-f0-9-]{36})\/post)?$/);
  if(dailyPath){const sid=dailyPath[1],id=dailyPath[2];if(req.method==='GET'&&!id){send(200,listDailys(db,session.actor.id,sid));return;}if(req.method==='POST'){const savedId=id?postDaily(db,session.actor.id,sid,id):saveDaily(db,session.actor.id,sid,await body(req));send(200,{id:savedId,number:db.prepare('SELECT number FROM daily_entry_numbers WHERE entry_id=?').get(savedId)?.number});return;}}
  const cashMonitorPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/cash-monitor$/);
  if(cashMonitorPath&&req.method==='GET'){send(200,cashMonitorOptions(db,session.actor.id,cashMonitorPath[1]));return;}
  if(cashMonitorPath&&req.method==='POST'){send(200,cashMonitor(db,session.actor.id,cashMonitorPath[1],await body(req)));return;}
  const staffLoginPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/staff\/teacher-account$/);
  if(staffLoginPath&&req.method==='POST'){
   send(201,await createStaffTeacherAccount(db,session.actor.id,staffLoginPath[1],await body(req)));return;
  }
  const staffPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/staff$/);
  if(staffPath&&req.method==='GET'){send(200,staffDirectory(db,session.actor.id,staffPath[1]));return;}
  if(staffPath&&req.method==='POST'){send(200,saveStaffRecord(db,session.actor.id,staffPath[1],await body(req)));return;}
  const feePath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/fee-notices$/);
  if(feePath&&req.method==='GET'){send(200,feeNoticeOptions(db,session.actor.id,feePath[1]));return;}
  if(feePath&&req.method==='POST'){send(200,feeNotice(db,session.actor.id,feePath[1],await body(req)));return;}
  const studentStatementsPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/financial-report\/students$/);
  if(studentStatementsPath&&req.method==='GET'){
   send(200,studentStatements(db,session.actor.id,studentStatementsPath[1],url.searchParams.get('accountId')));return;
  }
  const reportPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/financial-report$/);
  if(reportPath&&req.method==='GET'){send(200,{periods:reportPeriods(db,session.actor.id,reportPath[1])});return;}
  if(reportPath&&req.method==='POST'){send(200,financialReport(db,session.actor.id,reportPath[1],await body(req)));return;}
  const currencyPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/currency$/);
  if(currencyPath&&req.method==='GET'){send(200,currencySettings(db,session.actor.id,currencyPath[1]));return;}
  if(currencyPath&&req.method==='POST'){send(200,setCurrency(db,session.actor.id,currencyPath[1],(await body(req)).currency));return;}
  const ratePath=path.match(new RegExp('^/api/schools/([a-f0-9-]{36})/exchange-rates$'));
  if(ratePath&&req.method==='GET'){send(200,{rates:listRates(db,session.actor.id,ratePath[1])});return;}
  if(ratePath&&req.method==='POST'){send(200,{rates:saveRate(db,session.actor.id,ratePath[1],await body(req))});return;}
  const guardianLink=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/guardian-account$/);if(guardianLink&&req.method==='POST'){send(200,{id:linkGuardianAccount(db,session.actor.id,guardianLink[1],await body(req))});return;}
  const transportPath=path.match(new RegExp('^/api/schools/([a-f0-9-]{36})/enrollment-transport$'));if(transportPath&&req.method==='POST'){send(200,{id:assignEnrollmentBus(db,session.actor.id,transportPath[1],await body(req))});return;}
  const busFeesPath=path.match(new RegExp('^/api/schools/([a-f0-9-]{36})/bus-fees$'));if(busFeesPath){if(req.method==='GET'){send(200,busFees(db,session.actor.id,busFeesPath[1]));return;}if(req.method==='POST'){send(200,saveBusFees(db,session.actor.id,busFeesPath[1],await body(req)));return;}}
  const feesPath=path.match(new RegExp('^/api/schools/([a-f0-9-]{36})/fee-schedule$'));if(feesPath){if(req.method==='GET'){send(200,feeSchedule(db,session.actor.id,feesPath[1]));return;}if(req.method==='POST'){send(200,saveFeeSchedule(db,session.actor.id,feesPath[1],await body(req)));return;}}
  const sectionCatalogPath=path.match(new RegExp('^/api/schools/([a-f0-9-]{36})/section-catalog$'));if(sectionCatalogPath){if(req.method==='GET'){send(200,sectionCatalog(db,session.actor.id,sectionCatalogPath[1]));return;}if(req.method==='POST'){send(200,saveSectionCatalog(db,session.actor.id,sectionCatalogPath[1],await body(req)));return;}}
  const gradeCatalogPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/grade-catalog$/);if(gradeCatalogPath){if(req.method==='GET'){send(200,gradeCatalog(db,session.actor.id,gradeCatalogPath[1]));return;}if(req.method==='POST'){send(200,saveGradeCatalog(db,session.actor.id,gradeCatalogPath[1],await body(req)));return;}}
  const subjectsPath=path.match(new RegExp('^/api/schools/([a-f0-9-]{36})/subject-plan$'));if(subjectsPath){if(req.method==='GET'){send(200,subjectPlan(db,session.actor.id,subjectsPath[1]));return;}if(req.method==='POST'){send(200,saveSubjectPlan(db,session.actor.id,subjectsPath[1],await body(req)));return;}}
  const studentImportPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/student-import\/(preview|commit|history|template)$/);
  if(studentImportPath&&req.method==='GET'&&studentImportPath[2]==='template'){authorizeStudentTemplate(db,session.actor.id,studentImportPath[1]);const file=readFileSync(new URL('../../templates/student-import-v4.xlsx',import.meta.url));res.writeHead(200,{...headers,'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':"attachment; filename=students-import-template.xlsx; filename*=UTF-8''"+encodeURIComponent('قالب_استيراد_الطلاب.xlsx')});res.end(file);return;}
  if(studentImportPath&&req.method==='GET'&&studentImportPath[2]==='history'){send(200,studentImportHistory(db,session.actor.id,studentImportPath[1]));return;}
  if(studentImportPath&&req.method==='POST'&&['preview','commit'].includes(studentImportPath[2])){const input=await body(req);send(200,studentImportPath[2]==='preview'?await previewStudentFile(db,session.actor.id,studentImportPath[1],input):commitStudentImport(db,session.actor.id,studentImportPath[1],input));return;}
  const guardianLinkPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/student-guardian$/);if(guardianLinkPath&&req.method==='POST'){send(200,saveStudentGuardian(db,session.actor.id,guardianLinkPath[1],await body(req)));return;}
  const cellPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/student-cell$/);if(cellPath&&req.method==='POST'){send(200,saveStudentCell(db,session.actor.id,cellPath[1],await body(req)));return;}
  const correctionPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/enrollment-corrections$/);if(correctionPath&&req.method==='POST'){send(200,correctEnrollment(db,session.actor.id,correctionPath[1],await body(req)));return;}
  const recordsPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/student-records(?:\/(requirements|delivery|[a-f0-9-]{36}))?$/);
  if(recordsPath){const [,sid,id]=recordsPath;if(req.method==='GET'){send(200,id==='requirements'?documentRequirements(db,session.actor.id,sid):id?studentRecordDetail(db,session.actor.id,sid,id):studentRecords(db,session.actor.id,sid,Object.fromEntries(url.searchParams)));return;}if(req.method==='POST'&&id){const input=await body(req);send(200,id==='requirements'?saveDocumentRequirements(db,session.actor.id,sid,input):id==='delivery'?saveStudentDelivery(db,session.actor.id,sid,input):saveStudentRecord(db,session.actor.id,sid,id,input));return;}}
  const directoryPath=path.match(new RegExp('^/api/schools/([a-f0-9-]{36})/(student-directory|guardians|students|enrollments|academic-sections)$'));
  if(directoryPath){const sid=directoryPath[1],kind=directoryPath[2];if(req.method==='GET'&&kind==='student-directory'){send(200,studentDirectory(db,session.actor.id,sid,{viewBranch:url.searchParams.get('viewBranch')}));return;}if(req.method==='POST'&&kind!=='student-directory'){send(200,{id:(kind==='guardians'?saveGuardian:kind==='enrollments'?saveEnrollment:kind==='academic-sections'?saveAcademicSection:saveStudentForm)(db,session.actor.id,sid,await body(req))});return;}}
  const familyPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/receipts\/family$/);
  if(familyPath&&req.method==='GET'){
   send(200,receiptFamily(db,session.actor.id,familyPath[1],Object.fromEntries(url.searchParams)));return;
  }
  const receiptPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/receipts(?:\/([a-f0-9-]{36})\/post)?$/);
  if(receiptPath){const sid=receiptPath[1],id=receiptPath[2];if(req.method==='GET'&&!id){send(200,{items:listReceipts(db,session.actor.id,sid)});return;}if(req.method==='POST'){send(200,{id:id?postReceipt(db,session.actor.id,sid,id):saveReceipt(db,session.actor.id,sid,await body(req))});return;}}
  const treasuryPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/treasury(?:\/([a-f0-9-]{36}))?$/);
  if(treasuryPath){const sid=treasuryPath[1],id=treasuryPath[2];if(req.method==='GET'&&!id){send(200,listTreasury(db,session.actor.id,sid));return;}if((req.method==='POST'&&!id)||(req.method==='PATCH'&&id)){send(200,{id:saveTreasury(db,session.actor.id,sid,await body(req),id)});return;}}
  const accountPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/accounts(?:\/(initialize|[a-f0-9-]{36}))?$/);
  if(accountPath){const sid=accountPath[1],id=accountPath[2];if(req.method==='GET'&&!id){send(200,listAccounts(db,session.actor.id,sid));return;}if(req.method==='POST'&&id==='initialize'){send(201,initializeChart(db,session.actor.id,sid));return;}if(req.method==='POST'&&!id){send(201,{account:addAccount(db,session.actor.id,sid,await body(req))});return;}if(req.method==='PATCH'&&id&&id!=='initialize'){send(200,{account:updateAccount(db,session.actor.id,sid,id,await body(req))});return;}}
  const periodPath=path.match(/^\/api\/schools\/([a-f0-9-]{36})\/periods(?:\/([a-f0-9-]{36}))?$/);
  if(periodPath){const sid=periodPath[1],pid=periodPath[2];if(req.method==='GET'&&!pid){send(200,{periods:listPeriods(db,session.actor.id,sid)});return;}if(req.method==='POST'&&!pid){send(201,{periods:createPeriods(db,session.actor.id,sid,await body(req))});return;}if(req.method==='PATCH'&&pid){send(200,{period:updatePeriod(db,session.actor.id,sid,pid,await body(req))});return;}}
  const match=path.match(new RegExp('^/api/schools/([a-f0-9-]{36})$'));
  if(req.method==='PATCH'&&match){send(200,{school:updateSchool(db,session.actor.id,match[1],await body(req))});return;}
  send(404,{error:'المسار غير موجود'});
  });
 }catch(e){if(e instanceof DomainError){const status={UNAUTHENTICATED:401,LOGIN_FAILED:401,FORBIDDEN:403,ALREADY_INITIALIZED:409,RATE_LIMIT:429,SUBSCRIPTION_REQUIRED:402,CONFLICT:409}[e.code]||400;send(status,{error:e.message,code:e.code});}else{console.error('Request failed:',e.code||e.name);send(500,{error:'تعذر إتمام العملية، حاول لاحقًا'});}}
 };
}


