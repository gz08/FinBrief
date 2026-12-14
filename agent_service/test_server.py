"""Browser-test fixture. Local only, no real inference, no persistent history."""
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Lock
from unittest.mock import patch

import gradio as gr
import requests
import uvicorn
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from . import cache, presentation, workspace


def fake_call(task, text, params):
    result = {"headline": {"attribute": params.get("attribute"), "value": "yes"},
              "ner": {"entities": []}, "finred": {"triples": []},
              "sentiment": {"label": "neutral"}}[task]
    return dict(task=task, status="success", result=result, mode="mock",
                error=None, latency_ms=0, raw_output="Mock")


def fake_compose(evidence):
    if "TRIGGER_TIMEOUT" in evidence[0]["text"]:
        raise RuntimeError("测试综合超时")
    return ["隔离测试报告 [Mock]", "来源 [S1] <b>原文</b>", "未提供", "无", "未知来源 [S999]"]


def skip(task, code, message, status):
    return dict(task=task, mode="mock", status=status, result=None, error=dict(code=code, message=message))


if __name__ == "__main__":
    with TemporaryDirectory() as folder, patch.object(cache, "DB", Path(folder)/"fake.db"), \
            patch.object(workspace, "compose", fake_compose), \
            patch.object(workspace, "synthesize", side_effect=AssertionError("LLM forbidden")), \
            patch.object(requests, "post", side_effect=AssertionError("HTTP POST forbidden")):
        app = FastAPI()
        app.mount("/finbrief-assets", StaticFiles(directory=presentation.ASSETS))
        page = workspace.build_page(fake_call, lambda: None, Lock(), skip)
        gr.mount_gradio_app(app, page, path="/input")
        uvicorn.run(app, host="127.0.0.1", port=18197)
