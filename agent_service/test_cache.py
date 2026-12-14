import tempfile
import unittest
from pathlib import Path
from threading import Lock
from unittest.mock import Mock, patch

from . import cache, workspace
from .local import failure


class CacheTests(unittest.TestCase):
    def test_cycle(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(
                cache, "DB", Path(folder)/"test.db"), patch.object(
                workspace, "compose", side_effect=[["First",*workspace.HEADS],
                ["Second",*workspace.HEADS],RuntimeError("test failure")]):
            call = Mock(side_effect=lambda t,*args: dict(task=t,status="success",result={
                "ner":{"entities":[]},"finred":{"triples":[]},"sentiment":{"label":"neutral"}}[t]))
            def run(action, **kw):
                req = {"action":action, "text":"Test article", **kw}
                return list(workspace.dispatch(req, folder, call, lambda:None, Lock(),
                                               failure, lambda *a,**k:None))[-1]
            check = run("inspect")
            key = check["key"]
            self.assertIsNone(check["saved"])
            self.assertEqual(run("analyze",key=key)["doc"]["heading"], "First")
            hit = run("inspect", text="Test  article")
            self.assertEqual(hit["key"], key)
            self.assertIsNotNone(hit["saved"])
            self.assertEqual(run("analyze", key=key)["doc"]["heading"], "First")
            self.assertEqual(call.call_count,3)
            new = run("regenerate", key=key, previous=hit["saved"]["updated"])
            self.assertEqual(new["doc"]["heading"], "Second")
            failed = run("regenerate", key=key, previous=new["doc"]["updated"])
            self.assertIn("test failure", failed["warning"])
            self.assertEqual(failed["doc"]["heading"], "Second")
            self.assertEqual(len(cache.history()),1)
            self.assertEqual(run("open",key=run("history")["items"][0][1])["doc"]["heading"],"Second")
            self.assertEqual(call.call_count,9)
            for ext in ("pdf","docx","json"):
                self.assertTrue(cache.download(key,ext))
            with patch.object(tempfile, "mkdtemp", return_value=folder):
                review = cache.load(key)
            self.assertIn("Second",review[3])
            self.assertTrue(all(Path(f).stat().st_size for f in review[4:]))
