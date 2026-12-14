from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

from . import cache


class HistoryTest(TestCase):
    def test_version_and_atomic_delete(self):
        with TemporaryDirectory() as folder, patch.object(cache, "DB", Path(folder)/"db"):
            path = Path(folder)/"sample"
            path.write_bytes(b"test")
            for key in ("a","b","c"):
                cache.save(key,key,("ok",[],"","report",path,path),"","")
            versions = {r["key"]:r["version"] for r in cache.library()}
            cache.save("b","b",("ok",[],"","changed",path,path),"","")
            with self.assertRaises(ValueError):
                cache.remove_reports({"a":versions["a"],"b":versions["b"]})
            self.assertEqual(len(cache.history()),3)
            cache.remove_reports({k:versions[k] for k in ("a","c")})
            self.assertEqual(cache.read("b")["report"],"changed")
            self.assertEqual(len(cache.history()),1)
