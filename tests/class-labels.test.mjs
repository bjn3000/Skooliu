import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const context={};
const load=name=>runInNewContext(readFileSync(new URL('../public/'+name+'.js',import.meta.url),'utf8'),context);
load('class-labels');
const {grade,section,group,original,matches}=context.classLabels;

test('Arabic grade labels remove primary stage wording and keep secondary tracks and custom names',()=>{
 for(const [raw,want] of [
  ['الأول الابتدائي','الأول'],['الصف الثاني الإبتدائي','الثاني'],['الثالث الأساسي','الثالث'],
  ['رابع ابتدائي','الرابع'],['الخامس','الخامس'],['السادس الابتدائى','السادس'],
  ['11S — ثاني ثانوي علمي','الثاني ثانوي علمي'],['الصف 4','الرابع'],['7','السابع'],['الثامن','الثامن'],['٩','التاسع'],['الأول الثانوي','الأول ثانوي'],
  ['الثاني الثانوي العلمي','الثاني ثانوي علمي'],['الثالث الثانوي الأدبي','الثالث ثانوي أدبي'],
  ['11L','الثاني ثانوي أدبي'],['12S','الثالث ثانوي علمي'],['برنامج ابتدائي خاص','برنامج ابتدائي خاص']
 ]){
  assert.equal(grade(raw),want);
  assert.equal(grade(want),want);
  assert.equal(original(want,raw,grade),raw);
 }
 assert.equal(original('مستوى جديد','الأول الابتدائي',grade),'مستوى جديد');
});
test('Section display stays separate from keys and tolerates old and new search spellings',()=>{
 for(const value of ['ه','هـ','هـْ','هاء','هــ'])assert.equal(section(value),'هـ');
 for(const value of ['أ','ب','قسم ه','هند','مدرسة','H'])assert.equal(section(value),value);
 assert.equal(original('هـ','ه',section),'ه');
 assert.equal(original('ب','ه',section),'ب');
 assert.equal(group('السادس الابتدائي ه'),'السادس هـ');
 assert.equal(group('الثاني الثانوي العلمي ه'),'الثاني ثانوي علمي هـ');
 assert.ok(matches('الأول هـ','الأول — ه'));
 assert.ok(matches('٤ ه','4 — هـ'));
});
test('The same class appears on grade lists, seat cards, labels, door lists and committee sheets',()=>{
 for(const name of ['monthly-roster','exam-seat-cards','exam-room-report'])load(name);
 const student=Object.freeze({name:'طالب تجريبي',section:'ه',gradeName:'الرابع الابتدائي',gradeCode:'4',seatNumber:101,department:'boys',roomNumber:1,subjects:[]});
 const data={school:{name:'مدرسة'},grade:student.gradeName,section:'ه',students:[],cards:[student],month:'1'};
 const reports=[context.buildMonthlyRosterDocument(data),context.buildMonthlyRosterDocument({...data,kind:'mid'}),
  ...['card','label','label-large'].map(f=>context.buildExamSeatCards(data,f))];
 for(const text of reports){assert.ok(text.includes('الرابع'));assert.doesNotMatch(text,/الابتدائي/);}
 const rooms={school:'مدرسة',rooms:[{rows:[student],number:1,subjects:[],name:'مكتب',studentCount:1}]};
 for(const text of [reports[0],reports[1],reports[2],reports[3],context.buildRoomDoorReport(rooms),context.buildExamRoomReport(rooms)])
  assert.ok(text.includes('هـ'));
 assert.equal(student.section,'ه');
 assert.equal(student.gradeName,'الرابع الابتدائي');
});
