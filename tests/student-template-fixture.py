import sys,io,zipfile,json,base64,xml.etree.ElementTree as E
N={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
with zipfile.ZipFile(sys.argv[1]) as z:files={n:z.read(n) for n in z.namelist()}
shared=[]
if 'xl/sharedStrings.xml' in files:shared=[''.join(t.text or '' for t in s.iter('{'+N['s']+'}t')) for s in E.fromstring(files['xl/sharedStrings.xml'])]
root=E.fromstring(files['xl/worksheets/sheet1.xml']);data=root.find('s:sheetData',N)
def value(c):
 v=c.find('s:v',N)
 if c.get('t')=='s':return shared[int(v.text)]
 if c.get('t')=='inlineStr':return ''.join(t.text or '' for t in c.iter('{'+N['s']+'}t'))
 return v.text if v is not None else ''
headers=[value(c) for c in data.find("s:row[@r='1']",N)]
if sys.argv[2]=='inspect':
 filled=[value(c) for r in data if int(r.get('r'))>1 for c in r if value(c)]
 formulas=root.findall('.//s:f',N)
 validations=root.findall('.//s:dataValidation',N)
 print(json.dumps({'headers':headers,'nonemptyDataCells':len(filled),'formulas':len(formulas),'validations':len(validations),'sheetCount':len(E.fromstring(files['xl/workbook.xml']).find('s:sheets',N))},ensure_ascii=True));sys.exit()
row=data.find("s:row[@r='2']",N)
if row is None:row=E.SubElement(data,'{'+N['s']+'}row',{'r':'2'})
for c in list(row):row.remove(c)
values=['101','أمة العليم','موسى','علي','موسى','مولى الدويلة','أنثى','02/12/2006','المكلا','00712345','001234','يمنية','الإسلام','EXT001','','','نشط']
for i,v in enumerate(values):
 if not v:continue
 c=E.SubElement(row,'{'+N['s']+'}c',{'r':chr(65+i)+'2','t':'inlineStr'})
 E.SubElement(E.SubElement(c,'{'+N['s']+'}is'),'{'+N['s']+'}t').text=v
files['xl/worksheets/sheet1.xml']=E.tostring(root,encoding='utf-8',xml_declaration=True)
out=io.BytesIO()
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
 for n,v in files.items():z.writestr(n,v)
print(base64.b64encode(out.getvalue()).decode())
