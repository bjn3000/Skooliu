import {restoreUniqueFormConstraint} from './legacy-enrollment-fixture.mjs';
import test from 'node:test';import assert from 'node:assert/strict';import {fixture} from './monthly-marks.test.mjs';import {workspaceScope} from '../src/core/workspace-scope.mjs';import {examSeatPreview,examSeatCards,saveExamSeats,examRooms,saveExamRoom,deleteExamRoom,assignExamRoom,clearExamAssignments} from '../src/modules/monthly-marks.mjs';import {saveStudent,saveEnrollment,saveAcademicSection,saveSectionCatalog,sectionCatalog} from '../src/modules/students.mjs';
test('seat preview orders grade, section and Arabic name and excludes inactive students',()=>{const f=fixture();try{let serial=10;const add=(grade,section,name,active=true)=>{const sid=f.db.prepare("SELECT id FROM academic_sections WHERE grade_code=? AND section_name=?").get(grade,section)?.id||saveAcademicSection(f.db,f.owner,f.sid,{branchId:f.bid,periodId:f.p.id,gradeName:grade==='0'?'تمهيدي':'صف '+grade,gradeCode:grade,sectionName:section});const student=saveStudent(f.db,f.owner,f.sid,{name,branchId:f.bid});saveEnrollment(f.db,f.owner,f.sid,{studentId:student,periodId:f.p.id,fileNumber:String(serial),formNumber:String(serial++),sectionId:sid});if(!active)f.db.prepare('UPDATE students SET active=0 WHERE id=?').run(student);};add('4','ب','أحمد');add('4','أ','صالح');add('4','أ','أحمد');add('0','أ','تمهيدي');add('4','أ','متوقف',false);add('11S','أ','زياد علمي');add('11L','أ','أحمد أدبي');add('12S','أ','صالح علمي');add('12L','أ','علي أدبي');workspaceScope.run(f.context,()=>{let result=examSeatPreview(f.db,f.uid,f.sid,{gradeFrom:'4',gradeTo:'4',startNumber:'101'});assert.deepEqual(result.rows.map(r=>r.name),['أحمد','صالح','أحمد']);assert.deepEqual(result.rows.map(r=>r.seatNumber),[101,102,103]);result=examSeatPreview(f.db,f.uid,f.sid,{gradeFrom:'0',gradeTo:'12L'});assert.equal(result.rows[0].gradeCode,'0');assert.equal(result.rows.every(r=>r.seatNumber===null),true);const tracks=examSeatPreview(f.db,f.uid,f.sid,{gradeFrom:'11S',gradeTo:'12L',startNumber:501});assert.deepEqual(tracks.rows.map(r=>r.gradeCode),['11S','11L','12S','12L']);assert.deepEqual(tracks.rows.map(r=>r.seatNumber),[501,502,503,504]);assert.equal(examSeatPreview(f.db,f.uid,f.sid,{gradeFrom:'11L',gradeTo:'11L'}).total,1);assert.throws(()=>examSeatPreview(f.db,f.uid,f.sid,{gradeFrom:'4',gradeTo:'1',startNumber:101}));assert.throws(()=>examSeatPreview(f.db,f.uid,f.sid,{gradeFrom:'4',gradeTo:'12L',startNumber:'1.5'}));});assert.throws(()=>examSeatPreview(f.db,f.uid,f.sid,{gradeFrom:'0',gradeTo:'12L'}));}finally{f.db.close();}});

