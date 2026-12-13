import os
import requests
import gradio as gr
from .briefing import TASKS, normalize, describe, generate_briefing


def run(cache=None, retry=False):
    url = os.getenv("AGENT_RESULT_URL", "").strip()
    try:
        if not url:
            raise RuntimeError("未收到数据 · 请在 .env 配置 AGENT_RESULT_URL 后重启")
        response = requests.get(url, timeout=(3, 6))
        if response.status_code == 204:
            raise RuntimeError("上游暂未返回数据")
        if response.status_code != 200:
            raise RuntimeError(f"未收到数据 · 上游 HTTP {response.status_code}")
        payload = response.json()
        if not isinstance(payload, dict):
            raise ValueError
        text = payload.get("text") or ""
        if not isinstance(text, str):
            raise ValueError
        rows = payload.get("results", [])
        records = normalize(rows)
        table = [[TASKS[r["task"]], r.get("mode", "—"), describe(r)] for r in records]
    except (ValueError, TypeError, KeyError):
        message = "接口数据格式异常，请核对 text 和 results 字段"
    except requests.RequestException:
        message = "未收到数据 · 无法连接 Agent 接口或请求超时"
    except RuntimeError as exc:
        message = str(exc)
    else:
        status = f"已收到 {len(rows)} 个维度的记录"
        if any(r["mode"] == "mock" for r in rows):
            status += " · 含 Mock 模拟数据"
        if not text.strip() or not any(r["status"] == "success" for r in rows):
            reason = "未收到原文" if not text.strip() else "未收到成功的分析结果"
            yield status + " · " + reason, text, table, "暂未生成简报", cache
            return
        key = (text, [(r["mode"] if "mode" in r else None, r["status"], r["result"]) for r in records])
        if not retry and cache and cache[0] == key:
            yield status, text, table, cache[1], cache
            return
        yield status, text, table, "正在生成金融简报…", cache
        report = generate_briefing(text, rows)
        yield status, text, table, report, (key, report)
        return
    yield message, "", [], "暂无简报", cache


def retry_report(cache):
    yield from run(cache, True)


def build():
    with gr.Blocks(title="FinBrief", analytics_enabled=False) as demo:
        gr.Markdown("# FinBrief · 金融简报")
        status = gr.Markdown("正在读取 Agent 接口…")
        text = gr.Textbox(label="英文原文", interactive=False, lines=3)
        table = gr.Dataframe(headers=["分析维度", "来源", "分析结果"], datatype="str",
                             interactive=False, wrap=True, label="四维分析")
        gr.Markdown("## 金融简报")
        report = gr.Markdown()
        gr.Markdown("页面每 10 秒检查一次。新原文和分析结果会自动发送给 DeepSeek 生成简报。")
        button = gr.Button("重新读取并生成简报")
        state = gr.State(None)
        outputs = [status, text, table, report, state]
        options = dict(inputs=[state], outputs=outputs, concurrency_id="brief", concurrency_limit=1)
        demo.load(run, **options)
        gr.Timer(10).tick(run, show_progress="hidden", **options)
        button.click(retry_report, **options)
    return demo


if __name__ == "__main__":
    build().launch(server_name="127.0.0.1", share=False)
