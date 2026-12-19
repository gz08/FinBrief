import tempfile
import unittest
from pathlib import Path
from threading import Lock
from unittest.mock import Mock, patch

from . import cache, presentation, workspace
from .test_server import fake_call, fake_compose, skip


class DeskTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        db = patch.object(cache, "DB", self.root/"test.sqlite")
        db.start()
        self.addCleanup(db.stop)
        self.call = Mock(side_effect=fake_call)
        self.health = Mock()

    def execute(self, action, **args):
        request = dict(action=action, **args)
        return list(workspace.dispatch(request, self.root, self.call, self.health, Lock(),
                                       skip, lambda *a, **k: None))[-1]

    def test_demo_is_offline(self):
        with patch.object(workspace, "synthesize") as model:
            report = self.execute("demo")["doc"]
            self.assertEqual(len(report["evidence"]), 6)
            headline = [row for row in report["evidence"][0]["analysis"] if row["task"] == "headline"]
            self.assertEqual({row["result"]["attribute"] for row in headline},
                             set(workspace.CATALOG["headline"]["attributes"]))
            self.assertEqual({row["result"]["attribute"] for row in headline if row["result"]["value"] == "yes"},
                             {"price", "price_up", "price_future", "gold_asset_comparison"})
            self.assertFalse(presentation.invalid_refs(report["sections"], report["evidence"]))
            self.assertFalse(cache.DB.exists())
            self.call.assert_not_called()
            self.health.assert_not_called()
            model.assert_not_called()

    def test_inspect_and_change(self):
        info = self.execute("inspect", text="Gold rises.\nNews.")
        self.assertEqual(info["first"], "Gold rises.")
        with self.assertRaises(ValueError):
            self.execute("analyze", text="New text.", key=info["key"])
        self.call.assert_not_called()
        self.health.assert_not_called()

    def test_upload_boundary(self):
        document = self.root/"a.docx"
        document.touch()
        with self.assertRaises(ValueError):
            workspace._uploaded(document, self.root)
        sub = self.root/("a"*64)
        sub.mkdir()
        path = sub/"paper.pdf"
        path.touch()
        self.assertEqual(workspace._uploaded(path, self.root), str(path.resolve()))

    def test_legacy(self):
        doc = presentation.from_cache("x", dict(source="a", updated="t", table=[], preview="test",
                                                report="<h1>Title &amp; news</h1>"))
        self.assertTrue(doc["legacy"])
        self.assertEqual(doc["sections"][0][1], "Title & news")

    @patch.object(workspace, "compose", side_effect=fake_compose)
    def test_export_failure_keeps_proof(self, compose):
        text = "Gold rises."
        key = self.execute("inspect", text=text)["key"]
        with patch.object(workspace, "export", side_effect=RuntimeError("Export failed")):
            result = self.execute("analyze", text=text, key=key)
        self.assertIn("Export failed", result["warning"])
        self.assertIsNone(cache.read(key))
        attempts = result["doc"]["attempts"]
        self.assertEqual(len(attempts), 12)
        self.assertEqual([attempt["params"]["attribute"] for attempt in attempts
                          if attempt["response"]["task"] == "headline"],
                         list(workspace.CATALOG["headline"]["attributes"]))
        headline = [row for row in result["doc"]["evidence"][0]["analysis"] if row["task"] == "headline"]
        self.assertEqual(len(headline), 9)
        self.assertTrue(all(row["params"]["attribute"] == row["result"]["attribute"] for row in headline))
        self.assertEqual(result["doc"]["sections"][-1][0], "引用待核对")
        for row in compose.call_args.args[0][0]["analysis"]:
            self.assertNotIn("raw_output", row)
            self.assertNotIn("latency_ms", row)

    @patch.object(workspace, "compose", side_effect=fake_compose)
    def test_failed_synthesis(self, compose):
        text = "TRIGGER_TIMEOUT"
        key = self.execute("inspect", text=text)["key"]
        result = self.execute("analyze", text=text, key=key)
        self.assertIn("超时", result["warning"])
        self.assertEqual(result["doc"]["sections"], [])
        self.assertEqual(result["doc"]["evidence"][0]["text"], text)
        self.assertIsNone(cache.read(key))
