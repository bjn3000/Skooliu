import test from 'node:test';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';import {homedir} from 'node:os';import {join} from 'node:path';import {openDatabase} from '../src/core/database.mjs';import {provisionPlatformOwner,createSchool} from '../src/modules/organization.mjs';import {initializeChart} from '../src/modules/accounts.mjs';import {previewOpeningImport} from '../src/modules/opening-import.mjs';
const python=process.env.MYSCHOOLS_PYTHON||join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe');
function file(mode='good'){return execFileSync(python,['-c',`import zipfile,io,base64,sys,xml.etree.ElementTree as ET
z=zipfile.ZipFile('templates/opening-balances.xlsx');out=io.BytesIO(); mode=sys.argv[1]
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as w:
 for i in z.infolist():
  b=z.read(i.filename)
  if i.filename=='xl/worksheets/sheet1.xml':
   root=ET.fromstring(b);ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';data=root.find('{'+ns+'}sheetData');head='<row r="1">'+''.join('<c r="'+c+'1" t="inlineStr"><is><t>'+v+'</t></is></c>' for c,v in zip('ABCD',['رقم الحساب','مدين','دائن','البيان']))+'</row>'
   code='999' if mode=='unknown' else '1121'
   formula='<f>1+1</f>' if mode=='formula' else ''
   rows='<row r="2"><c r="A2" t="inlineStr"><is><t>'+code+'</t></is></c><c r="B2">'+formula+'<v>100.25</v></c></row><row r="3"><c r="A3" t="inlineStr"><is><t>31</t></is></c><c r="C3"><v>100.25</v></c></row>'
   root.remove(data);root.append(ET.fromstring('<sheetData xmlns="'+ns+'">'+head+rows+'</sheetData>'));b=ET.tostring(root)
  w.writestr(i.filename,b)
print(base64.b64encode(out.getvalue()).decode())`,mode],{cwd:new URL('../',import.meta.url),encoding:'utf8'}).trim();}
test('Excel template imports as preview only, maps codes, rejects formulas and unknown accounts',async t=>{const db=openDatabase();t.after(()=>db.close());const owner=provisionPlatformOwner(db,'Owner'),school=createSchool(db,owner,{name:'A'});initializeChart(db,owner,school);const preview=await previewOpeningImport(db,owner,school,file());assert.equal(preview.balanced,true);assert.equal(preview.lines[0].debit,10025);assert.equal(db.prepare('SELECT count(*) n FROM opening_entries').get().n,0);await assert.rejects(()=>previewOpeningImport(db,owner,school,file('unknown')));await assert.rejects(()=>previewOpeningImport(db,owner,school,file('formula')));await assert.rejects(()=>previewOpeningImport(db,owner,school,'not a zip'));});
