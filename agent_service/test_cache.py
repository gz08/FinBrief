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
            page = workspace.build_page(call,lambda:None,Lock(),failure)
            events = {f.fn.__name__: f.fn for f in page.fns.values() if f.fn}
            def check(row, cached):
                self.assertEqual(row[7]["interactive"], not cached)
                self.assertEqual(row[8]["interactive"], cached)
            def run(fn):
                return list(events[fn](None,"Test article","","price_up",lambda *a,**k:None))[-1]
            check(events["lookup"](None,"Test article"),False)
            check(run("submit"),True)
            self.assertIn("First",events["lookup"](None,"Test  article")[3])
            self.assertIn("First",run("submit")[3])
            self.assertEqual(call.call_count,3)
            self.assertIn("Second",run("regenerate")[3])
            self.assertIn("Second",run("regenerate")[3])
            self.assertEqual(len(cache.history()),1)
            review = events["review"](cache.history()[0][1])
            self.assertIn("Second",review[0])
            self.assertTrue(all(Path(f).stat().st_size for f in review[1:4]))
