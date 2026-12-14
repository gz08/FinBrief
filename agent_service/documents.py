from pathlib import Path
import os
import re
import tempfile
from xml.sax.saxutils import escape

from docx import Document
from docx.shared import Pt, RGBColor
from docx.oxml.ns import qn
from docx.table import Table
from pypdf import PdfReader
from reportlab.lib.colors import HexColor
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate
from reportlab.lib.pagesizes import A4


def extract(path, text):
    if not path:
        if not text.strip():
            raise ValueError("请上传文件或填写原文")
        return [("正文", text)]
    path = Path(path)
    if path.suffix.lower() == ".pdf":
        pdf = PdfReader(path)
        if pdf.is_encrypted:
            raise ValueError("请先解密 PDF")
        pages = [(f"第 {i} 页", page.extract_text() or "") for i, page in enumerate(pdf.pages, 1)]
        empty = [label for label, body in pages if not body.strip()]
        if empty:
            raise ValueError("以下页面没有可读文字，请先 OCR 或删除空页：" + "、".join(empty))
        if pages:
            return pages
    elif path.suffix.lower() == ".docx":
        parts = []
        for block in Document(path).iter_inner_content():
            if isinstance(block, Table):
                parts.extend(" | ".join(c.text for c in row.cells) for row in block.rows)
            else:
                parts.append(block.text)
        if any(s.strip(" |\n\t") for s in parts):
            return [("Word 正文", "\n".join(parts))]
    raise ValueError("未找到可读正文，请使用文字版 PDF 或 .docx")


def split(text, limit=1450):
    while len(text) > limit:
        stops = [m.end() for m in re.finditer(r"\n|[.!?]\s+|[。！？]", text[:limit])]
        end = stops[-1] if stops and stops[-1] >= limit // 3 else text.rfind(" ", 0, limit)
        if end < limit // 3:
            end = limit
        yield text[:end]
        text = text[end:]
    if text:
        yield text


def export(title, meta, sections, *, folder=None):
    folder = Path(folder or tempfile.mkdtemp(prefix="finbrief-"))
    pdf, word = folder / "FinBrief.pdf", folder / "FinBrief.docx"
    font = os.getenv("FINBRIEF_FONT", "C:/Windows/Fonts/msyh.ttc")
    if "BriefCN" not in pdfmetrics.getRegisteredFontNames():
        pdfmetrics.registerFont(TTFont("BriefCN", font))
    doc = Document()
    story = []
    def line(value, kind):
        size, color = [(21,"122941"), (10,"445E79"), (14,"1359AD"), (11,"213C57")][kind]
        p = doc.add_paragraph(style=["Title","Normal","Heading 2","Normal"][kind])
        p.paragraph_format.keep_with_next = kind in (0, 2)
        p.paragraph_format.line_spacing = 1.35
        r = p.add_run(value)
        r.font.name = "Microsoft YaHei"
        r._element.rPr.rFonts.set(qn("w:eastAsia"), "微软雅黑")
        r.font.size, r.font.color.rgb = Pt(size), RGBColor.from_string(color)
        style = ParagraphStyle("brief", fontName="BriefCN", fontSize=size, leading=size*1.65,
                               textColor=HexColor("#"+color), wordWrap="CJK",
                               spaceBefore=10 if kind==2 else 0, spaceAfter=6, keepWithNext=kind in (0,2))
        story.append(Paragraph(escape(value).replace("\n","<br/>"), style))
    line(title, 0)
    line(meta, 1)
    for heading, body in sections:
        line(heading, 2)
        line(body, 3)
    doc.sections[0].footer.paragraphs[0].text = "FinBrief    /    研究简报     ·     仅供信息整理"
    doc.save(word)
    def footer(canvas, document):
        canvas.setFont("BriefCN", 9)
        canvas.setFillColor(HexColor("#49657A"))
        canvas.drawString(54, 33, "FinBrief    /    研究简报     ·     仅供信息整理")
        canvas.drawRightString(A4[0]-54, 33, str(document.page))
    SimpleDocTemplate(str(pdf), pagesize=A4, leftMargin=54, rightMargin=54,
                      topMargin=50, bottomMargin=58).build(story, onFirstPage=footer, onLaterPages=footer)
    return str(pdf), str(word)
