CREATE TABLE IF NOT EXISTS schools (
 id TEXT PRIMARY KEY, name TEXT NOT NULL CHECK(length(trim(name))>0), logo TEXT,
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS branches (
 id TEXT PRIMARY KEY, school_id TEXT NOT NULL REFERENCES schools(id), name TEXT NOT NULL CHECK(length(trim(name))>0),
 active INTEGER NOT NULL DEFAULT 0 CHECK(active IN (0,1)), activation_note TEXT,
 created_at TEXT NOT NULL, UNIQUE(id,school_id), UNIQUE(school_id,name)
);
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, school_id TEXT REFERENCES schools(id), branch_id TEXT,
 name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('platform_owner','school_admin','general_accountant','branch_manager','branch_accountant','student_affairs','teacher','parent')),
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), created_at TEXT NOT NULL,
 FOREIGN KEY(branch_id,school_id) REFERENCES branches(id,school_id),
 CHECK((role='platform_owner' AND school_id IS NULL AND branch_id IS NULL) OR (role IN ('school_admin','general_accountant') AND school_id IS NOT NULL AND branch_id IS NULL) OR (role IN ('branch_manager','branch_accountant','student_affairs','teacher','parent') AND school_id IS NOT NULL AND branch_id IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS audit_events (
 id TEXT PRIMARY KEY, school_id TEXT REFERENCES schools(id), branch_id TEXT,
 actor_id TEXT NOT NULL REFERENCES users(id), action TEXT NOT NULL, entity_id TEXT NOT NULL,
 details TEXT NOT NULL, created_at TEXT NOT NULL,
 FOREIGN KEY(branch_id,school_id) REFERENCES branches(id,school_id)
);
CREATE INDEX IF NOT EXISTS idx_branches_school ON branches(school_id);
CREATE INDEX IF NOT EXISTS idx_users_school_branch ON users(school_id,branch_id);
CREATE INDEX IF NOT EXISTS idx_audit_scope ON audit_events(school_id,branch_id,created_at);
CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit_events BEGIN SELECT RAISE(ABORT,'Audit events are immutable'); END;
CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit_events BEGIN SELECT RAISE(ABORT,'Audit events are immutable'); END;
