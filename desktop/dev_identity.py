"""Persistent, local-only macOS signing identity for the Windows test build."""
import ctypes as c
from datetime import datetime, timezone
from pathlib import Path
import os
import secrets
import subprocess
import sys

HOME = Path.home()/'Library'/'Application Support'/'DaylistSigning'
KEY = HOME/'development.key'
CERT = HOME/'development.crt'
SERVICE = b'Daylist.Windows.DevSigning'
ACCOUNT = b'Daylist Development'
WARNING_SECONDS = 90*86400

def password(new=None):
    # Keep the passphrase out of argv, disk, logs and inherited environment.
    if sys.platform != 'darwin':
        raise RuntimeError('Development identity requires the macOS signing host')
    lib=c.CDLL('/System/Library/Frameworks/Security.framework/Security')
    lib.SecKeychainAddGenericPassword.argtypes=[
        c.c_void_p,c.c_uint32,c.c_char_p,c.c_uint32,c.c_char_p,
        c.c_uint32,c.c_char_p,c.c_void_p]
    lib.SecKeychainAddGenericPassword.restype=c.c_int32
    lib.SecKeychainFindGenericPassword.argtypes=[
        c.c_void_p,c.c_uint32,c.c_char_p,c.c_uint32,c.c_char_p,
        c.POINTER(c.c_uint32),c.POINTER(c.c_void_p),c.c_void_p]
    lib.SecKeychainFindGenericPassword.restype=c.c_int32
    lib.SecKeychainItemFreeContent.argtypes=[c.c_void_p,c.c_void_p]
    lib.SecKeychainItemFreeContent.restype=c.c_int32
    args=(None,len(SERVICE),SERVICE,len(ACCOUNT),ACCOUNT)
    if new is not None:
        status=lib.SecKeychainAddGenericPassword(*args,len(new),new,None)
        if status:
            raise RuntimeError(f'Cannot create Keychain entry ({status}), no overwrite attempted')
        return
    length=c.c_uint32()
    buf=c.c_void_p()
    status=lib.SecKeychainFindGenericPassword(*args,c.byref(length),c.byref(buf),None)
    if status:
        raise RuntimeError(f'Daylist Keychain entry unavailable ({status})')
    try:
        return c.string_at(buf,length.value)
    finally:
        lib.SecKeychainItemFreeContent(None,buf)

def check_private():
    if HOME.is_symlink() or not HOME.is_dir():
        raise PermissionError('Signing directory missing or invalid')
    home_stat=HOME.stat()
    if home_stat.st_uid!=os.getuid() or home_stat.st_mode&0o077:
        raise PermissionError('Signing directory must be private')
    if KEY.is_symlink() or not KEY.is_file():
        raise FileNotFoundError('Signing private key missing or invalid')
    key_stat=KEY.stat()
    if key_stat.st_uid!=os.getuid() or key_stat.st_mode&0o077:
        raise PermissionError('Signing private key must be private')

def init():
    HOME.mkdir(mode=0o700,exist_ok=True)
    if HOME.is_symlink() or HOME.stat().st_uid!=os.getuid() or HOME.stat().st_mode&0o077:
        raise PermissionError('Signing directory must be private')
    if KEY.exists() or CERT.exists():
        raise FileExistsError('Refusing to replace existing identity')
    secret=secrets.token_urlsafe(48).encode()
    now=datetime.now(timezone.utc)
    try:
        end=now.replace(year=now.year+10)
    except ValueError:
        end=now.replace(year=now.year+10,day=28)
    tmp_key=KEY.with_suffix('.key.tmp')
    tmp_cert=CERT.with_suffix('.crt.tmp')
    previous=os.umask(0o077)
    try:
        subprocess.run(['openssl','req','-new','-x509','-newkey','rsa:3072','-sha256',
            '-passout','stdin','-days',str((end-now).days),'-subj','/CN=Daylist Development TEST ONLY',
            '-addext','basicConstraints=critical,CA:FALSE','-addext','keyUsage=critical,digitalSignature',
            '-addext','extendedKeyUsage=codeSigning','-keyout',tmp_key,'-out',tmp_cert],
            input=secret+b'\n',check=True)
        if not tmp_key.read_bytes().startswith(b'-----BEGIN ENCRYPTED PRIVATE KEY-----'):
            raise RuntimeError('Expected encrypted PKCS8')
        password(secret)
        tmp_key.replace(KEY)
        tmp_cert.replace(CERT)
    except Exception:
        for p in (tmp_key,tmp_cert):
            try:
                p.unlink(missing_ok=True)
            except OSError:
                pass
        raise
    finally:
        os.umask(previous)

def check():
    subprocess.run(['openssl','x509','-in',CERT,'-noout','-dates','-sha256','-fingerprint'],check=True)
    def expires(seconds):
        return subprocess.run(['openssl','x509','-in',CERT,'-noout','-checkend',str(seconds)],
                              stdout=subprocess.DEVNULL).returncode!=0
    if expires(0):
        raise RuntimeError('開發憑證已過期，停止簽署。')
    if expires(WARNING_SECONDS):
        print('警告：Daylist 開發憑證將於 90 天內到期，請安排換證。',file=sys.stderr)

if __name__=='__main__':
    if sys.argv[1:]==['init']:
        init()
    check_private()
    check()
