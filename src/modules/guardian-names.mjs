import {randomUUID} from 'node:crypto';
import {DomainError,deny} from '../core/errors.mjs';
import {checkProfilePermission} from '../core/permission-policy.mjs';

export function checkOriginalName(input,current){
 if(input.originalName!==undefined&&input.originalName!==current)
  throw new DomainError('INVALID_INPUT','تغيّر الاسم منذ فتح النافذة. حدّث القائمة ثم أعد التعديل.');
}

// Called only for an explicit rename, inside the source record's write transaction.
// The existing one-to-one link is the sole authority for choosing the other record.
export function syncLinkedName(db,actor,source,row,name){
 const fromAccount=source==='account';
 const link=db.prepare(`SELECT g.id guardian_id,g.school_id gs,g.branch_id gb,g.name guardian_name,
  a.id account_id,a.school_id acs,a.branch_id ab,a.name account_name
  FROM guardian_accounts ga JOIN guardians g ON g.id=ga.guardian_id
  JOIN accounts a ON a.id=ga.account_id
  WHERE ${fromAccount?'ga.account_id':'ga.guardian_id'}=?`).get(row.id);
 if(!link)return;
 if(link.gs!==row.school_id||link.acs!==row.school_id||link.gb!==link.ab||
    (actor.branch_id&&actor.branch_id!==link.gb))deny();
 if((fromAccount?link.guardian_name:link.account_name)===name)return;

 // Neither students.write nor finance.chart alone may rename the counterpart.
 if(!['platform_owner','school_admin','branch_manager'].includes(actor.role)||
    (actor.role==='branch_manager'&&(!actor.branch_id||!actor.accessProfile?.permissions.includes('finance.chart'))))
  throw new DomainError('FORBIDDEN','تعديل الاسم المرتبط يتطلب صلاحية تعديل أولياء الأمور ودليل الحسابات معًا.');
 checkProfilePermission(db,actor,'students.write');
 checkProfilePermission(db,actor,'finance.chart');
 if(actor.branch_id&&db.prepare('SELECT 1 FROM students WHERE guardian_id=? AND branch_id IS NOT ? LIMIT 1').get(link.guardian_id,actor.branch_id))deny();

 const target=fromAccount?link.guardian_id:link.account_id;
 const sql=fromAccount?'UPDATE guardians SET name=? WHERE id=? AND school_id=?':'UPDATE accounts SET name=? WHERE id=? AND school_id=?';
 if(db.prepare(sql).run(name,target,row.school_id).changes!==1)deny();
 const action=fromAccount?'guardian.name_synced_from_account':'account.name_synced_from_guardian';
 db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),row.school_id,link.gb,actor.id,
  action,target,JSON.stringify({sourceId:row.id,actorRole:actor.role}),new Date().toISOString());
}
