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
    """A self-contained, four-page synthetic fixture, never sent to an API or SQLite."""
    org, person, place, sub = "Northstar Gold", "Maya Chen", "London", "Aurora Labs"
    pages = [
        ("黄金行情", "Gold prices rise as the dollar weakens.", [], []),
        ("季度营收", "Northstar Gold reported third-quarter revenue of $112 million, up 12% from a year earlier.",
         [(org, "organization")], []),
        ("创始与总部", "Northstar Gold was founded by Maya Chen and is headquartered in London.",
         [(org, "organization"), (person, "person"), (place, "location")],
         [("founded_by", person), ("headquarters_location", place)]),
        ("子公司", "Aurora Labs is a subsidiary of Northstar Gold.",
         [(sub, "organization"), (org, "organization")], [("subsidiary", sub)]),
    ]
    evidence = []
    for i, (name, body, entities, triples) in enumerate(pages, 1):
        rows = []
        if i == 1:
            rows.extend(("headline", {"attribute": attribute,
                                      "value": "yes" if attribute in ("price", "price_up") else "no"})
                        for attribute in ATTRIBUTES)
        rows.extend([
            ("sentiment", {"label": "positive" if i <= 2 else "neutral"}),
            ("ner", {"entities": [dict(text=n, type=k) for n, k in entities]}),
            ("finred", {"triples": [dict(head=org, relation=r, tail=t) for r, t in triples]}),
        ])
        source = f"第 {i} 页 · 第 1 行 · 字符 1–{len(body)}"
        evidence.append(dict(id=f"S{i}", name=name, text=body, source=source,
                             analysis=[dict(task=k, status="success", mode="mock", result=v,
                                            source=source, params={"attribute": v["attribute"]} if k == "headline" else {})
                                       for k, v in rows]))
    sections = list(zip(HEADS, [
        "美元走弱之际，黄金价格上涨。[S1] 北辰黄金披露，第三季度营收同比增长 12%。[S2]",
        "季度营收：1.12 亿美元；第三季度 [S2]\n营收同比增长：12%；以上年同期为基准 [S2]\n材料未披露利润和现金流。",
        "美元走弱之际出现黄金价格上涨。[S1]\n北辰黄金披露第三季度营收同比增长，但现有材料不足以判断金价对营收增长的贡献。[S2]\n仍需核对销量和实际售价。[S1][S2]",
        "四个片段中两个正向、两个中性，主要正向信息来自金价上涨和营收增长。[S1][S2] 公司关系信息明确了创始人、总部及子公司。[S3][S4] 盈利质量及金价波动对经营表现的影响仍需进一步核实。",
    ]))
    return dict(key="demo", demo=True, heading="北辰黄金三季度营收增长 12%",
                name="Northstar_Q3.pdf", attribute="all", title=pages[0][1],
                pages=4, sections=sections, evidence=evidence, errors=0)


def demo_download(kind):
    report = demo()
    if kind == "json":
        return cache.json_export(report).encode("utf-8")
    index = "　".join(f"[{s['id']}] {s['source']}" for s in report["evidence"])
    with tempfile.TemporaryDirectory(prefix="finbrief-demo-") as folder:
        files = documents.export(report["heading"], "FinBrief  /  离线模拟材料 · 非真实模型推理",
                                 report["sections"] + [("证据索引", index)], folder=folder)
        return Path(files[0 if kind == "pdf" else 1]).read_bytes()
