"""Data for the Gradio desk. Keep UI-only metadata out of LLM prompts."""
from html.parser import HTMLParser
from pathlib import Path
import re
import tempfile

from . import cache, documents

ASSETS = Path(__file__).with_name("assets")
HEADS = ("核心摘要", "关键数据", "事件与驱动因素", "综合研判")
ATTRIBUTES = {
    "price": "是否提及价格", "price_up": "是否提及价格上涨", "price_constant": "是否提及价格持平",
    "price_down": "是否提及价格下跌", "price_past": "是否提及过去价格",
    "price_future": "是否提及未来价格", "event_past": "是否提及过去的非价格事件",
    "event_future": "是否提及未来的非价格事件", "gold_asset_comparison": "是否对比黄金与其他资产",
}


class PlainReport(HTMLParser):
    """Old cache entries contain generated HTML. Only expose their text."""
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)


def restore_segments(data):
    from .briefing import TASKS
    tasks = {label: task for task, label in TASKS.items()}
    preview = data["preview"]
    marks = list(re.finditer(r"(?m)^\[(S\d+)\] ([^\n]*)\n", preview))
    segments = {}
    for i, mark in enumerate(marks):
        end = marks[i+1].start() if i+1 < len(marks) else len(preview)
        sid, source = mark.groups()
        segments[sid] = dict(id=sid, source=source, text=preview[mark.end():end].rstrip("\n"),
                             analysis=[])
    for source, label, status, description in data["table"]:
        match = re.match(r"\[?(S\d+)\b", source)
        sid = match[1] if match else None
        task = tasks.get(label)
        if task == "headline" and status == "not_applicable" and not sid:
            sid = "S1"
        if sid not in segments or not task:
            continue
        value, _, note = description.partition(" · ")
        result = None
        if status == "success":
            if task == "sentiment" and value in ("positive","neutral","negative"):
                result = dict(label=value)
            elif task == "headline" and re.fullmatch(r"\w+：(yes|no)", value):
                attr, answer = value.split("：")
                result = dict(attribute=attr, value=answer)
            elif task == "ner":
                pairs = re.findall(r"([^、]+?)（(organization|location|person)）", value)
                if pairs or value == "未提取到实体":
                    result = dict(entities=[dict(text=t, type=k) for t,k in pairs])
            elif task == "finred":
                triples = [x.split(" → ") for x in value.split("；")]
                if value == "未提取到关系":
                    result = dict(triples=[])
                elif all(len(t)==3 for t in triples):
                    result = dict(triples=[dict(head=h,relation=r,tail=t) for h,r,t in triples])
            if result is None:
                continue
        segments[sid]["analysis"].append(dict(task=task, status=status, result=result,
            note=note, error=None if result else dict(message=description)))
    return list(segments.values())


def from_cache(key, data):
    snapshot = data.get("snapshot")
    if not snapshot:
        parser = PlainReport()
        parser.feed(data["report"])
        segments = restore_segments(data)
        snapshot = {"legacy": not segments, "heading": data["source"], "evidence": segments,
                    "sections": [("历史简报", "\n\n".join(parser.parts))],
                    "legacy_table": data["table"], "preview": data["preview"]}
    return {**snapshot, "key": key, "name": data["source"], "updated": data["updated"],
            "attribute": data.get("attribute"), "title": data.get("title") or ""}


def invalid_refs(sections, segments):
    ids = {s["id"] for s in segments}
    return sorted({ref for _, text in sections for ref in re.findall(r"\[(S\d+)\]", text)} - ids)


def inspect(path, text):
    if path and text.strip():
        raise ValueError("文件和手填原文请只保留一种")
    pages = documents.extract(path, text)
    first = pages[0][1].strip().splitlines()[0]
    return dict(pages=len(pages) if path and Path(path).suffix.lower() == ".pdf" else None,
                count=sum(1 for _, body in pages for part in documents.split(body) if part.strip()),
                first=first if len(first) <= 180 and re.search(r"\bgold\b|\bXAU", first, re.I) else "")


