"""Build signed Windows artifacts in isolation. Explicit mode required."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import sys
from zipfile import ZipFile
from build import build, sha256_file
from setup import package

def run(*cmd, **kwargs):
    return subprocess.run(cmd, check=True, **kwargs)

def development(directory, offline=False):
    import dev_identity as identity
    identity.check_private()
    identity.check()
    key=identity.KEY
    cert=directory/'Daylist-TEST-ONLY.crt'
    cert.write_bytes(identity.CERT.read_bytes())
    tsa=os.getenv('DAYLIST_TIMESTAMP_URL','http://timestamp.digicert.com')
    if not offline and not re.fullmatch(r'https?://[^\s]+',tsa):
        raise ValueError('Invalid timestamp URL')
    der = run('openssl','x509','-in',cert,'-outform','DER',stdout=subprocess.PIPE).stdout
    fingerprint = hashlib.sha256(der).hexdigest()
    def verify(path):
        res=run('osslsigncode','verify','-CAfile',cert,'-require-leaf-hash','sha256:'+fingerprint,'-in',path,
                stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,timeout=120)
        if not offline and not re.search(r'^Timestamp Server Signature verification:\s*ok\s*$',res.stdout,re.I|re.M):
            raise RuntimeError('Missing timestamp in development signature')
    def sign(path):
        signed = path.parent/('signed-'+path.name)
        run('osslsigncode','sign','-h','sha256','-certs',cert,'-key',key,
            '-readpass','-',*([] if offline else ['-ts',tsa]),'-in',path,'-out',signed,
            input=identity.password()+b'\n',timeout=120)
        verify(signed)
        signed.replace(path)
    return sign,verify,fingerprint

def windows(mode):
    thumb = os.getenv('DAYLIST_CERT_SHA1','').replace(' ','').upper()
    tsa = os.getenv('DAYLIST_TIMESTAMP_URL','')
    if not re.fullmatch('[A-F0-9]{40}',thumb) or not re.fullmatch(r'https?://[^\s]+',tsa):
        raise ValueError('Set DAYLIST_CERT_SHA1 and DAYLIST_TIMESTAMP_URL for '+mode)
    if os.name!='nt':
        raise OSError('Company and commercial signing require a Windows signing host')
    store = os.getenv('DAYLIST_STORE','CurrentUser')
    if store not in ('CurrentUser','LocalMachine'):
        raise ValueError('Unknown Windows certificate store')
    def verify(path):
        run('signtool','verify','/pa','/tw','/v',path,timeout=120)
        run('powershell.exe','-NoProfile','-NonInteractive','-Command',
            "$s=Get-AuthenticodeSignature -LiteralPath $env:DAYLIST_VERIFY_FILE; "
            "if ($s.Status -ne 'Valid' -or $s.SignerCertificate.Thumbprint -ne $env:EXPECTED_SIGNER "
            "-or !$s.TimeStamperCertificate -or $s.SignerCertificate.Issuer -eq $s.SignerCertificate.Subject) {exit 1}",
            env=dict(os.environ,DAYLIST_VERIFY_FILE=str(path.resolve()),EXPECTED_SIGNER=thumb),timeout=120)
    def sign(path):
        run('signtool','sign','/s','My',*(['/sm'] if store=='LocalMachine' else []),
            '/sha1',thumb,'/fd','SHA256','/tr',tsa,'/td','SHA256',path,timeout=120)
        verify(path)
    return sign,verify,thumb

def publish_installer(target):
    """Promote a verified release without copying directly over the live EXE."""
    root=target.parent.parent
    exe=root/'Daylist-Setup.exe'
    version=json.loads((target/'release.json').read_text(encoding='utf-8'))['version']
    if not re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?',version):
        raise ValueError('Invalid installer version')
    versioned=root/f'Daylist-Setup-{version}.exe'
    lines=(target/'SHA256SUMS.txt').read_text(encoding='ascii').splitlines()
    hashes=[line.split('  ')[0] for line in lines if line.endswith('  '+exe.name)]
    if len(hashes)!=1 or not re.fullmatch('[0-9a-f]{64}',hashes[0]):
        raise ValueError('Missing or ambiguous installer checksum')
    with tempfile.TemporaryDirectory(dir=root) as tmp:
        # Prepare both names independently so overwriting one cannot alter the other.
        stage=Path(tmp)
        pending=[]
        for dest in (versioned,exe):
            staged=stage/dest.name
            shutil.copyfile(target/exe.name,staged)
            if sha256_file(staged)!=hashes[0]:
                raise ValueError('Installer checksum mismatch')
            staged_sum=staged.with_suffix('.sha256')
            staged_sum.write_text(hashes[0]+'  '+dest.name+'\n',encoding='ascii')
            pending.extend([staged_sum,staged])
        # Replace the fixed EXE last. A locked installer must not leave mixed versions.
        changed=[]
        try:
            for staged in pending:
                dest=root/staged.name
                previous=stage/('previous-'+dest.name)
                if dest.exists():
                    shutil.copyfile(dest,previous)
                staged.replace(dest)
                changed.append((dest,previous))
        except OSError:
            for dest,previous in reversed(changed):
                if previous.exists():
                    previous.replace(dest)
                else:
                    dest.unlink()
            raise
    return versioned

def release(args):
    if args.offline and args.mode!='dev':
        raise ValueError('Offline signing is limited to development')
    version=json.loads(Path('desktop/package.json').read_text())['version']
    base=Path('releases').resolve()
    base.mkdir(exist_ok=True)
    target=base/(f'{version}-{args.mode}'+('-offline' if args.offline else ''))
    if target.exists():
        raise FileExistsError(f'Archive the previous build first: {target}')
    with tempfile.TemporaryDirectory(dir=base) as stage, tempfile.TemporaryDirectory() as tmp:
        temp=Path(tmp)
        out=Path(stage)/'artifacts'
        out.mkdir()
        sign,verify,identity=development(out,args.offline) if args.mode=='dev' else windows(args.mode)
        archive=out/'Daylist-Windows-x64.zip'
        installer=out/'Daylist-Setup.exe'
        build(args.runtime,archive,sign)
        with ZipFile(archive) as z:
            verify(Path(z.extract('Daylist/Daylist.exe',temp)))
        package(archive,installer)
        run(sys.executable,Path('tests/setup.py').resolve(),cwd=out)
        sign(installer)
        run(sys.executable,Path('tests/setup.py').resolve(),'--signed',cwd=out)
        (out/'release.json').write_text(json.dumps(dict(version=version,mode=args.mode,
            certificateFingerprint=identity,timestamped=not args.offline),indent=2))
        lines=[sha256_file(f)+'  '+f.name for f in sorted(out.iterdir())]
        (out/'SHA256SUMS.txt').write_text('\n'.join(lines)+'\n',encoding='ascii')
        out.rename(target)
    versioned=publish_installer(target)
    print('Installer:',versioned)
    print('Verified:',target)
    print('Updated:',base.parent/'Daylist-Setup.exe')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('mode',choices=('dev','company','commercial'))
    parser.add_argument('runtime',type=Path)
    parser.add_argument('--offline',action='store_true',help='Explicitly omit timestamp for local dev builds only')
    release(parser.parse_args())
