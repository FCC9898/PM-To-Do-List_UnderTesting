"""Verify NSIS non-solid zlib blocks against every Windows payload file."""
import hashlib,struct,zlib,zipfile
from pathlib import Path
data=Path('Daylist-Setup.exe').read_bytes()
assert zlib.crc32(data[512:-4])==struct.unpack_from('<I',data,len(data)-4)[0]
offset=data.index(b'NullsoftInst')-8
assert struct.unpack_from('<I',data,offset+24)[0]==len(data)-offset
offset+=28
hashes=set()
while offset<len(data)-4:
    size=struct.unpack_from('<I',data,offset)[0]
    offset+=4
    block=data[offset:offset+(size&0x7fffffff)]
    offset+=len(block)
    if size>>31:
        block=zlib.decompress(block,-15)
    hashes.add(hashlib.sha256(block).digest())
assert offset==len(data)-4
with zipfile.ZipFile('Daylist-Windows-x64.zip') as archive:
    files=[name for name in archive.namelist() if not name.endswith('/')]
    for name in files:
        assert hashlib.sha256(archive.read(name)).digest() in hashes,name
    print('NSIS CRC and payload verified',len(files))
