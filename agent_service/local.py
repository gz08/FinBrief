"""Single-user local Agent and read-only report page."""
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
from .ui import build

BASE = os.environ["MODEL_API_BASE_URL"].rstrip("/")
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


def submit(text, title, attribute):
    try:
        rows = analyze(Article(text=text, headline=title, attribute=attribute))["results"]
        return "已汇总 · " + " / ".join(TASKS[r["task"]] + " " + r["status"] for r in rows)
    except HTTPException as exc:
        return exc.detail


def create_app():
    with gr.Blocks(analytics_enabled=False) as form:
        gr.Markdown("# FinBrief · 提交分析\n提交后在 [简报页面](/ui/) 查看结果。打开简报页会将原文和有效分析结果发送至 DeepSeek。")
        text = gr.Textbox(label="英文原文（含标题）", lines=5)
        title = gr.Textbox(label="黄金新闻标题（可选，原样摘自上文）")
        attr = gr.Dropdown(list(CATALOG["headline"]["attributes"]), value="price_up", label="黄金标题属性")
        button = gr.Button("调用真实模型", variant="primary")
        button.click(submit, [text, title, attr], gr.Markdown())
    gr.mount_gradio_app(app, form, path="/input")
    return gr.mount_gradio_app(app, build(), path="/ui")


if __name__ == "__main__":
    uvicorn.run(create_app(), host="127.0.0.1", port=urlsplit(os.environ["AGENT_RESULT_URL"]).port or 18080)
