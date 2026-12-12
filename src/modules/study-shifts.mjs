import {createHash,randomUUID} from 'node:crypto';
import {actorFor,requireRole,requireSchool} from '../core/access.mjs';
import {workspaceScope,checkWorkspacePeriod} from '../core/workspace-scope.mjs';
import {transaction} from '../core/database.mjs';
import {DomainError} from '../core/errors.mjs';
const fail=m=>{throw new DomainError('INVALID_INPUT',m);};
export function studyShiftSettings(db,sid){const r=db.prepare('SELECT * FROM school_study_settings WHERE school_id=?').get(sid);return {eveningEnabled:!!r?.evening_enabled,revision:r?.revision||0};}
function scope(db,uid,sid){const a=actorFor(db,uid);requireRole(a,['school_admin','branch_manager','student_affairs']);requireSchool(a,sid);const c=workspaceScope.getStore();if(!c||c.userId!==uid||c.schoolId!==sid||!c.branchId||!c.periodId)fail('حدد الفرع والعام الدراسي');checkWorkspacePeriod(db,c.periodId);return {a,c};}
export function studyShifts(db,uid,sid){const {a,c}=scope(db,uid,sid),settings=studyShiftSettings(db,sid);
 const sections=db.prepare(`SELECT a.id,a.grade_code AS gradeCode,a.grade_name AS grade,a.section_name AS section,a.study_shift AS shift,COUNT(s.id) AS studentCount FROM academic_sections a LEFT JOIN student_enrollments e ON e.section_id=a.id AND e.period_id=a.period_id LEFT JOIN students s ON s.id=e.student_id AND s.active=1 AND s.branch_id=a.branch_id WHERE a.school_id=? AND a.branch_id=? AND a.period_id=? AND a.active=1 GROUP BY a.id ORDER BY CAST(a.grade_code AS INTEGER),a.grade_code,a.section_name`).all(sid,c.branchId,c.periodId);
 const token=createHash('sha256').update(JSON.stringify([settings,sections])).digest('hex');return {...settings,sections,token,canConfigure:a.role==='school_admin',canEdit:['school_admin','branch_manager'].includes(a.role)};
}
export function saveStudyShifts(db,uid,sid,input){return transaction(db,()=>{const {a,c}=scope(db,uid,sid);requireRole(a,['school_admin','branch_manager']);const before=studyShifts(db,uid,sid);if(input.token!==before.token)fail('تغيرت إعدادات الدوام أو قائمة الشعب؛ أعد تحميل الصفحة');
 const enabled=input.eveningEnabled??before.eveningEnabled;if(typeof enabled!=='boolean')fail('إعداد المسائي غير صحيح');if(enabled!==before.eveningEnabled)requireRole(a,['school_admin']);
 if(!Array.isArray(input.sections)||input.sections.length>500)fail('قائمة الشعب غير صحيحة');const changes=new Map();for(const row of input.sections){if(!before.sections.some(s=>s.id===row.id)||changes.has(row.id)||!['morning','evening'].includes(row.shift))fail('الشعبة أو الفترة غير متاحة');if(row.shift==='evening'&&!enabled)fail('فعّل الفترة المسائية للمدرسة أولًا');changes.set(row.id,row.shift);}
 const all=db.prepare('SELECT id,study_shift FROM academic_sections WHERE school_id=?').all(sid);if(!enabled&&all.some(s=>(changes.get(s.id)||s.study_shift)==='evening'))fail('توجد شعب مسائية؛ انقلها للصباح قبل إلغاء المسائي');
 if(!enabled&&db.prepare("SELECT 1 FROM exam_rooms WHERE school_id=? AND section_id IS NULL AND location_shift='evening' LIMIT 1").get(sid))fail('توجد قاعات مسائية؛ انقلها للصباح قبل إلغاء المسائي');
 const assigned=db.prepare(`SELECT e.section_id AS studentSection,r.section_id AS roomSection,r.location_shift AS locationShift FROM exam_seats x JOIN student_enrollments e ON e.id=x.enrollment_id JOIN exam_rooms r ON r.id=x.room_id WHERE x.school_id=? AND x.branch_id=? AND x.period_id=?`).all(sid,c.branchId,c.periodId),shifts=new Map(all.map(s=>[s.id,changes.get(s.id)||s.study_shift]));
 if(assigned.some(x=>shifts.get(x.studentSection)!==(x.roomSection?shifts.get(x.roomSection):x.locationShift)))fail('تغيير الفترة يجعل بعض الطلاب في قاعة بفترة مختلفة؛ ألغِ توزيعهم على القاعة أولًا');
 for(const [id,shift]of changes)db.prepare('UPDATE academic_sections SET study_shift=? WHERE id=?').run(shift,id);
 if(enabled!==before.eveningEnabled)db.prepare('INSERT INTO school_study_settings VALUES(?,?,?) ON CONFLICT(school_id) DO UPDATE SET evening_enabled=excluded.evening_enabled,revision=excluded.revision').run(sid,Number(enabled),before.revision+1);
 db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),sid,c.branchId,a.id,'school.study-shifts.saved',c.periodId,JSON.stringify({before:{eveningEnabled:before.eveningEnabled,sections:before.sections.map(s=>({id:s.id,shift:s.shift}))},after:{eveningEnabled:enabled,sections:input.sections}}),new Date().toISOString());return studyShifts(db,uid,sid);
});}
