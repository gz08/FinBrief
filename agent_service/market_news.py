"""Public headlines only. No user text or credentials leave the workspace."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
from html import unescape
from threading import Lock
from time import monotonic
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET
import re

import requests

SOURCES = {
    "FXStreet": "https://www.fxstreet.com/rss/news",
    "Gold-Eagle": "https://www.gold-eagle.com/rss.xml",
}
INTERVAL = 900
_lock = Lock()
_cache = {}
_next = 0


def plain(value):
    return " ".join(unescape(re.sub(r"<[^>]*>", " ", value or "")).split())


def parse(raw, url, now):
    if len(raw) > 2_000_000 or b"<!DOCTYPE" in raw.upper():
        raise ValueError("Invalid feed")
    root = ET.fromstring(raw)
    if root.tag != "rss" or not root.findall("./channel/item"):
        raise ValueError("Expected RSS items")
    for item in root.findall("./channel/item")[:100]:
        try:
            title = plain(item.findtext("title"))
            if not re.search(r"\bgold\b|\bxau(?:usd)?\b", title, re.I):
                continue
            link = item.findtext("link", "").strip()
            parts = urlsplit(link)
            if parts.scheme != "https" or parts.netloc != urlsplit(url).netloc:
                continue
            stamp = parsedate_to_datetime(item.findtext("pubDate", ""))
            if not stamp.tzinfo or not now - timedelta(days=120) <= stamp <= now:
                continue
            body = re.sub(r'<div class="views-field-byline">.*?</div>', '',
                          item.findtext("description") or "", flags=re.S)
            words = plain(body).split()
            yield dict(title=title[:250], url=link,
                       excerpt=" ".join(words[:22]) + ("…" if len(words)>22 else ""),
                       published=stamp.astimezone(timezone.utc).isoformat())
        except (ValueError, TypeError, OverflowError):
            continue


def retrieve(name):
    url = SOURCES[name]
    with requests.get(url, timeout=(3, 6), stream=True, allow_redirects=False) as res:
        res.raise_for_status()
        data = bytearray()
        for chunk in res.iter_content(16384):
            data.extend(chunk)
            if len(data) > 2_000_000:
                raise ValueError("Feed too large")
    return list(parse(bytes(data), url, datetime.now(timezone.utc)))


def headlines():
    global _next
    with _lock:
        if monotonic() >= _next:
            with ThreadPoolExecutor(max_workers=2) as pool:
                jobs = {k: pool.submit(retrieve, k) for k in SOURCES}
                for name, job in jobs.items():
                    state = _cache.setdefault(name, dict(items=[], checked=None))
                    try:
                        rows = job.result()
                        now = datetime.now(timezone.utc)
                        merged = {x["url"]: x for x in state["items"] + rows}
                        cutoff = (now - timedelta(days=120)).isoformat()
                        recent = [x for x in merged.values() if x["published"] >= cutoff]
                        state.update(items=sorted(recent, key=lambda x:x["published"], reverse=True)[:80],
                                     checked=now.isoformat(), stale=False)
                    except (requests.RequestException, ET.ParseError, ValueError):
                        state["stale"] = True
            _next = monotonic() + (90 if any(v["stale"] for v in _cache.values()) else INTERVAL)
        return {k: v.copy() for k,v in _cache.items()}
