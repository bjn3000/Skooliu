'use strict';
// Presentation only. Never substitute these labels for a grade code, section ID or stored name.
globalThis.classLabels=(()=>{
 const names=['التمهيدي','الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع'];
 const ordinals=['تمهيدي','أول','ثاني','ثالث','رابع','خامس','سادس','سابع','ثامن','تاسع'];
 function grade(value){
  const text=String(value??'').trim();
  const clean=text.replace(/ـ|[\u064b-\u065f\u0670]/g,'').replace(/[٠-٩]/g,n=>String(n.charCodeAt(0)-1632))
   .replace(/\s+/g,' ').replace(/^الصف /,'').replace(/^\d{1,2}[SL]? [—-] /,'').replace(/^الاول(?= |$)/,'الأول').replace(/^اول(?= |$)/,'أول');
  const code=/^(\d{1,2})([SL]?)$/.exec(clean);
  if(code){
   const n=Number(code[1]);
   if(n<=9&&!code[2])return names[n];
   if(n>=10&&n<=12)return names[n-9]+' ثانوي'+(code[2]==='S'?' علمي':code[2]==='L'?' أدبي':'');
   return text;
  }
  const secondary=/^(الأول|الثاني|الثالث|أول|ثاني|ثالث) (?:ال)?ثانو[يى](?: (?:ال)?(علم[يى]|[أا]دب[يى]))?$/.exec(clean);
  if(secondary){
   const [,n,track]=secondary;
   return (names.includes(n)?n:names[ordinals.indexOf(n)])+' ثانوي'+(track?(track.startsWith('علم')?' علمي':' أدبي'):'');
  }
  const short=clean.replace(/ (?:ال)?(?:[أاإ]بتدا[ئي][يى]|[أا]ساس[يى])$/,'');
  const index=ordinals.indexOf(short);
  return index>=0?names[index]:names.includes(short)?short:text;
 }
 function section(value){
  const text=String(value??'');
  return /^(?:ه|هاء)$/.test(text.replace(/[ـ\u064b-\u065f\u0670]/g,'').trim())?'هـ':text;
 }
 function matches(query,...values){
  const normalize=s=>ahmedFilter(String(s??'').replace(/[—/]/g,' '));
  const q=normalize(query);
  return !q||values.some(v=>normalize(v).includes(q));
 }
 function group(value){
  const text=String(value??'').trim();
  const match=/^(.+)\s+(ه[ـ]*|هاء|[أ-ي])$/.exec(text);
  return match?grade(match[1])+' '+section(match[2]):section(grade(text));
 }
 // Editing a different value in the same form must not silently rename a class.
 function original(value,stored,format){
  return value===format(stored)?stored:value;
 }
 return Object.freeze({grade,section,group,original,matches});
})();

// Search only. Keep original student names and IDs for display, saves and linking.
globalThis.ahmedFilter = function ahmedFilter(value) {
 return String(value ?? '').normalize('NFKD')
  .replace(/[\u064B-\u065F\u0670\u0640]/g,'')
  .replace(/[أإآٱ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي')
  .replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632))
  .replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776))
  .replace(/\s+/g,' ').trim().toLowerCase();
};
// Backwards compatibility for the installed student workbench.
globalThis.normalizeStudentName = globalThis.ahmedFilter;

globalThis.ahmedMatcher = function ahmedMatcher(query) {
 const key=ahmedFilter(query);
 return (...values)=>!key||values.some(value=>ahmedFilter(value).includes(key));
};
