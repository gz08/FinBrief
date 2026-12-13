# FinBrief 简报与展示

## 本地一体化启动

安装依赖并配置 .env 后，在项目根目录运行 `.\.venv\Scripts\python.exe -m agent_service.local`。访问 http://127.0.0.1:18080/input/ 提交英文原文，http://127.0.0.1:18080/ui/ 查看简报。无需另启旧版界面。18080 仅绑定本机，保存最近一次结果，重启清空。

核实主机指纹后，在独立终端保持 SSH 隧道运行：

    ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:18001:127.0.0.1:8001 -p 10922 YOUR_SSH_USER@10.50.16.28

将 YOUR_SSH_USER 替换为授权用户名。MODEL_API_BASE_URL 指向 http://127.0.0.1:18001，AGENT_RESULT_URL 指向 http://127.0.0.1:18080/result。可用 GET /result 查询，空记录为 204。POST /analyze 接收 text 和可选的 headline、attribute。只接受就绪的 real 模型。默认对全文执行情绪、实体和关系分析。黄金标题需另填原文片段，含 gold 或 XAU 时执行，属性默认 price_up。每次提交会替换上次结果。

## 单独启动展示页

模型侧遵循 [v1 草案](../api_contract.md)，每次 POST /v1/analyze 只返回一项任务。Agent 需保留请求原文，收集各任务完整响应后调用 generate_briefing(text, rows)。收到单项 HTTP 响应时可调用 validate_response(row, http_status) 校验。运行时从项目根目录读取 task_catalog.json，examples.json 仅用于测试。

以下 GET 地址是本地页面额外约定的可选汇总适配层，模型服务没有定义此路由。独立页面自动刷新需要上游提供该地址。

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
