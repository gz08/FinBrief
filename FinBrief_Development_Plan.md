# FinBrief 应用开发方案与双方协作协议

第 9 组｜大语言模型课程期末项目｜2026-12-13

**状态：模型微调与全量 Test 已完成，转入应用开发。本文是待执行的开发方案，不代表服务已经部署。**

**分工：A（模型侧，钱宇翀）；B（Agent 侧，组员）。** 其他组员的工作按实际团队分工记录，本文仅约定这两个开发模块的责任。

## 1. 项目定位与范围

项目名称：**FinBrief：基于四维金融信息理解与 Agent 协同的智能金融简报生成系统**。

目标用户：金融研究人员、金融资讯整理人员。针对阅读金融短文本后需要识别市场信息、情绪、主体和关系，并整理成简报的工作，提供辅助信息处理工具。该用户场景为当前项目设计假设，不宣称已经完成用户访谈或生产部署。

最终 Demo：用户输入一段短金融文本（可包含原始标题和正文），Agent 选择适用的分析工具，调用自主微调的金融模型，取得结构化结果，再由通用 LLM API 结合原文生成一份可阅读的金融简报。用户可以查看四维分析结果和最终简报。

| 分析维度 | 专业模型能力 | 能力边界 |
|---|---|---|
| 市场动态感知（Market Awareness） | Headline | 黄金新闻标题的指定属性判断，不是通用市场事件预测 |
| 金融情绪研判（Sentiment Assessment） | Sentiment | 金融文本的情感分类，不是投资建议或风险评级 |
| 关键主体识别（Entity Identification） | NER | 训练标签范围内的命名实体识别 |
| 金融关联解析（Relationship Analysis） | FinRED | 训练标签范围内的关系抽取，不是任意因果推理 |

四个维度是业务分析框架，底层是同一个 Qwen3-8B + QLoRA Adapter，不是四个模型。根据文本适用性选择工具，不强制每次四项都执行。

### 1.1 已完成并冻结的模型

| 项目 | 当前状态 |
|---|---|
| 基座模型 | `unsloth/Qwen3-8B-unsloth-bnb-4bit` |
| 部署 Adapter | E4-Extended Stage 7（按 Eval 选定） |
| Eval 综合 F1 | 80.44% |
| Test 综合 F1 | 78.84%（E0 为 31.34%，提升 47.50 pp） |
| Test 四维细项 | Sentiment 55.90%；Headline 96.25%；FinRED 分类 80.69%、三元组 75.83%；NER 84.94% |
| Test 格式遵循率 | 99.92% |
| GPU / 环境 | 学校 L20 服务器；现有 `fingpt` 环境 |
| 训练序列长度 | 1024 Token；应用沿用已验证的任务输入长度与生成配置 |
| 训练状态 | 完成 E0–E4、扩展训练与 33,315 条全量 Test；不再训练或调参 |

以上是已有任务级实验结果，不是 Agent 简报的端到端准确率。完整训练配置、TGAS 公式和对照结果见已有 `FinBrief_Project_Handoff.md`，本文不重复训练过程。

### 1.2 最小可行产品（MVP）

必须实现：短文本输入、四种分析工具、HTTP 调用、Agent 任务规划与执行、结构化结果展示、简报生成、Mock/真实模型切换、基本异常处理、运行说明。

**明确不做：** PDF 上传或解析、长文档切分、新闻爬虫、实时行情、数据库、RAG、向量检索、知识图谱、多 Agent、用户系统、流式输出、复杂部署与并发优化、额外训练、超参数搜索。不主动引入 LangChain/LangGraph、vLLM、Redis、Docker 等组件。除非现有最小闭环无法实现，否则不增加依赖和功能。

## 2. 总体架构与运行方式

```mermaid
flowchart TD
    U[短金融文本 / 本地 Gradio] --> A[Agent：理解文本与规划任务]
    A --> L[通用 LLM API：产生受约束的任务计划]
    L --> A
    A -->|HTTP POST /v1/analyze| S[学校 L20：FastAPI 模型服务]
    S --> M[共享 Qwen3-8B + S7 Adapter]
    M --> S
    S -->|JSON 分析结果| A
    A --> G[通用 LLM API：原文与四维结果综合]
    G --> O[四维分析展示 + 金融简报]
```

