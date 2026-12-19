"""Single-user local Agent and document workspace."""
import os
import re
from threading import Lock
from urllib.parse import urlsplit

import gradio as gr
import requests
import uvicorn
from fastapi import FastAPI, HTTPException, Response
from pydantic import BaseModel, ConfigDict

from .briefing import TASKS, CATALOG, validate_response
from fastapi.responses import RedirectResponse
from .workspace import build_page
from . import cache, presentation
from fastapi.staticfiles import StaticFiles

BASE = os.getenv("MODEL_API_BASE_URL", "http://127.0.0.1:18001").rstrip("/")
app = FastAPI(title="FinBrief Agent")
latest = None
lock = Lock()


class Article(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str
    headline: str = ""
    attribute: str = "price_up"


def health():
    try:
        response = requests.get(BASE + "/health", timeout=5)
        data = response.json()
        if (response.status_code == 200 and isinstance(data, dict)
                and data.get("mode") == "real" and data.get("model_ready") is True
                and data.get("status") == "ok" and data.get("contract_version") == "v1"):
            return data
    except (requests.RequestException, ValueError):
        pass
    raise HTTPException(503, "真实模型未就绪，请检查 SSH 隧道和 /health")


def failure(task, code, message, status="error"):
    return dict(task=task, mode="real", status=status, result=None,
                latency_ms=0, raw_output=None, error=dict(code=code, message=message))


def call(task, text, params):
    try:
        response = requests.post(BASE + "/v1/analyze", timeout=(5, 90),
                                 json=dict(task=task, text=text, params=params))
        row = response.json()
        validate_response(row, response.status_code)
        if row["task"] != task or row["mode"] != "real":
            raise ValueError
        if task == "headline" and row["status"] == "success" and row["result"]["attribute"] != params["attribute"]:
            raise ValueError
        return row
    except requests.Timeout:
        return failure(task, "timeout", "模型请求超时")
    except ValueError:
        return failure(task, "invalid_response", "响应不符合 v1 契约")
    except requests.RequestException:
        return failure(task, "connection_error", "连接模型失败")


@app.get("/result")
def result():
    snapshot = latest
    return snapshot if snapshot is not None else Response(status_code=204)


@app.post("/analyze")
def analyze(article: Article):
    global latest
    title = article.headline.strip()
    if not article.text.strip() or title not in article.text:
        raise HTTPException(400, "请提供英文原文，标题必须是原文中的连续片段")
    if article.attribute not in CATALOG["headline"]["attributes"]:
        raise HTTPException(400, "标题属性无效")
    with lock:
        latest = None
        health()
        rows = []
        for task in TASKS:
            if task != "headline":
                rows.append(call(task, article.text, {}))
            elif title and re.search(r"\bgold\b|\bXAU", title, re.I):
                rows.append(call(task, title, {"attribute": article.attribute}))
            else:
                rows.append(failure(task, "task_not_applicable", "未提供黄金标题", "not_applicable"))
        latest = {"text": article.text, "results": rows}
        return latest


@app.get("/")
@app.get("/ui/")
def home():
    return RedirectResponse("/input/")


@app.get("/market/headlines")
def market_headlines():
    from .market_news import headlines
    return headlines()


@app.get("/entity/lookup")
def entity_lookup(name: str, language: str = "zh"):
    from .entity_lookup import lookup
    name = name.strip()
    if not name or len(name) > 160 or language not in ("zh", "en"):
        raise HTTPException(400, "实体名称或语言无效")
    try:
        return lookup(name, language)
    except (requests.RequestException, ValueError, KeyError):
        return {"status": "unavailable"}


@app.get("/downloads/{key}/{kind}")
def download(key: str, kind: str):
    types = {"pdf": "application/pdf", "json": "application/json",
             "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"}
    if kind not in types or not re.fullmatch(r"demo|[a-f0-9]{64}", key):
        raise HTTPException(404, "找不到导出文件")
    if key == "demo":
        body = presentation.demo_download(kind)
    else:
        body = cache.download(key, kind)
    if body is None:
        raise HTTPException(404, "记录已失效，请刷新历史记录")
    name = "FinBrief-demo" if key == "demo" else "FinBrief"
    return Response(body, media_type=types[kind], headers={
        "Content-Disposition": f'attachment; filename="{name}.{kind}"',
        "Cache-Control": "no-store",
    })


def create_app():
    app.mount("/finbrief-assets", StaticFiles(directory=presentation.ASSETS), name="finbrief-assets")
    return gr.mount_gradio_app(app, build_page(call, health, lock, failure), path="/input")


if __name__ == "__main__":
    uvicorn.run(create_app(), host="127.0.0.1", port=urlsplit(os.getenv("AGENT_RESULT_URL", "")).port or 18080)
