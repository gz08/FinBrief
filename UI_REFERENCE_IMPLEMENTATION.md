# FinBrief 冰银工作台

[输入页](docs/screenshots/welcome.jpg) · [简报与溯源](docs/screenshots/report.jpg) · [有向图谱](docs/screenshots/graph.jpg) · [深蓝四维分析](docs/screenshots/dark.jpg)

## 阅读与核对

默认使用冰银配色，深蓝模式保留相同布局。品牌图直接使用确认版 PNG。拉丁字形使用随项目分发的 Google Sans Flex（授权见 assets/OFL.txt），中文使用系统字体。

在 [assets](agent_service/assets) 中，desk.html 定义工作台，cyber_glass.css 控制材质、容器断点和减少动效偏好，optics.js 绘制装饰性金融曲面和刻度，locale.js 管理中英文界面，desk.js 负责选择、过滤和溯源。小屏将左右栏收进阅读顺序，点引用定位到证据。图谱只绘制实际返回的有向三元组，按主体查看，同一三元组聚合所有片段编号。无法定位的编号显示警示；编号存在也需要人工核查语义。

## 数据与降级

- [workspace.py](agent_service/workspace.py) 通过 Gradio 6.33 的 HTML 事件驱动单页流程，保留专业模型的 v1 请求和简报输入字段。原始响应、重试和耗时单独记录。
- [presentation.py](agent_service/presentation.py) 构造离线模拟数据并读取旧版报告。旧记录缺少结构化证据时只显示正文、原文和表格。
- [cache.py](agent_service/cache.py) 按规范化正文查重。只有生成报告和两种文档均成功后才写入缓存。更换标题或属性需主动重新生成。失败时保留旧报告，首次综合失败可查看已返回的证据。
- [local.py](agent_service/local.py) 提供本机下载，PDF 和 Word 由 [documents.py](agent_service/documents.py) 排版。JSON 含原文及模型明细，分享前检查内容。
- 运行方式见 [README](README.md)。在本机执行 `python -m agent_service.test_server` 可在 18197 端口验证模拟提交和历史流程。粘贴 TRIGGER_TIMEOUT 可模拟综合失败。该独立服务不提供下载，下载在主应用离线示例验证。

## 验证范围

本机通过 18 项离线单元测试。Edge 检查了示例、视图与主题切换、关系选中和英文高亮、下载，以及 320、390、768、1024、1366、1920 像素宽度下的报告布局。隔离服务检查了 PDF 和 DOCX 上传、文本生成、缓存命中、历史搜索与重开、批量删除和综合超时。学校模型与 DeepSeek 的真实推理、费用和延迟尚未验证。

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
