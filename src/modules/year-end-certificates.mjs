import {DomainError} from '../core/errors.mjs';

const fail = message => { throw new DomainError('INVALID_INPUT', message); };
const basic = ['القرآن الكريم','التربية الإسلامية','اللغة العربية','اللغة الإنجليزية','الرياضيات','الاجتماعيات','العلوم والصحة','الحاسوب','التربية الفنية','التربية البدنية'];
const secondary = ['القرآن الكريم','التربية الإسلامية','اللغة العربية','اللغة الإنجليزية','الرياضيات','الفيزياء','الكيمياء','الأحياء'];
export const preparatoryOptionalSubjects = ['العلوم والصحة','الاجتماعيات','الحاسوب'];
export const yearEndTemplates = {
  'preparatory': ['القرآن الكريم','التربية الإسلامية','اللغة العربية','اللغة الإنجليزية','الرياضيات','العلوم والصحة','الاجتماعيات','الحاسوب'],
  '1-6': basic,
  '7-8': basic,
  '10': [...secondary,'الجغرافيا','التاريخ','مجتمع يمني','الحاسوب','التربية الفنية','التربية البدنية'],
  '12S': [...secondary,'الحاسوب','التربية الفنية','التربية البدنية'],
};
export function templateForGrade(code) {
  if (String(code) === '0') return 'preparatory';
  if (/^[1-6]$/.test(code)) return '1-6';
  if (['7','8'].includes(code)) return '7-8';
  if (code === '10') return '10';
  // The supplied file is named 12S, but its printed title is SECOND secondary scientific.
  if (code === '11S') return '12S';
  return null;
}
const normalize = value => String(value).normalize('NFKC').replace(/[\u064B-\u065F\u0670ـ]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/\s+/g,' ').trim();
const aliases = new Map(Object.entries({
  'المواد الاجتماعية':'الاجتماعيات','العلوم':'العلوم والصحة','الكمبيوتر':'الحاسوب',
  'التربية الرياضية':'التربية البدنية','المجتمع اليمني':'مجتمع يمني',
  'المجتمع':'مجتمع يمني','المجتمع المدني':'مجتمع يمني',
}).map(([a,b])=>[normalize(a),normalize(b)]));
export const subjectKey = name => aliases.get(normalize(name)) || normalize(name);

export function buildYearEndCertificates({report,input,summaryFor,studentDetails}) {
  if (!['class','students'].includes(input.mode)) fail('اختر الطباعة حسب الصف أو الطلاب');
  const candidates = report.groups.flatMap(g=>g.students.map(s=>({...s,grade:g.grade,gradeKey:g.gradeKey,section:g.section})));
  let chosen = candidates;
  if (input.mode === 'students') {
    if (!Array.isArray(input.enrollmentIds) || !input.enrollmentIds.length) fail('حدد طالبًا واحدًا على الأقل');
    const allowed = new Set(candidates.map(s=>s.enrollmentId));
    if (input.enrollmentIds.some(id=>!allowed.has(id))) fail('أحد الطلاب خارج نطاق الصفوف والشعب المختار');
    chosen = candidates.filter(s=>input.enrollmentIds.includes(s.enrollmentId));
  }
  if (chosen.length > 300) fail('اختر 300 طالب أو أقل في دفعة الطباعة');
  const certificates = chosen.map(student=>{
    const template = templateForGrade(student.gradeKey);
    if (!template) fail('لا يوجد قالب نهائي معتمد للصف: '+student.grade+'؛ حدد صفوف القوالب المتاحة أو طلابها فقط');
    const summary = summaryFor(student.enrollmentId);
    const graded = summary.rows.filter(r=>r.kind===1);
    const slots = yearEndTemplates[template];
    const available = new Set(slots.map(subjectKey));
    const seen = new Set();
    for (const row of graded) {
      const key = subjectKey(row.name);
      if (!available.has(key)) fail('المادة «'+row.name+'» غير موجودة في قالب '+student.grade+'؛ يلزم مطابقة المواد قبل طباعة الشهادة');
      if (seen.has(key)) fail('توجد مادتان تطابقان الخانة نفسها في الشهادة: '+row.name);
      seen.add(key);
    }
    const rows = slots.map(name=>{
      const r = graded.find(row=>subjectKey(row.name)===subjectKey(name));
      if (!r) return {name,active:false,first:null,second:null,total:null,twenty:null};
      const first = !r.first.provisional && !r.first.over && Number.isFinite(r.term1) && r.term1>=0 && r.term1<=50 ? r.term1 : null;
      const second = !r.second.provisional && !r.second.over && Number.isFinite(r.term2) && r.term2>=0 && r.term2<=50 ? r.term2 : null;
      const total = first!==null && second!==null ? first+second : null;
      if(template==='preparatory'&&preparatoryOptionalSubjects.includes(name)&&first===null&&second===null)return {name,active:false,first:null,second:null,total:null,twenty:null};
      return {name,active:true,first,second,total,twenty:total===null?null:Math.round(total*20)/100};
    });
    const active = rows.filter(r=>r.active);
    const complete = active.length>0 && active.every(r=>r.total!==null);
    const total = complete ? active.reduce((sum,r)=>sum+r.total,0) : null;
    const maximum = active.length*100;
    const details=studentDetails(student.enrollmentId);let parts=null;
    try{const value=JSON.parse(details.nameParts||'null');if(Array.isArray(value)&&value.length===5&&value.every(v=>typeof v==='string'))parts=value;}catch{}
    return {template,student:{...student,...details,certificateName:parts?parts.slice(0,4).filter(Boolean).join(' '):student.name,surname:parts?.[4]||''},rows,complete,total,maximum,
      percentage:complete?Math.round(total/maximum*10000)/100:null,
      result:complete?(active.every(r=>r.total>=50)?'ناجح':'غير ناجح'):'غير مكتملة',ranking:null};
  });
  // Ranking remains blank: certificates do not invent a new class-ranking policy.
  return {...report,certificates,draft:true,warnings:[
    certificates.some(c=>c.template==='preparatory')?'التمهيدي صفحة واحدة مع القالب والبيانات؛ بقية القوالب وجه وخلف. جرّب ورقة واحدة أولًا.':'صفحتان لكل طالب: الوجه ثم الخلف. للطباعة المزدوجة اختر التقليب على الحافة القصيرة وجرب ورقة أولًا.',
    'الدرجات من السجلات الرسمية المرحّلة فقط. الخانات غير المكتملة والمواد غير المحتسبة لا تتحول إلى صفر.',
    'أسماء المسؤولين من بيانات المدرسة ومربي الصف من إعدادات الشهادات. الحقول غير المسجلة والترتيب والتوقيعات تبقى فارغة. القالب العلمي للثاني الثانوي علمي.',
  ]};
}
