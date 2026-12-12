export function arabicNumber(value){
 const n=Number(value);if(!Number.isInteger(n)||n<0||n>99999)return '';
 const ones=['صفر','واحد','اثنان','ثلاثة','أربعة','خمسة','ستة','سبعة','ثمانية','تسعة','عشرة','أحد عشر','اثنا عشر','ثلاثة عشر','أربعة عشر','خمسة عشر','ستة عشر','سبعة عشر','ثمانية عشر','تسعة عشر'];
 if(n<20)return ones[n];
 if(n<100)return (n%10?ones[n%10]+' و':'')+['','','عشرون','ثلاثون','أربعون','خمسون','ستون','سبعون','ثمانون','تسعون'][Math.floor(n/10)];
 if(n<1000)return ['','مائة','مائتان','ثلاثمائة','أربعمائة','خمسمائة','ستمائة','سبعمائة','ثمانمائة','تسعمائة'][Math.floor(n/100)]+(n%100?' و'+arabicNumber(n%100):'');
 const thousands=Math.floor(n/1000);return (thousands===1?'ألف':thousands===2?'ألفان':arabicNumber(thousands)+(thousands<=10?' آلاف':' ألفًا'))+(n%1000?' و'+arabicNumber(n%1000):'');
}

export function arabicOrdinal(value){
 const n=Number(value);
 if(!Number.isInteger(n)||n<1||n>99999)return '';
 const units=['','الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع','العاشر'];
 if(n<=10)return units[n];
 if(n<100){
  const unit=n%10===1?'الحادي':units[n%10];
  if(n<20)return unit+' عشر';
  return (unit?unit+' و':'')+'ال'+arabicNumber(n-n%10);
 }
 const rest=n%(n<1000?100:1000);
 return 'ال'+arabicNumber(n-rest)+(rest?' و'+arabicOrdinal(rest):'');
}
