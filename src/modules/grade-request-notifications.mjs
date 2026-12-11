import {randomUUID} from 'node:crypto';
import {actorFor,requireRole,requireSchool} from '../core/access.mjs';
import {checkProfilePermission} from '../core/permission-policy.mjs';
import {workspaceScope,checkWorkspacePeriod} from '../core/workspace-scope.mjs';
import {DomainError} from '../core/errors.mjs';
import {transaction} from '../core/database.mjs';

const action='grades.notification.read';
const fail=message=>{throw new DomainError('INVALID_INPUT',message);};
function context(db,uid,sid){
 const actor=actorFor(db,uid);requireSchool(actor,sid);requireRole(actor,['school_admin','branch_manager']);
 checkProfilePermission(db,actor,'grades.read');checkProfilePermission(db,actor,'grades.approve');
 const scope=workspaceScope.getStore();if(!scope||scope.userId!==uid||scope.schoolId!==sid||!scope.branchId||!scope.periodId)fail('حدد الفرع والعام الدراسي');
 checkWorkspacePeriod(db,scope.periodId);return scope;
}
// An immutable read receipt records the revision actually viewed. A later save,
// submission, posting, cancellation or reversal increments revision and reappears.
// A terminal action performed by the viewer is already known to that viewer.
export function gradeRequestUpdates(db,uid,sid){
 const scope=context(db,uid,sid);
 const rows=db.prepare(`SELECT r.id,r.number,r.status,r.kind,r.period_key,r.revision,r.submitted_at,r.updated_at,r.rows_json,u.name AS createdByName
 FROM grade_change_requests r JOIN users u ON u.id=r.created_by
 LEFT JOIN (SELECT entity_id,MAX(CAST(json_extract(details,'$.revision') AS INTEGER)) AS revision
   FROM audit_events WHERE actor_id=? AND school_id=? AND branch_id=? AND action=? GROUP BY entity_id) seen ON seen.entity_id=r.id
 WHERE r.school_id=? AND r.branch_id=? AND r.period_id=? AND r.revision>COALESCE(seen.revision,0)
 AND NOT (r.updated_by=? AND r.status IN ('posted','cancelled','reverted'))
 ORDER BY r.updated_at DESC,r.number DESC`).all(uid,sid,scope.branchId,action,sid,scope.branchId,scope.periodId,uid);
 return {count:rows.length,rows:rows.map(({rows_json,...row})=>{const details=JSON.parse(rows_json);return {...row,subjects:[...new Set(details.map(item=>item.subjectName).filter(Boolean))],sections:[...new Set(details.map(item=>[item.grade,item.section].filter(Boolean).join(' ')).filter(Boolean))]};})};
}
export function markGradeRequestUpdatesRead(db,uid,sid,input){return transaction(db,()=>{
 const scope=context(db,uid,sid);
 if(!Array.isArray(input?.rows)||!input.rows.length||input.rows.length>5000)fail('حدد المستجدات المعروضة للاطلاع عليها');
 const seen=new Map(db.prepare(`SELECT entity_id,MAX(CAST(json_extract(details,'$.revision') AS INTEGER)) AS revision FROM audit_events WHERE actor_id=? AND school_id=? AND branch_id=? AND action=? GROUP BY entity_id`).all(uid,sid,scope.branchId,action).map(r=>[r.entity_id,r.revision]));
 const ids=new Set(),get=db.prepare('SELECT revision FROM grade_change_requests WHERE id=? AND school_id=? AND branch_id=? AND period_id=?');
 const insert=db.prepare('INSERT INTO audit_events(id,school_id,branch_id,actor_id,action,entity_id,details,created_at) VALUES(?,?,?,?,?,?,?,?)');let marked=0;
 for(const row of input.rows){
  if(!row||typeof row.id!=='string'||!Number.isInteger(row.revision)||row.revision<1||ids.has(row.id))fail('بيانات الاطلاع غير صحيحة');ids.add(row.id);
  const current=get.get(row.id,sid,scope.branchId,scope.periodId);if(!current||row.revision>current.revision)fail('المستجد غير متاح في الفرع والعام المحددين');
  if(row.revision<=(seen.get(row.id)||0))continue;
  insert.run(randomUUID(),sid,scope.branchId,uid,action,row.id,JSON.stringify({revision:row.revision,periodId:scope.periodId}),new Date().toISOString());marked++;
 }
 return {marked};
});}
