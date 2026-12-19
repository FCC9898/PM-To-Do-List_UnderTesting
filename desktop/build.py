"""Run from project root after npm install --prefix desktop. Give verified runtime ZIP path as argument."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import sys,hashlib,struct,tempfile,subprocess
def build(runtime,output,sign):
 if hashlib.sha256(runtime.read_bytes()).hexdigest()!='995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3':raise ValueError('Unexpected Electron runtime')
 with ZipFile(runtime) as src,tempfile.TemporaryDirectory() as tmp:
  d=Path(tmp)
  src.extract('electron.exe',d)
  png=Path('public/192.png').read_bytes()
  (d/'daylist.ico').write_bytes(struct.pack('<HHHBBBBHHII',0,1,1,192,192,0,0,1,32,len(png),22)+png)
  subprocess.run(['node',str(Path('desktop/brand.mjs').resolve())],cwd=d,check=True)
  sign(d/'Daylist.exe')
  with ZipFile(output,'w',ZIP_DEFLATED,compresslevel=6) as out:
   for item in src.namelist():
    if item not in ['electron.exe','resources/default_app.asar']:
     out.writestr('Daylist/'+item,src.read(item))
   out.write(d/'Daylist.exe','Daylist/Daylist.exe')
   for f in [*Path('desktop').glob('*.cjs'),Path('desktop/package.json')]:
    out.write(f,'Daylist/resources/app/'+f.name)
   for f in Path('public').glob('*'):
    if not f.name.startswith('.') and f.name!='sw.js':
     out.write(f,'Daylist/resources/app/'+str(f))
   for f in ['Lucide-LICENSE','Windows.txt','Daylist-Example.xlsx']:
    out.write(f,'Daylist/'+f)

if __name__=='__main__':
 build(Path(sys.argv[1]),Path('Daylist-Windows-x64.zip'),lambda _:None)
