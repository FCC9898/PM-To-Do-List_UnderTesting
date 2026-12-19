"""Verify NSIS non-solid zlib blocks against every Windows payload file."""
import hashlib,struct,sys,zlib,zipfile
from pathlib import Path
require_signed='--signed' in sys.argv[1:]
data=Path('Daylist-Setup.exe').read_bytes()
if not __debug__: raise RuntimeError('Payload checks require assertions')
offset=data.index(b'NullsoftInst')-8
end=offset+struct.unpack_from('<I',data,offset+24)[0]
if require_signed:
    assert end!=len(data),'Expected Authenticode signature'
if end!=len(data):
    # Authenticode appends an aligned WIN_CERTIFICATE after the NSIS archive.
    optional=struct.unpack_from('<I',data,60)[0]+24
    directory=optional+(112 if struct.unpack_from('<H',data,optional)[0]==523 else 96)
    start,length=struct.unpack_from('<II',data,directory+32)
    assert start==(end+7)//8*8 and start+length==len(data) and length>0
    assert data[end:start]==b'\x00'*(start-end),'Unexpected alignment padding'
    data=data[:end]
assert zlib.crc32(data[512:-4])==struct.unpack_from('<I',data,len(data)-4)[0]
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
