#!/usr/bin/env python3
"""Crawl Taiwan junior high school websites with Crawl4AI + Scrapling + pypdf.

Uses headless Chromium (Crawl4AI) strictly for legitimate JS rendering,
redirect/<meta refresh> following, iframe processing, and clean Markdown
extraction of public school websites. TLS verification stays strictly enabled.
No anti-bot, Turnstile, or CAPTCHA bypasses are used.
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import io
import json
import os
import re
import sys

os.environ.setdefault("CRAWL4AI_NO_CLOUD_NOTICE", "1")
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urljoin, urlparse, urlunparse

import httpx
from crawl4ai import AsyncWebCrawler, BrowserConfig, CacheMode, CrawlerRunConfig
from pypdf import PdfReader
from scrapling.parser import Selector

USER_AGENT = "PaperBondSchoolVerifier/1.1 (+https://paperbond.jjmowlab.com/schools)"

KNOWN_PUBLISHERS = ("康軒", "翰林", "南一", "佳音", "何嘉仁", "朗文", "牛津", "三民", "龍騰")
PUBLISHER_RE = re.compile("|".join(KNOWN_PUBLISHERS))

NON_ENGLISH_SUBJECT_RE = re.compile(
    r"(?:國文|國語|數學|自然|社會|歷史|地理|公民|生物|理化|地科|地球科學|"
    r"健體|健康與體育|健康教育|體育|藝術|音樂|美術|視覺藝術|表演藝術|"
    r"科技|資訊科技|生活科技|綜合活動|本土語|閩南語|客語|原住民族語|"
    r"輔導|童軍|家政|英語會話)"
)

CANDIDATE_KEYWORDS = (
    "行事曆",
    "段考",
    "定期評量",
    "定期考查",
    "考試範圍",
    "教科書",
    "教材版本",
    "課本版本",
    "選用版本",
    "教務處",
    "教學組",
    "註冊組",
)

SKIP_EXT_RE = re.compile(
    r"\.(?:jpg|jpeg|png|gif|webp|svg|ico|css|js|mp4|mp3|avi|zip|rar|7z|exe)$", re.I
)
SKIP_TITLE_RE = re.compile(
    r"(?:段考試題|考古題|學區範圍|教師甄選|簡章|研習|獎助學金|成績優異|滿意度問卷|榮譽榜)"
)

SOURCE_PRIORITY = {
    "correction_notice": 4,
    "exam_schedule": 3,
    "exam_scope": 3,
    "textbook_adoption": 3,
    "calendar": 2,
    "moe_directory": 1,
    "other": 1,
}

KIND_PRIORITY = {
    "textbook_adoption": 5,
    "exam_scope": 4,
    "exam_schedule": 4,
    "calendar": 3,
    "correction_notice": 3,
    "other": 1,
    "moe_directory": 0,
}

EXAM_DEFS = (
    ("exam_1", "第一次段考", re.compile(r"(?:第\s*[1一]\s*次\s*(?:段考|定期評量|定期考查))")),
    ("exam_2", "第二次段考", re.compile(r"(?:第\s*[2二]\s*次\s*(?:段考|定期評量|定期考查))")),
    ("exam_3", "第三次段考", re.compile(r"(?:第\s*[3三]\s*次\s*(?:段考|定期評量|定期考查)|期末(?:考|評量))")),
)

EXAM_NOISE_RE = re.compile(
    r"(?:命題|審題|試卷|繳交|公布|公告|日程|報名|補考|複習|成績|檢討|作業|總檢查|範圍表|高[一二三]|高中部|普[一二三]|技高)"
)

GRADE_MATCHERS = (
    (7, re.compile(r"(?:七年級|7年級|國一|七上|七下)")),
    (8, re.compile(r"(?:八年級|8年級|國二|八上|八下)")),
    (9, re.compile(r"(?:九年級|9年級|國三|九上|九下)")),
)

DATE_RANGE_RE = re.compile(
    r"(\d{1,2})\s*[/月.]\s*(\d{1,2})\s*日?\s*(?:[~～\-－至到、])\s*(?:(\d{1,2})\s*[/月.]\s*)?(\d{1,2})\s*日?"
)
ENG_DATE_RE = re.compile(r"英文(?:科)?\s*[:：]?\s*(\d{1,2})\s*[/月.]\s*(\d{1,2})\s*日?")
ENGLISH_RE = re.compile(r"(?:英[語文]|English)", re.I)
UNIT_RANGE_RE = re.compile(
    r"(?:Unit|Lesson|U|L)\s*(\d{1,2})\s*(?:[~～\-－至到])\s*(?:Unit|Lesson|U|L)?\s*(\d{1,2})|"
    r"第\s*(\d{1,2})\s*(?:[~～\-－至到])\s*(\d{1,2})\s*課",
    re.I,
)
UNIT_SINGLE_RE = re.compile(r"\b(?:Unit|Lesson|U|L)\s*(\d{1,2})\b", re.I)
META_REFRESH_RE = re.compile(
    r'<meta\b[^>]*http-equiv\s*=\s*["\']?refresh["\']?[^>]*content\s*=\s*["\']([^"\']+)["\'][^>]*>|'
    r'<meta\b[^>]*content\s*=\s*["\']([^"\']+)["\'][^>]*http-equiv\s*=\s*["\']?refresh["\']?[^>]*>',
    re.I,
)


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def build_candidate_home_urls(official_url: str) -> list[str]:
    candidates: list[str] = []
    seen: set[str] = set()

    def add(url: str) -> None:
        u = url.strip()
        if u and u not in seen:
            seen.add(u)
            candidates.append(u)

    add(official_url)
    if official_url.lower().startswith("http://"):
        add("https://" + official_url[7:])
    try:
        parsed = urlparse(official_url)
        host = parsed.hostname or ""
        if host.lower().startswith("www."):
            netloc = host[4:]
            if parsed.port:
                netloc = f"{netloc}:{parsed.port}"
            bare = urlunparse(("https", netloc, parsed.path or "/", parsed.params, parsed.query, ""))
            add(bare)
    except ValueError:
        pass
    return candidates


def extract_meta_refresh_url(html: str, base_url: str) -> str | None:
    m = META_REFRESH_RE.search(html or "")
    if not m:
        return None
    content = m.group(1) or m.group(2) or ""
    um = re.search(r"url\s*=\s*['\"]?([^'\";\s]+)", content, re.I)
    if not um:
        return None
    target = um.group(1).strip()
    if not target or target.lower().startswith(("javascript:", "data:")):
        return None
    resolved = urljoin(base_url, target)
    if urlparse(resolved).scheme not in ("http", "https"):
        return None
    return resolved


def normalize_pdf_spacing(text: str) -> str:
    text = re.sub(r"([\u4e00-\u9fff])\s+([\u4e00-\u9fff])", r"\1\2", text)
    text = re.sub(r"([\u4e00-\u9fff])\s+([\u4e00-\u9fff])", r"\1\2", text)
    text = re.sub(r"(\d)\s+(\d)", r"\1\2", text)
    text = re.sub(r"(\d)\s+(學年度|年|月|日)", r"\1\2", text)
    text = re.sub(r"(第)\s*([123一二三])\s*(學期|次)", r"\1\2\3", text)
    text = re.sub(r"\(\s+", "(", text)
    text = re.sub(r"\s+\)", ")", text)
    return text


def extract_academic_term(text: str) -> tuple[int, int] | None:
    norm = normalize_pdf_spacing(text)
    ym = re.search(r"(1[12]\d)\s*學年度", norm)
    if not ym:
        return None
    year = int(ym.group(1))
    if re.search(r"(?:第\s*[1一]\s*學期|上學期)", norm):
        return (year, 1)
    if re.search(r"(?:第\s*[2二]\s*學期|下學期)", norm):
        return (year, 2)
    return None


def roc_to_iso(academic_year: int, semester: int, month: int, day: int) -> str | None:
    if not (1 <= month <= 12 and 1 <= day <= 31):
        return None
    ad_year = academic_year + 1911 if (semester == 1 and month >= 8) else academic_year + 1912
    try:
        datetime(ad_year, month, day)
    except ValueError:
        return None
    return f"{ad_year:04d}-{month:02d}-{day:02d}"


def extract_exam_events(
    text: str,
    academic_year: int,
    semester: int,
    moe_code: str,
    source_kind: str,
    source_url: str,
) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    lines = [normalize_pdf_spacing(line) for line in text.splitlines()]
    for code, label, pattern in EXAM_DEFS:
        for i, line in enumerate(lines):
            m = pattern.search(line)
            if not m:
                continue
            combined = line + " " + (lines[i + 1] if i + 1 < len(lines) else "")
            # Reject administrative/high-school noise near the exam label
            label_context = line[max(0, m.start() - 10) : m.end() + 20]
            if EXAM_NOISE_RE.search(label_context):
                continue
            after = combined[m.end() : m.end() + 80]
            win_start = max(0, m.start() - 20)
            window = combined[win_start : m.end() + 80]
            rm = DATE_RANGE_RE.search(after) or DATE_RANGE_RE.search(window)
            if not rm:
                continue
            sm, sd = int(rm.group(1)), int(rm.group(2))
            em = int(rm.group(3)) if rm.group(3) else sm
            ed = int(rm.group(4))
            start_date = roc_to_iso(academic_year, semester, sm, sd)
            end_date = roc_to_iso(academic_year, semester, em, ed)
            if not start_date or not end_date or end_date < start_date:
                continue
            # Real Taiwan JHS periodic exams last 1-4 days; reject long windows
            duration_days = (
                datetime.strptime(end_date, "%Y-%m-%d") - datetime.strptime(start_date, "%Y-%m-%d")
            ).days
            if duration_days > 4:
                continue
            eng_date: str | None = None
            em_match = ENG_DATE_RE.search(window)
            if em_match:
                cand = roc_to_iso(academic_year, semester, int(em_match.group(1)), int(em_match.group(2)))
                if cand and start_date <= cand <= end_date:
                    eng_date = cand
            events.append(
                {
                    "moeCode": moe_code,
                    "academicYear": academic_year,
                    "semester": semester,
                    "examCode": code,
                    "examLabel": label,
                    "applicableGrades": [7, 8, 9],
                    "startDate": start_date,
                    "endDate": end_date,
                    "englishExamDate": eng_date,
                    "status": "verified",
                    "revision": 1,
                    "sourceKind": source_kind,
                    "sourceUrl": source_url,
                    "publishedDate": None,
                }
            )
            break
    return events


def extract_textbook_adoptions(
    text: str,
    academic_year: int,
    semester: int | None,
    moe_code: str,
    source_kind: str,
    source_url: str,
) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    seen_grades: set[int] = set()
    doc_mentions_english = bool(ENGLISH_RE.search(text))
    doc_english_scoped = source_kind == "textbook_adoption" and bool(ENGLISH_RE.search(text[:600]))
    current_section_english = False
    active_table_grades: list[int] = []

    for raw_line in text.splitlines():
        line = normalize_pdf_spacing(raw_line.strip())
        if not line:
            continue
        has_english = bool(ENGLISH_RE.search(line))
        has_other = bool(NON_ENGLISH_SUBJECT_RE.search(line))
        matched_grades = [g for g, pat in GRADE_MATCHERS if pat.search(line)]
        matched_pubs = PUBLISHER_RE.findall(line)

        if len(matched_grades) >= 2 and not matched_pubs:
            active_table_grades = matched_grades
            continue

        if has_english and not matched_pubs and not has_other:
            current_section_english = True
            continue
        if has_other and not has_english and not matched_pubs:
            current_section_english = False
            continue
        if not matched_pubs:
            continue

        # Strict guard against non-English subjects
        if has_other and not has_english:
            continue
        if not has_english and not current_section_english:
            if not (doc_english_scoped and doc_mentions_english):
                continue

        if has_english and not matched_grades and active_table_grades:
            # Handle Markdown table rows like "| 英語 | 康軒 | 翰林 | 佳音 |"
            cells = [c.strip() for c in line.split("|") if c.strip()] if "|" in line else []
            if len(cells) >= 2:
                # Find publisher per column aligned after subject cell
                row_pubs = [PUBLISHER_RE.search(c).group(0) for c in cells if PUBLISHER_RE.search(c)]
                if row_pubs:
                    matched_pubs = row_pubs
            for i in range(min(len(active_table_grades), len(matched_pubs))):
                g = active_table_grades[i]
                if g not in seen_grades:
                    seen_grades.add(g)
                    results.append(
                        _adoption_obj(moe_code, academic_year, semester, g, matched_pubs[i], source_kind, source_url)
                    )
            continue

        if len(matched_grades) == 1:
            g = matched_grades[0]
            if g not in seen_grades:
                seen_grades.add(g)
                results.append(
                    _adoption_obj(moe_code, academic_year, semester, g, matched_pubs[0], source_kind, source_url)
                )
        elif len(matched_grades) > 1 and len(matched_pubs) == len(matched_grades):
            for g, pub in zip(matched_grades, matched_pubs):
                if g not in seen_grades:
                    seen_grades.add(g)
                    results.append(
                        _adoption_obj(moe_code, academic_year, semester, g, pub, source_kind, source_url)
                    )
        elif len(matched_grades) > 1 and len(matched_pubs) == 1:
            for g in matched_grades:
                if g not in seen_grades:
                    seen_grades.add(g)
                    results.append(
                        _adoption_obj(moe_code, academic_year, semester, g, matched_pubs[0], source_kind, source_url)
                    )
    return results


def _adoption_obj(
    moe_code: str,
    academic_year: int,
    semester: int | None,
    grade: int,
    publisher: str,
    source_kind: str,
    source_url: str,
) -> dict[str, Any]:
    return {
        "moeCode": moe_code,
        "academicYear": academic_year,
        "semester": semester,
        "grade": grade,
        "subject": "english",
        "publisher": publisher,
        "edition": None,
        "status": "verified",
        "sourceKind": source_kind,
        "sourceUrl": source_url,
    }


def extract_exam_scopes_english(text: str) -> list[str]:
    """Extract unit codes strictly from English-scoped lines/blocks."""
    english_lines: list[str] = []
    lines = text.splitlines()
    for i, raw in enumerate(lines):
        line = normalize_pdf_spacing(raw.strip())
        if not line:
            continue
        if ENGLISH_RE.search(line):
            english_lines.append(line)
            if i + 1 < len(lines) and not NON_ENGLISH_SUBJECT_RE.search(lines[i + 1]):
                english_lines.append(normalize_pdf_spacing(lines[i + 1].strip()))
    if not english_lines:
        return []
    blob = "\n".join(english_lines)
    units: set[int] = set()
    for m in UNIT_RANGE_RE.finditer(blob):
        s_raw = m.group(1) or m.group(3)
        e_raw = m.group(2) or m.group(4)
        s, e = int(s_raw), int(e_raw)
        if 1 <= s <= e <= 15 and (e - s) <= 10:
            units.update(range(s, e + 1))
    if not units:
        for m in UNIT_SINGLE_RE.finditer(blob):
            n = int(m.group(1))
            if 1 <= n <= 12:
                units.add(n)
    return [f"U{n}" for n in sorted(units)]


def reconcile_exam_events(candidates: list[dict[str, Any]]) -> list[dict[str, Any]]:
    grouped: dict[str, list[dict[str, Any]]] = {}
    for c in candidates:
        key = f"{c['moeCode']}:{c['academicYear']}:{c['semester']}:{c['examCode']}"
        grouped.setdefault(key, []).append(c)
    resolved: list[dict[str, Any]] = []
    for items in grouped.values():
        items.sort(
            key=lambda x: (SOURCE_PRIORITY.get(x["sourceKind"], 1), x.get("publishedDate") or ""),
            reverse=True,
        )
        top = dict(items[0])
        top_p = SOURCE_PRIORITY.get(top["sourceKind"], 1)
        disagree = any(
            SOURCE_PRIORITY.get(o["sourceKind"], 1) == top_p
            and (o.get("publishedDate") or "") == (top.get("publishedDate") or "")
            and (o["startDate"] != top["startDate"] or o["endDate"] != top["endDate"])
            for o in items
        )
        if disagree:
            top["status"] = "conflict"
        resolved.append(top)
    return resolved


def reconcile_textbook_adoptions(candidates: list[dict[str, Any]]) -> list[dict[str, Any]]:
    grouped: dict[str, list[dict[str, Any]]] = {}
    for c in candidates:
        sem = "null" if c["semester"] is None else str(c["semester"])
        key = f"{c['moeCode']}:{c['academicYear']}:{sem}:{c['grade']}:{c['subject']}"
        grouped.setdefault(key, []).append(c)
    resolved: list[dict[str, Any]] = []
    for items in grouped.values():
        items.sort(key=lambda x: SOURCE_PRIORITY.get(x["sourceKind"], 1), reverse=True)
        top = dict(items[0])
        top_p = SOURCE_PRIORITY.get(top["sourceKind"], 1)
        conflict = any(
            SOURCE_PRIORITY.get(o["sourceKind"], 1) == top_p and o["publisher"] != top["publisher"]
            for o in items
        )
        if conflict:
            top["status"] = "conflict"
        resolved.append(top)
    return resolved


def discover_links_scrapling(
    html: str, base_url: str, max_links: int = 12, preferred_year: int | None = None
) -> list[dict[str, Any]]:
    if not html:
        return []
    try:
        selector = Selector(html)
    except Exception:
        return []

    base_origin = ""
    try:
        p = urlparse(base_url)
        base_origin = f"{p.scheme}://{p.netloc}"
    except ValueError:
        pass

    results: list[dict[str, Any]] = []
    seen: set[str] = set()
    for a in selector.css("a[href]"):
        raw_href = (a.attrib.get("href") or "").strip()
        raw_title = " ".join((a.get_all_text(ignore_tags=("script", "style")) or "").split()).strip()
        if not raw_href or raw_href.lower().startswith(("#", "javascript:", "mailto:", "tel:", "data:")):
            continue
        if raw_title and SKIP_TITLE_RE.search(raw_title):
            continue
        combined = f"{raw_title} {raw_href}"
        if not any(kw in combined for kw in CANDIDATE_KEYWORDS):
            continue
        try:
            resolved = urljoin(base_url, raw_href)
            parsed = urlparse(resolved)
            if parsed.scheme not in ("http", "https"):
                continue
            if SKIP_EXT_RE.search(parsed.path):
                continue
            if parsed.hostname == "calendar.google.com":
                continue
            if base_origin and f"{parsed.scheme}://{parsed.netloc}" != base_origin:
                if not re.search(r"(?:行事曆|段考|定期評量|考試範圍|教科書|版本)", raw_title):
                    continue
            resolved = urlunparse((parsed.scheme, parsed.netloc, parsed.path, parsed.params, parsed.query, ""))
        except ValueError:
            continue
        if resolved in seen:
            continue
        seen.add(resolved)

        if re.search(r"教科書|教材版本|課本版本|選用版本", combined):
            kind = "textbook_adoption"
        elif "範圍" in combined:
            kind = "exam_scope"
        elif re.search(r"段考|定期評量|定期考查", combined):
            kind = "exam_schedule"
        elif "行事曆" in combined:
            kind = "calendar"
        else:
            kind = "other"

        score = KIND_PRIORITY[kind]
        if preferred_year and str(preferred_year) in combined:
            score += 5
        if urlparse(resolved).path.lower().endswith(".pdf"):
            score += 2
        if re.search(r"(?:114|113|112|111|110)", raw_title) and not (preferred_year and str(preferred_year) in raw_title):
            score -= 3
        results.append({"url": resolved, "title": (raw_title or resolved)[:200], "kind": kind, "score": score})

    results.sort(key=lambda x: x["score"], reverse=True)
    return results[:max_links]


def extract_pdf_text_pypdf(data: bytes) -> str:
    reader = PdfReader(io.BytesIO(data))
    pages = []
    for page in reader.pages:
        txt = page.extract_text() or ""
        if txt:
            pages.append(txt)
    return "\n".join(pages)


async def fetch_pdf(client: httpx.AsyncClient, url: str) -> tuple[bytes, int, str] | None:
    resp = await client.get(url, follow_redirects=True)
    if resp.status_code >= 400:
        return None
    content = resp.content
    if len(content) > 10 * 1024 * 1024:
        return None
    mime = resp.headers.get("content-type", "")
    return (content, resp.status_code, mime[:120])


async def crawl_single_school(
    school: dict[str, Any],
    crawler: AsyncWebCrawler,
    http_client: httpx.AsyncClient,
    academic_year: int,
    semester: int,
    timeout_ms: int,
) -> dict[str, Any]:
    checked_at = now_iso()
    official_url = school.get("officialUrl")
    if not official_url:
        return {
            "school": {**school, "urlStatus": "missing", "verificationStatus": "missing", "lastVerifiedAt": checked_at},
            "sources": [],
            "terms": [],
            "examEvents": [],
            "examScopes": [],
            "textbookAdoptions": [],
        }

    run_cfg = CrawlerRunConfig(
        cache_mode=CacheMode.BYPASS,
        wait_until="domcontentloaded",
        page_timeout=timeout_ms,
        delay_before_return_html=0.6,
        process_iframes=True,
        verbose=False,
    )

    home_result = None
    effective_url = official_url
    for candidate_url in build_candidate_home_urls(official_url):
        try:
            res = await crawler.arun(url=candidate_url, config=run_cfg)
            if res and res.success and (res.status_code or 200) < 400:
                home_result = res
                effective_url = res.redirected_url or res.url or candidate_url
                break
            if res and home_result is None:
                home_result = res
        except Exception:
            continue

    if not home_result or not home_result.success or (home_result.status_code or 0) >= 400:
        status_code = getattr(home_result, "status_code", None)
        sources = (
            [
                {
                    "moeCode": school["moeCode"],
                    "sourceKind": "other",
                    "title": "School Homepage",
                    "sourceUrl": official_url,
                    "publishedDate": None,
                    "contentHash": None,
                    "mimeType": "text/html",
                    "httpStatus": status_code,
                    "checkedAt": checked_at,
                    "status": "broken",
                }
            ]
            if status_code
            else []
        )
        return {
            "school": {**school, "urlStatus": "unreachable", "verificationStatus": "unreachable", "lastVerifiedAt": checked_at},
            "sources": sources,
            "terms": [],
            "examEvents": [],
            "examScopes": [],
            "textbookAdoptions": [],
        }

    html = home_result.html or ""
    home_md = str(home_result.markdown or "")

    # Follow up to 2 meta-refresh redirects if Crawl4AI returned a stub redirect page
    seen_refresh = {effective_url}
    for _ in range(2):
        refresh_url = extract_meta_refresh_url(html, effective_url)
        if not refresh_url or refresh_url in seen_refresh or len(html) > 2000:
            break
        seen_refresh.add(refresh_url)
        try:
            r2 = await crawler.arun(url=refresh_url, config=run_cfg)
            if r2 and r2.success and (r2.status_code or 200) < 400:
                html = r2.html or ""
                home_md = str(r2.markdown or "")
                effective_url = r2.redirected_url or r2.url or refresh_url
            else:
                break
        except Exception:
            break

    sources: list[dict[str, Any]] = []
    candidate_exams: list[dict[str, Any]] = []
    candidate_adoptions: list[dict[str, Any]] = []
    scopes: list[dict[str, Any]] = []
    has_verified_calendar = False

    # Occasionally the homepage itself lists current-term exam dates or textbooks
    home_term = extract_academic_term(home_md)
    if home_term and home_term[0] == academic_year and home_term[1] == semester:
        candidate_exams.extend(
            extract_exam_events(home_md, academic_year, semester, school["moeCode"], "other", effective_url)
        )
        candidate_adoptions.extend(
            extract_textbook_adoptions(home_md, academic_year, semester, school["moeCode"], "other", effective_url)
        )

    queue = discover_links_scrapling(html, effective_url, max_links=10, preferred_year=academic_year)
    visited: set[str] = {effective_url}
    expanded_pages = 0
    subpage_limit = 12

    while queue and len(visited) <= subpage_limit:
        link = queue.pop(0)
        url = link["url"]
        if url in visited:
            continue
        visited.add(url)

        is_pdf_hint = urlparse(url).path.lower().endswith(".pdf")
        text = ""
        sub_html = ""
        content_hash: str | None = None
        http_status: int | None = None
        mime = ""
        src_status = "active"

        try:
            if is_pdf_hint:
                pdf_res = await fetch_pdf(http_client, url)
                if not pdf_res:
                    continue
                raw_bytes, http_status, mime = pdf_res
                content_hash = sha256_bytes(raw_bytes)
                try:
                    text = extract_pdf_text_pypdf(raw_bytes)
                except Exception:
                    src_status = "parse_failed"
            else:
                res = await crawler.arun(url=url, config=run_cfg)
                if not res or not res.success or (res.status_code or 0) >= 400:
                    continue
                http_status = res.status_code or 200
                sub_html = res.html or ""
                text = str(res.markdown or "")
                mime = "text/html"
                content_hash = sha256_bytes(sub_html.encode("utf-8", errors="ignore"))

                # 1-hop expansion from office pages, CMS list pages, or announcement articles with PDF attachments
                if expanded_pages < 5 and (
                    link["kind"] == "other" or re.search(r"/p/(?:403|406|412|426)-", url)
                ):
                    expanded_pages += 1
                    nested = discover_links_scrapling(
                        sub_html, res.redirected_url or url, max_links=6, preferred_year=academic_year
                    )
                    for n in reversed(nested):
                        if n["url"] not in visited and (
                            n["kind"] != "other" or urlparse(n["url"]).path.lower().endswith(".pdf")
                        ):
                            queue.insert(0, n)
        except Exception:
            continue

        sources.append(
            {
                "moeCode": school["moeCode"],
                "sourceKind": link["kind"],
                "title": link["title"],
                "sourceUrl": url,
                "publishedDate": None,
                "contentHash": content_hash,
                "mimeType": mime,
                "httpStatus": http_status,
                "checkedAt": checked_at,
                "status": src_status,
            }
        )

        if src_status != "active" or not text.strip():
            continue

        detected_term = extract_academic_term(text)
        target_year = detected_term[0] if detected_term else academic_year
        target_sem = detected_term[1] if detected_term else semester
        is_current_year = target_year == academic_year
        is_current_term = is_current_year and target_sem == semester

        # Strictly reject documents explicitly from another academic year
        if detected_term and not is_current_year:
            continue

        if link["kind"] == "calendar" and is_current_term:
            has_verified_calendar = True

        if is_current_term:
            events = extract_exam_events(text, target_year, target_sem, school["moeCode"], link["kind"], url)
            candidate_exams.extend(events)

            if link["kind"] == "exam_scope" and events:
                unit_codes = extract_exam_scopes_english(text)
                if unit_codes:
                    for grade in (7, 8, 9):
                        scopes.append(
                            {
                                "moeCode": school["moeCode"],
                                "examCode": events[0]["examCode"],
                                "grade": grade,
                                "subject": "english",
                                "unitCodes": unit_codes,
                                "rawScopeText": None,
                                "pageRange": None,
                                "supplementalNotes": None,
                                "status": "verified",
                                "revision": 1,
                                "sourceKind": link["kind"],
                                "sourceUrl": url,
                            }
                        )

        if is_current_year:
            candidate_adoptions.extend(
                extract_textbook_adoptions(text, target_year, target_sem, school["moeCode"], link["kind"], url)
            )

    exam_events = reconcile_exam_events(candidate_exams)
    adoptions = reconcile_textbook_adoptions(candidate_adoptions)
    has_conflict = any(e["status"] == "conflict" for e in exam_events) or any(
        a["status"] == "conflict" for a in adoptions
    )
    verification_status = (
        "conflict"
        if has_conflict
        else ("verified" if (has_verified_calendar and exam_events and adoptions) else "partial")
    )
    terms = (
        [
            {
                "moeCode": school["moeCode"],
                "academicYear": academic_year,
                "semester": semester,
                "calendarStatus": "verified" if has_verified_calendar else "pending",
                "calendarVersion": 1,
                "termStartDate": None,
                "termEndDate": None,
                "lastCheckedAt": checked_at,
            }
        ]
        if (has_verified_calendar or exam_events)
        else []
    )

    return {
        "school": {
            **school,
            "urlStatus": "valid",
            "verificationStatus": verification_status,
            "lastVerifiedAt": checked_at,
        },
        "sources": sources,
        "terms": terms,
        "examEvents": exam_events,
        "examScopes": scopes,
        "textbookAdoptions": adoptions,
    }


def load_jsonl(path: Path) -> list[dict[str, Any]]:
    if not path.exists():
        return []
    out: list[dict[str, Any]] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line:
            out.append(json.loads(line))
    return out


async def main_async(args: argparse.Namespace) -> None:
    snapshot = json.loads(Path(args.snapshot).read_text(encoding="utf-8"))
    schools: list[dict[str, Any]] = snapshot["schools"]
    academic_year = args.academic_year or snapshot["academicYear"]
    semester = args.semester

    if args.moe_codes:
        wanted = {c.strip() for c in args.moe_codes.split(",") if c.strip()}
        schools = [s for s in schools if s["moeCode"] in wanted]

    if args.prior and args.only_incomplete:
        prior_rows = load_jsonl(Path(args.prior))
        verified_codes = {
            r["school"]["moeCode"]
            for r in prior_rows
            if r["school"]["verificationStatus"] == "verified"
        }
        schools = [s for s in schools if s["moeCode"] not in verified_codes]

    output_path = Path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    done_codes: set[str] = set()
    if args.resume and output_path.exists():
        for row in load_jsonl(output_path):
            done_codes.add(row["school"]["moeCode"])
        schools = [s for s in schools if s["moeCode"] not in done_codes]
    else:
        output_path.write_text("", encoding="utf-8")

    if args.limit and args.limit > 0:
        schools = schools[: args.limit]

    print(
        f"Crawl4AI+Scrapling starting: year={academic_year} sem={semester} "
        f"target={len(schools)} (resumed_skip={len(done_codes)}) "
        f"concurrency={args.concurrency} timeoutMs={args.timeout_ms} -> {output_path}",
        flush=True,
    )

    if not schools:
        print("Nothing to crawl.", flush=True)
        return

    browser_cfg = BrowserConfig(
        headless=True,
        verbose=False,
        ignore_https_errors=False,
        user_agent=USER_AGENT,
    )

    sem = asyncio.Semaphore(max(1, min(args.concurrency, 8)))
    write_lock = asyncio.Lock()
    counts = {
        "completed": 0,
        "valid": 0,
        "unreachable": 0,
        "missing": 0,
        "verified": 0,
        "partial": 0,
        "conflict": 0,
        "withExams": 0,
        "withAdoptions": 0,
        "withScopes": 0,
    }
    total = len(schools)

    async with AsyncWebCrawler(config=browser_cfg) as crawler:
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(args.timeout_ms / 1000.0),
            headers={"User-Agent": USER_AGENT},
            verify=True,
        ) as http_client:

            async def worker(school: dict[str, Any]) -> None:
                async with sem:
                    result = await crawl_single_school(
                        school=school,
                        crawler=crawler,
                        http_client=http_client,
                        academic_year=academic_year,
                        semester=semester,
                        timeout_ms=args.timeout_ms,
                    )
                    async with write_lock:
                        with output_path.open("a", encoding="utf-8") as fh:
                            fh.write(json.dumps(result, ensure_ascii=False) + "\n")
                        counts["completed"] += 1
                        ust = result["school"]["urlStatus"]
                        vst = result["school"]["verificationStatus"]
                        if ust in counts:
                            counts[ust] += 1
                        if vst in counts and vst not in ("unreachable", "missing"):
                            counts[vst] += 1
                        if result["examEvents"]:
                            counts["withExams"] += 1
                        if result["textbookAdoptions"]:
                            counts["withAdoptions"] += 1
                        if result["examScopes"]:
                            counts["withScopes"] += 1
                        done = counts["completed"]
                        if done % 25 == 0 or done == total or total <= 20:
                            print(
                                f"Progress {done}/{total}: valid={counts['valid']} unreach={counts['unreachable']} "
                                f"verified={counts['verified']} conflict={counts['conflict']} "
                                f"exams={counts['withExams']} adoptions={counts['withAdoptions']} scopes={counts['withScopes']}",
                                flush=True,
                            )

            await asyncio.gather(*(worker(s) for s in schools))

    print(f"Completed {counts['completed']} schools -> {output_path}", flush=True)


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Crawl Taiwan JHS sites with Crawl4AI + Scrapling")
    p.add_argument("--snapshot", default="data/schools/moe-junior-high-directory.json")
    p.add_argument("--prior", default=None)
    p.add_argument("--only-incomplete", action="store_true")
    p.add_argument("--moe-codes", default=None, help="Comma-separated MOE codes to crawl")
    p.add_argument("--output", default="output/school-verification/crawl4ai-115-1.jsonl")
    p.add_argument("--academic-year", type=int, default=115)
    p.add_argument("--semester", type=int, choices=[1, 2], default=1)
    p.add_argument("--concurrency", type=int, default=5)
    p.add_argument("--timeout-ms", type=int, default=15000)
    p.add_argument("--limit", type=int, default=0)
    p.add_argument("--resume", action="store_true")
    return p.parse_args()


if __name__ == "__main__":
    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())
    asyncio.run(main_async(parse_args()))
