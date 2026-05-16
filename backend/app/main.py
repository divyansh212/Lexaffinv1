"""Lexaffin FastAPI worker.

Internal service called by Next.js. Never exposed directly to the browser.
All endpoints protected by X-Worker-Secret header.
"""
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.core.config import settings
from app.routers import worker
from app.services.embedder import _load_model


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        _load_model()
        print(f"[startup] Embedding model loaded: {settings.embed_model_name}")
    except Exception as e:
        print(f"[startup] Could not preload embedding model: {e}")
    yield


app = FastAPI(
    title="Lexaffin Worker",
    description="Internal embedding, ingestion, and red-flag analysis service.",
    version="1.0.0",
    lifespan=lifespan,
)
app.include_router(worker.router)


@app.get("/")
async def root():
    return {"service": "lexaffin-worker", "version": "1.0.0"}


@app.get("/health")
async def health():
    return {"status": "ok"}
