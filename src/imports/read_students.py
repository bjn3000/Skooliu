import sys,json,base64,io,zipfile,xml.etree.ElementTree as E,re,posixpath,datetime
N={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
def fail(msg):raise ValueError(msg)
try:
 raw=base64.b64decode(sys.stdin.read(),validate=True)
 if len(raw)>3*1024*1024:fail('الملف أكبر من 3 ميغابايت')
 z=zipfile.ZipFile(io.BytesIO(raw));infos=z.infolist()
 if len(infos)>300 or sum(i.file_size for i in infos)>30*1024*1024:fail('محتوى الملف أكبر من المسموح')
 if any(i.flag_bits&1 or 'vbaproject' in i.filename.lower() or 'externallinks/' in i.filename.lower() for i in infos):fail('لا تقبل ملفات ماكرو أو روابط خارجية')
 def xml(path):
  data=z.read(path)
  if b'<!DOCTYPE' in data or b'<!ENTITY' in data:fail('بنية XML غير مسموحة')
  return E.fromstring(data)
 wb=xml('xl/workbook.xml');ss=[]
 if 'xl/sharedStrings.xml' in z.namelist():ss=[''.join(t.text or '' for t in si.iter('{'+N['s']+'}t')) for si in xml('xl/sharedStrings.xml')]
 sheets=list(wb.find('s:sheets',N));chosen=next((s for s in sheets if s.get('name')=='بيانات الطلاب'),None)
 if chosen is None:
  if len(sheets)!=1:fail('اختر ملفًا بورقة واحدة أو سمّ ورقة الاستيراد بيانات الطلاب')
  chosen=sheets[0]
 rid=chosen.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id');rel=next(r for r in xml('xl/_rels/workbook.xml.rels') if r.get('Id')==rid)
 if rel.get('TargetMode')=='External':fail('ورقة خارجية غير مقبولة')
 path=rel.get('Target');path=path.lstrip('/') if path.startswith('/') else posixpath.normpath('xl/'+path)
 if not path.startswith('xl/worksheets/'):fail('مسار ورقة غير صحيح')
 headers={};rows=[];unknown=set()
 for r in xml(path).findall('s:sheetData/s:row',N):
  num=int(r.get('r'));values={}
  for c in r:
   col=re.sub('[0-9]','',c.get('r',''));v=c.find('s:v',N);v=v.text if v is not None else ''
   if c.find('s:f',N) is not None:fail('الصف '+str(num)+': الصيغ غير مقبولة؛ استخدم القيم فقط')
   if c.get('t')=='s':v=ss[int(v)]
   elif c.get('t')=='inlineStr':v=''.join(t.text or '' for t in c.iter('{'+N['s']+'}t'))
   elif c.get('t')=='e':fail('خلية خطأ في الصف '+str(num))
   if v:values[col]=v.strip()
  if num==1:
   headers=values
   if len(set(headers.values()))!=len(headers):fail('أسماء أعمدة مكررة')
   continue
  if not values:continue
  row={'sourceRow':num,'cells':{headers.get(k,'عمود '+k):v for k,v in values.items()}}
  if 'تاريخ الميلاد' in row['cells'] and re.match(r'^\d+(?:\.0+)?$',row['cells']['تاريخ الميلاد']):
   epoch=datetime.date(1904,1,1) if wb.find('s:workbookPr',N) is not None and wb.find('s:workbookPr',N).get('date1904')=='1' else datetime.date(1899,12,30)
   row['cells']['تاريخ الميلاد']=(epoch+datetime.timedelta(days=int(float(row['cells']['تاريخ الميلاد'])))).isoformat()
  rows.append(row)
 if not headers or not rows:fail('الملف بلا بيانات')
 if len(rows)>5000:fail('الحد الأقصى 5000 طالب لكل ملف')
 print(json.dumps({'rows':rows,'headers':list(headers.values()),'sheet':chosen.get('name')},ensure_ascii=True))
except Exception as e:
 print(json.dumps({'error':str(e) if isinstance(e,ValueError) else 'تعذر قراءة ملف الطلاب'},ensure_ascii=True));sys.exit(1)
