import {fileNumberKey} from '../core/student-file-number.mjs';
import {createHash} from 'node:crypto';
import {DomainError} from '../core/errors.mjs';
import {saveEnrollment} from './students.mjs';

export const enrollmentHeaders=['العام الدراسي','السنة الدراسية','الصف','الشعبة','رقم الملف','رقم الاستمارة','رقم الجلوس','تصنيف التسجيل','حالة القيد'];
const classificationCodes={'مستجد':'new','منقول':'promoted','معيد':'repeating',new:'new',promoted:'promoted',repeating:'repeating'};
const classificationLabels={new:'مستجد',promoted:'منقول',repeating:'معيد'};
const fail=message=>{throw new DomainError('INVALID_INPUT',message);};
const text=value=>String(value??'').trim();
const digits=value=>text(value).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632));
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

// Include the annual records in optimistic concurrency checks. No annual values
// are written into the student's permanent identity or the historical archive.
export function annualImportState(db,sid,ctx){
 return hash({
  period:db.prepare('SELECT * FROM school_periods WHERE id=? AND school_id=?').get(ctx.periodId,sid),
  sections:db.prepare('SELECT * FROM academic_sections WHERE school_id=? AND period_id=? ORDER BY id').all(sid,ctx.periodId),
  enrollments:db.prepare('SELECT * FROM student_enrollments WHERE school_id=? AND period_id=? ORDER BY id').all(sid,ctx.periodId),
  seats:db.prepare('SELECT * FROM exam_seats WHERE school_id=? AND period_id=? ORDER BY enrollment_id').all(sid,ctx.periodId)
 });
}

