# FinBrief

FinBrief 是一个大语言模型课程项目。应用接收英文金融短文本，调用基于 Qwen3-8B 和 QLoRA Adapter 的专业模型提取结构化信息，再通过 DeepSeek 生成中文金融简报。

| 任务 | 输出 |
| --- | --- |
| `headline` | 黄金新闻标题的指定属性，如 `price_up` |
| `sentiment` | 正向、中性或负向标签 |
| `ner` | 人名、组织和地名 |
| `finred` | 主体、关系和客体组成的三元组 |

## 快速开始

在仓库根目录打开 PowerShell，安装依赖并创建本地配置。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r agent_service/requirements.txt
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

在 `.env` 填写 `LLM_API_KEY`。模板已设置 `LLM_API_BASE_URL` 和 `LLM_MODEL`，可根据 API 配置调整。将实际密钥保存在本机。

| 配置 | 默认值与用途 |
| --- | --- |
| `MODEL_API_BASE_URL` | `http://127.0.0.1:18001`，模型服务地址 |
| `AGENT_RESULT_URL` | `http://127.0.0.1:18080/result`，最新汇总结果地址 |

通过 SSH 转发访问模型时，在单独的终端将本地 `18001` 转发到服务器的 `127.0.0.1:8001`，并保持会话打开。连接方式见[应用端说明](agent_service/README.md)。启动前先确认模型已就绪。

```powershell
Invoke-RestMethod 'http://127.0.0.1:18001/health'
```

一体化应用要求健康接口返回 `status: ok`、`mode: real`、`model_ready: true` 和 `contract_version: v1`。确认后启动应用。

```powershell
.\.venv\Scripts\python.exe -m agent_service.local
```

1. 打开[分析输入页](http://127.0.0.1:18080/input/)，提交英文原文。情绪、实体和关系分析默认使用全文。
2. 如需分析黄金标题，从原文原样摘录标题并选择属性。标题包含 `gold` 或匹配 `XAU` 时才执行该项，默认属性为 `price_up`；不适用时记录为 `not_applicable`。
3. 打开[简报页](http://127.0.0.1:18080/ui/)查看四维结果和中文简报。页面每 10 秒读取一次汇总结果，有原文且至少一项成功时，页面会将原文和分析结果发送给配置的 LLM 生成简报。

当前一体化应用仅监听本机，内存中保留最近一次汇总结果，重启后清空。

## 接口与测试

| 接口 | 用途 |
| --- | --- |
| 本地 `POST /analyze` | 接收 `text` 和可选的 `headline`、`attribute`，执行并汇总适用任务 |
| 本地 `GET /result` | 返回 `text` 和 `results`，无记录时返回 HTTP 204 |
| 模型 `GET /health` | 返回模型服务状态和接口版本 |
| 模型 `POST /v1/analyze` | 按 `task`、`text`、`params` 执行单项任务 |

查看[模型接口草案](api_contract.md)、[任务清单](task_catalog.json)和[请求及响应样例](examples.json)。开发分工与里程碑见[开发计划](FinBrief_Development_Plan.md)。

运行应用端离线测试：

```powershell
.\.venv\Scripts\python.exe -m unittest agent_service.test_briefing
```
