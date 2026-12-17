// Search-only server equivalent of the browser's Ahmed filter. Never rewrite stored keys.
export function ahmedFilter(value) {
 return String(value ?? '').normalize('NFKD')
  .replace(/[\u064B-\u065F\u0670\u0640]/g,'')
  .replace(/[أإآٱ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي')
  .replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632))
  .replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776))
  .replace(/\s+/g,' ').trim().toLowerCase();
}

export function ahmedMatcher(query) {
 const key=ahmedFilter(query);
 return (...values)=>!key||values.some(value=>ahmedFilter(value).includes(key));
}