test('seat numbers and rooms persist; conflicts, collisions and scope are checked',()=>{const f=fixture();try{configureRoomSections(f);workspaceScope.run(f.context,()=>{const query={gradeFrom:'2',gradeTo:'2'};let before=examSeatPreview(f.db,f.uid,f.sid,query);let saved=saveExamSeats(f.db,f.uid,f.sid,{...query,startNumber:1001,token:before.token,enrollmentIds:before.rows.map(r=>r.enrollmentId)});assert.equal(saved.rows[0].seatNumber,1001);assert.equal(saved.rows[0].revision,1);assert.throws(()=>saveExamSeats(f.db,f.uid,f.sid,{...query,startNumber:1002,token:before.token,enrollmentIds:before.rows.map(r=>r.enrollmentId)}));const rooms=saveExamRoom(f.db,f.uid,f.sid,{number:6,department:'boys',sectionId:f.section});assert.throws(()=>saveExamRoom(f.db,f.uid,f.sid,{number:6,department:'boys',sectionId:f.section}));assert.throws(()=>assignExamRoom(f.db,f.uid,f.sid,{enrollmentId:f.eid,revision:1,roomId:'foreign'}));assignExamRoom(f.db,f.uid,f.sid,{enrollmentId:f.eid,revision:1,roomId:rooms.rows[0].id});saved=examSeatPreview(f.db,f.uid,f.sid,query);assert.equal(saved.rows[0].roomId,rooms.rows[0].id);assert.throws(()=>assignExamRoom(f.db,f.uid,f.sid,{enrollmentId:f.eid,revision:1,roomId:null}));saved=saveExamSeats(f.db,f.uid,f.sid,{...query,startNumber:2001,token:saved.token,enrollmentIds:saved.rows.map(r=>r.enrollmentId)});assert.equal(saved.rows[0].roomId,rooms.rows[0].id);assert.equal(saved.rows[0].seatNumber,2001);const other=saveAcademicSection(f.db,f.owner,f.sid,{branchId:f.bid,periodId:f.p.id,gradeName:'الرابع',gradeCode:'4',sectionName:'أ'});const st=saveStudent(f.db,f.owner,f.sid,{name:'آخر',branchId:f.bid});saveEnrollment(f.db,f.owner,f.sid,{studentId:st,periodId:f.p.id,fileNumber:'20',formNumber:'20',sectionId:other});const q={gradeFrom:'4',gradeTo:'4'};before=examSeatPreview(f.db,f.uid,f.sid,q);assert.throws(()=>saveExamSeats(f.db,f.uid,f.sid,{...q,startNumber:2001,token:before.token,enrollmentIds:before.rows.map(r=>r.enrollmentId)}));assert.equal(examSeatPreview(f.db,f.uid,f.sid,query).rows[0].seatNumber,2001);});workspaceScope.run({...f.context,branchId:'other'},()=>{assert.equal(examRooms(f.db,f.uid,f.sid).rows.length,0);assert.throws(()=>assignExamRoom(f.db,f.uid,f.sid,{enrollmentId:f.eid,revision:1,roomId:null}));});}finally{f.db.close();}});

test('departments come from section settings and changes propagate safely',()=>{const f=fixture();try{const girlSection=configureRoomSections(f);workspaceScope.run(f.context,()=>{const input={number:15,sectionId:f.section};let data=saveExamRoom(f.db,f.uid,f.sid,{...input,department:'girls'});const boys=data.rows[0];assert.equal(boys.department,'boys');data=saveExamRoom(f.db,f.uid,f.sid,{number:15,sectionId:girlSection});assert.equal(data.rows.length,2);assert.deepEqual(new Set(data.rows.map(r=>r.department)),new Set(['boys','girls']));assert.throws(()=>saveExamRoom(f.db,f.uid,f.sid,input),/داخل هذا القسم/);assert.throws(()=>saveExamRoom(f.db,f.uid,f.sid,{...input,number:16,sectionId:'foreign',name:'Invented'}));const girls=data.rows.find(r=>r.department==='girls');assert.throws(()=>saveExamRoom(f.db,f.uid,f.sid,{...input,id:girls.id,revision:girls.revision}));const catalog=sectionCatalog(f.db,f.owner,f.sid).rows;assert.throws(()=>saveSectionCatalog(f.db,f.owner,f.sid,{rows:catalog.map(r=>({...r,department:'girls'}))}),/مكرر/);assert.equal(sectionCatalog(f.db,f.owner,f.sid).rows[0].department,'boys');data=saveExamRoom(f.db,f.uid,f.sid,{...input,id:boys.id,revision:boys.revision,number:16});const q={gradeFrom:'2',gradeTo:'2'},preview=examSeatPreview(f.db,f.uid,f.sid,q);saveExamSeats(f.db,f.uid,f.sid,{...q,startNumber:101,token:preview.token,enrollmentIds:preview.rows.map(r=>r.enrollmentId)});assignExamRoom(f.db,f.uid,f.sid,{enrollmentId:f.eid,revision:1,roomId:boys.id});saveSectionCatalog(f.db,f.owner,f.sid,{rows:catalog.map(r=>({...r,department:'girls'}))});assert.ok(examRooms(f.db,f.uid,f.sid).rows.every(r=>r.department==='girls'));assert.equal(examSeatPreview(f.db,f.uid,f.sid,q).rows[0].roomId,boys.id);assert.equal(examSeatPreview(f.db,f.uid,f.sid,q).rows[0].seatNumber,101);saveSectionCatalog(f.db,f.owner,f.sid,{rows:catalog.map(r=>({...r,department:'boys'}))});assert.ok(examRooms(f.db,f.uid,f.sid).rows.every(r=>r.department==='boys'));});}finally{f.db.close();}});

