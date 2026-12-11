import test from 'node:test';
import assert from 'node:assert/strict';
import {academicHijriYear} from '../src/modules/academic-calendar.mjs';
test('academic Hijri label follows the selected period and handles same-year and invalid dates',()=>{
  assert.equal(academicHijriYear('2026-08-01','2027-07-31'),'1448 / 1449');
  assert.equal(academicHijriYear('2025-08-01','2026-05-31'),'1447');
  assert.equal(academicHijriYear('2024-08-01','2025-07-31'),'1446 / 1447');
  for(const [a,b] of [['','2027-07-31'],['2026-02-30','2027-07-31'],['2027-07-31','2026-08-01'],[null,null]])assert.equal(academicHijriYear(a,b),'');
});
