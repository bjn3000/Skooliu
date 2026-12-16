import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

function renderer(name){
 const context={};
 runInNewContext(readFileSync(new URL('../public/class-labels.js',import.meta.url),'utf8'),context);
 runInNewContext(readFileSync(new URL('../public/'+name+'.js',import.meta.url),'utf8'),context);
 return context;
}

const rows=Array.from({length:31},(_,i)=>({
 name:'اسم <تجريبي> '+i,section:'أ',gradeName:'الرابع',gradeCode:'4',
 seatNumber:101+i,roomNumber:7,department:'boys',secretNumber:77001+i,fileNumber:88001+i,subjects:['subject-test']
}));

test('Seat labels reuse assigned numbers without changing the default ten-card format',()=>{
 const {buildExamSeatCards}=renderer('exam-seat-cards');
 const data={school:{name:'مدرسة'},year:'2026',term:1,cards:rows};
 const cards=buildExamSeatCards(data);
 assert.equal(cards.match(/class="seat-card-sheet"/g).length,4);
 assert.doesNotMatch(cards,/seat-label/);
 const labels=buildExamSeatCards(data,'label');
 assert.equal(labels.match(/class="seat-card-sheet label-sheet"/g).length,2);
 assert.equal(labels.match(/class="seat-card seat-label"/g).length,31);
 for(const row of rows)assert.equal(labels.split('>'+row.seatNumber+'</bdi>').length,2);
 assert.doesNotMatch(labels,/77001|88001|<تجريبي>/);
 assert.match(labels,/&lt;تجريبي&gt;/);
});

test('Door lists separate rooms, sort by seat and exclude private control fields',()=>{
 const {buildRoomDoorReport}=renderer('exam-room-report');
 const room={number:7,name:'قاعة',floor:0,shift:'morning',department:'boys',rows:[...rows].reverse()};
 const html=buildRoomDoorReport({school:'مدرسة',year:'2026',term:2,rooms:[
  room,{...room,department:'girls',rows:[{...rows[0],seatNumber:201}]}
 ]});
 const sheets=html.split('<section class="control-sheet door-sheet">').slice(1);
 assert.deepEqual(sheets.map(sheet=>sheet.match(/<tr><td>/g).length),[30,1,1]);
 assert.ok(sheets[0].indexOf('>101</td>')>=0 && sheets[0].indexOf('>101</td>')<sheets[0].indexOf('>130</td>'));
 assert.match(sheets[1],/>131<\/td>/);
 assert.match(sheets[2],/البنات/);
 assert.match(sheets[2],/الدور 0/);
 assert.doesNotMatch(html,/77001|88001|subject-test|الرقم السري|<تجريبي>/);
 assert.equal(room.rows[0].seatNumber,131);
});

test('Large labels use saved numbers and gender, eight per page',()=>{
 const {buildExamSeatCards}=renderer('exam-seat-cards');
 const cards=[{...rows[0],gender:'male',seatNumber:1027,roomNumber:20},
  {...rows[1],gender:'female',department:'girls'},...rows.slice(2,9)];
 const html=buildExamSeatCards({school:{name:'مدرسة <تجريبية>'},cards},'label-large');
 const sheets=html.split('<section class="seat-card-sheet large-label-sheet">').slice(1);
 assert.deepEqual(sheets.map(s=>s.match(/class="seat-card large-label"/g).length),[8,1]);
 assert.match(sheets[0],/>١٠٢٧<\/bdi>/);
 assert.match(sheets[0],/\[٢٠\]<\/span> - <span>١/);
 assert.match(sheets[0],/\[٧\]<\/span> - <span>٢/);
 assert.match(sheets[0],/>ذكر</);
 assert.match(sheets[0],/>أنثى</);
 assert.match(sheets[1],/>—</);
 assert.match(html,/&lt;تجريبية&gt;/);
 assert.doesNotMatch(html,/77001|88001|<تجريبي>|<تجريبية>/);
});

test('Split door lists start a fresh sheet per grade in the same room, combining sections by seat',()=>{
 const {buildRoomDoorReport}=renderer('exam-room-report');
 const mixed=[['9','أ',1,'سالم'],['7','ب',2,'أحمد'],['7','أ',5,'محمد'],['9','ب',3,'جمال'],['7','ب',null,'خالد']];
 const room={number:15,rows:mixed.map(([gradeCode,section,seatNumber,name])=>({gradeCode,section,seatNumber,name}))};
 const data={rooms:[room,{...room,number:16,rows:[{...room.rows[1],name:'علي'}]}]};
 const sheets=split=>buildRoomDoorReport(data,split).split('<section class="control-sheet door-sheet">').slice(1);
 const names=page=>[...page.matchAll(/class="roster-name"><span>([^<]+)/g)].map(match=>match[1]);
 const pages=sheets(true);
 assert.deepEqual(pages.map(names),[['أحمد','محمد','خالد'],['سالم','جمال'],['علي']]);
 assert.deepEqual(pages.map(page=>page.match(/قاعة رقم<\/span><b dir="ltr">(\d+)/)[1]),['15','15','16']);
 assert.match(pages[0],/كشف طلاب الصف السابع/);
 assert.match(pages[1],/كشف طلاب الصف التاسع/);
 for(const [i,page] of pages.entries()){
  assert.ok(page.includes('عدد الطلاب '+[3,2,1][i]));
  assert.ok(page.includes('صفحة 1 من 1')&&page.includes('<tbody><tr><td>1</td>'));
 }
 assert.deepEqual(sheets(false).map(names),[['سالم','أحمد','جمال','محمد','خالد'],['علي']]);
 assert.deepEqual(room.rows.map(r=>r.seatNumber),[1,2,5,3,null]);
});

test('Door pages and student numbering restart per grade after a long list',()=>{
 const {buildRoomDoorReport}=renderer('exam-room-report');
 const room={number:3,rows:[{...rows[0],gradeCode:'12S',seatNumber:50},...rows]};
 const pages=buildRoomDoorReport({rooms:[room]},true).split('<section class="control-sheet door-sheet">').slice(1);
 assert.deepEqual(pages.map(p=>p.match(/<tr><td>/g).length),[30,1,1]);
 assert.match(pages[0],/صفحة 1 من 2/);
 assert.match(pages[1],/صفحة 2 من 2/);
 assert.match(pages[1],/<tbody><tr><td>31<\/td>/);
 assert.match(pages[2],/صفحة 1 من 1/);
 assert.ok(pages[2].includes('الثالث ثانوي علمي')&&pages[2].includes('<tbody><tr><td>1</td>'));
 assert.doesNotMatch(pages.join(''),/77001|88001|subject-test|الرقم السري/);
});
