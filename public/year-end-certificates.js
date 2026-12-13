// Coordinates are measured on the normalized 2600 × 1839 reference pages.
globalThis.buildYearEndCertificatePreview = function(data) {
  const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ones=['صفر','واحد','اثنان','ثلاثة','أربعة','خمسة','ستة','سبعة','ثمانية','تسعة','عشرة','أحد عشر','اثنا عشر','ثلاثة عشر','أربعة عشر','خمسة عشر','ستة عشر','سبعة عشر','ثمانية عشر','تسعة عشر'];
  const tens=['','','عشرون','ثلاثون','أربعون','خمسون','ستون','سبعون','ثمانون','تسعون'];
  function words(n) {
    if(n===null||!Number.isFinite(n)||n<0||n>9999)return '';
    if(!Number.isInteger(n)){const [whole,decimal]=String(n).split('.');return words(Number(whole))+' فاصلة '+[...decimal].map(d=>ones[Number(d)]).join(' ');}
    if(n<20)return ones[n];
    if(n<100)return (n%10?ones[n%10]+' و':'')+tens[Math.floor(n/10)];
    if(n<1000)return ['','مائة','مائتان','ثلاثمائة','أربعمائة','خمسمائة','ستمائة','سبعمائة','ثمانمائة','تسعمائة'][Math.floor(n/100)]+(n%100?' و'+words(n%100):'');
    const t=Math.floor(n/1000);return (t===1?'ألف':t===2?'ألفان':ones[t]+' آلاف')+(n%1000?' و'+words(n%1000):'');
  }
  const specs={
    '1-6':{hijriYear:[790,380,205],backHijriYear:[850,964,210],surname:[1370, 476, 183],birthPlace:[1010, 478, 153],teacherName:[390, 715, 295],principalName:[390, 1080, 295],backSurname:[1100, 1183, 390],backGeneral:[505, 1425, 340],backAttestation:[1540, 1425, 330],districtSpecialist:[65, 735, 270],districtExamHead:[65, 842, 270],districtEducationDirector:[65, 975, 270],governorateSpecialist:[65, 1237, 270],governorateExamDirector:[65, 1405, 270],governorateEducationDirector:[65, 1600, 270],rows:[770,1634],cols:[[2105,2200],[1712,2100],[1608,1704],[1218,1601],[1112,1208],[715,1103]],
      name:[1680,476,478],birth:[650,478,150],gender:[362,478,155],nationality:[55,478,155],grade:[1525,547,310],section:[1135,547,242],number:[580,547,305],school:[1920,392,430],district:[1920,323,430],governorate:[1915,255,132],year:[1045,380,185],
      total:[1515,1674,226],totalWords:[720,1674,690],result:[1850,1760,320],percent:[1430,1760,270],rank:[720,1760,510],
      back:{school:[1070,689,355],district:[1070,609,420],governorate:[1070,529,420],grade:[1370,770,120],section:[1080,770,90],name:[883,1100,610],year:[1120,964,182]}},
    '7-8':{hijriYear:[800,350,210],backHijriYear:[845,983,205],surname:[1398, 451, 195],birthPlace:[1038, 451, 150],teacherName:[390, 690, 300],principalName:[390, 1065, 300],backSurname:[1103, 1210, 380],backGeneral:[470, 1455, 345],backAttestation:[1535, 1455, 345],districtSpecialist:[60, 710, 270],districtExamHead:[60, 820, 270],districtEducationDirector:[60, 953, 270],governorateSpecialist:[60, 1220, 270],governorateExamDirector:[60, 1400, 270],governorateEducationDirector:[60, 1605, 270],rows:[748,1642],cols:[[2169,2263],[1764,2160],[1658,1752],[1252,1647],[1145,1240],[736,1134]],
      name:[1730,451,490],birth:[662,451,155],gender:[365,451,155],nationality:[56,451,158],grade:[1560,523,332],section:[1165,523,247],number:[597,523,320],school:[1978,363,439],district:[1978,292,439],governorate:[1978,221,121],year:[1065,350,192],
      total:[1550,1685,240],totalWords:[740,1685,705],result:[1900,1772,350],percent:[1470,1772,266],rank:[740,1772,540],
      back:{school:[1055,695,365],district:[1055,610,420],governorate:[1055,526,420],grade:[1368,780,120],section:[1060,780,96],name:[862,1117,615],year:[1110,983,183]}},
    '10':{hijriYear:[795,369,215],backHijriYear:[860,950,215],surname:[1380, 465, 190],birthPlace:[1028, 466, 151],teacherName:[390, 701, 300],principalName:[390, 1060, 300],backSurname:[1115, 1176, 380],backGeneral:[510, 1418, 340],backAttestation:[1540, 1418, 345],districtSpecialist:[70, 720, 270],districtExamHead:[70, 822, 270],districtEducationDirector:[70, 950, 270],governorateSpecialist:[70, 1212, 270],governorateExamDirector:[70, 1378, 270],governorateEducationDirector:[70, 1580, 270],rows:[726,1651],cols:[[2130,2202],[1848,2120],[1760,1832],[1478,1748],[1390,1464],[1107,1378],[1019,1094],[723,1006]],
      name:[1695,465,486],birth:[667,466,147],gender:[375,466,152],nationality:[74,466,152],grade:[1530,534,306],section:[1140,534,235],number:[590,534,300],school:[1930,383,420],district:[1930,314,420],governorate:[1930,243,117],year:[1065,369,187],
      total:[1484,1685,263],totalWords:[725,1685,650],result:[1852,1755,330],percent:[1396,1755,290],rank:[725,1755,495],
      back:{school:[1075,683,351],district:[1075,601,415],governorate:[1075,522,415],grade:[1380,765,112],section:[1090,765,85],name:[900,1089,600],year:[1130,950,184]}},
    '12S':{hijriYear:[840,350,210],backHijriYear:[750,979,205],surname:[1455, 447, 190],birthPlace:[1102, 447, 151],teacherName:[470, 680, 295],principalName:[470, 1033, 295],backSurname:[1032, 1198, 370],backGeneral:[428, 1440, 340],backAttestation:[1450, 1440, 345],districtSpecialist:[145, 700, 270],districtExamHead:[145, 802, 270],districtEducationDirector:[145, 930, 270],governorateSpecialist:[145, 1190, 270],governorateExamDirector:[145, 1358, 270],governorateEducationDirector:[145, 1560, 270],rows:[736,1599],cols:[[2201,2278],[1922,2190],[1834,1907],[1553,1821],[1464,1538],[1184,1451],[1095,1170],[799,1081]],
      name:[1775,447,480],birth:[742,447,147],gender:[455,447,151],nationality:[150,447,155],grade:[1608,516,309],section:[1217,516,237],number:[669,516,300],school:[2007,364,420],district:[2007,295,420],governorate:[2007,225,116],year:[1107,350,174],
      total:[1555,1640,262],totalWords:[799,1640,650],result:[1926,1720,330],percent:[1475,1720,287],rank:[800,1720,487],
      back:{school:[990,701,335],district:[990,620,412],governorate:[990,540,412],grade:[1288,782,120],section:[999,782,87],name:[814,1111,596],year:[1005,979,186]}},
  };
  let fieldBoxes=new Map();
  const labels={name:'اسم الطالب',birth:'تاريخ الميلاد',gender:'الجنس',nationality:'الجنسية',grade:'الصف',section:'الشعبة',number:'الرقم المدرسي',school:'اسم المدرسة',district:'المديرية',governorate:'المحافظة',year:'العام الدراسي',hijriYear:'العام الهجري',surname:'اللقب',birthPlace:'محل الميلاد',teacherName:'مربي الصف',principalName:'مدير المدرسة',total:'المجموع',totalWords:'المجموع كتابة',result:'النتيجة',percent:'النسبة',rank:'الترتيب'};
  Object.assign(labels,{teacher:'مربي الصف',principal:'مدير المدرسة',backSurname:'اللقب',backHijriYear:'العام الهجري',backGeneral:'مدير عام الاختبارات',backAttestation:'مدير المصادقة',districtSpecialist:'مختص المديرية',districtExamHead:'رئيس الاختبارات بالمديرية',districtEducationDirector:'مدير التربية بالمديرية',governorateSpecialist:'مختص المحافظة',governorateExamDirector:'مدير الاختبارات بالمحافظة',governorateEducationDirector:'مدير التربية بالمحافظة'});
  const groupFor=k=>/total|result|percent|rank/i.test(k)?'summary':/teacher|principal|districtSpecialist|districtExam|districtEducation|governorateSpecialist|governorateExam|governorateEducation|General|Attestation/i.test(k)?'official':/school|district$|governorate$|year/i.test(k)?'header':'identity';
  const metadata=(key,label,group,extra='')=>` data-cal-key="${escape(key)}" data-cal-label="${escape(label)}" data-cal-group="${group}"${extra}`;
  const field=(box,value,cls='',meta=null)=>!box||value===undefined||value===null||value===''?'':`<span class="field ${cls} pos-${box.map(n=>Math.round(n*100)).join('-')}"${meta||fieldBoxes.get(box)||metadata('field-'+box.join('-'),cls==='remarks'?'ملاحظات':'خانة إضافية','official')}><span class="${cls==='mark-words'?'word-text':'value-text'}">${escape(value)}</span></span>`;
  const profile=data.school.profile||{};
  let pages='';
  function preparatory(c){
    const student=c.student;
    const cell=(value,active=true)=>value===null||value===undefined||value===''?(active?'غير مدخل':''):escape(value);
    const pf=(name,value)=>value===undefined||value===null||value===''?'':'<span class="field prep-'+name+'"'+metadata('prep-'+name,labels[name]||name,groupFor(name))+'><span class="value-text">'+escape(value)+'</span></span>';
    const prepValue=(r,i,j,value)=>'<span class="prep-cal-value"'+metadata('cell-'+i+'-'+j,r.name+' — '+['المادة','الحصة الأولى','الحصة الثانية','المجموع رقمًا','المجموع كتابةً'][j],'marks',' data-cal-row="'+i+'" data-cal-col="'+j+'" data-cal-subject="'+escape(r.name)+'" data-cal-column="'+['المادة','الحصة الأولى','الحصة الثانية','المجموع رقمًا','المجموع كتابةً'][j]+'"')+'>'+value+'</span>';
    const rows=c.rows.map((r,i)=>'<tr><th scope="row">'+prepValue(r,i,0,escape(r.name))+'</th><td>'+prepValue(r,i,1,cell(r.first,r.active))+'</td><td>'+prepValue(r,i,2,cell(r.second,r.active))+'</td><td>'+prepValue(r,i,3,cell(r.total,r.active))+'</td><td class="prep-words">'+prepValue(r,i,4,r.total===null||r.total===undefined?'':escape(r.totalWords||words(r.total)))+'</td></tr>').join('');
    const table='<table class="prep-marks"><colgroup><col class="prep-subject-col"><col class="prep-term-col"><col class="prep-term-col"><col class="prep-total-col"><col class="prep-words-col"></colgroup><thead><tr><th rowspan="2">المواد الدراسية</th><th rowspan="2">الحصة الأولى<br>من ٥٠</th><th rowspan="2">الحصة الثانية<br>من ٥٠</th><th colspan="2">المجموع من ١٠٠</th></tr><tr><th>رقمًا</th><th>كتابةً</th></tr></thead><tbody>'+rows+'</tbody></table>';
    const identity=pf('name',student.certificateName||student.name)+pf('surname',student.surname)+pf('grade',classLabels.grade(student.grade)||'التمهيدي')+pf('section',classLabels.section(student.section))+pf('year',data.year)+pf('teacher',student.teacherName)+pf('principal',profile.principalName)+pf('total',c.total)+pf('percent',c.percentage)+pf('result',c.result)+pf('rating',c.rating||'')+pf('rank',c.ranking);
    const school='<div class="prep-school"'+metadata('prep-school','بيانات المدرسة','header')+'><div>الجمهورية اليمنية</div><div>وزارة التربية والتعليم</div><div>مكتب وزارة التربية والتعليم</div><div>بمحافظة '+escape(profile.governorate||'')+'</div><div>إدارة التعليم الأهلي والخاص</div><div>مديرية '+escape(String(profile.district||'').replace(/^مديرية\s+/,''))+'</div><strong>'+escape(data.school.name)+'</strong></div>';
    return '<article class="year-end-page" data-template="preparatory" data-side="front"><div class="template-canvas"><img class="template" src="/year-end/preparatory-1.jpg" alt="قالب شهادة التمهيدي"><div class="certificate-values"><div class="prep-year-mask"></div>'+school+identity+table+'</div></div></article>';
  }
  for(const c of data.certificates){
    if(c.template==='preparatory'){pages+=preparatory(c);continue;}
    const spec=specs[c.template];if(!spec)throw new Error('قالب الشهادة غير متاح');
    const student=c.student;
    fieldBoxes=new Map();for(const [key,value]of Object.entries(spec)){if(Array.isArray(value)&&key!=='rows'&&key!=='cols')fieldBoxes.set(value,metadata(key,labels[key]||key,groupFor(key)));}for(const [key,value]of Object.entries(spec.back))fieldBoxes.set(value,metadata('back-'+key,labels[key]||key,groupFor(key)));
    let front=field(spec.name,student.certificateName||student.name,'student-name')+field(spec.birth,student.birthDate,'date')+field(spec.gender,student.gender==='male'?'ذكر':student.gender==='female'?'أنثى':'')+field(spec.nationality,student.nationality)+field(spec.grade,classLabels.grade(student.grade),'small')+field(spec.section,classLabels.section(student.section))+field(spec.number,student.schoolNumber||student.fileNumber)+field(spec.school,data.school.name,'school-name')+field(spec.district,profile.district,'small')+field(spec.governorate,profile.governorate,'small')+field(spec.year,data.year,'small year')+field(spec.hijriYear,data.hijriYear,'small year hijri-year');
    const step=(spec.rows[1]-spec.rows[0])/c.rows.length;
    c.rows.forEach((r,i)=>{
      const y=spec.rows[0]+step*(i+.5);
      const values=[r.first,r.firstWords??words(r.first),r.second,r.secondWords??words(r.second),r.total,r.totalWords??words(r.total),r.twenty,r.twentyWords??words(r.twenty)];
      spec.cols.forEach(([left,right],j)=>{front+=field([left,y,right-left],values[j],j%2?'mark-words':'mark',metadata('cell-'+i+'-'+j,r.name+' — '+['الفصل الأول رقمًا','الفصل الأول كتابةً','الفصل الثاني رقمًا','الفصل الثاني كتابةً','المجموع رقمًا','المجموع كتابةً','20% رقمًا','20% كتابةً'][j],'marks',' data-cal-row="'+i+'" data-cal-col="'+j+'" data-cal-subject="'+escape(r.name)+'" data-cal-column="'+['الفصل الأول رقمًا','الفصل الأول كتابةً','الفصل الثاني رقمًا','الفصل الثاني كتابةً','المجموع رقمًا','المجموع كتابةً','20% رقمًا','20% كتابةً'][j]+'"'));});
    });
    front+=field(spec.total,c.total,'mark')+field(spec.totalWords,c.totalWords??words(c.total),'mark-words')+field(spec.result,c.result)+field(spec.percent,c.percentage===null?'':c.percentage+'٪')+field(spec.rank,c.ranking);
    front+=field(spec.surname,student.surname,'identity')+field(spec.birthPlace,student.birthPlace,'identity')+field(spec.teacherName,student.teacherName,'official')+field(spec.principalName,profile.principalName,'official');
    for(const key of ['districtSpecialist','districtExamHead','districtEducationDirector','governorateSpecialist','governorateExamDirector','governorateEducationDirector'])front+=field(spec[key],profile[key],'official');
    const notes=c.annotations||{};front+=field([spec.teacherName[0],spec.teacherName[1]+60,spec.teacherName[2]],notes.teacherRemarks,'remarks')+field([spec.principalName[0],spec.principalName[1]+60,spec.principalName[2]],notes.principalRemarks,'remarks')+field([spec.principalName[0],spec.principalName[1]+430,spec.principalName[2]],notes.guardianRemarks,'remarks')+field([spec.principalName[0]+5,spec.principalName[1]-105,90],notes.attendanceDays,'attendance');
    const back=field(spec.back.school,data.school.name,'school-name')+field(spec.back.district,profile.district)+field(spec.back.governorate,profile.governorate)+field(spec.back.grade,String(student.gradeKey).replace('S',' علمي').replace('L',' أدبي'),'small')+field(spec.back.section,classLabels.section(student.section))+field(spec.back.name,student.certificateName||student.name,'student-name')+field(spec.backSurname,student.surname,'identity')+field(spec.backGeneral,profile.generalExamDirector,'official')+field(spec.backAttestation,profile.attestationDirector,'official')+field(spec.back.year,data.year,'small year')+field(spec.backHijriYear,data.hijriYear,'small year hijri-year');
    for(const [index,contents] of [[1,front],[2,back]])pages+=`<article class="year-end-page" data-template="${escape(c.template)}" data-side="${index===1?'front':'back'}"><div class="page-note">${escape(data.archived?(c.complete?'نسخة من الأرشيف':'أرشيف — بيانات ناقصة'):(c.complete?'مسودة للمراجعة':'مسودة — الدرجات غير مكتملة'))} · ${escape(student.name)} · ${index===1?'وجه':'خلف'}</div><div class="template-canvas"><img class="template" src="/year-end/${escape(c.template)}-${index}.jpg" alt="قالب الشهادة"><div class="certificate-values">${contents}</div></div></article>`;
  }
  return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>شهادات نهاية العام — وجه وخلف</title><link rel="stylesheet" href="/year-end-certificates.css"></head><body class="certificate-data-only">'+pages+'</body></html>';
};
// Use predefined classes, not inline style attributes, under the strict CSP.
globalThis.fitYearEndFields=function(doc){
  for(const field of doc.querySelectorAll('.year-end-page .field:not(.mark-words):not(.remarks)')){
    const text=field.querySelector('.value-text');if(!text)continue;
    const available=field.getBoundingClientRect().width-2;
    const width=text.getBoundingClientRect().width;
    if(width>available&&available>0)field.classList.add('fit-'+Math.max(1,Math.floor(available/width*100)));
  }
};
