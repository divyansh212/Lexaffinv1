"""Supabase service-role client for the FastAPI worker.

The worker only ever uses the service-role key, because Next.js already
verified the user's JWT before calling us. We rely on Next.js to pass
the correct user_id in the request body.
"""
from functools import lru_cache

from supabase import Client, create_client

from app.core.config import settings


@lru_cache
def get_service_client() -> Client:
    return create_client(settings.supabase_url, settings.supabase_service_role_key)
