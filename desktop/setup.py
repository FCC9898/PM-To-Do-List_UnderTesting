"""Run after desktop/build.py. Requires makensis 3."""
import os, json, subprocess, tempfile, struct
from pathlib import Path
from zipfile import ZipFile
def package(archive,output):
    version=json.loads(Path('desktop/package.json').read_text())['version']
    with tempfile.TemporaryDirectory() as temp:
        root=Path(temp)
        with ZipFile(archive) as z:
            if z.read('Daylist/resources/app/package.json')!=Path('desktop/package.json').read_bytes():raise ValueError('Version mismatch')
            z.extractall(root)
        icon=root/'setup.ico'
        png=Path('public/192.png').read_bytes()
        icon.write_bytes(struct.pack('<HHHBBBBHHII',0,1,1,192,192,0,0,1,32,len(png),22)+png)
        flag='/' if os.name=='nt' else '-'
        subprocess.run(['makensis',flag+'V2',f'{flag}DVERSION={version}',f'{flag}DPAYLOAD={root / "Daylist"}',
                        f'{flag}DICON={icon}',f'{flag}DOUTPUT={output.resolve()}','desktop/setup.nsi'],check=True)

if __name__=='__main__':
    package(Path('Daylist-Windows-x64.zip'),Path('Daylist-Setup.exe'))
