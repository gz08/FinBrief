"""Local, single-version article cache. Only completed exports are committed."""
from contextlib import closing
from datetime import datetime
from hashlib import sha256
import json
import os
from pathlib import Path
import sqlite3
import tempfile

from .documents import extract

DB = Path(os.getenv("LOCALAPPDATA", Path.home())) / "FinBrief" / "articles.sqlite3"


def identify(path, text):
    text = text or ""
    if path and text.strip():
        raise ValueError("文件和手填原文请只保留一种")
    pages = extract(path, text)
    body = " ".join(" ".join(part for _, part in pages).split())
    if not body:
        raise ValueError("没有可读原文")
    return sha256(body.encode()).hexdigest(), (Path(path).name if path else body[:45])


def connect():
    DB.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB, timeout=10)
    db.execute("""CREATE TABLE IF NOT EXISTS articles (
        id TEXT PRIMARY KEY, name TEXT, updated TEXT, data TEXT, pdf BLOB, word BLOB)""")
    return db


def history():
    with closing(connect()) as db:
        return [(f"{stamp}  ·  {name}  ·  {key[:6]}", key)
                for key, name, stamp in db.execute(
                    "SELECT id,name,updated FROM articles ORDER BY updated DESC,rowid DESC")]


def save(key, name, result, title, attr, *, snapshot=None):
    status, table, preview, report, pdf, word = result
    stamp = datetime.now().isoformat(sep=" ", timespec="seconds")
    data = dict(status=status, table=table, preview=preview, report=report,
                title=title, attribute=attr, updated=stamp, source=name)
    if snapshot is not None:
        data.update(schema=2, snapshot=snapshot)
    with closing(connect()) as db, db:
        db.execute("INSERT OR REPLACE INTO articles VALUES (?,?,?,?,?,?)",
                   (key, name, stamp, json.dumps(data, ensure_ascii=False),
                    Path(pdf).read_bytes(), Path(word).read_bytes()))


def read(key):
    """Reading a report must not materialize its PDF or create a temp folder."""
    if not key or not DB.exists():
        return None
    with closing(connect()) as db:
        row = db.execute("SELECT data FROM articles WHERE id=?", (key,)).fetchone()
    return json.loads(row[0]) if row else None


def json_export(data):
    details = {k: v for k, v in data.items() if k != "report"}
    details["columns"] = ["原文位置与摘录", "分析维度", "状态", "模型结果"]
    return json.dumps(details, ensure_ascii=False, indent=2)


def download(key, kind):
    if kind == "json":
        data = read(key)
        return json_export(data).encode("utf-8") if data else None
    if kind not in ("pdf", "docx") or not DB.exists():
        return None
    with closing(connect()) as db:
        query = "SELECT pdf FROM articles WHERE id=?" if kind == "pdf" else "SELECT word FROM articles WHERE id=?"
        row = db.execute(query, (key,)).fetchone()
    return row[0] if row else None


def load(key):
    if not key:
        return None
    with closing(connect()) as db:
        row = db.execute("SELECT data,pdf,word FROM articles WHERE id=?", (key,)).fetchone()
    if not row:
        return None
    data = json.loads(row[0])
    folder = Path(tempfile.mkdtemp(prefix="finbrief-history-"))
    files = [folder / ("FinBrief."+ext) for ext in ("pdf","docx","json")]
    for file, blob in zip(files, row[1:]):
        file.write_bytes(blob)
    files[2].write_text(json_export(data), encoding="utf-8")
    return (data["updated"],data["table"],data["preview"],data["report"],*map(str,files))
