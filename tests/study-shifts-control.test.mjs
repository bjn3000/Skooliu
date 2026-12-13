import {examSeatCards} from '../src/modules/monthly-marks.mjs';
import test from 'node:test';import assert from 'node:assert/strict';
import {fixture} from './monthly-marks.test.mjs';import {workspaceScope} from '../src/core/workspace-scope.mjs';import {studyShifts,saveStudyShifts} from '../src/modules/study-shifts.mjs';import {saveAcademicSection,saveSectionCatalog,saveStudent,saveEnrollment} from '../src/modules/students.mjs';import {examRooms,saveExamRoom,examSeatPreview,saveExamSeats,assignExamRoom,examRoomReport} from '../src/modules/monthly-marks.mjs';import {arabicNumber,arabicOrdinal} from '../src/core/arabic-number.mjs';
export function controlFixture(){const f=fixture();saveSectionCatalog(f.db,f.owner,f.sid,{rows:[{number:1,name_ar:'أ',name_en:'A',department:'boys'},{number:2,name_ar:'ب',name_en:'B',department:'boys'}]});f.otherSection=saveAcademicSection(f.db,f.owner,f.sid,{branchId:f.bid,periodId:f.p.id,gradeCode:'4',gradeName:'الرابع',sectionName:'ب'});const st=saveStudent(f.db,f.owner,f.sid,{branchId:f.bid,name:'طالب مسائي'});f.otherEnrollment=saveEnrollment(f.db,f.owner,f.sid,{studentId:st,periodId:f.p.id,sectionId:f.otherSection,fileNumber:'2',formNumber:'2'});return f;}
test('school shifts default morning, require activation, reject stale writes and protect room assignments',()=>{const f=controlFixture();try{workspaceScope.run(f.context,()=>{let d=studyShifts(f.db,f.uid,f.sid);assert.equal(d.eveningEnabled,false);assert.ok(d.sections.every(s=>s.shift==='morning'));assert.throws(()=>saveStudyShifts(f.db,f.uid,f.sid,{token:d.token,sections:[{id:f.otherSection,shift:'evening'}]}),/فعّل/);d=saveStudyShifts(f.db,f.uid,f.sid,{token:d.token,eveningEnabled:true,sections:[{id:f.otherSection,shift:'evening'}]});assert.throws(()=>saveStudyShifts(f.db,f.uid,f.sid,{token:'stale',sections:[]}));assert.throws(()=>saveStudyShifts(f.db,f.uid,f.sid,{token:d.token,eveningEnabled:false,sections:[]}),/توجد شعب/);
 const first=saveExamRoom(f.db,f.uid,f.sid,{number:1,sectionId:f.section}).rows[0];const second=saveExamRoom(f.db,f.uid,f.sid,{number:2,sectionId:f.otherSection}).rows.find(r=>r.number===2);assert.equal(second.shift,'evening');
 const q={gradeFrom:'0',gradeTo:'12L'},preview=examSeatPreview(f.db,f.uid,f.sid,q);saveExamSeats(f.db,f.uid,f.sid,{...q,startNumber:101,token:preview.token,enrollmentIds:preview.rows.map(r=>r.enrollmentId)});assert.throws(()=>assignExamRoom(f.db,f.uid,f.sid,{enrollmentId:f.eid,roomId:second.id,revision:1}),/فترة/);assignExamRoom(f.db,f.uid,f.sid,{enrollmentId:f.eid,roomId:first.id,revision:1});assignExamRoom(f.db,f.uid,f.sid,{enrollmentId:f.otherEnrollment,roomId:second.id,revision:1});
 assert.deepEqual(examRooms(f.db,f.uid,f.sid).rows.map(r=>r.studentCount),[1,1]);assert.equal(examSeatPreview(f.db,f.uid,f.sid,{...q,shift:'evening'}).rows[0].enrollmentId,f.otherEnrollment);const report=examRoomReport(f.db,f.uid,f.sid,{term:1,shift:'evening'});assert.equal(report.total,1);assert.equal(report.rooms[0].numberWords,'الثاني');assert.deepEqual(report.rooms[0].subjects,['الرياضيات']);assert.equal(report.rooms[0].rows[0].secretNumber,null);assert.throws(()=>examRoomReport(f.db,f.uid,f.sid,{term:3}));assert.throws(()=>examRoomReport(f.db,f.uid,f.sid,{term:1,roomId:'foreign'}));
 // A morning student assigned to another morning room must not become stranded after shifting its class.
 d=studyShifts(f.db,f.uid,f.sid);d=saveStudyShifts(f.db,f.uid,f.sid,{token:d.token,sections:[{id:f.otherSection,shift:'morning'}]});assignExamRoom(f.db,f.uid,f.sid,{enrollmentId:f.eid,roomId:second.id,revision:2});d=studyShifts(f.db,f.uid,f.sid);assert.throws(()=>saveStudyShifts(f.db,f.uid,f.sid,{token:d.token,sections:[{id:f.section,shift:'evening'}]}),/بفترة مختلفة/);
 f.db.prepare('UPDATE students SET active=0 WHERE id=?').run(f.student);assert.equal(examRooms(f.db,f.uid,f.sid).rows.find(r=>r.id===second.id).studentCount,1);assert.equal(examRoomReport(f.db,f.uid,f.sid,{term:2}).total,1);
 });workspaceScope.run({...f.context,branchId:'foreign'},()=>assert.equal(examRoomReport(f.db,f.uid,f.sid,{term:1}).total,0));}finally{f.db.close();}});
