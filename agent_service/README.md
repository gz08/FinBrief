# FinBrief 简报与展示

在项目根目录用 PowerShell 执行，已有环境可跳过前两行。仅在没有 .env 时复制模板。

    py -3.10 -m venv .venv
    .\.venv\Scripts\python.exe -m pip install -r agent_service/requirements.txt
    if (!(Test-Path .env)) { Copy-Item .env.example .env }
    notepad .env
    .\.venv\Scripts\python.exe -m agent_service.ui

在 .env 配置 LLM_API_KEY 和 AGENT_RESULT_URL，保存后重启。后者是上游 Agent 提供的最新汇总结果完整 GET 地址，不能填 Jupyter、SSH 或单任务 POST /v1/analyze 的地址。

建议上游无数据时返回 HTTP 204，有数据时返回 HTTP 200 和 JSON 对象。text 为英文原文，results 为开发方案 4.4 中响应对象的数组。每个维度最多一项，跳过用 not_applicable。仅收到原文或仅收到结果时展示已收到的部分。至少一项成功且有原文时生成简报。

打开终端显示的本地网址。每 10 秒读取一次，当前页面缓存最近一次生成结果。刷新浏览器、重启或手动重新生成可能再次计费。仅连接可信且允许向 DeepSeek 发送数据的上游。

离线测试运行 .\.venv\Scripts\python.exe -m unittest agent_service.test_briefing
