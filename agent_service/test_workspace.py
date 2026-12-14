import unittest
from threading import Lock
from unittest.mock import patch
from fastapi import HTTPException
from .workspace import process, recover
from unittest.mock import Mock


class RecoveryTests(unittest.TestCase):
    error = dict(status="error", error=dict(code="output_parse_error"))

    def test_possessive(self):
        text = "World Gold Council’s report"
        ok = dict(status="success", result=dict(entities=[dict(text="World Gold Council")]))
        call = Mock(side_effect=[self.error, ok])
        span, row, note = recover(call, "ner", text)[0]
        self.assertEqual((span, row), (text, ok))
        call.assert_called_with("ner", "World Gold Council ’s report", {})

    def test_partial_failure(self):
        text = "Revenue rose. " * 18
        ok = dict(status="success", result=dict(triples=[]))
        call = Mock(side_effect=[self.error, ok, self.error])
        rows = recover(call, "finred", text)
        self.assertEqual("".join(x[0] for x in rows), text)
        self.assertEqual([x[1]["status"] for x in rows], ["success", "error"])

    def test_no_retry_for_timeout(self):
        call = Mock(return_value=dict(status="error", error=dict(code="timeout")))
        recover(call, "finred", "News. " * 200)
        call.assert_called_once()


class EmptyInputs(unittest.TestCase):
    def check(self, path, text, title):
        def health():
            raise HTTPException(503, "reached model")
        return list(process(path, text, title, "price_up", None, health,
                            Lock(), None, None))[-1][0]

    @patch("agent_service.workspace.extract", return_value=[("page", "Gold rises")])
    def test_file(self, extract):
        for title in (None, "Gold rises"):
            self.assertEqual(self.check("test.pdf", None, title), "reached model")

    def test_text(self):
        self.assertEqual(self.check(None, "News", None), "reached model")

    def test_empty(self):
        self.assertIn("请上传", self.check(None, None, None))
