// Reconstruct the pre-v50 constraint when a migration fixture rolls back its version.
export function restoreUniqueFormConstraint(db){
 const sql=db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='student_enrollments'").get().sql;
 const legacy=sql.replace(/CREATE TABLE "?student_enrollments"?\s*\(/,'CREATE TABLE legacy_enrollments(').replace(/\)$/,',UNIQUE(school_id,period_id,form_number))');
 db.exec('PRAGMA foreign_keys=OFF;BEGIN');
 try{db.exec(legacy);db.exec('INSERT INTO legacy_enrollments SELECT * FROM student_enrollments;DROP TABLE student_enrollments;ALTER TABLE legacy_enrollments RENAME TO student_enrollments;COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}
 db.exec('PRAGMA foreign_keys=ON');
}
