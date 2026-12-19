# FinBrief 冰银工作台

## 四页导航与数据口径

[研究工作台](docs/screenshots/welcome.jpg) · [研究概览](docs/screenshots/overview.jpg) · [黄金市场](docs/screenshots/markets-silver.jpg) · [历史记录](docs/screenshots/history-day.jpg)

[简报溯源](docs/screenshots/report.jpg) · [关系图谱](docs/screenshots/graph.jpg) · [四维分析](docs/screenshots/analysis.jpg)

四页共用 [lightfield.css](agent_service/assets/lightfield.css) 定义的底色、边框、背景光与主按钮。Logo 和本地字体文件沿用原版。截图中的研究结果来自离线示例，新闻和报价仅反映截图时的来源数据。

- 研究工作台是默认入口。保留现有上传、四维分析、引用、处理记录、导出和历史操作。中英文只切换界面，原文和生成的报告保持原语言。
- 研究概览使用已有历史列表与本机 JSON 下载接口。按片段顺序拼接原文并合并空白字符，相同文本保留最后导入的版本。实体按原名合并，关系按主体、关系、客体合并。D 表示当前文档编号，S 沿用原报告片段号。情绪按片段的第一个成功有效标签计数。没有可用报告时单独显示离线示例。手动导入只保留在当前页面内存中。
- 市场概览默认读取随项目提供的 2026-12-16 快照。打开页面、定时更新或点击刷新时向波兰央行请求[黄金克价](https://api.nbp.pl/api/cenyzlota/last/93/?format=json)与[美元汇率](https://api.nbp.pl/api/exchangerates/rates/a/usd/last/93/?format=json)，只使用日期相同的报价。每金衡盎司美元参考价等于 PLN/g × 31.1034768 ÷ PLN/USD。区间按报价条数计算，折线与新闻编号按报价日关联，不能推断因果。刷新仅影响当前页面，失败保留已有数据。
- 市场动态通过本机 `GET /market/headlines` 聚合 [FXStreet](https://www.fxstreet.com/rss/news) 快讯与 [Gold-Eagle](https://www.gold-eagle.com/rss.xml) 评论，按英文标题中的 Gold 或 XAU 筛选。新闻源固定，文章自动更新。按链接去重，内存缓存每源最多 80 条，重启清空。只有可匹配的 UTC 日期显示在图上。点击同一日期的菱形可轮换该日文章。RSS 内容可能有延迟，标题及摘录不代表全文。
- 送至工作台仅填入标题与短摘录，用户确认分析后才调用原有模型服务。当前会话中，原文完全匹配且成功的真实分析会把第一段简报回填到对应报道。行情、RSS 请求不包含用户文档。
- 历史记录仍使用原有本地缓存。旧记录缺少结构化证据时可在历史中阅读，不计入汇总。

视觉参考来自 [awesome-design-md](https://github.com/VoltAgent/awesome-design-md) 中的 Apple、Linear、Stripe、OpenAI 四份社区分析。沿用 FinBrief 既有图标和字体。主要层次由留白、细边框、等宽数字和局部背景光区分，系统减少动态效果偏好和暂停按钮可关闭装饰动画。

## 阅读与核对

四页统一使用冰银界面和深色导航，保留语言与动效控制。旧版深蓝偏好和链接参数不再改变外观。品牌图直接使用确认版 PNG。拉丁字形使用随项目分发的 Google Sans Flex（授权见 assets/OFL.txt），中文使用随项目分发的 [Noto Sans SC](agent_service/assets/NotoSansSC.ttf) 可变字体（[Google Fonts 来源](https://github.com/google/fonts/tree/main/ofl/notosanssc)，[SIL OFL 1.1](agent_service/assets/NotoSansSC-OFL.txt)）。两种字体均由本机服务提供，不需要安装字体或访问外部字体服务。

在 [assets](agent_service/assets) 中，desk.html 定义工作台，cyber_glass.css 控制材质、容器断点和减少动效偏好，optics.js 绘制装饰性金融曲面和刻度，locale.js 管理中英文界面，desk.js 负责选择、过滤和溯源。小屏将左右栏收进阅读顺序，点引用定位到证据。图谱只绘制实际返回的有向三元组，按主体查看，同一三元组聚合所有片段编号。无法定位的编号显示警示；编号存在也需要人工核查语义。

## 数据与降级

- [workspace.py](agent_service/workspace.py) 通过 Gradio 6.33 的 HTML 事件驱动单页流程，保留专业模型的 v1 请求和简报输入字段。原始响应、重试和耗时单独记录。
- [presentation.py](agent_service/presentation.py) 构造离线模拟数据并读取旧版报告。旧记录缺少结构化证据时只显示正文、原文和表格。
- [cache.py](agent_service/cache.py) 按规范化正文查重。只有生成报告和两种文档均成功后才写入缓存。更换标题或属性需主动重新生成。失败时保留旧报告，首次综合失败可查看已返回的证据。
- [local.py](agent_service/local.py) 提供本机下载，PDF 和 Word 由 [documents.py](agent_service/documents.py) 排版。JSON 含原文及模型明细，分享前检查内容。
- 运行方式见 [README](README.md)。在本机执行 `python -m agent_service.test_server` 可在 18197 端口验证模拟提交和历史流程。粘贴 TRIGGER_TIMEOUT 可模拟综合失败。该独立服务不提供下载，下载在主应用离线示例验证。

## 验证范围

本机通过 20 项离线单元测试。Edge 检查了示例、视图与语言切换、旧主题偏好兼容、关系选中和英文高亮、下载，以及 320、390、768、1024、1366、1920 像素宽度下的报告布局。隔离服务检查了 PDF 和 DOCX 上传、文本生成、缓存命中、历史搜索与重开、批量删除和综合超时。学校模型与 DeepSeek 的真实推理、费用和延迟尚未验证。

## 参考清单

下列链接指向研究过的源文件和演示站点。工作台使用原生 SVG、CSS 和 JavaScript 实现，未引入下列项目的组件包或复制源码。许可证仅作研究记录。

| 源文件 | 演示 | 许可 | 在工作台中的应用 |
| --- | --- | --- | --- |
| [abderrahimghazali/shadcn-fintech](https://github.com/abderrahimghazali/shadcn-fintech/blob/main/src/components/dashboard/dashboard-customizer.tsx) | [在线演示](https://shadcn-fintech.vercel.app/) | MIT | 导入、阅读、追溯的分区与密度 |
| [lroy-stack/admin-os](https://github.com/lroy-stack/admin-os/blob/main/src/ds/styles/glass.css) | [在线演示](https://admin-os.lr0y.dev/) | MIT | 半透明表层、边框与背景层的区分 |
| [bilalgursen/liquid-glass](https://github.com/bilalgursen/liquid-glass/blob/main/src/components/liquid-glass/controls/glass/refractionMap.ts) | [在线演示](https://liquidglass.onemorethink.dev/) | MIT | 以高光和内阴影表现按钮边缘折射 |
| [fls-dev/JARVIS_Admin_Dashboard](https://github.com/fls-dev/JARVIS_Admin_Dashboard/blob/main/templates/orbital/assets/js/scene.js) | [TLS 失败，仅查源码](https://fls-dev.github.io/JARVIS_Admin_Dashboard/) | MIT | 轨道节点映射前四个片段，全部片段另列 |
| [arwes/arwes](https://github.com/arwes/arwes/blob/next/packages/frames/src/createFrameLinesSettings/createFrameLinesSettings.ts) | [TLS 失败，仅查源码](https://arwes.dev/) | MIT | 收敛刻度和线框的装饰密度 |
| [iyinchao/liquid-glass-studio](https://github.com/iyinchao/liquid-glass-studio/blob/main/src/App.tsx) | [在线演示](https://liquid-glass.yinchao.dev/) | MIT | 玻璃层次随主题改变，正文保持对比 |
| [DavidHDev/react-bits](https://github.com/DavidHDev/react-bits/blob/main/src/content/Backgrounds/Aurora/Aurora.jsx) | [在线演示](https://reactbits.dev/) | MIT + Commons Clause | 弧形背景的强度和留白 |
| [magicuidesign/magicui](https://github.com/magicuidesign/magicui/blob/main/apps/www/registry/magicui/animated-beam.tsx) | [在线演示](https://magicui.design/) | MIT | 依据元素位置绘制有向曲线 |
| [ibelick/motion-primitives](https://github.com/ibelick/motion-primitives/blob/main/components/core/disclosure.tsx) | [在线演示](https://motion-primitives.com/) | MIT | 处理记录按需展开，支持减少动态效果 |
| [xyflow/xyflow](https://github.com/xyflow/xyflow/blob/main/packages/react/src/components/Edges/BaseEdge.tsx) | [在线演示](https://reactflow.dev/examples) | MIT | 关系边保持方向，选中项加粗 |
| [cytoscape/cytoscape.js](https://github.com/cytoscape/cytoscape.js/blob/unstable/src/collection/traversing.mjs) | [在线演示](https://js.cytoscape.org/) | MIT | 按主体查看邻接关系，三元组保留来源 |
| [tremorlabs/tremor](https://github.com/tremorlabs/tremor/blob/main/src/components/BarList/BarList.tsx) | [在线演示](https://tremor.so/) | Apache-2.0 | 情绪按成功段计数，直接列出来源 |