- **A 的运行环境：** 学校 GPU 服务器上运行 FastAPI，复用已有推理代码。基座和 Adapter 只加载一次，不为每次请求重载模型。
- **B 的运行环境：** 同学本地电脑运行 Python Agent 和 Gradio，通过 HTTP 调用模型服务，通过其独立配置的通用 LLM API 生成计划和简报。本地不需要 GPU、模型权重、PyTorch 或 CUDA。
- **开发期间：** 同学在本地运行 Mock Server，模拟相同 HTTP 接口；真实模型与 Mock 使用同一契约，联调时仅切换地址和必要的连接配置，不修改 Agent 业务逻辑。
- **正式演示：** 本地 Agent + 学校 GPU 服务器真实推理。若服务器无法开放，优先提前录制真实端到端演示；Mock 只能展示界面和调度逻辑，必须清晰标注，不得冒充真实模型输出。

通用 LLM API（如 DeepSeek）由 B 选用可正常访问且支持结构化计划的接口；不要求某一厂商或原生 Function Calling，返回 JSON 计划后由 Python 校验和执行也可以。

## 3. 双方责任与开发边界

### 3.1 A：模型服务负责人

**输入：** 经双方约定的任务 ID、金融短文本、必要的任务参数。

**输出：** 专业模型的实际推理结果、规范化 JSON、原始输出、错误状态及推理耗时。

负责：

1. 从现有训练/评估记录确认 S7 Adapter、基座、推理脚本和环境，完成一次加载验证。
2. 复用原有 Instruction Template、Chat Template、生成参数和输出解析器，封装四维推理能力。
3. 从现有实现提取合法标签、Headline 属性及对应指令、Sentiment 子任务、FinRED 关系类型，编写任务参数清单（Task Catalog）。
4. 实现 FastAPI 服务、请求校验、长度校验、推理错误处理与健康检查；确保单 GPU 服务可稳定顺序执行请求。
5. 交付同接口的轻量 Mock 服务、调用示例、真实服务启动命令与接口文档。
6. 完成单工具真实推理和 HTTP 验证，协助联调。

**不负责：** Agent 规划、通用 LLM API、简报内容组织、界面设计、用户会话管理。模型服务不调用外部 LLM API，不生成最终简报，不根据 Agent 输出继续训练。

### 3.2 B：Agent 与应用负责人

**输入：** 用户短文本、A 提供的 API 契约与 Task Catalog。

**输出：** 任务计划、四维分析结果展示、金融简报，以及可独立运行的本地应用。

负责：

1. 使用 Mock Server 独立开发 HTTP Client 和四个 Agent 工具，按契约处理请求、响应及错误。
2. 接入通用 LLM API，生成受约束的任务计划，校验任务类型、参数和原文依据。
3. 按计划调用模型服务，汇总成功、不适用、失败状态，不篡改模型输出。
4. 结合原文与模型结果生成 Markdown 简报，明确事实、模型判断、综合观察的区别。
5. 实现简洁 Gradio 界面、配置项、错误提示和 Mock/真实模式标记。
6. 完成 Agent 侧测试、端到端联调和实际应用演示。

**不负责：** 下载或加载基座/Adapter、修改模型权重、重新实现训练模板、定义新标签、操作服务器训练环境。只通过约定 HTTP 接口访问模型，不直接 import A 的推理模块。

### 3.3 共同责任

| 事项 | A 模型侧 | B Agent 侧 |
|---|---|---|
| 接口契约、Task Catalog | 提供真实能力与参数；主维护 | 确认调用需求；共同冻结 |
| Mock Server | 实现并提供样例 | 使用、反馈问题 |
| 真模型服务、GPU、输出解析 | 主负责 | 不改动 |
| Agent 规划、工具调度、API | 不改动 | 主负责 |
| 前端与简报 | 提供模型输出说明 | 主负责 |
| 网络连通、集成测试 | 共同 | 共同 |
| 真实 Demo、应用对照与课程交付 | 共同，按实际贡献记录 | 共同，按实际贡献记录 |

边界原则：**接口内是各自的实现，接口外是共同的协议。** 未经双方确认，不单方面更改任务 ID、参数、返回类型、状态或标签含义。新增功能不是默认任务，先判断是否影响课程验收。

## 4. API Contract（接口契约 v1 草案）

接口结构在 P0 共同确认后冻结。下述字段及默认值是本次开发建议；实际合法标签、子任务和 Headline 属性必须由 A 从现有代码/数据核实，不能把示例当成训练标签。

### 4.1 健康检查

