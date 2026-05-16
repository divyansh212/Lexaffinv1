"""Pydantic schemas for the FastAPI worker.

NOTE: Every request includes `user_id` from Next.js, which has already
verified the user's Supabase JWT. We trust Next.js to send the right id
because the worker secret protects the channel.
"""
from typing import List, Optional

from pydantic import BaseModel, Field


class EmbedRequest(BaseModel):
    text: str = Field(..., min_length=1)


class EmbedResponse(BaseModel):
    embedding: List[float]


class TextIngestRequest(BaseModel):
    user_id: str
    text: str = Field(..., min_length=1)
    title: str = Field(..., min_length=1, max_length=300)


class UrlIngestRequest(BaseModel):
    user_id: str
    url: str = Field(..., min_length=4)
    title: Optional[str] = None


class TickerIngestRequest(BaseModel):
    user_id: str
    ticker: str = Field(..., min_length=1, max_length=20)


class IngestResponse(BaseModel):
    source_id: str
    title: str
    chunks_ingested: int
    flagged: bool
    flags: List[dict] = []
    domain: str


class AnalyzeRequest(BaseModel):
    text: Optional[str] = None
    source_id: Optional[str] = None
    user_id: Optional[str] = None


class AnalyzeResponse(BaseModel):
    flags: List[dict]
    source_id: Optional[str] = None
