"""FastAPI worker endpoints. Protected by X-Worker-Secret header."""
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from app.core.auth import require_worker_secret
from app.db.supabase_client import get_service_client
from app.schemas.api import (
    AnalyzeRequest,
    AnalyzeResponse,
    EmbedRequest,
    EmbedResponse,
    IngestResponse,
    TextIngestRequest,
    TickerIngestRequest,
    UrlIngestRequest,
)
from app.services.analyzer import analyze_text
from app.services.embedder import embed_one
from app.services.ingester import (
    extract_pdf_text,
    fetch_ticker_text,
    fetch_url_text,
    ingest,
)

router = APIRouter(
    prefix="/worker",
    tags=["worker"],
    dependencies=[Depends(require_worker_secret)],
)


# ---------- Embedding (used by Next.js for query embedding) ----------
@router.post("/embed", response_model=EmbedResponse)
async def embed(req: EmbedRequest):
    return EmbedResponse(embedding=embed_one(req.text))


# ---------- Ingest ----------
@router.post("/ingest/text", response_model=IngestResponse)
async def ingest_text(req: TextIngestRequest):
    result = ingest(
        user_id=req.user_id,
        source_type="text",
        text=req.text,
        title=req.title,
        source_ref="text_paste",
    )
    return IngestResponse(**result)


@router.post("/ingest/pdf", response_model=IngestResponse)
async def ingest_pdf(
    user_id: str = Form(...),
    title: str = Form(...),
    file: UploadFile = File(...),
):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="File must be a .pdf")
    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Empty file")
    if len(contents) > 25 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="PDF too large (>25 MB)")

    try:
        text = extract_pdf_text(contents)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Could not parse PDF: {e}")
    if not text.strip():
        raise HTTPException(
            status_code=400,
            detail="No extractable text. PDF may be scanned images — OCR not enabled.",
        )

    result = ingest(
        user_id=user_id,
        source_type="pdf",
        text=text,
        title=title,
        source_ref=file.filename,
    )
    return IngestResponse(**result)


@router.post("/ingest/url", response_model=IngestResponse)
async def ingest_url(req: UrlIngestRequest):
    try:
        title, text = fetch_url_text(req.url)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Could not fetch URL: {e}")

    result = ingest(
        user_id=req.user_id,
        source_type="url",
        text=text,
        title=req.title or title,
        source_ref=req.url,
    )
    return IngestResponse(**result)


@router.post("/ingest/ticker", response_model=IngestResponse)
async def ingest_ticker(req: TickerIngestRequest):
    try:
        title, text = fetch_ticker_text(req.ticker)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Could not fetch ticker data: {e}")
    if not text.strip():
        raise HTTPException(status_code=400, detail="No data returned for that ticker")

    result = ingest(
        user_id=req.user_id,
        source_type="ticker",
        text=text,
        title=title,
        source_ref=req.ticker.upper(),
        run_red_flag_analysis=False,
        domain_override="financial",
    )
    return IngestResponse(**result)


# ---------- Red-flag analysis ----------
@router.post("/analyze", response_model=AnalyzeResponse)
async def analyze(req: AnalyzeRequest):
    if not req.text and not req.source_id:
        raise HTTPException(status_code=400, detail="Provide `text` or `source_id`")

    if req.source_id:
        if not req.user_id:
            raise HTTPException(status_code=400, detail="user_id required with source_id")
        client = get_service_client()
        chunks_resp = (
            client.table("documents")
            .select("content, chunk_index")
            .eq("source_id", req.source_id)
            .eq("user_id", req.user_id)
            .order("chunk_index")
            .execute()
        )
        if not chunks_resp.data:
            raise HTTPException(status_code=404, detail="Source not found")

        text = "\n\n".join(c["content"] for c in chunks_resp.data)
        flags = analyze_text(text)

        client.table("sources").update(
            {"flagged": bool(flags), "suspicious_flags": flags}
        ).eq("id", req.source_id).eq("user_id", req.user_id).execute()

        return AnalyzeResponse(flags=flags, source_id=req.source_id)

    return AnalyzeResponse(flags=analyze_text(req.text or ""))
