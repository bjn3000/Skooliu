import {ahmedFilter} from './ahmed-filter.mjs';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
export function openDatabase(path=':memory:') {
 const db=new DatabaseSync(path);
 db.function('ahmed_filter',{deterministic:true},ahmedFilter);
 db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
 const {user_version:version}=db.prepare('PRAGMA user_version').get();
 if(version>71){db.close();throw new Error('Unsupported database version');}
 if(version===0){db.exec('BEGIN IMMEDIATE');try{db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));db.exec('PRAGMA user_version=1; COMMIT');}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<2){db.exec('BEGIN IMMEDIATE');try{db.exec("ALTER TABLE users ADD COLUMN can_manage_branch_users INTEGER NOT NULL DEFAULT 0 CHECK(can_manage_branch_users IN (0,1)); PRAGMA user_version=2; COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<3){db.exec('BEGIN IMMEDIATE');try{db.exec(`ALTER TABLE schools ADD COLUMN name_en TEXT NOT NULL DEFAULT ''; ALTER TABLE schools ADD COLUMN profile_json TEXT NOT NULL DEFAULT '{}';
CREATE TABLE credentials(user_id TEXT PRIMARY KEY REFERENCES users(id),email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL);
CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),csrf_token TEXT NOT NULL,expires_at INTEGER NOT NULL);
CREATE INDEX sessions_expiry ON sessions(expires_at);
PRAGMA user_version=3; COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<4){db.exec('BEGIN IMMEDIATE');try{db.exec("ALTER TABLE schools ADD COLUMN republic_logo TEXT; ALTER TABLE schools ADD COLUMN education_logo TEXT; PRAGMA user_version=4; COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<5){db.exec('BEGIN IMMEDIATE');try{db.exec("ALTER TABLE schools ADD COLUMN login_code TEXT; UPDATE schools SET login_code=CAST(rowid AS TEXT); CREATE UNIQUE INDEX school_login_code ON schools(login_code); CREATE TABLE school_credentials(user_id TEXT PRIMARY KEY REFERENCES users(id),school_id TEXT NOT NULL REFERENCES schools(id),user_number TEXT NOT NULL,password_hash TEXT NOT NULL,must_change INTEGER NOT NULL DEFAULT 1,UNIQUE(school_id,user_number)); PRAGMA user_version=5; COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<6){db.exec('BEGIN IMMEDIATE');try{db.exec('CREATE UNIQUE INDEX global_user_number ON school_credentials(user_number); PRAGMA user_version=6; COMMIT');}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<7){db.exec('BEGIN IMMEDIATE');try{db.exec("CREATE TABLE school_periods(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),kind TEXT NOT NULL CHECK(kind IN ('subscription','academic','financial')),name TEXT NOT NULL,start_date TEXT NOT NULL,end_date TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','active','closed')),created_at TEXT NOT NULL,CHECK(start_date<=end_date)); CREATE INDEX periods_school ON school_periods(school_id,kind,start_date); PRAGMA user_version=7; COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<8){db.exec('BEGIN IMMEDIATE');try{db.exec(`ALTER TABLE users ADD COLUMN can_manage_chart INTEGER NOT NULL DEFAULT 0 CHECK(can_manage_chart IN (0,1));
CREATE TABLE accounts(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),branch_id TEXT,parent_id TEXT,code TEXT NOT NULL,name TEXT NOT NULL,category TEXT NOT NULL CHECK(category IN ('asset','liability','equity','revenue','expense')),kind TEXT NOT NULL CHECK(kind IN ('summary','posting')),active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),created_at TEXT NOT NULL,UNIQUE(school_id,code),UNIQUE(id,school_id),FOREIGN KEY(parent_id,school_id) REFERENCES accounts(id,school_id),FOREIGN KEY(branch_id,school_id) REFERENCES branches(id,school_id));
CREATE INDEX accounts_tree ON accounts(school_id,parent_id); PRAGMA user_version=8; COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<9){db.exec('BEGIN IMMEDIATE');try{db.exec(`CREATE TABLE accounting_settings(school_id TEXT PRIMARY KEY REFERENCES schools(id),base_currency TEXT NOT NULL);
CREATE TABLE opening_entries(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),branch_id TEXT,period_id TEXT NOT NULL REFERENCES school_periods(id),entry_date TEXT NOT NULL,currency TEXT NOT NULL,reference TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','posted')),created_by TEXT NOT NULL REFERENCES users(id),posted_by TEXT REFERENCES users(id),created_at TEXT NOT NULL,posted_at TEXT,FOREIGN KEY(branch_id,school_id) REFERENCES branches(id,school_id));
CREATE UNIQUE INDEX opening_once ON opening_entries(school_id,IFNULL(branch_id,'')) WHERE state='posted';
CREATE TABLE opening_lines(id TEXT PRIMARY KEY,entry_id TEXT NOT NULL REFERENCES opening_entries(id),account_id TEXT NOT NULL REFERENCES accounts(id),debit INTEGER NOT NULL CHECK(debit>=0),credit INTEGER NOT NULL CHECK(credit>=0),memo TEXT NOT NULL,CHECK((debit>0 AND credit=0) OR (credit>0 AND debit=0)));
CREATE TRIGGER opening_locked BEFORE UPDATE ON opening_entries WHEN OLD.state='posted' BEGIN SELECT RAISE(ABORT,'posted opening is immutable'); END;
CREATE TRIGGER opening_no_delete BEFORE DELETE ON opening_entries WHEN OLD.state='posted' BEGIN SELECT RAISE(ABORT,'posted opening is immutable'); END;
CREATE TRIGGER opening_line_locked_update BEFORE UPDATE ON opening_lines WHEN (SELECT state FROM opening_entries WHERE id=OLD.entry_id)='posted' BEGIN SELECT RAISE(ABORT,'posted lines immutable'); END;
CREATE TRIGGER opening_line_locked_delete BEFORE DELETE ON opening_lines WHEN (SELECT state FROM opening_entries WHERE id=OLD.entry_id)='posted' BEGIN SELECT RAISE(ABORT,'posted lines immutable'); END;
CREATE TRIGGER opening_line_locked_insert BEFORE INSERT ON opening_lines WHEN (SELECT state FROM opening_entries WHERE id=NEW.entry_id)='posted' BEGIN SELECT RAISE(ABORT,'posted lines immutable'); END;
PRAGMA user_version=9; COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<10){db.exec('BEGIN IMMEDIATE');try{db.exec("ALTER TABLE accounts ADD COLUMN normal_balance TEXT NOT NULL DEFAULT 'debit' CHECK(normal_balance IN ('debit','credit')); UPDATE accounts SET normal_balance=CASE WHEN category IN ('asset','expense') THEN 'debit' ELSE 'credit' END; UPDATE accounts SET normal_balance='credit' WHERE code='123' AND name='مجمع الإهلاك'; UPDATE accounts SET normal_balance='debit' WHERE code='33' AND name='المسحوبات'; PRAGMA user_version=10; COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<11){db.exec('BEGIN IMMEDIATE');try{db.exec("ALTER TABLE accounts ADD COLUMN name_en TEXT NOT NULL DEFAULT ''; PRAGMA user_version=11; COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<12){db.exec('BEGIN IMMEDIATE');try{db.exec("CREATE TABLE treasury_accounts(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),branch_id TEXT REFERENCES branches(id),account_id TEXT NOT NULL UNIQUE REFERENCES accounts(id),kind TEXT NOT NULL CHECK(kind IN ('cash','bank')),bank_number TEXT NOT NULL DEFAULT '',active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1))); PRAGMA user_version=12; COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<13){db.exec('BEGIN IMMEDIATE');try{db.exec(`
CREATE TABLE receipts(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),branch_id TEXT REFERENCES branches(id),number INTEGER NOT NULL,period_id TEXT NOT NULL REFERENCES school_periods(id),treasury_id TEXT NOT NULL REFERENCES treasury_accounts(id),counter_id TEXT NOT NULL REFERENCES accounts(id),entry_date TEXT NOT NULL,currency TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),payer TEXT NOT NULL,memo TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','posted')),created_by TEXT NOT NULL REFERENCES users(id),posted_by TEXT REFERENCES users(id),created_at TEXT NOT NULL,posted_at TEXT,UNIQUE(school_id,number));
CREATE TABLE receipt_lines(id TEXT PRIMARY KEY,receipt_id TEXT NOT NULL REFERENCES receipts(id),account_id TEXT NOT NULL REFERENCES accounts(id),debit INTEGER NOT NULL,credit INTEGER NOT NULL);
CREATE TRIGGER receipt_lock_update BEFORE UPDATE ON receipts WHEN OLD.state='posted' BEGIN SELECT RAISE(ABORT,'posted receipt immutable'); END;
CREATE TRIGGER receipt_lock_delete BEFORE DELETE ON receipts WHEN OLD.state='posted' BEGIN SELECT RAISE(ABORT,'posted receipt immutable'); END;
CREATE TRIGGER receipt_line_update BEFORE UPDATE ON receipt_lines BEGIN SELECT RAISE(ABORT,'receipt lines immutable'); END;
CREATE TRIGGER receipt_line_delete BEFORE DELETE ON receipt_lines BEGIN SELECT RAISE(ABORT,'receipt lines immutable'); END;
CREATE TRIGGER receipt_line_insert BEFORE INSERT ON receipt_lines WHEN (SELECT state FROM receipts WHERE id=NEW.receipt_id)='posted' BEGIN SELECT RAISE(ABORT,'receipt lines immutable'); END;
PRAGMA user_version=13; COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<14){db.exec('BEGIN IMMEDIATE');try{db.exec("ALTER TABLE receipts ADD COLUMN voucher_kind TEXT NOT NULL DEFAULT 'receipt' CHECK(voucher_kind IN ('receipt','payment')); PRAGMA user_version=14; COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<15){db.exec('BEGIN IMMEDIATE');try{db.exec("CREATE TABLE daily_entries(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),branch_id TEXT,period_id TEXT NOT NULL REFERENCES school_periods(id),entry_date TEXT NOT NULL,currency TEXT NOT NULL,reference TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','posted')),created_by TEXT NOT NULL REFERENCES users(id),posted_by TEXT REFERENCES users(id),created_at TEXT NOT NULL,posted_at TEXT,FOREIGN KEY(branch_id,school_id) REFERENCES branches(id,school_id));\nCREATE TABLE daily_lines(id TEXT PRIMARY KEY,entry_id TEXT NOT NULL REFERENCES daily_entries(id),account_id TEXT NOT NULL REFERENCES accounts(id),debit INTEGER NOT NULL CHECK(debit>=0),credit INTEGER NOT NULL CHECK(credit>=0),memo TEXT NOT NULL,CHECK((debit>0 AND credit=0) OR (credit>0 AND debit=0)));\nCREATE TRIGGER daily_locked BEFORE UPDATE ON daily_entries WHEN OLD.state='posted' BEGIN SELECT RAISE(ABORT,'posted daily is immutable'); END;\nCREATE TRIGGER daily_no_delete BEFORE DELETE ON daily_entries WHEN OLD.state='posted' BEGIN SELECT RAISE(ABORT,'posted daily is immutable'); END;\nCREATE TRIGGER daily_line_locked_update BEFORE UPDATE ON daily_lines WHEN (SELECT state FROM daily_entries WHERE id=OLD.entry_id)='posted' BEGIN SELECT RAISE(ABORT,'posted lines immutable'); END;\nCREATE TRIGGER daily_line_locked_delete BEFORE DELETE ON daily_lines WHEN (SELECT state FROM daily_entries WHERE id=OLD.entry_id)='posted' BEGIN SELECT RAISE(ABORT,'posted lines immutable'); END;\nCREATE TRIGGER daily_line_locked_insert BEFORE INSERT ON daily_lines WHEN (SELECT state FROM daily_entries WHERE id=NEW.entry_id)='posted' BEGIN SELECT RAISE(ABORT,'posted lines immutable'); END;\nPRAGMA user_version=15; COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<16){db.exec('BEGIN IMMEDIATE');try{db.exec("ALTER TABLE opening_entries ADD COLUMN transaction_currency TEXT; ALTER TABLE opening_entries ADD COLUMN exchange_rate TEXT;ALTER TABLE daily_entries ADD COLUMN transaction_currency TEXT; ALTER TABLE daily_entries ADD COLUMN exchange_rate TEXT;ALTER TABLE receipts ADD COLUMN transaction_currency TEXT; ALTER TABLE receipts ADD COLUMN exchange_rate TEXT;ALTER TABLE opening_lines ADD COLUMN transaction_currency TEXT; ALTER TABLE opening_lines ADD COLUMN exchange_rate TEXT; ALTER TABLE opening_lines ADD COLUMN original_debit TEXT; ALTER TABLE opening_lines ADD COLUMN original_credit TEXT;ALTER TABLE daily_lines ADD COLUMN transaction_currency TEXT; ALTER TABLE daily_lines ADD COLUMN exchange_rate TEXT; ALTER TABLE daily_lines ADD COLUMN original_debit TEXT; ALTER TABLE daily_lines ADD COLUMN original_credit TEXT;ALTER TABLE receipts ADD COLUMN original_amount TEXT; CREATE TABLE exchange_rates(school_id TEXT NOT NULL REFERENCES schools(id),currency TEXT NOT NULL,rate_date TEXT NOT NULL,rate TEXT NOT NULL,PRIMARY KEY(school_id,currency,rate_date));PRAGMA user_version=16; COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<17){db.exec('BEGIN IMMEDIATE');try{db.exec("ALTER TABLE treasury_accounts ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0 CHECK(is_default IN (0,1)); CREATE UNIQUE INDEX treasury_default ON treasury_accounts(school_id,IFNULL(branch_id,'')) WHERE is_default=1; PRAGMA user_version=17; COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<18){db.exec('BEGIN IMMEDIATE');try{db.exec("CREATE TABLE guardians(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),branch_id TEXT REFERENCES branches(id),number INTEGER NOT NULL,name TEXT NOT NULL,phone TEXT NOT NULL DEFAULT '',address TEXT NOT NULL DEFAULT '',active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),created_at TEXT NOT NULL,UNIQUE(school_id,number),UNIQUE(id,school_id)); CREATE TABLE students(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),branch_id TEXT REFERENCES branches(id),number INTEGER NOT NULL,name TEXT NOT NULL,gender TEXT NOT NULL CHECK(gender IN ('male','female')),birth_date TEXT NOT NULL DEFAULT '',guardian_id TEXT NOT NULL,relationship TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),created_at TEXT NOT NULL,UNIQUE(school_id,number),FOREIGN KEY(guardian_id,school_id) REFERENCES guardians(id,school_id)); ALTER TABLE students ADD COLUMN father_name TEXT NOT NULL DEFAULT ''; CREATE INDEX student_guardian ON students(school_id,guardian_id);PRAGMA user_version=18; COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<19){db.exec('BEGIN IMMEDIATE');try{db.exec("ALTER TABLE students ADD COLUMN name_parts TEXT; PRAGMA user_version=19; COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<20){db.exec('BEGIN IMMEDIATE');try{db.exec("CREATE TABLE student_enrollments(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),student_id TEXT NOT NULL REFERENCES students(id),period_id TEXT NOT NULL REFERENCES school_periods(id),file_number TEXT NOT NULL,form_number TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(student_id,period_id),UNIQUE(school_id,period_id,file_number),UNIQUE(school_id,period_id,form_number));PRAGMA user_version=20;COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<21){db.exec('BEGIN IMMEDIATE');try{db.exec("ALTER TABLE student_enrollments ADD COLUMN classification TEXT CHECK(classification IN ('promoted','repeating','new'));PRAGMA user_version=21;COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<22){db.exec('BEGIN IMMEDIATE');try{db.exec("CREATE TABLE academic_sections(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),branch_id TEXT REFERENCES branches(id),period_id TEXT NOT NULL REFERENCES school_periods(id),grade_name TEXT NOT NULL,section_name TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1);CREATE UNIQUE INDEX academic_section_unique ON academic_sections(school_id,IFNULL(branch_id,''),period_id,grade_name,section_name);ALTER TABLE student_enrollments ADD COLUMN section_id TEXT REFERENCES academic_sections(id);PRAGMA user_version=22;COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<23){db.exec('BEGIN IMMEDIATE');try{db.exec("CREATE TABLE subject_plans(school_id TEXT NOT NULL REFERENCES schools(id),period_id TEXT NOT NULL REFERENCES school_periods(id),subject_name TEXT NOT NULL,grade_code TEXT NOT NULL,kind INTEGER NOT NULL CHECK(kind IN (0,1,2)),PRIMARY KEY(school_id,period_id,subject_name,grade_code));ALTER TABLE academic_sections ADD COLUMN grade_code TEXT;CREATE TABLE enrollment_subjects(enrollment_id TEXT NOT NULL REFERENCES student_enrollments(id),subject_name TEXT NOT NULL,kind INTEGER NOT NULL CHECK(kind IN (1,2)),PRIMARY KEY(enrollment_id,subject_name));PRAGMA user_version=23;COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<24){db.exec('BEGIN IMMEDIATE');try{db.exec("CREATE TABLE subject_catalog(school_id TEXT NOT NULL REFERENCES schools(id),number INTEGER NOT NULL,name TEXT NOT NULL,PRIMARY KEY(school_id,number),UNIQUE(school_id,name));ALTER TABLE enrollment_subjects ADD COLUMN subject_number INTEGER;");const names=["القرآن الكريم","التربية الإسلامية","اللغة العربية","اللغة الإنجليزية","الرياضيات","العلوم والصحة","المواد الاجتماعية","الفيزياء","الكيمياء","الأحياء","الجغرافيا","التاريخ","المجتمع","التربية الفنية","التربية الرياضية","الكمبيوتر","اللغة الفرنسية","الموسيقى","السلوك"];for(const school of db.prepare('SELECT id FROM schools').all()){names.forEach((name,i)=>db.prepare('INSERT INTO subject_catalog VALUES(?,?,?)').run(school.id,i+1,name));for(const r of db.prepare('SELECT DISTINCT subject_name FROM subject_plans WHERE school_id=? ORDER BY subject_name').all(school.id)){if(!db.prepare('SELECT number FROM subject_catalog WHERE school_id=? AND name=?').get(school.id,r.subject_name)){const n=db.prepare('SELECT MAX(number)+1 AS n FROM subject_catalog WHERE school_id=?').get(school.id).n;db.prepare('INSERT INTO subject_catalog VALUES(?,?,?)').run(school.id,n,r.subject_name);}}}db.exec("UPDATE enrollment_subjects SET subject_number=(SELECT c.number FROM subject_catalog c JOIN student_enrollments e ON e.school_id=c.school_id WHERE e.id=enrollment_subjects.enrollment_id AND c.name=enrollment_subjects.subject_name);PRAGMA user_version=24;COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<25){db.exec('BEGIN IMMEDIATE');try{db.exec("CREATE TABLE section_catalog(school_id TEXT NOT NULL REFERENCES schools(id),number INTEGER NOT NULL,name_ar TEXT NOT NULL,name_en TEXT NOT NULL,PRIMARY KEY(school_id,number),UNIQUE(school_id,name_ar));PRAGMA user_version=25;COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<26){db.exec('BEGIN IMMEDIATE');try{db.exec("CREATE TABLE fee_schedules(school_id TEXT NOT NULL REFERENCES schools(id),period_id TEXT NOT NULL REFERENCES school_periods(id),grade_code TEXT NOT NULL,tuition INTEGER,registration INTEGER,uniform INTEGER,books INTEGER,activities INTEGER,currency TEXT NOT NULL,PRIMARY KEY(school_id,period_id,grade_code));PRAGMA user_version=26;COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<27){db.exec('BEGIN IMMEDIATE');try{db.exec("CREATE TABLE bus_fees(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),period_id TEXT NOT NULL REFERENCES school_periods(id),number INTEGER NOT NULL,route_name TEXT NOT NULL,owner_name TEXT NOT NULL DEFAULT '',annual_fee INTEGER,currency TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,UNIQUE(school_id,period_id,number));PRAGMA user_version=27;COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<28){db.exec('BEGIN IMMEDIATE');try{db.exec("ALTER TABLE bus_fees ADD COLUMN phone TEXT NOT NULL DEFAULT '';PRAGMA user_version=28;COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<29){db.exec('BEGIN IMMEDIATE');try{db.exec("ALTER TABLE bus_fees ADD COLUMN bus_size TEXT CHECK(bus_size IN ('small','large'));ALTER TABLE bus_fees ADD COLUMN route_count INTEGER CHECK(route_count>=1 AND route_count<=20);PRAGMA user_version=29;COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<30){db.exec('BEGIN IMMEDIATE');try{db.exec("ALTER TABLE student_enrollments ADD COLUMN bus_id TEXT REFERENCES bus_fees(id);ALTER TABLE student_enrollments ADD COLUMN bus_fee INTEGER;ALTER TABLE student_enrollments ADD COLUMN bus_currency TEXT;ALTER TABLE student_enrollments ADD COLUMN bus_label TEXT;PRAGMA user_version=30;COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<31){db.exec('BEGIN IMMEDIATE');try{db.exec("ALTER TABLE branches ADD COLUMN number INTEGER; UPDATE branches SET number=(SELECT COUNT(*) FROM branches b WHERE b.school_id=branches.school_id AND b.rowid<=branches.rowid); CREATE UNIQUE INDEX branch_number ON branches(school_id,number); CREATE TABLE workspace_sessions(token_hash TEXT PRIMARY KEY REFERENCES sessions(token_hash) ON DELETE CASCADE,branch_id TEXT NOT NULL REFERENCES branches(id),period_id TEXT REFERENCES school_periods(id)); PRAGMA user_version=31; COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<32){db.exec("CREATE TABLE branch_requests(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),name TEXT NOT NULL,location TEXT NOT NULL,requested_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,approved_by TEXT REFERENCES users(id),approved_at TEXT,branch_id TEXT REFERENCES branches(id));PRAGMA user_version=32;");}
 if(version<33){db.exec('PRAGMA foreign_keys=OFF;BEGIN IMMEDIATE');try{db.exec(`CREATE TABLE users_new(id TEXT PRIMARY KEY,school_id TEXT REFERENCES schools(id),branch_id TEXT,name TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('platform_owner','school_admin','general_accountant','branch_manager','deputy','branch_accountant','student_affairs','teacher','parent')),active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),created_at TEXT NOT NULL,can_manage_branch_users INTEGER NOT NULL DEFAULT 0 CHECK(can_manage_branch_users IN (0,1)),can_manage_chart INTEGER NOT NULL DEFAULT 0 CHECK(can_manage_chart IN (0,1)),FOREIGN KEY(branch_id,school_id) REFERENCES branches(id,school_id),CHECK((role='platform_owner' AND school_id IS NULL AND branch_id IS NULL) OR (role IN ('school_admin','general_accountant') AND school_id IS NOT NULL AND branch_id IS NULL) OR (role IN ('branch_manager','deputy','branch_accountant','student_affairs','teacher','parent') AND school_id IS NOT NULL AND branch_id IS NOT NULL)));INSERT INTO users_new SELECT id,school_id,branch_id,name,role,active,created_at,can_manage_branch_users,can_manage_chart FROM users;DROP TABLE users;ALTER TABLE users_new RENAME TO users;CREATE INDEX idx_users_school_branch ON users(school_id,branch_id);`);if(db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Foreign key check failed');db.exec('PRAGMA user_version=33;COMMIT');}catch(e){db.exec('ROLLBACK');db.close();throw e;}db.exec('PRAGMA foreign_keys=ON');}
 if(version<34){db.exec("CREATE TABLE guardian_accounts(guardian_id TEXT PRIMARY KEY REFERENCES guardians(id),account_id TEXT NOT NULL UNIQUE REFERENCES accounts(id));PRAGMA user_version=34;");}
 if(version<35){db.exec('PRAGMA foreign_keys=OFF;BEGIN IMMEDIATE');try{db.exec(`CREATE TABLE students_new(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),branch_id TEXT REFERENCES branches(id),number INTEGER NOT NULL,name TEXT NOT NULL,gender TEXT CHECK(gender IN ('male','female')),birth_date TEXT NOT NULL DEFAULT '',guardian_id TEXT,relationship TEXT NOT NULL DEFAULT '',active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),created_at TEXT NOT NULL,father_name TEXT NOT NULL DEFAULT '',name_parts TEXT,address TEXT NOT NULL DEFAULT '',phone TEXT NOT NULL DEFAULT '',phone2 TEXT NOT NULL DEFAULT '',nationality TEXT NOT NULL DEFAULT '',religion TEXT NOT NULL DEFAULT '',external_school_number TEXT NOT NULL DEFAULT '',UNIQUE(school_id,number),FOREIGN KEY(guardian_id,school_id) REFERENCES guardians(id,school_id));INSERT INTO students_new(id,school_id,branch_id,number,name,gender,birth_date,guardian_id,relationship,active,created_at,father_name,name_parts) SELECT id,school_id,branch_id,number,name,gender,birth_date,guardian_id,relationship,active,created_at,father_name,name_parts FROM students;DROP TABLE students;ALTER TABLE students_new RENAME TO students;CREATE INDEX student_guardian ON students(school_id,guardian_id);CREATE TABLE student_import_baselines(student_id TEXT PRIMARY KEY REFERENCES students(id),values_json TEXT NOT NULL);CREATE TABLE student_import_batches(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),branch_id TEXT NOT NULL REFERENCES branches(id),period_id TEXT NOT NULL REFERENCES school_periods(id),actor_id TEXT NOT NULL REFERENCES users(id),created_at INTEGER NOT NULL,state TEXT NOT NULL DEFAULT 'preview',plan_json TEXT NOT NULL,result_json TEXT);CREATE TABLE student_import_changes(id TEXT PRIMARY KEY,batch_id TEXT NOT NULL REFERENCES student_import_batches(id),student_id TEXT NOT NULL REFERENCES students(id),changes_json TEXT NOT NULL);`);if(db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Student migration foreign key check failed');db.exec('PRAGMA user_version=35;COMMIT');}catch(e){db.exec('ROLLBACK');db.close();throw e;}db.exec('PRAGMA foreign_keys=ON');}
 if(version<36){db.exec('BEGIN IMMEDIATE');try{db.exec(`CREATE TABLE monthly_marks(enrollment_id TEXT NOT NULL,subject_name TEXT NOT NULL,month TEXT NOT NULL,values_json TEXT NOT NULL,maximum INTEGER NOT NULL CHECK(maximum IN (40,50)),revision INTEGER NOT NULL DEFAULT 1,updated_by TEXT NOT NULL REFERENCES users(id),updated_at TEXT NOT NULL,PRIMARY KEY(enrollment_id,subject_name,month),FOREIGN KEY(enrollment_id,subject_name) REFERENCES enrollment_subjects(enrollment_id,subject_name));PRAGMA user_version=36;COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<37){db.exec('BEGIN IMMEDIATE');try{db.exec(`CREATE TABLE coursework_settings(school_id TEXT NOT NULL REFERENCES schools(id),branch_id TEXT NOT NULL REFERENCES branches(id),period_id TEXT NOT NULL REFERENCES school_periods(id),grade_code TEXT NOT NULL,divisor INTEGER NOT NULL CHECK(divisor BETWEEN 1 AND 6),PRIMARY KEY(school_id,branch_id,period_id,grade_code));PRAGMA user_version=37;COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<38){db.exec('BEGIN IMMEDIATE');try{db.exec(`ALTER TABLE enrollment_subjects ADD COLUMN active INTEGER NOT NULL DEFAULT 1 CHECK(active IN(0,1));UPDATE enrollment_subjects SET active=CASE WHEN EXISTS(SELECT 1 FROM student_enrollments e JOIN academic_sections a ON a.id=e.section_id JOIN subject_plans p ON p.school_id=e.school_id AND p.period_id=e.period_id AND p.grade_code=a.grade_code WHERE e.id=enrollment_subjects.enrollment_id AND p.subject_name=enrollment_subjects.subject_name AND p.kind IN(1,2)) THEN 1 ELSE 0 END;UPDATE enrollment_subjects SET kind=(SELECT p.kind FROM student_enrollments e JOIN academic_sections a ON a.id=e.section_id JOIN subject_plans p ON p.school_id=e.school_id AND p.period_id=e.period_id AND p.grade_code=a.grade_code WHERE e.id=enrollment_subjects.enrollment_id AND p.subject_name=enrollment_subjects.subject_name) WHERE active=1;PRAGMA user_version=38;COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<39){db.exec('BEGIN IMMEDIATE');try{db.exec(`CREATE TABLE term_exam_marks(enrollment_id TEXT NOT NULL,subject_name TEXT NOT NULL,term INTEGER NOT NULL CHECK(term IN(1,2)),mark INTEGER CHECK(mark BETWEEN 0 AND 30),revision INTEGER NOT NULL DEFAULT 1,updated_by TEXT NOT NULL REFERENCES users(id),updated_at TEXT NOT NULL,PRIMARY KEY(enrollment_id,subject_name,term),FOREIGN KEY(enrollment_id,subject_name) REFERENCES enrollment_subjects(enrollment_id,subject_name));PRAGMA user_version=39;COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<40){db.exec('BEGIN IMMEDIATE');try{db.exec(`CREATE TABLE academic_rating_settings(school_id TEXT NOT NULL REFERENCES schools(id),branch_id TEXT NOT NULL REFERENCES branches(id),period_id TEXT NOT NULL REFERENCES school_periods(id),ratings_json TEXT NOT NULL,levels_json TEXT NOT NULL,revision INTEGER NOT NULL,PRIMARY KEY(school_id,branch_id,period_id));PRAGMA user_version=40;COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<41){db.exec('BEGIN IMMEDIATE');try{db.exec(`CREATE TABLE exam_rooms(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),branch_id TEXT NOT NULL REFERENCES branches(id),period_id TEXT NOT NULL REFERENCES school_periods(id),number INTEGER NOT NULL CHECK(number>0),name TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,UNIQUE(school_id,branch_id,period_id,number));CREATE TABLE exam_seats(enrollment_id TEXT PRIMARY KEY REFERENCES student_enrollments(id),school_id TEXT NOT NULL REFERENCES schools(id),branch_id TEXT NOT NULL REFERENCES branches(id),period_id TEXT NOT NULL REFERENCES school_periods(id),seat_number INTEGER NOT NULL CHECK(seat_number>0),room_id TEXT REFERENCES exam_rooms(id),revision INTEGER NOT NULL DEFAULT 1,UNIQUE(school_id,branch_id,period_id,seat_number));PRAGMA user_version=41;COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<42){db.exec('PRAGMA foreign_keys=OFF;BEGIN IMMEDIATE');try{db.exec(`CREATE TABLE exam_rooms_new(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),branch_id TEXT NOT NULL REFERENCES branches(id),period_id TEXT NOT NULL REFERENCES school_periods(id),number INTEGER NOT NULL CHECK(number>0),name TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,department TEXT NOT NULL DEFAULT '' CHECK(department IN('','boys','girls')),section_id TEXT REFERENCES academic_sections(id),UNIQUE(school_id,branch_id,period_id,department,number));INSERT INTO exam_rooms_new(id,school_id,branch_id,period_id,number,name,revision) SELECT id,school_id,branch_id,period_id,number,name,revision FROM exam_rooms;DROP TABLE exam_rooms;ALTER TABLE exam_rooms_new RENAME TO exam_rooms;`);if(db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Exam room migration foreign key check failed');db.exec('PRAGMA user_version=42;COMMIT');}catch(e){db.exec('ROLLBACK');db.close();throw e;}db.exec('PRAGMA foreign_keys=ON');}
 if(version<43){db.exec('BEGIN IMMEDIATE');try{db.exec("ALTER TABLE section_catalog ADD COLUMN department TEXT NOT NULL DEFAULT '' CHECK(department IN('','boys','girls'));PRAGMA user_version=43;COMMIT");}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<44){db.exec('BEGIN IMMEDIATE');try{db.exec(`CREATE TABLE grade_change_requests(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),branch_id TEXT NOT NULL REFERENCES branches(id),period_id TEXT NOT NULL REFERENCES school_periods(id),number INTEGER NOT NULL,kind TEXT NOT NULL CHECK(kind IN('monthly','term')),period_key TEXT NOT NULL,reason TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN('draft','posted','reverted','cancelled')),rows_json TEXT NOT NULL,revision INTEGER NOT NULL,created_by TEXT NOT NULL REFERENCES users(id),updated_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,updated_at TEXT NOT NULL,posted_by TEXT REFERENCES users(id),posted_at TEXT,reverted_by TEXT REFERENCES users(id),reverted_at TEXT,reversal_reason TEXT,UNIQUE(school_id,branch_id,period_id,number));PRAGMA user_version=44;COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<45){db.exec('BEGIN IMMEDIATE');try{db.exec(`ALTER TABLE schools ADD COLUMN tenant_slug TEXT;ALTER TABLE schools ADD COLUMN login_background TEXT;UPDATE schools SET tenant_slug='school-' || COALESCE(login_code,substr(id,1,8));CREATE UNIQUE INDEX school_tenant_slug ON schools(tenant_slug);CREATE TABLE session_hosts(token_hash TEXT PRIMARY KEY REFERENCES sessions(token_hash) ON DELETE CASCADE,host TEXT NOT NULL);PRAGMA user_version=45;COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<46){db.exec('BEGIN IMMEDIATE');try{db.exec(`CREATE TABLE school_applications(school_id TEXT NOT NULL REFERENCES schools(id),app_key TEXT NOT NULL,allowed INTEGER NOT NULL CHECK(allowed IN(0,1)),enabled INTEGER NOT NULL CHECK(enabled IN(0,1)),revision INTEGER NOT NULL DEFAULT 1,updated_by TEXT NOT NULL REFERENCES users(id),updated_at TEXT NOT NULL,PRIMARY KEY(school_id,app_key));PRAGMA user_version=46;COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<47){db.exec('BEGIN IMMEDIATE');try{db.exec(`CREATE TABLE school_subscriptions(school_id TEXT PRIMARY KEY REFERENCES schools(id),state TEXT NOT NULL CHECK(state IN('trial','active','suspended')),trial_started_at INTEGER,trial_ends_at INTEGER,paid_until INTEGER,contact_name TEXT NOT NULL DEFAULT '',phone TEXT NOT NULL DEFAULT '',email TEXT NOT NULL DEFAULT '',note TEXT NOT NULL DEFAULT '',revision INTEGER NOT NULL DEFAULT 1,updated_by TEXT REFERENCES users(id),updated_at INTEGER NOT NULL,CHECK(state<>'trial' OR (trial_started_at IS NOT NULL AND trial_ends_at>trial_started_at)));CREATE TABLE platform_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);CREATE TABLE registration_logins(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),school_id TEXT NOT NULL REFERENCES schools(id),expires_at INTEGER NOT NULL);CREATE TABLE registration_limits(key TEXT PRIMARY KEY,count INTEGER NOT NULL,expires_at INTEGER NOT NULL);INSERT INTO school_subscriptions(school_id,state,note,updated_at) SELECT id,'active','مدرسة قائمة قبل تفعيل نظام الاشتراكات',CAST(strftime('%s','now') AS INTEGER)*1000 FROM schools;PRAGMA user_version=47;COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<48){db.exec('BEGIN IMMEDIATE');try{db.exec(`ALTER TABLE students ADD COLUMN birth_place TEXT NOT NULL DEFAULT '';CREATE TABLE certificate_teachers(section_id TEXT PRIMARY KEY REFERENCES academic_sections(id),teacher_name TEXT NOT NULL DEFAULT '',revision INTEGER NOT NULL DEFAULT 1);PRAGMA user_version=48;COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<49){db.exec('BEGIN IMMEDIATE');try{db.exec(`
CREATE TABLE certificate_archive(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),year_key TEXT NOT NULL,year_label TEXT NOT NULL,source_branch TEXT NOT NULL,student_number TEXT NOT NULL,name TEXT NOT NULL,search_name TEXT NOT NULL,grade_code TEXT NOT NULL,grade_name TEXT NOT NULL,section TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>0),source_kind TEXT NOT NULL CHECK(source_kind IN('excel','live')),source_key TEXT NOT NULL,source_digest TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(school_id,source_key));
CREATE INDEX certificate_archive_search ON certificate_archive(school_id,year_key,grade_code,section);
CREATE TABLE certificate_archive_versions(archive_id TEXT NOT NULL REFERENCES certificate_archive(id),revision INTEGER NOT NULL CHECK(revision>0),snapshot_json TEXT NOT NULL,reason TEXT NOT NULL,actor_id TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,changes_json TEXT NOT NULL,PRIMARY KEY(archive_id,revision));
CREATE TRIGGER certificate_archive_versions_no_update BEFORE UPDATE ON certificate_archive_versions BEGIN SELECT RAISE(ABORT,'archived certificate versions are immutable'); END;
CREATE TRIGGER certificate_archive_versions_no_delete BEFORE DELETE ON certificate_archive_versions BEGIN SELECT RAISE(ABORT,'archived certificate versions are immutable'); END;
PRAGMA user_version=49;COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<50){
  // Form numbers are shared source references; file numbers remain unique per year.
  const original=db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='student_enrollments'").get().sql;
  const constraint=',UNIQUE(school_id,period_id,form_number)';
  if(!original.includes(constraint))throw Error('Unexpected enrollment schema before migration 50');
  const schema=original.replace(/CREATE TABLE "?student_enrollments"?\s*\(/,'CREATE TABLE student_enrollments_new(').replace(constraint,'');
  const objects=db.prepare("SELECT sql FROM sqlite_master WHERE tbl_name='student_enrollments' AND type IN ('index','trigger') AND sql IS NOT NULL").all();
  db.exec('PRAGMA foreign_keys=OFF;BEGIN IMMEDIATE');
  try{
   db.exec(schema);db.exec('INSERT INTO student_enrollments_new SELECT * FROM student_enrollments;DROP TABLE student_enrollments;ALTER TABLE student_enrollments_new RENAME TO student_enrollments;');
   for(const o of objects)db.exec(o.sql);
   if(db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Enrollment migration foreign key check failed');
   db.exec('PRAGMA user_version=50;COMMIT');
  }catch(e){db.exec('ROLLBACK');db.close();throw e;}
  db.exec('PRAGMA foreign_keys=ON');
 }
 if(version<51){db.exec('BEGIN IMMEDIATE');try{db.exec(`
CREATE TABLE exam_secret_numbers(enrollment_id TEXT NOT NULL REFERENCES student_enrollments(id),school_id TEXT NOT NULL REFERENCES schools(id),branch_id TEXT NOT NULL REFERENCES branches(id),period_id TEXT NOT NULL REFERENCES school_periods(id),term INTEGER NOT NULL CHECK(term IN(1,2)),secret_number INTEGER NOT NULL CHECK(secret_number>0),revision INTEGER NOT NULL CHECK(revision>0),PRIMARY KEY(enrollment_id,term),UNIQUE(school_id,branch_id,period_id,term,secret_number));
CREATE TABLE student_document_files(student_id TEXT PRIMARY KEY REFERENCES students(id),school_id TEXT NOT NULL REFERENCES schools(id),contents_json TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>0),updated_by TEXT NOT NULL REFERENCES users(id),updated_at TEXT NOT NULL);
CREATE INDEX document_files_school ON student_document_files(school_id);
CREATE TABLE student_deliveries(enrollment_id TEXT PRIMARY KEY REFERENCES student_enrollments(id),school_id TEXT NOT NULL REFERENCES schools(id),books TEXT NOT NULL CHECK(books IN('pending','delivered','not_required')),uniform TEXT NOT NULL CHECK(uniform IN('pending','delivered','not_required')),delivery_date TEXT NOT NULL DEFAULT '',notes TEXT NOT NULL DEFAULT '',revision INTEGER NOT NULL CHECK(revision>0),updated_by TEXT NOT NULL REFERENCES users(id),updated_at TEXT NOT NULL);
CREATE INDEX student_deliveries_school ON student_deliveries(school_id);
PRAGMA user_version=51;COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<52){db.exec('BEGIN IMMEDIATE');try{
  if(!db.prepare('PRAGMA table_info(academic_sections)').all().some(c=>c.name==='study_shift'))db.exec("ALTER TABLE academic_sections ADD COLUMN study_shift TEXT NOT NULL DEFAULT 'morning' CHECK(study_shift IN('morning','evening'))");
  db.exec("CREATE TABLE IF NOT EXISTS school_study_settings(school_id TEXT PRIMARY KEY REFERENCES schools(id),evening_enabled INTEGER NOT NULL DEFAULT 0 CHECK(evening_enabled IN(0,1)),revision INTEGER NOT NULL DEFAULT 1);PRAGMA user_version=52;COMMIT");
 }catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<53){
  db.exec('PRAGMA foreign_keys=OFF;BEGIN IMMEDIATE');
  try{
   const original=db.prepare("SELECT sql FROM sqlite_master WHERE name='users' AND type='table'").get().sql;
   if(!original.includes("'administrative'")){
    const objects=db.prepare("SELECT sql FROM sqlite_master WHERE tbl_name='users' AND type IN ('index','trigger') AND sql IS NOT NULL").all();
    const schema=original.replace(/CREATE TABLE "?users"?\s*\(/,'CREATE TABLE users_roles_new(').replaceAll("'parent'","'parent','administrative'");
    db.exec(schema);db.exec('INSERT INTO users_roles_new SELECT * FROM users;DROP TABLE users;ALTER TABLE users_roles_new RENAME TO users;');
    for(const object of objects)db.exec(object.sql);
   }
   db.exec(`CREATE TABLE IF NOT EXISTS teacher_assignments(user_id TEXT NOT NULL REFERENCES users(id),section_id TEXT NOT NULL REFERENCES academic_sections(id),subject_name TEXT NOT NULL,PRIMARY KEY(user_id,section_id,subject_name));`);
   const columns=db.prepare('PRAGMA table_info(grade_change_requests)').all();
   if(!columns.some(c=>c.name==='submitted_at'))db.exec('ALTER TABLE grade_change_requests ADD COLUMN submitted_at TEXT');
   if(!columns.some(c=>c.name==='request_origin'))db.exec("ALTER TABLE grade_change_requests ADD COLUMN request_origin TEXT NOT NULL DEFAULT 'staff' CHECK(request_origin IN('staff','teacher'))");
   if(db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Role migration foreign key check failed');
   db.exec('PRAGMA user_version=53;COMMIT');
  }catch(e){db.exec('ROLLBACK');db.close();throw e;}
  db.exec('PRAGMA foreign_keys=ON');
 }
 if(version<54){db.exec('BEGIN IMMEDIATE');try{db.exec(`CREATE TABLE offline_devices(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),user_id TEXT NOT NULL REFERENCES users(id),branch_id TEXT NOT NULL REFERENCES branches(id),period_id TEXT NOT NULL REFERENCES school_periods(id),label TEXT NOT NULL,created_at TEXT NOT NULL,last_seen_at TEXT NOT NULL,revoked_at TEXT);CREATE TABLE offline_operations(device_id TEXT NOT NULL REFERENCES offline_devices(id),operation_id TEXT NOT NULL,payload_hash TEXT NOT NULL,result_json TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(device_id,operation_id));PRAGMA user_version=54;COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<55){db.exec('BEGIN IMMEDIATE');try{db.exec(`
 CREATE TABLE IF NOT EXISTS access_roles(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',base_role TEXT NOT NULL,permissions_json TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1 CHECK(active IN(0,1)),revision INTEGER NOT NULL DEFAULT 1,updated_by TEXT NOT NULL REFERENCES users(id),updated_at TEXT NOT NULL,UNIQUE(school_id,name),UNIQUE(id,school_id));
 CREATE TABLE IF NOT EXISTS access_user_roles(user_id TEXT PRIMARY KEY REFERENCES users(id),school_id TEXT NOT NULL REFERENCES schools(id),role_id TEXT NOT NULL,FOREIGN KEY(role_id,school_id) REFERENCES access_roles(id,school_id));
 CREATE INDEX IF NOT EXISTS access_role_users ON access_user_roles(role_id);
 PRAGMA user_version=55;COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<56){db.exec('BEGIN IMMEDIATE');try{db.exec(`
 CREATE TABLE IF NOT EXISTS access_role_defaults(school_id TEXT NOT NULL REFERENCES schools(id),base_role TEXT NOT NULL,role_id TEXT NOT NULL,PRIMARY KEY(school_id,base_role),FOREIGN KEY(role_id,school_id) REFERENCES access_roles(id,school_id));
 PRAGMA user_version=56;COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<57){db.exec('BEGIN IMMEDIATE');try{db.exec(`
 CREATE TABLE IF NOT EXISTS personal_memos(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),branch_id TEXT NOT NULL,
 sender_id TEXT NOT NULL REFERENCES users(id),recipient_id TEXT NOT NULL REFERENCES users(id),title TEXT NOT NULL,body TEXT NOT NULL DEFAULT '',remind_at TEXT,
 completed_at TEXT,read_at TEXT,revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),created_at TEXT NOT NULL,updated_at TEXT NOT NULL,
 FOREIGN KEY(branch_id,school_id) REFERENCES branches(id,school_id));
 CREATE INDEX IF NOT EXISTS personal_memos_recipient ON personal_memos(school_id,branch_id,recipient_id,completed_at,remind_at);
 CREATE INDEX IF NOT EXISTS personal_memos_sender ON personal_memos(school_id,branch_id,sender_id);
 PRAGMA user_version=57;COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<58){db.exec('BEGIN IMMEDIATE');try{
 db.exec(`CREATE TABLE IF NOT EXISTS memo_announcements(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),sender_id TEXT NOT NULL REFERENCES users(id),code TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1 CHECK(active IN(0,1)),created_at TEXT NOT NULL,UNIQUE(school_id,code));`);
 if(!db.prepare('PRAGMA table_info(personal_memos)').all().some(c=>c.name==='announcement_id'))db.exec('ALTER TABLE personal_memos ADD COLUMN announcement_id TEXT REFERENCES memo_announcements(id)');
 db.exec('CREATE UNIQUE INDEX IF NOT EXISTS memo_announcement_recipient ON personal_memos(announcement_id,recipient_id) WHERE announcement_id IS NOT NULL;PRAGMA user_version=58;COMMIT');
 }catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<59){db.exec('BEGIN IMMEDIATE');try{db.exec(`
 CREATE TABLE IF NOT EXISTS daily_entry_numbers(entry_id TEXT PRIMARY KEY REFERENCES daily_entries(id),school_id TEXT NOT NULL REFERENCES schools(id),number INTEGER NOT NULL CHECK(number>0),UNIQUE(school_id,number));
 INSERT OR IGNORE INTO daily_entry_numbers(entry_id,school_id,number) SELECT id,school_id,ROW_NUMBER() OVER(PARTITION BY school_id ORDER BY created_at,id) FROM daily_entries;
 CREATE TRIGGER IF NOT EXISTS daily_number_on_insert AFTER INSERT ON daily_entries BEGIN INSERT INTO daily_entry_numbers(entry_id,school_id,number) SELECT NEW.id,NEW.school_id,COALESCE(MAX(number),0)+1 FROM daily_entry_numbers WHERE school_id=NEW.school_id; END;
 CREATE TRIGGER IF NOT EXISTS daily_number_no_update BEFORE UPDATE ON daily_entry_numbers BEGIN SELECT RAISE(ABORT,'daily number is immutable'); END;
 CREATE TRIGGER IF NOT EXISTS daily_number_no_delete BEFORE DELETE ON daily_entry_numbers BEGIN SELECT RAISE(ABORT,'daily number is immutable'); END;
 CREATE TABLE IF NOT EXISTS daily_line_numbers(line_id TEXT PRIMARY KEY REFERENCES daily_lines(id) ON DELETE CASCADE,entry_id TEXT NOT NULL REFERENCES daily_entries(id),number INTEGER NOT NULL CHECK(number>0),UNIQUE(entry_id,number));
 INSERT OR IGNORE INTO daily_line_numbers(line_id,entry_id,number) SELECT id,entry_id,ROW_NUMBER() OVER(PARTITION BY entry_id ORDER BY rowid) FROM daily_lines;
 CREATE TRIGGER IF NOT EXISTS daily_line_number_on_insert AFTER INSERT ON daily_lines BEGIN INSERT INTO daily_line_numbers(line_id,entry_id,number) SELECT NEW.id,NEW.entry_id,COALESCE(MAX(number),0)+1 FROM daily_line_numbers WHERE entry_id=NEW.entry_id; END;
 CREATE TRIGGER IF NOT EXISTS daily_line_number_no_update BEFORE UPDATE ON daily_line_numbers BEGIN SELECT RAISE(ABORT,'daily line number is immutable'); END;
 PRAGMA user_version=59;COMMIT`);}catch(e){db.exec('ROLLBACK');db.close();throw e;}}
 if(version<60){
  db.exec('BEGIN IMMEDIATE');
  try{
   const cols=new Set(db.prepare('PRAGMA table_info(exam_rooms)').all().map(c=>c.name));
   if(!cols.has('manual_department'))db.exec("ALTER TABLE exam_rooms ADD COLUMN manual_department INTEGER NOT NULL DEFAULT 0 CHECK(manual_department IN(0,1))");
   if(!cols.has('location_shift'))db.exec("ALTER TABLE exam_rooms ADD COLUMN location_shift TEXT NOT NULL DEFAULT 'morning' CHECK(location_shift IN('morning','evening'))");
   db.exec('PRAGMA user_version=60;COMMIT');
  }catch(error){db.exec('ROLLBACK');db.close();throw error;}
 }
 if(version<61){
  db.exec('BEGIN IMMEDIATE');
  try{
   if(!db.prepare('PRAGMA table_info(exam_rooms)').all().some(col=>col.name==='floor')){
    db.exec('ALTER TABLE exam_rooms ADD COLUMN floor INTEGER CHECK(floor IN (0,1,2,3,4))');
   }
   db.exec('PRAGMA user_version=61;COMMIT');
  }catch(error){db.exec('ROLLBACK');db.close();throw error;}
 }
 if(version<62){
  db.exec('BEGIN IMMEDIATE');
  try{
   // Clearing a seat must not discard the assigned room or reset the revision.
   if(db.prepare('PRAGMA table_info(exam_seats)').all().some(col=>col.name==='seat_number'&&col.notnull)){
    db.exec(`CREATE TABLE exam_seats_v62(enrollment_id TEXT PRIMARY KEY REFERENCES student_enrollments(id),school_id TEXT NOT NULL REFERENCES schools(id),branch_id TEXT NOT NULL REFERENCES branches(id),period_id TEXT NOT NULL REFERENCES school_periods(id),seat_number INTEGER CHECK(seat_number>0),room_id TEXT REFERENCES exam_rooms(id),revision INTEGER NOT NULL DEFAULT 1,UNIQUE(school_id,branch_id,period_id,seat_number));
     INSERT INTO exam_seats_v62 SELECT enrollment_id,school_id,branch_id,period_id,seat_number,room_id,revision FROM exam_seats;
     DROP TABLE exam_seats;
     ALTER TABLE exam_seats_v62 RENAME TO exam_seats;`);
   }
   db.exec('PRAGMA user_version=62;COMMIT');
  }catch(error){db.exec('ROLLBACK');db.close();throw error;}
 }
 if(version<63){
  // Historical file references can exist without an enrollment for the selected year.
  transaction(db,()=>db.exec(`CREATE TABLE IF NOT EXISTS student_previous_files(
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  period_id TEXT NOT NULL REFERENCES school_periods(id) ON DELETE CASCADE,
  previous_file_number TEXT NOT NULL CHECK(length(trim(previous_file_number)) BETWEEN 1 AND 50),
  PRIMARY KEY(period_id,student_id)
 );
 PRAGMA user_version=63;`));
 }
 if(version<64){
  // Enrollment IDs uniquely identify a student and academic period.
  transaction(db,()=>db.exec(`CREATE TABLE IF NOT EXISTS certificate_first_prints(
   enrollment_id TEXT NOT NULL REFERENCES student_enrollments(id) ON DELETE CASCADE,
   kind TEXT NOT NULL, month TEXT NOT NULL, marks TEXT NOT NULL,
   printed_by TEXT NOT NULL, confirmed_at TEXT NOT NULL,
   CHECK((kind='monthly' AND month IN ('1','2','3','4','5','6')) OR (kind='mid' AND month='')),
   PRIMARY KEY(enrollment_id,kind,month)
  );
  PRAGMA user_version=64;`));
 }
 if(version<65){
  // Keep issued numbers occupied even if the enrollment is subsequently removed.
  transaction(db,()=>db.exec(`CREATE TABLE IF NOT EXISTS issued_document_references(
   school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
   branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
   period_id TEXT NOT NULL REFERENCES school_periods(id) ON DELETE CASCADE,
   document_code INTEGER NOT NULL, grade_number INTEGER NOT NULL,
   serial INTEGER NOT NULL CHECK(serial>0),
   enrollment_id TEXT REFERENCES student_enrollments(id) ON DELETE SET NULL,
   issued_at TEXT NOT NULL, issued_by TEXT NOT NULL,
   PRIMARY KEY(school_id,branch_id,period_id,document_code,grade_number,serial),
   UNIQUE(school_id,branch_id,period_id,document_code,grade_number,enrollment_id)
  );
  PRAGMA user_version=65;`));
 }
 if(version<66){
  // A family may receive multiple installments. Preserve the original facts on reprint.
  transaction(db,()=>db.exec(`CREATE TABLE IF NOT EXISTS fee_notices(
   school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
   branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
   period_id TEXT NOT NULL REFERENCES school_periods(id) ON DELETE CASCADE,
   finance_id TEXT NOT NULL REFERENCES school_periods(id) ON DELETE CASCADE,
   account_id TEXT NOT NULL, guardian_id TEXT NOT NULL, enrollment_id TEXT NOT NULL,
   installment INTEGER NOT NULL CHECK(installment BETWEEN 1 AND 12),
   grade_number INTEGER NOT NULL, serial INTEGER NOT NULL CHECK(serial>0),
   issued_at TEXT NOT NULL, issued_by TEXT NOT NULL, snapshot TEXT NOT NULL,
   PRIMARY KEY(school_id,branch_id,period_id,grade_number,serial),
   UNIQUE(school_id,branch_id,period_id,finance_id,account_id,installment)
  );
  PRAGMA user_version=66;`));
 }
 if(version<68){
  // Version 67 constrained department to a single section. Rebuild atomically to allow shared staff.
  transaction(db,()=>{
   if(version===67)db.exec('ALTER TABLE staff_records RENAME TO staff_records_v67');
   db.exec(`CREATE TABLE IF NOT EXISTS staff_records(
   id TEXT PRIMARY KEY, school_id TEXT NOT NULL REFERENCES schools(id),
   branch_id TEXT NOT NULL, number INTEGER NOT NULL CHECK(number>0),
   name TEXT NOT NULL CHECK(length(trim(name))>0), category TEXT NOT NULL,
   department TEXT NOT NULL CHECK(department IN ('boys','girls','both')),
   active INTEGER NOT NULL CHECK(active IN (0,1)), employee_code TEXT NOT NULL DEFAULT '',
   job_title TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '',
   revision INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
   FOREIGN KEY(branch_id,school_id) REFERENCES branches(id,school_id),
   UNIQUE(school_id,branch_id,number)
  );
  `);
   if(version===67)db.exec(`INSERT INTO staff_records SELECT * FROM staff_records_v67;
    DROP TABLE staff_records_v67;`);
   db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS staff_code_per_branch
   ON staff_records(school_id,branch_id,employee_code) WHERE employee_code<>'';
   PRAGMA user_version=68;`);
  });
 }
 if(version<69){
  transaction(db,()=>db.exec(`CREATE TABLE IF NOT EXISTS staff_teaching_assignments(
   staff_id TEXT NOT NULL REFERENCES staff_records(id),
   section_id TEXT NOT NULL REFERENCES academic_sections(id),
   subject_name TEXT NOT NULL,
   PRIMARY KEY(staff_id,section_id,subject_name)
  );
  CREATE INDEX IF NOT EXISTS staff_teaching_section ON staff_teaching_assignments(section_id);
  PRAGMA user_version=69;`));
 }
 if(version<70){
  transaction(db,()=>db.exec(`
   CREATE TABLE IF NOT EXISTS teacher_staff_links(
    user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id),
    staff_id TEXT UNIQUE REFERENCES staff_records(id),
    updated_at TEXT NOT NULL
   );
   CREATE TRIGGER IF NOT EXISTS teacher_link_scope_change AFTER UPDATE OF role,branch_id,school_id ON users
   WHEN OLD.role IS NOT NEW.role OR OLD.branch_id IS NOT NEW.branch_id OR OLD.school_id IS NOT NEW.school_id
   BEGIN
    DELETE FROM teacher_staff_links WHERE user_id=OLD.id;
   END;
   PRAGMA user_version=70;`));
 }
 if(version<71){
  // Academic details are a receipt snapshot. Resetting enrolments must not erase posted history.
  transaction(db,()=>db.exec(`
   CREATE TABLE IF NOT EXISTS receipt_allocations(
    receipt_id TEXT NOT NULL REFERENCES receipts(id) ON DELETE CASCADE,
    enrollment_id TEXT NOT NULL,student_id TEXT NOT NULL,guardian_id TEXT NOT NULL,academic_period_id TEXT NOT NULL,
    student_name TEXT NOT NULL,file_number TEXT,grade_code TEXT,section_name TEXT,
    mode TEXT NOT NULL CHECK(mode IN ('equal','manual')),
    original_cents INTEGER NOT NULL CHECK(original_cents>0),base_cents INTEGER NOT NULL CHECK(base_cents>=0),
    PRIMARY KEY(receipt_id,enrollment_id)
   ) STRICT;
   CREATE INDEX IF NOT EXISTS receipt_allocations_student ON receipt_allocations(student_id,guardian_id);
   CREATE TRIGGER IF NOT EXISTS allocation_insert BEFORE INSERT ON receipt_allocations
    WHEN NOT EXISTS(SELECT 1 FROM receipts WHERE id=NEW.receipt_id AND state='draft' AND voucher_kind='receipt')
    BEGIN SELECT RAISE(ABORT,'invalid allocation target'); END;
   CREATE TRIGGER IF NOT EXISTS allocation_update BEFORE UPDATE ON receipt_allocations
    BEGIN SELECT RAISE(ABORT,'replace draft allocations together'); END;
   CREATE TRIGGER IF NOT EXISTS allocation_delete BEFORE DELETE ON receipt_allocations
    WHEN EXISTS(SELECT 1 FROM receipts WHERE id=OLD.receipt_id AND state='posted')
    BEGIN SELECT RAISE(ABORT,'posted allocation immutable'); END;
   PRAGMA user_version=71;`));
 }
 return db;
}
let sequence=0;
export function transaction(db,work){const nested=db.isTransaction;const label='operation_'+(++sequence);db.exec(nested?'SAVEPOINT '+label:'BEGIN IMMEDIATE');try{const result=work();db.exec(nested?'RELEASE '+label:'COMMIT');return result;}catch(e){db.exec(nested?'ROLLBACK TO '+label:'ROLLBACK');if(nested)db.exec('RELEASE '+label);throw e;}}
