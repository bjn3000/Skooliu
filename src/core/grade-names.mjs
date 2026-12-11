export const gradeDefinitions=[
 ['0','التمهيدي','تمهيدي','عام'],
 ['1','الأول','أساسي','عام'],['2','الثاني','أساسي','عام'],['3','الثالث','أساسي','عام'],
 ['4','الرابع','أساسي','عام'],['5','الخامس','أساسي','عام'],['6','السادس','أساسي','عام'],
 ['7','السابع','أساسي','عام'],['8','الثامن','أساسي','عام'],['9','التاسع','أساسي','عام'],
 ['10','الأول الثانوي','ثانوي','عام'],['11S','الثاني الثانوي علمي','ثانوي','علمي'],
 ['11L','الثاني الثانوي أدبي','ثانوي','أدبي'],['12S','الثالث الثانوي علمي','ثانوي','علمي'],
 ['12L','الثالث الثانوي أدبي','ثانوي','أدبي']
].map(([code,name,stage,track],index)=>Object.freeze({code,name,stage,track,order:index+1}));
export function schoolGradeName(db,sid,code,fallback){
 const profile=JSON.parse(db.prepare('SELECT profile_json FROM schools WHERE id=?').get(sid)?.profile_json||'{}');
 return profile.gradeCatalog?.names?.[code]||(profile.gradeCatalog?gradeDefinitions.find(g=>g.code===code)?.name:null)||fallback;
}
