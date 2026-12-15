// Normalize numeric files for comparison only. Keep the entered spelling for display.
export function enrollmentDigits(value){
 return value.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15));
}
export function fileNumberKey(value){
 const digits=enrollmentDigits(value);
 return /^[0-9]+$/.test(digits)?digits.replace(/^0+(?=\d)/,''):digits;
}

export function fileNumberInUse(db,sid,periodId,file,exceptId=''){
 const key=fileNumberKey(file);
 const rows=db.prepare('SELECT id,file_number FROM student_enrollments WHERE school_id=? AND period_id=?');
 for(const row of rows.iterate(sid,periodId)){
  if(row.id!==exceptId&&fileNumberKey(row.file_number)===key)return true;
 }
 return false;
}
