"""Short, sourced entity descriptions from Wikipedia, cached in memory."""
from functools import lru_cache
import re

import requests


def _article(title, language):
    response = requests.get(
        f"https://{language}.wikipedia.org/w/api.php",
        params={"action": "query", "format": "json", "formatversion": 2,
                "titles": title, "redirects": 1, "prop": "extracts|pageprops|langlinks",
                "exintro": 1, "explaintext": 1, "exchars": 900, "lllang": "zh"},
        headers={"User-Agent": "FinBrief/1.0 (local financial research entity lookup)"},
        timeout=(3, 5),
    )
    response.raise_for_status()
    data = response.json()
    pages = data.get("query", {}).get("pages", [])
    if not pages or pages[0].get("missing") or "disambiguation" in pages[0].get("pageprops", {}):
        return None
    return pages[0]


def _short_summary(text, language):
    text = " ".join(text.split())
    if language == "zh":
        text = re.sub(r"[（(](?:英[语語]|英文|譯名|译名|發音|发音)[：:][^）)]*[）)]", "", text, count=1)
        sentences = re.split(r"(?<=[。！？])", text)
        finance = re.compile(r"金融|經濟|经济|商業|商业|銀行|银行|公司|證券|证券")
        limit = 100
    else:
        sentences = re.split(r"(?<=[.!?])\s+", text)
        finance = re.compile(r"\b(?:financ\w*|econom\w*|commercial|bank\w*|business)\b", re.I)
        limit = 240
    if not sentences:
        return ""
    selected = sentences[0].strip()
    if finance.search(selected) and len(selected) <= limit:
        return selected
    relevant = [sentence.strip() for sentence in sentences[1:] if finance.search(sentence)]
    if language == "zh" and relevant:
        definition = re.split(r"[，；]", selected, maxsplit=1)[0]
        if len(definition) >= 6 and re.search(r"是|為|为|位于|位於|成立|总部|總部", definition):
            selected = definition.rstrip("。！？") + "。"
        clauses = [clause.strip(" 。！？") for sentence in relevant
                   for clause in re.split(r"[，；]", sentence) if finance.search(clause)]
        clauses.sort(key=lambda clause: not bool(re.search(r"金融中心|金融服務|金融服务|銀行業|银行业", clause)))
        for clause in clauses:
            if len(clause) >= 6 and len(selected) + len(clause) + 1 <= limit:
                if re.match(r"^(?:同时|同時)(?:还是|還是)", clause):
                    return selected.rstrip("。") + "，也是" + clause[4:] + "。"
                return selected + clause + "。"
    # Keep the definition first, then prefer a financially relevant sentence.
    for sentence in relevant + [sentence for sentence in sentences[1:] if not finance.search(sentence)]:
        sentence = sentence.strip()
        if sentence and len(selected) + len(sentence) + 1 <= limit:
            selected = (selected + " " + sentence).strip()
            break
    if len(selected) > limit:
        selected = selected[:limit - 1].rstrip() + "…"
    return selected or (text[:limit - 1].rstrip() + "…" if len(text) > limit else text)


@lru_cache(maxsize=256)
def lookup(name, preferred):
    """Accept exact article titles and redirects; avoid search-result name collisions."""
    language = "en"
    article = _article(name, language)
    if article and preferred == "zh":
        links = article.get("langlinks", [])
        if links:
            try:
                translated = _article(links[0]["title"], "zh")
            except (requests.RequestException, ValueError, KeyError):
                translated = None
            if translated and translated.get("extract"):
                article, language = translated, "zh"
    elif not article and preferred == "zh":
        article, language = _article(name, "zh"), "zh"
    if not article or not article.get("extract"):
        return {"status": "missing"}
    return {"status": "found", "title": article["title"], "language": language,
            "summary": _short_summary(article["extract"], language),
            "url": f"https://{language}.wikipedia.org/?curid={article['pageid']}"}