export function planAnnualImport(db,sid,ctx,cells,student){
 const year=text(cells['العام الدراسي']||cells['السنة الدراسية']);
 const supplied=Object.fromEntries(enrollmentHeaders.map(key=>[key,text(cells[key])]));
 if(!Object.values(supplied).some(Boolean))return null;
 if(supplied['العام الدراسي']&&supplied['السنة الدراسية']&&supplied['العام الدراسي']!==supplied['السنة الدراسية'])fail('قيمتان مختلفتان للعام الدراسي');
 if(!year)fail('أدخل العام الدراسي مع بيانات القيد أو رقم الجلوس');
 const classifications=['تصنيف التسجيل','حالة القيد'].map(k=>supplied[k]).filter(Boolean).map(value=>{
  if(!Object.hasOwn(classificationCodes,value))fail('تصنيف التسجيل يجب أن يكون مستجد أو منقول أو معيد');
  return classificationCodes[value];
 });
 if(new Set(classifications).size>1)fail('قيمتان مختلفتان لتصنيف التسجيل');
 const classification=classifications[0]??null;
 const period=db.prepare('SELECT * FROM school_periods WHERE id=? AND school_id=?').get(ctx.periodId,sid);
 const key=digits(year).replace(/\s/g,'').replace(/-/g,'/');
 const start=period.start_date.slice(0,4),end=period.end_date.slice(0,4);
 if(key!==digits(period.name).replace(/\s/g,'').replace(/-/g,'/')&&key!==start+'/'+end&&key!==end+'/'+start)fail('عام الملف لا يطابق العام الدراسي المختار عند الدخول');
 const current=student?db.prepare('SELECT * FROM student_enrollments WHERE student_id=? AND period_id=?').get(student.id,ctx.periodId):null;
 const seat=current?db.prepare('SELECT * FROM exam_seats WHERE enrollment_id=?').get(current.id):null;
 const grade=supplied['الصف'],sectionName=supplied['الشعبة'];
 const wantsEnrollment=!!(grade||sectionName||supplied['رقم الملف']||supplied['رقم الاستمارة']||supplied['رقم الجلوس']||classification);
 if(!wantsEnrollment)return {periodId:ctx.periodId,changes:[]};
 let section=null;
 if(grade||sectionName||!current){
  if(!grade||!sectionName)fail('أدخل الصف والشعبة للقيد السنوي الجديد');
  const matches=db.prepare('SELECT * FROM academic_sections WHERE school_id=? AND branch_id=? AND period_id=? AND active=1 AND (grade_code=? OR grade_name=?) AND section_name=?').all(sid,ctx.branchId,ctx.periodId,digits(grade),grade,sectionName);
  if(matches.length!==1)fail('الصف والشعبة غير موجودين أو غير محددين بوضوح في الفرع والسنة المختارين');
  section=matches[0];
 }
 const file=supplied['رقم الملف']||current?.file_number,form=supplied['رقم الاستمارة']||current?.form_number;
 if(!file||!form||file.length>50||form.length>50)fail('رقم الملف ورقم الاستمارة مطلوبان للقيد، وبحد أقصى 50 حرفًا');
 if(current&&((section&&current.section_id!==section.id)||current.file_number!==file||current.form_number!==form))fail('القيد السنوي موجود بقيم مختلفة؛ صححه من شاشة القيد قبل الاستيراد');
 if(!current){
  // This context is local to one preview. Build the year's lookup once for all rows.
  ctx.fileKeys??=new Set(db.prepare('SELECT file_number FROM student_enrollments WHERE school_id=? AND period_id=?').all(sid,ctx.periodId).map(r=>fileNumberKey(r.file_number)));
  if(ctx.fileKeys.has(fileNumberKey(file)))fail('رقم الملف مستخدم لطالب آخر في السنة');
 }
 const number=supplied['رقم الجلوس']?Number(digits(supplied['رقم الجلوس'])):null;
 if(number!==null&&(!/^[0-9]+$/.test(digits(supplied['رقم الجلوس']))||!Number.isSafeInteger(number)||number<1||number>999999999))fail('رقم الجلوس عدد صحيح من 1 إلى 999999999');
 if(number!==null&&db.prepare('SELECT enrollment_id FROM exam_seats WHERE school_id=? AND branch_id=? AND period_id=? AND seat_number=? AND enrollment_id<>?').get(sid,ctx.branchId,ctx.periodId,number,current?.id||''))fail('رقم الجلوس مستخدم لطالب آخر في الفرع والسنة');
 const changes=[];
 if(!current)changes.push({field:'annualEnrollment',label:'القيد السنوي',before:null,after:year+' — '+grade+' / '+sectionName+' — ملف '+file+' — استمارة '+form,conflict:false});
 if(number!==null&&number!==seat?.seat_number)changes.push({field:'seatNumber',label:'رقم الجلوس',before:seat?.seat_number??null,after:number,conflict:seat?.seat_number!=null});
 if(classification!==null&&classification!==current?.classification)changes.push({field:'classification',label:'تصنيف التسجيل',before:classificationLabels[current?.classification]??null,after:classificationLabels[classification],conflict:!!current?.classification});
 return {periodId:ctx.periodId,enrollmentId:current?.id||null,sectionId:section?.id||current?.section_id,fileNumber:file,formNumber:form,seatNumber:number,classification,changes};
}

export function applyAnnualImport(db,userId,sid,ctx,studentId,plan){
 if(!plan?.fileNumber)return;
 const id=plan.enrollmentId||saveEnrollment(db,userId,sid,{studentId,periodId:ctx.periodId,sectionId:plan.sectionId,fileNumber:plan.fileNumber,formNumber:plan.formNumber,classification:plan.classification});
 // The import commit enforces explicit conflict approval and records before/after values.
 if(plan.enrollmentId&&plan.classification!=null)db.prepare('UPDATE student_enrollments SET classification=? WHERE id=? AND school_id=? AND period_id=? AND student_id=?').run(plan.classification,id,sid,ctx.periodId,studentId);
 if(plan.seatNumber!==null){
  const current=db.prepare('SELECT seat_number FROM exam_seats WHERE enrollment_id=?').get(id);
  if(current?.seat_number!==plan.seatNumber)db.prepare('INSERT INTO exam_seats(enrollment_id,school_id,branch_id,period_id,seat_number,revision) VALUES(?,?,?,?,?,1) ON CONFLICT(enrollment_id) DO UPDATE SET seat_number=excluded.seat_number,revision=exam_seats.revision+1').run(id,sid,ctx.branchId,ctx.periodId,plan.seatNumber);
 }
}
