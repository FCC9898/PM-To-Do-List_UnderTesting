"""Run after desktop/build.py. Requires makensis 3."""
import json, subprocess, tempfile, struct
from pathlib import Path
from zipfile import ZipFile
version=json.loads(Path('desktop/package.json').read_text())['version']
with tempfile.TemporaryDirectory() as temp:
    root=Path(temp)
    with ZipFile('Daylist-Windows-x64.zip') as z:
        assert z.read('Daylist/resources/app/package.json')==Path('desktop/package.json').read_bytes()
        z.extractall(root)
    icon=root/'setup.ico'
    png=Path('public/192.png').read_bytes()
    icon.write_bytes(struct.pack('<HHHBBBBHHII',0,1,1,192,192,0,0,1,32,len(png),22)+png)
    subprocess.run(['makensis','-V2',f'-DVERSION={version}',f'-DPAYLOAD={root}/Daylist',
                    f'-DICON={icon}',f'-DOUTPUT={Path.cwd()}/Daylist-Setup.exe','desktop/setup.nsi'],check=True)
