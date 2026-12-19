import os
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'desktop'))
import release
import dev_identity
import io
from types import SimpleNamespace

class Signing(unittest.TestCase):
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
                self.assertEqual(run.call_args_list[1].args,('signtool','verify','/pa','/tw','/v',path))
                self.assertEqual(run.call_args_list[2].kwargs['env']['EXPECTED_SIGNER'],thumb)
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

if __name__=='__main__':
    unittest.main()
