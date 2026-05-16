"""Ingestion pipeline for Lexaffin worker.

Supports text, pdf (bytes), url, and ticker source types. Each source row
carries a `domain` hint (legal | tax | financial | other) so retrieval
can be domain-filtered if needed.
"""
import io
import re
from typing import List, Optional, Tuple
from uuid import uuid4

import httpx
import yfinance as yf
from bs4 import BeautifulSoup
from pypdf import PdfReader

from app.core.config import settings
from app.db.supabase_client import get_service_client
from app.services.analyzer import analyze_text
from app.services.embedder import embed_texts


# ---------- Domain heuristics ----------
_LEGAL_KW = re.compile(
    r"\b(agreement|contract|clause|indemnif|terminat|jurisdict|arbitrat|"
    r"non[- ]compete|nda|confidentiality|llp|pvt\.?\s?ltd|articles? of association|"
    r"shareholder|board resolution|memorandum|companies act|moa|aoa)\b",
    re.IGNORECASE,
)
_TAX_KW = re.compile(
    r"\b(income tax|gst|tds|tcs|capital gains?|section 80|deduction|"
    r"hsn|sac|itr[- ]?\d|gstr[- ]?\d|tan|pan|return filing|"
    r"assessment year|financial year|fy\s?20\d\d|ay\s?20\d\d)\b",
    re.IGNORECASE,
)
_FINANCIAL_KW = re.compile(
    r"\b(stock|share|equity|bond|p/?e ratio|eps|dividend|"
    r"balance sheet|cash flow|income statement|revenue|profit|"
    r"market cap|mutual fund|etf|sip|portfolio|nifty|sensex|"
    r"earnings|10-?k|10-?q|annual report)\b",
    re.IGNORECASE,
)


def guess_domain(text: str, source_type: str) -> str:
    """Heuristic classifier — falls back to 'other' if no signal is strong."""
    if source_type == "ticker":
        return "financial"

    sample = text[:5000].lower()
    scores = {
        "legal": len(_LEGAL_KW.findall(sample)),
        "tax": len(_TAX_KW.findall(sample)),
        "financial": len(_FINANCIAL_KW.findall(sample)),
    }
    best = max(scores, key=scores.get)
    return best if scores[best] >= 2 else "other"


# ---------- Chunking ----------
def chunk_text(text: str, size: int | None = None, overlap: int | None = None) -> List[str]:
    size = size or settings.chunk_size
    overlap = overlap or settings.chunk_overlap
    if size <= overlap:
        raise ValueError("chunk_size must be greater than chunk_overlap")

    text = re.sub(r"\s+", " ", text).strip()
    if not text:
        return []

    words = text.split()
    if len(words) <= size:
        return [text]

    chunks: List[str] = []
    step = size - overlap
    for i in range(0, len(words), step):
        chunk = " ".join(words[i : i + size])
        if chunk:
            chunks.append(chunk)
        if i + size >= len(words):
            break
    return chunks


# ---------- Extractors ----------
def extract_pdf_text(pdf_bytes: bytes) -> str:
    reader = PdfReader(io.BytesIO(pdf_bytes))
    parts = []
    for page in reader.pages:
        try:
            parts.append(page.extract_text() or "")
        except Exception:
            continue
    return "\n\n".join(parts)


def fetch_url_text(url: str) -> Tuple[str, str]:
    headers = {
        "User-Agent": settings.sec_user_agent,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    }
    with httpx.Client(timeout=30.0, follow_redirects=True, headers=headers) as client:
        resp = client.get(url)
        resp.raise_for_status()

    soup = BeautifulSoup(resp.text, "lxml")
    for tag in soup(["script", "style", "nav", "footer", "header", "noscript"]):
        tag.decompose()

    title = (soup.title.string if soup.title and soup.title.string else url).strip()
    text = soup.get_text(separator="\n")
    text = re.sub(r"\n{3,}", "\n\n", text)
    return title[:300], text.strip()


