import os
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'desktop'))
import release
import dev_identity
import io
import tempfile
from types import SimpleNamespace

class Signing(unittest.TestCase):
    def test_publish_installer_and_preserve_previous_on_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            target=root/'releases'/'1.22.0-dev'
            target.mkdir(parents=True)
            exe=root/'Daylist-Setup.exe'
            checksum=root/'Daylist-Setup.sha256'
            source=target/exe.name
            manifest=target/'SHA256SUMS.txt'
            metadata=target/'release.json'
            metadata.write_text('{"version":"1.22.0"}')
            source.write_bytes(b'first')
            manifest.write_text(release.sha256_file(source)+'  '+exe.name+'\n')
            release.publish_installer(target)
            self.assertEqual(exe.read_bytes(),b'first')
            original=checksum.read_bytes()
            self.assertEqual(original,manifest.read_bytes())
            first=root/'Daylist-Setup-1.22.0.exe'
            self.assertEqual(first.read_bytes(),b'first')
            target=target.rename(root/'releases'/'1.23.0-dev')
            (target/'release.json').write_text('{"version":"1.23.0"}')
            source=target/exe.name
            manifest=target/'SHA256SUMS.txt'
            second=root/'Daylist-Setup-1.23.0.exe'
            source.write_bytes(b'next')
            with self.assertRaises(ValueError):
                release.publish_installer(target)
            self.assertEqual(exe.read_bytes(),b'first')
            manifest.write_text(release.sha256_file(source)+'  '+exe.name+'\n')
            replace=Path.replace
            def locked(path,destination):
                if destination==exe:
                    raise PermissionError('busy')
                return replace(path,destination)
            with patch.object(Path,'replace',locked), self.assertRaises(PermissionError):
                release.publish_installer(target)
            self.assertFalse(second.exists())
            self.assertFalse(second.with_suffix('.sha256').exists())
            self.assertEqual(checksum.read_bytes(),original)
            self.assertEqual(exe.read_bytes(),b'first')
            release.publish_installer(target)
            self.assertEqual(first.read_bytes(),b'first')
            self.assertEqual(second.read_bytes(),b'next')
            self.assertEqual(second.with_suffix('.sha256').read_text(),release.sha256_file(source)+'  '+second.name+'\n')
            self.assertEqual(exe.read_bytes(),b'next')
            self.assertEqual(checksum.read_bytes(),manifest.read_bytes())

    def test_missing_timestamp_is_not_success(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(dev_identity,'check'),patch.object(dev_identity,'check_private'),patch.object(release,'run') as run:
            cert=Path(tmp)/'dummy.crt'
            cert.write_bytes(b'test')
            run.return_value=SimpleNamespace(stdout=b'der')
            with patch.object(dev_identity,'CERT',cert):
                _,verify,_=release.development(Path(tmp))
            for text in ['Timestamp is not available', 'Timestamp Server Signature verification: failed','Countersignature missing']:
                run.return_value=SimpleNamespace(stdout=text)
                with self.assertRaises(RuntimeError):
                    verify('mock.exe')
            run.return_value=SimpleNamespace(stdout='Timestamp Server Signature verification: ok')
            verify('mock.exe')

    def test_missing_settings_stop_release(self):
        with patch.dict(os.environ,{},clear=True):
            for mode in ['commercial','company']:
                with self.assertRaises(ValueError):
                    release.windows(mode)

    def test_sign_and_verify_both_modes(self):
        path=Path('day test.exe').resolve()
        thumb='A'*40
        for mode in ['company','commercial']:
            with patch.dict(os.environ,DAYLIST_CERT_SHA1=thumb,DAYLIST_TIMESTAMP_URL='https://example.org/time',DAYLIST_STORE='LocalMachine'),patch.object(release.os,'name','nt'),patch.object(release,'run') as run:
                sign,_,_=release.windows(mode)
                sign(path)
                self.assertEqual(run.call_args_list[0].args,('signtool','sign','/s','My','/sm','/sha1',thumb,'/fd','SHA256','/tr','https://example.org/time','/td','SHA256',path))
                self.assertEqual(run.call_args_list[0].kwargs.get('timeout'),120)
                self.assertEqual(run.call_args_list[1].args,('signtool','verify','/pa','/tw','/v',path))
                self.assertEqual(run.call_args_list[1].kwargs.get('timeout'),120)
                self.assertEqual(run.call_args_list[2].kwargs['env']['EXPECTED_SIGNER'],thumb)
                self.assertEqual(run.call_args_list[2].kwargs.get('timeout'),120)
                run.side_effect=RuntimeError('timestamp failure')
                with self.assertRaises(RuntimeError):
                    sign(path)

    def test_warning_and_expiry(self):
        for expired,soon in [(False,False),(False,True),(True,True)]:
            def result(cmd, **kwargs):
                return SimpleNamespace(returncode=int('-checkend' in cmd and
                    (expired if cmd[-1]=='0' else soon)))
            with patch.object(dev_identity.subprocess,'run',side_effect=result),patch('sys.stderr',new_callable=io.StringIO) as err:
                if expired:
                    with self.assertRaises(RuntimeError):
                        dev_identity.check()
                else:
                    dev_identity.check()
                    self.assertEqual('90' in err.getvalue(),soon)

    def test_formal_signing_cannot_disable_timestamp(self):
        for mode in ['company','commercial']:
            with self.assertRaises(ValueError):
                release.release(SimpleNamespace(mode=mode,offline=True))

    def test_dev_init_cleans_up_on_keychain_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            home=Path(tmp)/'signing'
            key=home/'development.key'
            cert=home/'development.crt'
            def fake_openssl(cmd,**kwargs):
                Path(cmd[cmd.index('-keyout')+1]).write_bytes(b'-----BEGIN ENCRYPTED PRIVATE KEY-----\nfake')
                Path(cmd[cmd.index('-out')+1]).write_bytes(b'fake-cert')
            with patch.object(dev_identity,'HOME',home),patch.object(dev_identity,'KEY',key),patch.object(dev_identity,'CERT',cert), \
                 patch.object(dev_identity.subprocess,'run',side_effect=fake_openssl), \
                 patch.object(dev_identity,'password',side_effect=RuntimeError('keychain failed')):
                with self.assertRaises(RuntimeError):
                    dev_identity.init()
            self.assertEqual(list(home.iterdir()),[])

    def test_check_private_validates_key_and_permissions(self):
        with tempfile.TemporaryDirectory() as tmp:
            home=Path(tmp)/'signing'
            home.mkdir(mode=0o700)
            key=home/'development.key'
            with patch.object(dev_identity,'HOME',home),patch.object(dev_identity,'KEY',key):
                with self.assertRaises(FileNotFoundError):
                    dev_identity.check_private()
                key.write_bytes(b'secret')
                os.chmod(key,0o644)
                with self.assertRaises(PermissionError):
                    dev_identity.check_private()
                os.chmod(key,0o600)
                dev_identity.check_private()

if __name__=='__main__':
    unittest.main()
