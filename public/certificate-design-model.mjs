export const fonts=['Segoe UI','Tahoma','Arial','Traditional Arabic','Times New Roman'];
export const parts={ministry:{label:'الترويسة الرسمية',selector:'.ministry',size:8},school:{label:'اسم المدرسة',selector:'.brand h1',size:12},logo:{label:'شعار المدرسة',selector:'.logo',size:18},title:{label:'عنوان الشهادة',selector:'.title h2',size:16},period:{label:'الشهر والعام',selector:'.period',size:11},student:{label:'بيانات الطالب',selector:'.student',size:11},table:{label:'جدول الدرجات',selector:'table',size:9},summary:{label:'المجموع والنتيجة',selector:'.summary',size:12},notes:{label:'الملاحظات والتوقيعات',selector:'.notes',size:10},principal:{label:'الوكيل والختم',selector:'.principal',size:10},footer:{label:'تذييل المنصة',selector:'footer',size:7}};
export function cleanDesign(input={}){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['parts'].includes(k)))throw Error('تصميم غير صحيح');
 const p=input.parts||{};if(typeof p!=='object'||Array.isArray(p))throw Error('عناصر التصميم غير صحيحة');const result={parts:{}};
 for(const [key,v] of Object.entries(p)){if(!Object.hasOwn(parts,key)||!v||typeof v!=='object'||Array.isArray(v))throw Error('عنصر تصميم غير معروف');const out={};for(const [k,value] of Object.entries(v)){
  if(k==='font'){if(!fonts.includes(value))throw Error('اختر خطًا من القائمة');out[k]=value;}
  else if(k==='color'){if(typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value))throw Error('لون غير صحيح');out[k]=value;}
  else if(k==='align'){if(!['right','center','left'].includes(value))throw Error('محاذاة غير صحيحة');out[k]=value;}
  else if(k==='bold'){if(typeof value!=='boolean')throw Error('وزن خط غير صحيح');out[k]=value;}
  else if(['size','x','y','width'].includes(k)){const min=k==='size'?6:k==='width'?8:-20,max=k==='size'?32:k==='width'?30:20;if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max||(k==='width'&&key!=='logo'))throw Error('أبعاد التصميم خارج الحدود');out[k]=Math.round(value*10)/10;}
  else throw Error('خاصية تصميم غير معروفة');
 }result.parts[key]=out;}return result;
}
export function designCss(input){const design=cleanDesign(input),rules=[];
 for(const [key,p] of Object.entries(design.parts)){const selector='.certificate '+parts[key].selector,style=[];
  if(p.font)style.push('font-family:"'+p.font+'",Tahoma,sans-serif!important');if(p.size)style.push('font-size:'+p.size+'px!important');if(p.color)style.push('color:'+p.color+'!important');if(p.align)style.push('text-align:'+p.align+'!important');if(p.bold!==undefined)style.push('font-weight:'+(p.bold?700:400)+'!important');
  if(style.length)rules.push(selector+','+selector+' *{'+style.join(';')+'}');
  const placement=[];if(p.x!==undefined||p.y!==undefined)placement.push('transform:translate('+(p.x||0)+'mm,'+(p.y||0)+'mm)');if(p.width)placement.push('width:'+p.width+'mm!important;height:'+p.width+'mm!important');if(placement.length)rules.push(selector+'{'+placement.join(';')+'}');
 }return rules.join('\n');
}