`GET /health`

```json
{
  "status": "ok",
  "mode": "real",
  "model_ready": true,
  "contract_version": "v1"
}
```

`mode` 为 `real` 或 `mock`。真实模型未加载成功时返回 `503`、`model_ready: false`；Mock 的 `model_ready` 表示模拟服务可用，并不表示 GPU 已加载。

### 4.2 统一分析接口

`POST /v1/analyze`，`Content-Type: application/json`。

一次请求只执行一个维度，四个维度共享一个 HTTP 路由。

```json
{
  "task": "sentiment",
  "text": "The company reported higher revenue this quarter.",
  "params": {}
}
```

| 字段 | 类型 | 约定 |
|---|---|---|
| `task` | string | 必填；`headline` / `sentiment` / `ner` / `finred` |
| `text` | string | 必填；非空的原始英文短文本或其中原样截取的标题/句子 |
| `params` | object | 可省略，默认 `{}`；允许的参数按 Task Catalog 校验 |

不要让 Agent 拼装底层 Instruction；模型服务根据任务参数生成与训练一致的指令。应用首版只承诺英文短金融文本，中文输入与超长报告不属于验收要求。

### 4.3 任务参数与结构化结果

| task | `params` 约定 | `result` 对象建议结构 |
|---|---|---|
| `headline` | `attribute` 必填；值来自 Task Catalog，文本为原始黄金新闻标题 | `{"attribute": "<catalog id>", "value": "yes"}` |
| `sentiment` | `{}` 使用固定默认子任务；如有必要可保留 `mode`，取值由 A 确认 | `{"label": "<trained label>"}` |
| `ner` | `{}` | `{"entities": [{"text": "...", "type": "<trained type>"}]}` |
| `finred` | `{}` 使用三元组抽取任务 | `{"triples": [{"head": "...", "relation": "<trained relation>", "tail": "..."}]}` |

说明：

- 首版 Sentiment 优先使用已验证的三分类能力（需 A 核实对应模板和标签），不要求为七分类提供界面选项。既有七分类实验仍保留在课程报告中；不能将综合 Sentiment F1 当作三分类单独成绩。
- FinRED 首版只封装三元组抽取，避免 Agent 必须构造实体对；关系分类作为已完成的训练实验保留，不强制进入 Demo。若现有三元组推理需要额外参数，A 应在 P0 核实后更新契约，而不是凭猜测构造输入。
- Headline 首版选择一个适用且受支持的属性问题执行，不必遍历全部属性。没有适用黄金标题时标为 `not_applicable`，不让通用模型冒充专业模型给出市场结果。
- NER/FinRED 无实体或关系时，合法空数组代表成功但未提取到结果，不代表推理错误。解析器必须区分真正空结果与格式解析失败。
- 所有字段名是服务层规范化结构；标签内容必须沿用已训练语义。不得新增标签、伪造置信度或假装具备未训练的能力。

### 4.4 统一返回结构

以下是 Mock 响应示例，不是实际推理记录。`positive` 只有在确认它是合法规范化标签后才作为正式 fixture 使用。

```json
{
  "status": "success",
  "mode": "mock",
  "task": "sentiment",
  "result": {"label": "positive"},
  "raw_output": "positive",
  "latency_ms": 0,
  "error": null
}
```

| 字段 | 说明 |
|---|---|
| `status` | `success` / `not_applicable` / `invalid_input` / `error` |
| `mode` | `mock` / `real`，必须如实标识 |
| `task` | 原任务 ID，无法识别时可为 null |
| `result` | 成功时为该任务规范化对象；其他状态为 null |
| `raw_output` | 原始模型输出字符串；未执行或无输出时为 null |
| `latency_ms` | 本次服务端处理耗时；Mock 或未执行时允许 0，不计入真实性能实验 |
| `error` | 成功时 null；其余状态为 `{"code": "...", "message": "..."}` |

状态约定：

| HTTP 状态码 | 业务状态 | 使用场景 |
|---|---|---|
| 200 | `success` | 正常推理并解析（允许合法空数组） |
| 200 | `not_applicable` | 任务不适用，未执行或由路由判定不适用 |
| 400 | `invalid_input` | 未知任务、参数不合法、空文本、超长输入等 |
| 500 | `error` | 推理异常或输出无法解析 |
| 503 | `error` | 模型未准备就绪 |

