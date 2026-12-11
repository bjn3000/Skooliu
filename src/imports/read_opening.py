import sys,json,base64,io,zipfile,xml.etree.ElementTree as ET,re
NS={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main','r':'http://schemas.openxmlformats.org/package/2006/relationships'}
def fail(s): raise ValueError(s)
try:
 raw=base64.b64decode(sys.stdin.read(),validate=True)
 if len(raw)>2*1024*1024: fail('الملف أكبر من 2 ميغابايت')
 z=zipfile.ZipFile(io.BytesIO(raw)); info=z.infolist()
 if len(info)>150 or sum(x.file_size for x in info)>8*1024*1024: fail('حجم محتوى الملف أكبر من المسموح')
 if any(x.flag_bits&1 or 'vbaproject' in x.filename.lower() or 'externallinks/' in x.filename.lower() for x in info): fail('القالب لا يقبل وحدات ماكرو أو روابط خارجية')
 def xml(path):
  b=z.read(path)
  if b'<!DOCTYPE' in b or b'<!ENTITY' in b: fail('بنية الملف غير مسموحة')
  return ET.fromstring(b)
 wb=xml('xl/workbook.xml'); sheets=wb.find('s:sheets',NS); sheet=next((s for s in sheets if s.attrib.get('name')=='الأرصدة'),None)
 if sheet is None: fail('استخدم قالب النظام: ورقة الأرصدة غير موجودة')
 rid=sheet.attrib.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id')
 rel=next((r for r in xml('xl/_rels/workbook.xml.rels') if r.attrib.get('Id')==rid),None)
 if rel is None or rel.attrib.get('TargetMode')=='External': fail('ورقة غير صحيحة')
 target=rel.attrib['Target']; path=target.lstrip('/') if target.startswith('/') else 'xl/'+target
 if '..' in path: fail('مسار غير صحيح')
 shared=[]
 if 'xl/sharedStrings.xml' in z.namelist():
  shared=[''.join(t.text or '' for t in si.iter('{'+NS['s']+'}t')) for si in xml('xl/sharedStrings.xml')]
 rows=[]; header=False
 for row in xml(path).findall('s:sheetData/s:row',NS):
  num=int(row.attrib['r']); cells={}
  for c in row:
   ref=c.attrib.get('r',''); col=re.sub('[0-9]','',ref)
   if c.find('s:f',NS) is not None: fail('الصف '+str(num)+': الصيغ غير مقبولة، أدخل القيم فقط')
   v=c.find('s:v',NS); text=v.text if v is not None else ''
   if c.attrib.get('t')=='s': text=shared[int(text)]
   elif c.attrib.get('t')=='inlineStr': text=''.join(t.text or '' for t in c.iter('{'+NS['s']+'}t'))
   elif c.attrib.get('t') in ['e','b']: fail('قيمة غير صحيحة في الصف '+str(num))
   if text and col not in ['A','B','C','D']: fail('أعمدة زائدة في ورقة الأرصدة')
   cells[col]=text or ''
  vals=[cells.get(k,'').strip() for k in ['A','B','C','D']]
  if num==1:
   if vals!=['رقم الحساب','مدين','دائن','البيان']: fail('عناوين القالب غير مطابقة')
   header=True
  elif any(vals): rows.append({'row':num,'code':vals[0],'debit':vals[1] or '0','credit':vals[2] or '0','memo':vals[3]})
 if not header: fail('عناوين القالب غير موجودة')
 if not 2<=len(rows)<=100: fail('أدخل من سطرين إلى 100 سطر')
 print(json.dumps({'rows':rows},ensure_ascii=False))
except Exception as e:
 print(json.dumps({'error':str(e) if isinstance(e,ValueError) else 'تعذر قراءة الملف؛ استخدم قالب XLSX المحدد'},ensure_ascii=False));sys.exit(1)
