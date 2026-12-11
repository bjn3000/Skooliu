import {AsyncLocalStorage} from 'node:async_hooks';
export const workspaceScope=new AsyncLocalStorage();
import {DomainError} from './errors.mjs';
export function checkWorkspacePeriod(db,periodId){const c=workspaceScope.getStore();if(!c)return;const p=db.prepare('SELECT * FROM school_periods WHERE id=? AND school_id=?').get(periodId,c.schoolId);if(!p||!c.periodId||(p.kind==='academic'?p.id!==c.periodId:p.start_date<c.startDate||p.end_date>c.endDate))throw new DomainError('INVALID_INPUT','السجل خارج العام الدراسي المحدد عند الدخول');}