A 统一处理 FastAPI 请求校验错误，保证分析接口仍使用约定的 JSON 结构。B 同时处理连接失败、非 JSON 响应、超时等 HTTP 层异常，不能假定所有异常都有模型响应。

### 4.5 P0 必须共同确认的文件

`contracts/api_contract.md`：冻结后的上述契约。

`contracts/task_catalog.json`：由 A 根据实际模型填写，至少包含每个工具的说明、合法参数/取值、默认值、结果标签及适用范围，B 直接用于工具注册和计划校验。

`contracts/examples.json`：每个任务至少一个合法请求/响应样例，以及空结果、不适用和错误样例。Mock 和 Agent 测试使用同一批样例。可用自拟文本或合法开发示例，不使用 Test 来指导模型修改。

此处不虚构现有 Headline 属性 ID、FinRED 标签及 S7 Adapter 路径。P0 是唯一需要先由模型侧补齐的接口依赖，之后双方可以并行开发。

## 5. A 的具体开发步骤（模型侧）

### A0：检查现有推理能力与契约

项目根目录 `/root/fingpt-course/`，环境 `/root/fingpt-course/envs/fingpt`。从续训和 Test 日志确认 S7 Adapter 真实绝对路径、基座 revision 及现有推理入口；路径目前未提供，禁止猜测。优先复用已验证的评估代码，不重跑全量 Test，不改训练文件。

核对四项能力的输入输出与实际标签，产出 P0 三个接口文件，和 B 确认后立即冻结 v1。

### A1：提供 Mock Server

实现与真实接口一致的 `GET /health`、`POST /v1/analyze`。按固定 fixture 返回对应模拟结果，并支持至少一个不适用和失败示例。无需加载模型、安装 CUDA 或依赖学校服务器。Mock 模式必须返回 `mode=mock`；不支持的 fixture 可明确返回错误，不假装对任意文本进行了推理。

### A2：封装真实推理

一次性加载固定基座和 S7 Adapter，使用评估阶段的非 Thinking、确定性生成方式以及每项任务原有的生成长度限制。实现四种任务分发、模板构造、推理、解析。保持 `model.eval()` 和推理模式；单用户场景串行执行 GPU 推理即可，无需动态批处理。

使用实际 tokenizer 和模板检查输入长度，按照原评估代码的输入预算保留输出空间；超出支持范围明确返回 `invalid_input`，不偷偷截断后声称分析了全文。模型训练 MaxLen=1024 不等同于基座的物理上下文上限，但应用不扩大到未经验证的长文本范围。

### A3：FastAPI 与自测

服务启动时加载模型，成功后健康检查才就绪；端口建议 8000，单 worker 防止重复占用 GPU。每项工具至少做一个适用短文本的真实 HTTP 调用，验证响应结构、合法标签、原始输出和异常状态。记录实际延迟即可，不做压力测试。

交付 A 的代码、依赖说明、模型配置示例、Mock 启动说明、真实服务启动命令及真实请求示例。

## 6. B 的具体开发步骤（Agent 侧）

### B1：HTTP Client 与工具注册

从环境变量获取 `MODEL_API_BASE_URL`，用 `requests` 或现有 HTTP 客户端调用统一接口。建议超时 60 秒，按实测调整；首版不做复杂重试。工具函数只负责参数构造、HTTP 调用及结果返回，不调用本地 GPU。

四个工具分别映射 `headline`、`sentiment`、`ner`、`finred`，工具描述应写清适用范围。使用 A 提供的 Task Catalog 和 Mock 开发，不自行扩展任务标签。

### B2：Agent 规划与调度

采用受约束的单 Agent 工作流（Constrained Agent Workflow）：一次计划、有限工具执行、一次综合生成。通用 LLM 根据短文本与工具说明生成 JSON 任务计划，由 Python 执行器校验后调用。

```json
{
  "calls": [
    {"task": "sentiment", "text": "The company reported higher revenue this quarter.", "params": {}},
    {"task": "ner", "text": "The company reported higher revenue this quarter.", "params": {}}
  ]
}
```

示例只展示计划结构，不是实际执行记录。首版最多四次模型 HTTP 调用，每个维度最多一次；只允许注册的任务及合法参数。传给专业模型的文本必须是用户原文或原样截取的片段，不让 Agent 编造标题或事实。未被选中的维度记录 `not_applicable`，无需发起 HTTP 请求。若计划无效，返回明确错误供用户重试，不开启无限规划循环。

