// Dates belong to the selected academic period, never to the print date.
const hijriYearFormatter=new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn',{year:'numeric',timeZone:'UTC'});
export function academicHijriYear(start,end){
  const parse=value=>{
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
    const date=new Date(value+'T12:00:00Z');
    if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)return null;
    return date;
  };
  const first=parse(start),last=parse(end);
  if(!first||!last||first>last)return '';
  const year=date=>hijriYearFormatter.formatToParts(date).find(part=>part.type==='year')?.value;
  const a=year(first),b=year(last);
  return a&&b?(a===b?a:a+' / '+b):'';
}
