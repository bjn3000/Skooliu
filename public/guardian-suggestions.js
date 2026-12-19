'use strict';

// Suggestions only. Never substitute the search key for a name or a guardian id.
function guardianSuggestions(name,guardians,branchId){
 const key=ahmedFilter(name);
 if(!key)return [];
 const words=key.split(' ');
 function oneLetter(a,b){
  if(a.length>b.length)return oneLetter(b,a);
  if(a.length<2||b.length-a.length>1)return false;
  let i=0;
  while(i<a.length&&a[i]===b[i])i++;
  return a.slice(i+(a.length===b.length?1:0))===b.slice(i+1);
 }
 function missingWord(a,b){
  if(a.length>b.length)return missingWord(b,a);
  if(a.length<2||b.length!==a.length+1)return false;
  let i=0;
  while(i<a.length&&a[i]===b[i])i++;
  // Do not suggest a different first name merely because the family names match.
  return i>0&&a.slice(i).every((word,j)=>word===b[i+1+j]);
 }
 function score(guardian){
  if(guardian.name.trim()===name.trim())return 6;
  const other=ahmedFilter(guardian.name);
  if(other===key)return 5;
  const parts=other.split(' ');
  if(words.length<2||parts.length<2)return 0;
  if(words.join('')===parts.join(''))return 4;
  if(missingWord(words,parts))return 3;
  if(words.length===parts.length){
   const differences=words.filter((w,i)=>w!==parts[i]);
   const i=words.findIndex((w,i)=>w!==parts[i]);
   if(differences.length===1&&oneLetter(words[i],parts[i]))return 3;
  }
  const first=words[0]===parts[0],last=words.at(-1)===parts.at(-1);
  if(first&&last)return 2;
  if(Math.min(words.length,parts.length)>=3&&
     ((first&&oneLetter(words.at(-1),parts.at(-1)))||(last&&oneLetter(words[0],parts[0]))))return 1;
  return 0;
 }
 return guardians.filter(g=>g.active&&(g.branch_id||'')===(branchId||''))
  .map(guardian=>({guardian,score:score(guardian)})).filter(item=>item.score>0)
  .sort((a,b)=>b.score-a.score||Number(a.guardian.number)-Number(b.guardian.number))
  .map(item=>item.guardian);
}
