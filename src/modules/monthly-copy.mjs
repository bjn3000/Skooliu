import {createHash} from 'node:crypto';
import {actorFor,requireDelegatedCapability,requireRole,requireSchool} from '../core/access.mjs';
import {DomainError} from '../core/errors.mjs';
import {transaction} from '../core/database.mjs';
import {workspaceScope} from '../core/workspace-scope.mjs';
import {monthlyRangeRoster} from './monthly-marks.mjs';
import {saveGradeRequest} from './grade-requests.mjs';
const fail=message=>{throw new DomainError('INVALID_INPUT',message);};
function prepare(db,uid,sid,input){
 const actor=actorFor(db,uid);requireDelegatedCapability(actor,'grades.copy');requireSchool(actor,sid);
 const sourceMonth=String(input.sourceMonth),targetMonth=String(input.targetMonth);
 if(!/^[1-6]$/.test(sourceMonth)||!/^[1-6]$/.test(targetMonth)||sourceMonth===targetMonth)fail('اختر شهرًا مختلفًا للنسخ منه');
 if(typeof input.subjectName!=='string'||!input.subjectName.trim())fail('اختر مادة واحدة لنسخ درجاتها');
 const selection={...(input.sectionIds!==undefined?{sectionIds:input.sectionIds}:{}),sectionId:input.sectionId,sectionToId:input.sectionToId||input.sectionId,subjectName:input.subjectName};
 const source=monthlyRangeRoster(db,uid,sid,{...selection,month:sourceMonth});
 const target=monthlyRangeRoster(db,uid,sid,{...selection,month:targetMonth});
 if(!target.rows.length||target.rows.length>2000)fail('اختر كشفًا من طالب واحد إلى ٢٠٠٠ طالب');
 const byId=new Map(source.rows.map(r=>[r.enrollmentId,r]));
 if(byId.size!==target.rows.length||source.rows.length!==byId.size)fail('اختلف طلاب الكشف بين الشهرين؛ أعد عرض الكشف');
 const rows=target.rows.map(row=>{const prior=byId.get(row.enrollmentId);if(!prior||prior.subjectName!==selection.subjectName||row.subjectName!==selection.subjectName)fail('اختلفت المادة أو الطلاب بين الشهرين');return {enrollmentId:row.enrollmentId,subjectName:row.subjectName,name:row.name,gradeCode:row.gradeCode,sectionName:row.sectionName,revision:row.revision,sourceRevision:prior.revision,before:row.values,values:prior.values};});
 const scope=workspaceScope.getStore(),ids=new Set(rows.map(r=>r.enrollmentId));
 const drafts=db.prepare("SELECT number,period_key,rows_json FROM grade_change_requests WHERE school_id=? AND branch_id=? AND period_id=? AND kind='monthly' AND status='draft' AND period_key IN (?,?)").all(sid,scope.branchId,scope.periodId,sourceMonth,targetMonth);
 for(const draft of drafts)if(JSON.parse(draft.rows_json).some(r=>ids.has(r.enrollmentId)&&r.subjectName===selection.subjectName&&JSON.stringify(r.before)!==JSON.stringify(r.after)))fail('توجد مسودة غير معتمدة للمادة في الشهر '+draft.period_key+' (الطلب '+draft.number+'). اعتمدها أو ألغها من الطلبات قبل النسخ');
 const changed=rows.filter(r=>JSON.stringify(r.before)!==JSON.stringify(r.values));
 const fingerprint=createHash('sha256').update(JSON.stringify([sid,scope.branchId,scope.periodId,selection,sourceMonth,targetMonth,rows])).digest('hex');
 return {sourceMonth,targetMonth,subjectName:selection.subjectName,rows,fingerprint,students:rows.length,changedStudents:changed.length,clearedCells:rows.reduce((n,r)=>n+r.values.filter((v,i)=>v===null&&r.before[i]!==null).length,0)};
}
export function previewMonthlyCopy(db,uid,sid,input){return prepare(db,uid,sid,input);}
export function commitMonthlyCopy(db,uid,sid,input){return transaction(db,()=>{
 const plan=prepare(db,uid,sid,input);
 if(input.fingerprint!==plan.fingerprint)fail('تغيرت درجات أو بيانات الكشف بعد المعاينة؛ اعرض المعاينة مجددًا');
 if(!plan.changedStudents)return {changedStudents:0,request:null};
 const request=saveGradeRequest(db,uid,sid,{kind:'monthly',month:plan.targetMonth,approveImmediately:true,reason:'نسخ كامل لدرجات '+plan.subjectName+' من الشهر '+plan.sourceMonth+' إلى الشهر '+plan.targetMonth+' بما فيها الخانات الفارغة',rows:plan.rows.map(r=>({enrollmentId:r.enrollmentId,subjectName:r.subjectName,revision:r.revision,values:[...r.values]}))});
 return {changedStudents:plan.changedStudents,request:{id:request.id,number:request.number,status:request.status}};
});}
