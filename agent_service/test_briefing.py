import json
from pathlib import Path
import unittest
from .briefing import validate_response, describe
from unittest.mock import patch
import requests
from .ui import run


@patch.dict("os.environ", AGENT_RESULT_URL="http://localhost/latest", LLM_API_KEY="test")
@patch("agent_service.ui.requests.get")
@patch("agent_service.briefing.requests.post")
class Tests(unittest.TestCase):
    def test_flow(self, post, get):
        get.return_value.status_code = 200
        get.return_value.json.return_value = dict(text="Revenue rose.", results=[
            dict(task="sentiment", mode="mock", status="success", result=dict(label="positive"),
                 raw_output="positive", latency_ms=0, error=None)])
        post.return_value.status_code = 200
        post.return_value.json.return_value = {"choices": [{
            "finish_reason": "stop", "message": {"content": '{"summary":"收入增加","observation":"待核实"}'}}]}
        status, text, table, report, state = list(run())[-1]
        self.assertEqual(text, "Revenue rose.")
        self.assertEqual(table[1][-1], "positive")
        self.assertIn("收入增加", report)
        list(run(state))
        post.assert_called_once()
        get.side_effect = requests.Timeout
        self.assertEqual(list(run(state))[0][1:3], ("", []))

    def test_empty(self, post, get):
        get.return_value.status_code = 204
        self.assertIn("暂未", list(run())[0][0])
        post.assert_not_called()

    def test_timeout(self, post, get):
        get.return_value.status_code = 200
        get.return_value.json.return_value = dict(text="News", results=[
            dict(task="ner", mode="real", status="success", result=dict(entities=[]),
                 raw_output="None", latency_ms=1, error=None)])
        post.side_effect = requests.Timeout
        _, _, table, report, _ = list(run())[-1]
        self.assertIn("未提取", table[2][-1])
        self.assertIn("超时", report)


class ContractTests(unittest.TestCase):
    def test_examples(self):
        path = Path(__file__).resolve().parents[1] / "examples.json"
        for case in json.loads(path.read_text(encoding="utf-8-sig"))["cases"]:
            with self.subTest(case=case["id"]):
                row = case["response"]
                validate_response(row, case["http_status"])
                self.assertTrue(describe(row))
                with self.assertRaises(ValueError):
                    validate_response(row, 404)
                if row["status"] == "success":
                    with self.assertRaises(ValueError):
                        validate_response(dict(row, result={"label": "unknown"}))