test('version 41 rooms migrate without losing student assignments',async()=>{const {backup,DatabaseSync}=await import('node:sqlite');const {mkdtempSync,rmSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');const {openDatabase}=await import('../src/core/database.mjs');const temp=mkdtempSync(join(tmpdir(),'skoolio-room-migration-'));const file=join(temp,'fixture.sqlite');const f=fixture();let db;try{configureRoomSections(f);workspaceScope.run(f.context,()=>{const query={gradeFrom:'2',gradeTo:'2'};const preview=examSeatPreview(f.db,f.uid,f.sid,query);saveExamSeats(f.db,f.uid,f.sid,{...query,startNumber:101,token:preview.token,enrollmentIds:preview.rows.map(r=>r.enrollmentId)});const room=saveExamRoom(f.db,f.uid,f.sid,{number:1,department:'boys',sectionId:f.section}).rows[0];assignExamRoom(f.db,f.uid,f.sid,{enrollmentId:f.eid,revision:1,roomId:room.id});});await backup(f.db,file);db=new DatabaseSync(file);restoreUniqueFormConstraint(db);const oldRoom=db.prepare('SELECT * FROM exam_rooms').get();db.exec(`PRAGMA foreign_keys=OFF;BEGIN;CREATE TABLE old_rooms(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),branch_id TEXT NOT NULL REFERENCES branches(id),period_id TEXT NOT NULL REFERENCES school_periods(id),number INTEGER NOT NULL CHECK(number>0),name TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,UNIQUE(school_id,branch_id,period_id,number));INSERT INTO old_rooms SELECT id,school_id,branch_id,period_id,number,name,revision FROM exam_rooms;DROP TABLE exam_rooms;ALTER TABLE old_rooms RENAME TO exam_rooms;ALTER TABLE section_catalog DROP COLUMN department;DROP TABLE exam_secret_numbers;DROP TABLE student_deliveries;DROP TABLE student_document_files;DROP TABLE certificate_archive_versions;DROP TABLE certificate_archive;DROP TABLE offline_operations;DROP TABLE offline_devices;DROP TABLE certificate_teachers;ALTER TABLE students DROP COLUMN birth_place;DROP TABLE registration_logins;DROP TABLE registration_limits;DROP TABLE platform_settings;DROP TABLE school_subscriptions;DROP TABLE school_applications;DROP TABLE grade_change_requests;DROP TABLE session_hosts;DROP INDEX school_tenant_slug;ALTER TABLE schools DROP COLUMN tenant_slug;ALTER TABLE schools DROP COLUMN login_background;PRAGMA user_version=41;COMMIT;`);db.close();db=openDatabase(file);const room=db.prepare('SELECT * FROM exam_rooms').get();assert.equal(room.id,oldRoom.id);assert.equal(room.name,oldRoom.name);assert.equal(room.department,'');assert.equal(room.section_id,null);assert.equal(db.prepare('SELECT room_id FROM exam_seats').get().room_id,room.id);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);assert.equal(db.prepare('PRAGMA user_version').get().user_version,63);db.close();db=openDatabase(file);assert.equal(db.prepare('SELECT count(*) AS n FROM exam_seats').get().n,1);}finally{db?.close();f.db.close();rmSync(temp,{recursive:true,force:true});}});

function configureRoomSections(f){saveSectionCatalog(f.db,f.owner,f.sid,{rows:[{number:1,name_ar:'أ',name_en:'A',department:'boys'},{number:2,name_ar:'ب',name_en:'B',department:'girls'}]});return saveAcademicSection(f.db,f.owner,f.sid,{branchId:f.bid,periodId:f.p.id,gradeName:'الثاني',gradeCode:'2',sectionName:'ب'});}

test('cards use current saved assignments, file numbers, term and scoped selection',()=>{const f=fixture();try{configureRoomSections(f);workspaceScope.run(f.context,()=>{const query={gradeFrom:'2',gradeTo:'2',department:'boys'};const print={...query,term:1,enrollmentIds:[f.eid]};assert.throws(()=>examSeatCards(f.db,f.uid,f.sid,print),/أكمل/);f.db.prepare('UPDATE student_enrollments SET file_number=? WHERE id=?').run('7654',f.eid);let preview=examSeatPreview(f.db,f.uid,f.sid,query);saveExamSeats(f.db,f.uid,f.sid,{...query,startNumber:1001,token:preview.token,enrollmentIds:preview.rows.map(r=>r.enrollmentId)});assert.throws(()=>examSeatCards(f.db,f.uid,f.sid,print),/أكمل/);const room=saveExamRoom(f.db,f.uid,f.sid,{number:15,sectionId:f.section}).rows[0];assignExamRoom(f.db,f.uid,f.sid,{enrollmentId:f.eid,revision:1,roomId:room.id});let data=examSeatCards(f.db,f.uid,f.sid,print);
assert.ok(!('gender' in data.cards[0]));
f.db.prepare("UPDATE students SET gender='male' WHERE id=(SELECT student_id FROM student_enrollments WHERE id=?)").run(f.eid);
const large=examSeatCards(f.db,f.uid,f.sid,{...print,format:'label-large'});
assert.deepEqual(large.cards,[{...data.cards[0],gender:'male'}]);
assert.equal(data.cards[0].fileNumber,'7654');assert.equal(data.cards[0].name,'Test Student');assert.equal(data.cards[0].seatNumber,1001);assert.equal(data.cards[0].roomNumber,15);assert.equal(data.cards[0].roomGradeCode,'2');assert.equal(data.term,1);assert.throws(()=>examSeatCards(f.db,f.uid,f.sid,{...print,department:'girls'}));assert.throws(()=>examSeatCards(f.db,f.uid,f.sid,{...print,enrollmentIds:['outside']}));assert.throws(()=>examSeatCards(f.db,f.uid,f.sid,{...print,enrollmentIds:[]}));assert.throws(()=>examSeatCards(f.db,f.uid,f.sid,{...print,term:3}));preview=examSeatPreview(f.db,f.uid,f.sid,query);saveExamSeats(f.db,f.uid,f.sid,{...query,startNumber:2001,token:preview.token,enrollmentIds:preview.rows.map(r=>r.enrollmentId)});data=examSeatCards(f.db,f.uid,f.sid,{...print,term:2,startNumber:9999});assert.equal(data.cards[0].seatNumber,2001);assert.equal(data.term,2);assert.equal(examSeatPreview(f.db,f.uid,f.sid,{...query,department:'girls'}).rows.length,0);});}finally{f.db.close();}});

test('clearing selected seats or rooms preserves the other assignment, isolates scope and rejects stale batches',()=>{
 const f=fixture();
 try{
  configureRoomSections(f);
  workspaceScope.run(f.context,()=>{
   const args=[f.db,f.uid,f.sid],q={gradeFrom:'2',gradeTo:'2'};
   const student=saveStudent(f.db,f.owner,f.sid,{name:'طالب آخر',branchId:f.bid});
   saveEnrollment(f.db,f.owner,f.sid,{studentId:student,periodId:f.p.id,fileNumber:'530',formNumber:'531',sectionId:f.section});
   const room=saveExamRoom(...args,{number:8,department:'boys',sectionId:f.section}).rows[0];
   const preview=()=>examSeatPreview(...args,q);
   const number=()=>saveExamSeats(...args,{...q,startNumber:901,token:preview().token,enrollmentIds:preview().rows.map(r=>r.enrollmentId)});
   for(const row of number().rows)assignExamRoom(...args,{enrollmentId:row.enrollmentId,revision:row.revision,roomId:room.id});
   const [a,b]=preview().rows;
   const clear=(target,rows,filter={})=>clearExamAssignments(...args,{...q,...filter,target,rows});
   assert.throws(()=>clear('room',[]));
   assert.throws(()=>clear('other',[a]));
   assert.throws(()=>clear('seat',[a,a]));
   assert.throws(()=>clear('seat',[a],{department:'girls'}));
   assert.throws(()=>clear('room',[a,{...b,revision:b.revision-1}]));
   assert.deepEqual(preview().rows,[a,b]);
   let rows=clear('seat',[a]).rows;
   assert.equal(rows[0].seatNumber,null);assert.equal(rows[0].roomId,room.id);
   assert.deepEqual(rows[1],b);
   assert.throws(()=>clear('room',[a]));
   assert.throws(()=>examSeatCards(...args,{...q,term:'1',enrollmentIds:[a.enrollmentId]}));
   rows=clear('room',[b]).rows;
   assert.equal(rows[1].roomId,null);assert.equal(rows[1].seatNumber,b.seatNumber);
   assert.equal(rows[0].roomId,room.id);
   assert.equal(number().rows[0].roomId,room.id);
   assert.ok(clear('seat',preview().rows).rows.every(r=>r.seatNumber===null));
   assert.equal(examRooms(...args).rows[0].id,room.id);
   assert.equal(clear('room',[preview().rows[0]]).rows[0].roomId,null);
   assert.equal(f.db.prepare("SELECT count(*) AS n FROM audit_events WHERE action IN ('exam.seat.cleared','exam.room.cleared')").get().n,4);
  });
 }finally{f.db.close();}
});

test('room deletion requires a current empty room and preserves linked seats',()=>{
 const f=fixture();
 try{
  const girls=configureRoomSections(f);
  workspaceScope.run(f.context,()=>{
   const args=[f.db,f.uid,f.sid],q={gradeFrom:'2',gradeTo:'2'};
   const room=saveExamRoom(...args,{number:15,sectionId:f.section}).rows[0];
   const empty=saveExamRoom(...args,{number:15,sectionId:girls}).rows.find(r=>r.id!==room.id);
   assert.ok(empty);
   assert.throws(()=>deleteExamRoom(...args,{...empty,id:'foreign'}),/غير متاحة/);
   assert.throws(()=>deleteExamRoom(...args,{...empty,revision:empty.revision+1}),/تغيّرت/);
   const preview=()=>examSeatPreview(...args,q);
   const row=saveExamSeats(...args,{...q,startNumber:101,token:preview().token,enrollmentIds:preview().rows.map(r=>r.enrollmentId)}).rows[0];
   assignExamRoom(...args,{enrollmentId:row.enrollmentId,revision:row.revision,roomId:room.id});
   assert.throws(()=>deleteExamRoom(...args,room),/ارتباطها/);
   const seat=preview().rows[0];
   assert.deepEqual(deleteExamRoom(...args,empty).rows.map(r=>r.id),[room.id]);
   assert.throws(()=>deleteExamRoom(...args,empty),/غير متاحة/);
   assert.deepEqual(preview().rows[0],seat);
   assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM audit_events WHERE action='exam.room.deleted'").get().n,1);
   const cleared=clearExamAssignments(...args,{...q,target:'seat',rows:[seat]}).rows[0];
   assert.throws(()=>deleteExamRoom(...args,room),/ارتباطها/);
   clearExamAssignments(...args,{...q,target:'room',rows:[cleared]});
   assert.equal(deleteExamRoom(...args,room).rows.length,0);
  });
 }finally{f.db.close();}
});

test('number explicit students in roster order only, retaining rooms and protecting all other seats',()=>{
 const f=fixture();
 try{
  configureRoomSections(f);
  workspaceScope.run(f.context,()=>{
   const args=[f.db,f.uid,f.sid],q={gradeFrom:'2',gradeTo:'2'};
   for(const n of [540,550]){
    const student=saveStudent(f.db,f.owner,f.sid,{name:'طالب تجريبي '+n,branchId:f.bid});
    saveEnrollment(f.db,f.owner,f.sid,{studentId:student,periodId:f.p.id,fileNumber:String(n),formNumber:String(n+1),sectionId:f.section});
   }
   const view=()=>examSeatPreview(...args,q);
   const save=(enrollmentIds,startNumber=501,token=view().token)=>saveExamSeats(...args,{...q,startNumber,token,enrollmentIds});
   const ids=view().rows.map(r=>r.enrollmentId);
   const room=saveExamRoom(...args,{number:15,sectionId:f.section}).rows[0];
   for(const row of save(ids,101).rows)assignExamRoom(...args,{enrollmentId:row.enrollmentId,revision:row.revision,roomId:room.id});
   const before=view(),[a,b,c]=before.rows;
   for(const bad of [undefined,null,[],[ids[0],ids[0]],[ids[0],'foreign']])assert.throws(()=>save(bad),/حدد|مكرر/);
   const selection=[c.enrollmentId,a.enrollmentId];
   assert.throws(()=>save(selection,101),/يتداخل/);
   assert.throws(()=>save(selection,999999999),/نطاق/);
   assert.deepEqual(view().rows,before.rows);
   const result=save(selection);
   assert.deepEqual(result.rows,[{...a,seatNumber:501,revision:a.revision+1},b,{...c,seatNumber:502,revision:c.revision+1}]);
   assert.throws(()=>save(selection,601,before.token),/تغيرت/);
   const cards=examSeatCards(...args,{...q,term:1,enrollmentIds:selection}).cards;
   assert.deepEqual(cards.map(card=>card.seatNumber),[501,502]);
   assert.equal(view().rows[1].seatNumber,102);
  });
 }finally{f.db.close();}
});
