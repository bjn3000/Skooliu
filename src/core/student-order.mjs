const collator=new Intl.Collator('ar',{sensitivity:'base',numeric:true});
const normalize=value=>String(value||'').normalize('NFKC').replace(/[\u064b-\u065f\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي');
export function compareStudentNames(a,b){return collator.compare(normalize(a.name),normalize(b.name))||Number(a.number||0)-Number(b.number||0)||String(a.id||a.enrollmentId||'').localeCompare(String(b.id||b.enrollmentId||''));}
function gradeOrder(r){const n=parseInt(r.grade_code,10);if(Number.isFinite(n))return n;const name=normalize(r.grade_name||r.grade);if(/تمهيد|روض|kg/i.test(name+' '+(r.grade_code||'')))return 0;return 999;}
const letters=['ا','ب','ج','د','ه','و','ز','ح','ط','ي','ك','ل','م','ن','س','ع','ف','ص','ق','ر','ش','ت','ث','خ','ذ','ض','ظ','غ'];
function sectionOrder(r){const value=normalize(r.section_name||r.section);const aliases={'الف':'ا','باء':'ب','جيم':'ج','دال':'د','هاء':'ه'};const index=letters.indexOf(aliases[value]||value);return index<0?999:index;}
export function compareAcademicStudents(a,b){return gradeOrder(a)-gradeOrder(b)||sectionOrder(a)-sectionOrder(b)||collator.compare(normalize(a.section_name||a.section),normalize(b.section_name||b.section))||compareStudentNames(a,b);}