def demo():
    """A self-contained synthetic financial article, never sent to a model or SQLite."""
    org, person, place, sub = "Northstar Gold", "Maya Chen", "London", "Aurora Labs"
    distributor, owner = "Harbor Metals", "Riverstone Capital"
    passages = [
        ("黄金行情", "Gold prices rise, outperforming silver as traders weigh further upside.", "positive", [], []),
        ("季度业绩", "Northstar Gold reported third-quarter revenue of $112 million, up 12% year on year. Gold output increased 5%, while stronger bullion prices supported sales.",
         "positive", [(org, "organization")], []),
        ("公司结构", "Northstar Gold was founded by Maya Chen and is headquartered in London. The company has a refining subsidiary, Aurora Labs, headquartered in Toronto.",
         "neutral", [(org, "organization"), (person, "person"), (place, "location"), (sub, "organization"), ("Toronto", "location")],
         [(org, "founded_by", person), (org, "headquarters_location", place), (org, "subsidiary", sub), (sub, "headquarters_location", "Toronto")]),
        ("成本压力", "Aurora Labs said operating costs rose 18% as energy prices increased. Its operating margin fell from 19% to 14%, limiting the benefit of higher gold prices.",
         "negative", [(sub, "organization")], []),
        ("供应链关系", "Harbor Metals distributes refined gold from Aurora Labs and is headquartered in London. Harbor Metals is owned by Riverstone Capital, which is headquartered in New York.",
         "neutral", [(distributor, "organization"), (sub, "organization"), (place, "location"), (owner, "organization"), ("New York", "location")],
         [(sub, "distributed_by", distributor), (distributor, "headquarters_location", place), (distributor, "owned_by", owner), (owner, "headquarters_location", "New York")]),
        ("经营展望", "Northstar Gold warned that weak demand could delay expansion in Canada, despite cash reserves rising to $46 million. Management gave no precise timetable for the project.",
         "negative", [(org, "organization"), ("Canada", "location")], []),
    ]
    evidence = []
    offset = 0
    for i, (name, body, mood, entities, triples) in enumerate(passages, 1):
        rows = []
        if i == 1:
            rows.extend(("headline", {"attribute": attribute,
                                      "value": "yes" if attribute in ("price", "price_up", "price_future", "gold_asset_comparison") else "no"})
                        for attribute in ATTRIBUTES)
        rows.extend([
            ("sentiment", {"label": mood}),
            ("ner", {"entities": [dict(text=n, type=k) for n, k in entities]}),
            ("finred", {"triples": [dict(head=h, relation=r, tail=t) for h, r, t in triples]}),
        ])
        source = f"第 1 页 · 第 {i} 行 · 字符 {offset + 1}–{offset + len(body)}"
        offset += len(body) + 1
        evidence.append(dict(id=f"S{i}", name=name, text=body, source=source,
                             analysis=[dict(task=k, status="success", mode="mock", result=v,
                                            source=source, params={"attribute": v["attribute"]} if k == "headline" else {})
                                       for k, v in rows]))
    sections = list(zip(HEADS, [
        "黄金价格上涨并跑赢白银，市场关注进一步上涨的可能。[S1] 北辰黄金第三季度收入同比增长 12%，但炼金子公司成本上升、利润率下滑，扩张项目也面临延期风险。[S2][S4][S6]",
        "季度营收：1.12 亿美元；第三季度 [S2]\n营收同比增长：12%；以上年同期为基准 [S2]\n黄金产量增长：5%；第三季度 [S2]\n运营成本增长：18%；Aurora Labs [S4]\n运营利润率：14%；此前为 19% [S4]\n现金储备：4600 万美元；北辰黄金 [S6]",
        "金价上涨与黄金产量增加共同支持北辰黄金的销售表现。[S1][S2]\n能源成本上升推高 Aurora Labs 的运营成本，压缩其运营利润率。[S4]\nHarbor Metals 经销 Aurora Labs 的精炼黄金，两者通过供应链形成业务联系。[S5]\n需求疲弱可能导致加拿大扩张计划延期，具体时间表尚未披露。[S6]",
        "全文情绪分布呈现两项正向、两项中性与两项负向，收入增长和金价上行与成本压力、扩张风险同时存在。[S1][S2][S4][S6] 公司关系显示北辰黄金通过位于多伦多的子公司与伦敦经销商形成业务网络，经销商由纽约机构持有。[S3][S5] 后续应关注成本变化、销售表现和扩张时间表。",
    ]))
    return dict(key="demo", demo=True, heading="北辰黄金营收增长 12%，成本与扩张风险并存",
                name="Northstar_Q3.pdf", attribute="all", title=passages[0][1],
                pages=1, sections=sections, evidence=evidence, errors=0,
                fictional_entities=[org, person, sub, distributor, owner])


def demo_download(kind):
    report = demo()
    if kind == "json":
        return cache.json_export(report).encode("utf-8")
    index = "　".join(f"[{s['id']}] {s['source']}" for s in report["evidence"])
    with tempfile.TemporaryDirectory(prefix="finbrief-demo-") as folder:
        files = documents.export(report["heading"], "FinBrief  /  离线模拟材料 · 非真实模型推理",
                                 report["sections"] + [("证据索引", index)], folder=folder)
        return Path(files[0 if kind == "pdf" else 1]).read_bytes()