test('cardinal numbers support composite numbers',()=>{assert.equal(arabicNumber(21),'واحد وعشرون');assert.equal(arabicNumber(110),'مائة وعشرة');assert.equal(arabicNumber(1001),'ألف وواحد');});

test('room ordinals distinguish single, teen and compound numbers',()=>{
 assert.deepEqual([1,2,5,10,11,12,19,20,21,32,115].map(arabicOrdinal),
  ['الأول','الثاني','الخامس','العاشر','الحادي عشر','الثاني عشر','التاسع عشر','العشرون','الحادي والعشرون','الثاني والثلاثون','المائة والخامس عشر']);
});

test('room floor distinguishes ground from unset and survives edits and assignment',()=>{
 const f=controlFixture();
 try{workspaceScope.run(f.context,()=>{
  const args=[f.db,f.uid,f.sid],save=input=>saveExamRoom(...args,input).rows[0];
  const base={number:1,sectionId:f.section};
  let room=save(base);
  assert.equal(room.floor,null);
  const edit=fields=>save({...base,id:room.id,revision:room.revision,...fields});
  assert.throws(()=>edit({floor:5}),/دور/);
  room=edit({floor:0});assert.equal(room.floor,0);
  room=edit({});assert.equal(room.floor,0);
  const q={gradeFrom:'2',gradeTo:'2'};
  saveExamSeats(...args,{...q,startNumber:101,token:examSeatPreview(...args,q).token,enrollmentIds:examSeatPreview(...args,q).rows.map(r=>r.enrollmentId)});
  assignExamRoom(...args,{enrollmentId:f.eid,revision:1,roomId:room.id});
  room=edit({floor:4});
  const [reported]=examRoomReport(...args,{term:1}).rooms;
  assert.equal(reported.floor,4);assert.equal(reported.studentCount,1);
  assert.equal(edit({floor:null}).floor,null);
 });}finally{f.db.close();}
});

test('exam locations support overrides, unlisted venues, assignments, reports and seat cards',()=>{
 const f=controlFixture();
 try{workspaceScope.run(f.context,()=>{
  const args=[f.db,f.uid,f.sid],save=input=>saveExamRoom(...args,input);
  const room=save({number:1,sectionId:f.otherSection,manualDepartment:true,department:'girls'}).rows[0];
  assert.equal(room.name,'الرابع ب');
  assert.equal(room.department,'girls');
  saveSectionCatalog(f.db,f.owner,f.sid,{rows:[{number:2,name_ar:'ب',name_en:'B',department:'boys'}]});
  assert.equal(examRooms(...args).rows[0].department,'girls');
  assert.equal(save({id:room.id,revision:room.revision,number:1,sectionId:f.otherSection,manualDepartment:false}).rows[0].department,'boys');
  const input={number:2,name:'  الساحة  ',department:'boys'};
  assert.throws(()=>save({...input,name:'  '}),/موقع/);
  assert.throws(()=>save({...input,department:''}),/قسم/);
  assert.throws(()=>save({...input,shift:'evening'}),/فترة/);
  const venue=save(input).rows.find(r=>r.number===2);
  assert.equal(venue.sectionId,null);assert.equal(venue.name,'الساحة');
  assert.throws(()=>save(input),/مستخدم/);
  const q={gradeFrom:'2',gradeTo:'2'};
  saveExamSeats(...args,{...q,startNumber:101,token:examSeatPreview(...args,q).token,enrollmentIds:examSeatPreview(...args,q).rows.map(r=>r.enrollmentId)});
  assignExamRoom(...args,{enrollmentId:f.eid,revision:1,roomId:venue.id});
  assert.throws(()=>save({...input,id:venue.id,revision:venue.revision,department:'girls'}),/طلابها/);
  assert.equal(examRoomReport(...args,{term:1}).rooms[0].name,'الساحة');
  assert.equal(examSeatCards(...args,{...q,term:1,enrollmentIds:[f.eid]}).cards[0].roomLocation,'الساحة');
  const d=studyShifts(...args);
  saveStudyShifts(...args,{token:d.token,eveningEnabled:true,sections:[]});
  assert.equal(save({...input,number:3,name:'المكتب',shift:'evening'}).rows.find(r=>r.number===3).shift,'evening');
  assert.throws(()=>saveStudyShifts(...args,{token:studyShifts(...args).token,sections:[{id:f.section,shift:'evening'}]}),/مختلفة/);
 });}finally{f.db.close();}
});