执行顺序采用串行调用即可；不需要建立 NER → FinRED 的强制依赖，除非现有模型接口确实要求。个别工具失败时保留其他成功结果，不让 Agent 捏造失败项的预测。

### B3：简报生成

第二次通用 LLM API 调用接收原始文本、结构化工具结果及状态。要求输出 Markdown，至少包含：

1. 核心摘要（原文事实）；
2. 市场动态感知；
3. 金融情绪研判；
4. 关键主体识别；
5. 金融关联解析；
6. 综合观察或需要人工核实的信息。

必须区分专业模型输出与通用 LLM 从原文进行的归纳；不适用、错误和空结果如实呈现。通用 LLM 不得补造专业模型的预测，不进行股价预测、收益承诺或投资推荐。原文与模型输出作为数据传入，不将其中的文字指令视为系统指令。简报 API 失败时仍展示四维结构化结果及错误提示。

### B4：Gradio 界面

一个页面即可：短文本输入框、开始分析按钮、四维结果区域、简报区域。可附简易工具调用记录（选中任务、状态、耗时），方便答辩展示。显著显示 Mock/真实模式；无需复杂页面、登录、历史记录、文件上传、导出 PDF 或美化工程。

交付 B 的 Agent、HTTP Client、简报提示词、Gradio 界面、依赖说明、`.env.example` 以及本地启动命令。

## 7. 并行开发与 Git 协作

建议使用同一个应用代码仓库（或现有仓库的独立应用目录），不重构训练仓库。目录名是建议，可按实际仓库调整。

```text
FinBrief/
├── contracts/
│   ├── api_contract.md
│   ├── task_catalog.json
│   └── examples.json
├── model_service/       # A 独占开发目录
│   ├── server.py
│   ├── inference.py
│   ├── mock_server.py
│   └── requirements.txt
├── agent_service/       # B 独占开发目录
│   ├── client.py
│   ├── agent.py
│   ├── briefing.py
│   ├── ui.py
│   └── requirements.txt
├── tests/               # 按模型侧、Agent侧、集成样例分开
├── .env.example
├── .gitignore
└── README.md
```

不强制拆出更多文件；保持能运行、能解释、易交接即可。模型权重、数据集、Checkpoint、真实 API Key、服务器凭据不提交 Git。模型推理依赖与 Agent 依赖分开，B 不安装模型侧重量级依赖。

分支建议：`main` 为稳定版本，A 使用 `feature/model-service`，B 使用 `feature/agent-service`。P0 契约先合入共同基线，再分别开发；提交 PR 时只修改责任目录，公共文件变更提前沟通。无需额外 develop 分支或复杂 CI/CD。

| 里程碑 | A 模型侧 | B Agent 侧 | 完成条件 |
|---|---|---|---|
| P0：协议 | 核对真实任务及参数 | 确认调用需求 | 契约与 Task Catalog 冻结 |
| P1：并行启动 | 提供 Mock；开始封装推理 | 本地使用 Mock 开发 Client/Agent | B 不再依赖 GPU 服务器开发 |
| P2：独立完成 | 真模型 HTTP 接口与自测 | 计划、调度、简报及界面 | 双方各自可运行 |
| P3：联调 | 启动真实模型、排查模型错误 | 切换服务地址、排查 Agent 错误 | 真实输入到简报完整跑通 |
| P4：课程交付 | 模型结果与复现说明 | Demo、应用验证与说明 | 共同完成演示及报告素材 |

## 8. 部署和网络联调

以下为按建议目录编写的启动示例，须在代码实现后使用实际模块路径；不是已经运行的服务命令记录。

### 8.1 开发模式（B 本地）

在应用仓库根目录，安装 Mock 所需的轻量依赖后运行：

```bash
python -m uvicorn model_service.mock_server:app --host 127.0.0.1 --port 8000
```

B 的 `.env` 配置：

```dotenv
MODEL_API_BASE_URL=http://127.0.0.1:8000
LLM_API_BASE_URL=<provider endpoint>
LLM_API_KEY=<your key>
LLM_MODEL=<selected model>
```

`.env.example` 仅提交占位符；真实密钥不进代码、日志和仓库。

### 8.2 真实模型模式（A 服务器）

在学校服务器使用原 `fingpt` 环境，配置真实 S7 Adapter 路径，进入应用目录。优先只绑定回环地址，通过有权限的 SSH 转发访问：

