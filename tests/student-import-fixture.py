import io,zipfile,base64,sys
from xml.sax.saxutils import escape
headers=['رقم الطالب','اسم الطالب الكامل','العنوان','هاتف1','الجنس']
values=['101','أحمد محمد علي','المكلا','00712345','ذكر']
rows=''
for n,data in enumerate([headers,values],1):
 rows+='<row r="'+str(n)+'">'+''.join('<c r="'+chr(65+i)+str(n)+'" t="inlineStr"><is><t>'+escape(v)+'</t></is></c>' for i,v in enumerate(data))+'</row>'
if len(sys.argv)>1 and sys.argv[1]=='formula':rows=rows.replace('<is><t>101</t></is>','<f>1+100</f><v>101</v>')
b=io.BytesIO()
with zipfile.ZipFile(b,'w',zipfile.ZIP_DEFLATED) as z:
 z.writestr('xl/workbook.xml','<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="بيانات الطلاب" sheetId="1" r:id="rId1"/></sheets></workbook>')
 z.writestr('xl/_rels/workbook.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet"/></Relationships>')
 z.writestr('xl/worksheets/sheet1.xml','<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+rows+'</sheetData></worksheet>')
print(base64.b64encode(b.getvalue()).decode())
