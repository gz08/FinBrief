# FinBrief 模型服务接口 v1 草案

评测来源已核实。HTTP 字段、Headline 属性 ID、默认模板和错误码为接口草案，待模型侧与 Agent 侧共同确认。任务和示例分别见 [task_catalog.json](task_catalog.json) 和 [examples.json](examples.json)。

## 健康检查

`GET /health` 返回 JSON，字段为 `status`、`mode`、`model_ready`、`contract_version`。就绪时返回 HTTP 200，值分别为 `ok`、`real` 或 `mock`、`true`、`v1`。未就绪时返回 HTTP 503，`status` 为 `error`，`model_ready` 为 `false`。Mock 就绪表示样例可用。

## 分析请求

`POST /v1/analyze` 接收 `application/json`。一次请求执行一项任务。

| 字段 | 类型 | 规则 |
|---|---|---|
| `task` | 字符串 | 必填，取值为 `headline`、`sentiment`、`ner`、`finred`。 |
| `text` | 字符串 | 必填，去除首尾空白后须非空。传入英文金融原文或原样摘取的标题或片段。 |
| `params` | 对象 | 省略时按空对象处理。Headline 必须提供 `attribute`，其余三项使用空对象。 |

未知请求字段、未知参数和类型不符返回 HTTP 400。调用方提供原文和合法参数，服务端从目录选择完整指令。

| 任务 | 适用范围和参数 | 成功时的 `result` |
|---|---|---|
| `headline` | 原始黄金新闻标题，`attribute` 取目录中的九个 ID 之一 | `{"attribute":"price_up","value":"yes"}`，值为 `yes` 或 `no` |
| `sentiment` | 英文金融新闻，固定新闻三分类模板 | `{"label":"positive"}`，标签为 `negative`、`neutral` 或 `positive` |
| `ner` | 英文金融短文本 | `{"entities":[{"text":"Maya Chen","type":"person"}]}`，类型为 `person`、`organization` 或 `location` |
| `finred` | 英文金融短文本，直接抽取文本中的关系 | `{"triples":[{"head":"Northstar Capital","relation":"founded_by","tail":"Maya Chen"}]}`，关系 ID 取目录中的 29 个值 |

冻结数据中还使用过推文三分类、新闻七分类以及带指定实体对的 FinRED 关系分类。当前 HTTP 草案只开放表中的参数。Headline 属性 ID 是服务层名称，对应的九条英文指令均出现在冻结 Train 和 Eval。

## 推理和解析

服务以任务指令、原文和评测的输出规则拼接消息，使用 Qwen3 Chat Template，开启生成提示、关闭 Thinking，采用贪心生成。FinRED 将目录中的关系 ID 按原顺序以逗号和空格连接，填入输出规则。Headline、Sentiment、NER、FinRED 的生成上限依次为 8、16、128、192 Token。输入预算按渲染后 Token 数计算，和对应生成上限之和须不超过 2048。超限返回 `input_too_long`。

规范化复用冻结评测解析器。NER 根据对齐的 Token 区间取回原文片段，FinRED 保留原三元组方向，实体文本从输入中定位，关系标签返回规范 ID。清晰且可定位的非标准表面形式可以规范化后返回。空白、无法解析、结构不完整、实体无法在输入中定位或生成截断返回 `output_parse_error`，并保留已有输出。服务层这一处理约定供联调确认。NER 或 FinRED 明确输出 `None` 或评测解析器认可的空结果表达时，返回 `success` 与空数组。

## 分析响应

| 字段 | 规则 |
|---|---|
| `status` | `success`、`not_applicable`、`invalid_input` 或 `error` |
| `mode` | `real` 或 `mock` |
| `task` | 已识别的任务 ID，否则为 `null` |
| `result` | 成功时为上表的对象，其余情况为 `null` |
| `raw_output` | 解码后的模型生成文本，去除特殊 Token，保留其余内容。未生成时为 `null` |
| `latency_ms` | 非负的服务端处理耗时，单位毫秒。Mock 或未执行时可为 0 |
| `error` | 成功时为 `null`，其余为含字符串 `code`、`message` 的对象 |

| HTTP | 业务状态 | 示例代码与发生条件 |
|---|---|---|
| 200 | `success` | 正常结果或明确的空数组 |
| 200 | `not_applicable` | `task_not_applicable`，已有适用性判定确认跳过。Agent 可在发请求前直接记录该状态，例如缺少原始黄金新闻标题 |
| 400 | `invalid_input` | `invalid_request`、`invalid_params`、`input_too_long` |
| 500 | `error` | `inference_error`、`output_parse_error`。Mock 缺少匹配样例时用 `fixture_not_found` |
| 503 | `error` | `model_not_ready` |

Mock 和真实服务共用上述响应结构。调用方还需处理超时、连接失败和非 JSON 响应。