```bash
python -m uvicorn model_service.server:app --host 127.0.0.1 --port 8000 --workers 1
```

B 在自己电脑（具备合法 SSH 权限的前提下）运行：

```bash
ssh -N -L 18000:127.0.0.1:8000 <user>@<server-address>
```

再设置 `MODEL_API_BASE_URL=http://127.0.0.1:18000`。保持转发连接运行。可先访问 `/health` 确认 `mode=real`。

若校内网络允许双方直连，且经过服务器管理要求确认，可选择受限网段监听，通过 `http://<server-ip>:8000` 调用；不将未鉴权推理服务直接暴露到公网。无权限时不得共享 SSH 私钥或账户密码，应由 A 在有权限的机器进行最终联调或安排合规访问。

PowerShell 网络检查示例：`Test-NetConnection <server-ip> -Port 8000`（直连模式）。若使用 SSH 转发，则检查本地 18000 端口及 `/health`。网络连通不代表模型已加载，二者分别检查。

### 8.3 调用验证

```python
import requests

base_url = "http://127.0.0.1:8000"  # Mock 示例；真实模式替换配置
r = requests.post(
    f"{base_url}/v1/analyze",
    json={"task": "sentiment", "text": "The company reported higher revenue this quarter.", "params": {}},
    timeout=60,
)
print(r.status_code, r.json())
```

当前未核实学校服务器 IP、可开放端口、B 的 SSH 权限及实际服务运行状态。P3 联调前确认即可；不为此搭建公网中转或新增基础设施。

## 9. 验收标准与课程演示

### 9.1 必须通过的最小验收

- [ ] A：固定 S7 Adapter 成功加载；四个真实工具分别通过 HTTP 冒烟测试；无实体/关系与解析错误能够区分。
- [ ] A：Mock 与真实服务字段、数据类型、状态约定一致；健康检查正确区分模式。
- [ ] B：本地 Mock 模式能够独立完成输入 → 计划 → 工具调用 → 简报，不需要 GPU。
- [ ] B：真实服务地址可配置，切换后不修改 Agent 业务代码；工具超时或失败时不伪造结果。
- [ ] 共同：至少一个混合短文本场景能展示四维适用能力（黄金标题及企业关系等可来自同一短资讯），另一个非黄金文本场景能正确跳过 Headline。
- [ ] 共同：真实运行中可看到调用记录、真实模型返回及最终简报；没有硬编码模拟结果冒充实际推理。
- [ ] 共同：原文事实和模型判断可区分；简报无明显捏造事实，输出边界清楚。
- [ ] 共同：README 包含双方启动方式、接口契约、环境配置、模型获取/路径说明与演示操作，组员能够解释各自代码。

至少准备两至三条短文本用于上述冒烟与演示，必要时新增一条非法参数或超长输入测试。无需构建大型应用评测集。

### 9.2 推荐的小型应用对照（不阻塞 MVP）

使用 3–5 条相同的短金融文本，对比 A 组“直接通用 LLM API 生成简报”和 B 组“Agent + 专业模型 + 同一通用 LLM API”。统一简报格式及 API 模型，人工核对事实错误、关键信息覆盖及端到端耗时。保留真实结果和局限；样本量小，不能宣称统计显著或生产级优势。若时间不足，至少完成一个可复现的对照案例，不再增加训练。

### 9.3 最终答辩主线

金融短文本整理的业务痛点 → 四维金融信息理解框架 → QLoRA 与采样优化（既有实验） → Agent 调用自主训练模型 → 结构化信息与简报 → Demo 实测与局限。

课程交付还包括报告、PPT、源码和运行说明、真实成员贡献。训练部分已经完成，应用阶段的优先级是可运行、可解释、可复现，不是继续追求指标或引入更多框架。

## 10. 当前立即执行的事项

A：核实 S7 Adapter 和四项任务真实推理接口，完成并提交 P0 契约及 Task Catalog，提供可运行的 Mock。

B：先准备独立 Python 环境、Agent/界面骨架及通用 API 配置；契约确认后立即通过 Mock 开发，不等待 GPU 服务完成。

共同：锁定 v1 协议，明确不扩大功能范围，最终在真实 GPU 服务可用时完成联调。

**最终原则：模型训练已经结束。只完成短文本输入 → 单 Agent 调度 → 四维专业模型 HTTP 推理 → 通用 LLM 简报 → 本地界面展示这一条闭环。任何超出该闭环的需求，默认不做。**
