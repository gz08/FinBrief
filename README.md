# FinBrief

FinBrief 是一个大语言模型课程项目。工作台接收英文金融原文、文字版 PDF 和 DOCX，调用基于 Qwen3-8B 和 QLoRA Adapter 的专业模型提取结构化信息，再通过 DeepSeek 生成可回查证据的中文金融简报。

![冰银工作台 · 离线示例](docs/screenshots/report.jpg)

[导入文档](docs/screenshots/welcome.jpg) · [四维分析](docs/screenshots/analysis.jpg) · [关系图谱](docs/screenshots/graph.jpg) · [界面设计与验证](UI_REFERENCE_IMPLEMENTATION.md)

| 任务 | 输出 |
| --- | --- |
| `headline` | 黄金新闻标题的指定属性，如 `price_up` |
| `sentiment` | 正向、中性或负向标签 |
| `ner` | 人名、组织和地名 |
| `finred` | 主体、关系和客体组成的三元组 |

## 快速开始

在仓库根目录打开 PowerShell，推荐 Python 3.12。只体验离线示例时运行前三行，然后打开[离线示例](http://127.0.0.1:18080/input/?demo=1)，无需密钥或学校 GPU。Windows 上安装依赖后也可双击 `Start-FinBrief.cmd`。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r agent_service/requirements.txt
.\.venv\Scripts\python.exe -m agent_service.local
```

## 连接真实模型

停止离线预览服务，在仓库根目录创建配置。

```powershell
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

本地界面提供[研究工作台](http://127.0.0.1:18080/input/)、[跨文档研究概览](http://127.0.0.1:18080/input/#overview)、[黄金市场概览](http://127.0.0.1:18080/input/#markets)和[历史记录](http://127.0.0.1:18080/input/#history)。打开市场页时，浏览器从波兰央行更新日价，本机服务读取 FXStreet 和 Gold-Eagle 的公开 RSS。页面可见时每 15 分钟检查更新，失败时保留已获取的数据。[查看统计口径与界面截图](UI_REFERENCE_IMPLEMENTATION.md)。

1. 在[研究工作台](http://127.0.0.1:18080/input/)上传文档或粘贴原文。可手动摘录含 gold 或 XAU 的黄金标题，留空时尝试识别首行。
2. 点击“检查材料”在本地查重。命中缓存时可以直接打开原报告。继续生成或重新生成会向学校模型与 DeepSeek 发送材料，可能产生费用。
3. 点击简报内 S1 等编号定位原文，在四维分析和关系图谱查看实体和有向关系。支持 PDF、Word、JSON 导出。旧地址 `/ui/` 自动跳转。

应用仅供本机单用户使用。工作台报告和原文保存在本机 SQLite，重启后仍可读取。独立的兼容接口 `/analyze` 与 `/result` 只保留最近一次接口汇总，重启清空。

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
.\.venv\Scripts\python.exe -m unittest discover -s agent_service -t . -v
```