def fetch_ticker_text(ticker: str) -> Tuple[str, str]:
    t = yf.Ticker(ticker.upper())
    parts: List[str] = []

    try:
        info = t.info or {}
        if info:
            name = info.get("longName") or info.get("shortName") or ticker.upper()
            parts.append(f"Company: {name} ({ticker.upper()})")
            for key in [
                "sector", "industry", "country", "currency",
                "marketCap", "trailingPE", "forwardPE", "priceToBook",
                "dividendYield", "trailingEps", "forwardEps",
                "fiftyTwoWeekHigh", "fiftyTwoWeekLow", "beta",
                "totalRevenue", "grossMargins", "operatingMargins",
                "profitMargins", "returnOnEquity", "returnOnAssets",
                "debtToEquity", "currentRatio", "quickRatio",
                "longBusinessSummary",
            ]:
                if key in info and info[key] is not None:
                    parts.append(f"{key}: {info[key]}")
    except Exception as e:
        parts.append(f"(info fetch failed: {e})")

    try:
        news = t.news or []
        if news:
            parts.append("\nRecent news:")
            for item in news[:10]:
                title = item.get("title") or item.get("content", {}).get("title", "")
                pub = item.get("publisher") or item.get("content", {}).get("provider", {}).get("displayName", "")
                if title:
                    parts.append(f"- {title} ({pub})")
    except Exception:
        pass

    for label, attr in [
        ("Income statement", "financials"),
        ("Balance sheet", "balance_sheet"),
        ("Cash flow", "cashflow"),
    ]:
        try:
            df = getattr(t, attr)
            if df is not None and not df.empty:
                parts.append(f"\n{label} (most recent period):")
                latest_col = df.columns[0]
                for idx, val in df[latest_col].items():
                    if val is not None:
                        parts.append(f"  {idx}: {val}")
        except Exception:
            continue

    name = (t.info.get("longName") if hasattr(t, "info") and t.info else ticker.upper()) or ticker.upper()
    title = f"{name} ({ticker.upper()}) — yfinance snapshot"
    return title, "\n".join(parts)


# ---------- Core ingest ----------
def ingest(
    user_id: str,
    source_type: str,
    text: str,
    title: str,
    source_ref: Optional[str] = None,
    run_red_flag_analysis: bool = True,
    domain_override: Optional[str] = None,
) -> dict:
    if source_type not in {"pdf", "text", "url", "ticker"}:
        raise ValueError(f"Unsupported source_type: {source_type}")
    if not text or not text.strip():
        raise ValueError("Empty document text")

    chunks = chunk_text(text)
    if not chunks:
        raise ValueError("Chunking produced no output")

    embeddings = embed_texts(chunks)
    domain = domain_override or guess_domain(text, source_type)
    client = get_service_client()

    source_id = str(uuid4())
    client.table("sources").insert(
        {
            "id": source_id,
            "user_id": user_id,
            "source_type": source_type,
            "domain": domain,
            "title": title[:300],
            "source_ref": (source_ref or "")[:500],
            "chunk_count": len(chunks),
        }
    ).execute()

    BATCH_SIZE = 50
    rows = [
        {
            "source_id": source_id,
            "user_id": user_id,
            "chunk_index": i,
            "content": chunk,
            "embedding": emb,
        }
        for i, (chunk, emb) in enumerate(zip(chunks, embeddings))
    ]
    for start in range(0, len(rows), BATCH_SIZE):
        client.table("documents").insert(rows[start : start + BATCH_SIZE]).execute()

    flags: List[dict] = []
    if run_red_flag_analysis:
        try:
            flags = analyze_text(text)
        except Exception:
            flags = []
        if flags:
            client.table("sources").update(
                {"flagged": True, "suspicious_flags": flags}
            ).eq("id", source_id).execute()

    return {
        "source_id": source_id,
        "chunks_ingested": len(chunks),
        "flagged": bool(flags),
        "flags": flags,
        "title": title,
        "domain": domain,
    }
