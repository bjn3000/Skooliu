import {randomUUID} from 'node:crypto';
import {actorFor,requireFinance,requireRole,requireSchool,requireBranch} from '../core/access.mjs';
import {DomainError,deny} from '../core/errors.mjs';
import {transaction} from '../core/database.mjs';
const managers=['platform_owner','school_admin','general_accountant'];
function scope(db,actorId,schoolId){const a=actorFor(db,actorId);requireFinance(a);requireSchool(a,schoolId);return a;}
export function listTreasury(db,actorId,schoolId){const a=scope(db,actorId,schoolId);const rows=db.prepare('SELECT t.*,a.name,a.code,a.active AS account_active FROM treasury_accounts t JOIN accounts a ON a.id=t.account_id WHERE t.school_id=? ORDER BY a.code').all(schoolId);return {items:rows.filter(r=>!a.branch_id||r.branch_id===a.branch_id),canManage:managers.includes(a.role)};}
export function saveTreasury(db,actorId,schoolId,input,id=null){return transaction(db,()=>{const a=scope(db,actorId,schoolId);requireRole(a,managers);const old=id?db.prepare('SELECT * FROM treasury_accounts WHERE id=? AND school_id=?').get(id,schoolId):null;if(id&&!old)deny();const accountId=old?.account_id||input.accountId,kind=old?.kind||input.kind,branchId=old?old.branch_id:input.branchId||null;
if(!['cash','bank'].includes(kind))throw new DomainError('INVALID_INPUT','حدد صندوقًا أو بنكًا');
if(branchId){const b=requireBranch(db,a,branchId);if(b.school_id!==schoolId||!b.active)deny();}
const account=db.prepare('SELECT * FROM accounts WHERE id=? AND school_id=?').get(accountId,schoolId);
if(!account||account.kind!=='posting'||account.category!=='asset'||(account.branch_id&&account.branch_id!==branchId))throw new DomainError('INVALID_INPUT','اختر حسابًا فرعيًا مناسبًا لنطاق الفرع');
let ancestor=account,valid=false;while(ancestor){if(ancestor.code===(kind==='bank'?'1112':'1111')){valid=true;break;}ancestor=ancestor.parent_id?db.prepare('SELECT * FROM accounts WHERE id=? AND school_id=?').get(ancestor.parent_id,schoolId):null;}
if(!valid)throw new DomainError('INVALID_INPUT','اختر حسابًا تحت مجموعة الصناديق أو البنوك المناسبة');
const active=input.active===undefined?true:input.active;if(typeof active!=='boolean'||(active&&!account.active))throw new DomainError('INVALID_INPUT','الحساب المرتبط غير نشط');
const number=kind==='bank'?(input.bankNumber??''):'';if(typeof number!=='string'||number.length>100)throw new DomainError('INVALID_INPUT','رقم الحساب البنكي طويل');
if(!old&&db.prepare('SELECT id FROM treasury_accounts WHERE account_id=?').get(accountId))throw new DomainError('INVALID_INPUT','هذا الحساب مرتبط بالفعل');
const requested=input.isDefault??!!old?.is_default;if(typeof requested!=='boolean'||(requested&&kind!=='cash'))throw new DomainError('INVALID_INPUT','الافتراضي يجب أن يكون صندوقًا نقديًا');const makeDefault=requested&&active;const key=id||randomUUID();if(old)db.prepare('UPDATE treasury_accounts SET bank_number=?,active=? WHERE id=?').run(number.trim(),Number(active),key);else db.prepare('INSERT INTO treasury_accounts(id,school_id,branch_id,account_id,kind,bank_number,active) VALUES(?,?,?,?,?,?,?)').run(key,schoolId,branchId,accountId,kind,number.trim(),Number(active));
if(makeDefault)db.prepare("UPDATE treasury_accounts SET is_default=0 WHERE school_id=? AND IFNULL(branch_id,'')=IFNULL(?,'')").run(schoolId,branchId);db.prepare('UPDATE treasury_accounts SET is_default=? WHERE id=?').run(Number(makeDefault),key);
db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),schoolId,branchId,a.id,old?'treasury.updated':'treasury.created',key,JSON.stringify({accountId,kind,active}),new Date().toISOString());return key;});}
