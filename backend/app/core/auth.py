"""Worker auth — Next.js calls FastAPI with a shared secret header.

The worker is never called directly by the browser. Next.js mediates,
and propagates the authenticated user_id in the request body.
"""
from fastapi import Header, HTTPException, status

from app.core.config import settings


async def require_worker_secret(
    x_worker_secret: str | None = Header(default=None, alias="X-Worker-Secret"),
) -> None:
    if not x_worker_secret or x_worker_secret != settings.worker_secret:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-Worker-Secret header",
        )
