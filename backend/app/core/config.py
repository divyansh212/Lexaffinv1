"""FastAPI worker configuration."""
from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", case_sensitive=False, extra="ignore"
    )

    # Hugging Face Router (https://huggingface.co/settings/tokens)
    hf_token: str = Field(default="REPLACE_ME")
    hf_model: str = Field(default="meta-llama/Llama-3.3-70B-Instruct")

    # Supabase (service role)
    supabase_url: str = Field(default="https://REPLACE_ME.supabase.co")
    supabase_service_role_key: str = Field(default="REPLACE_ME")

    # Shared secret with Next.js
    worker_secret: str = Field(default="REPLACE_ME")

    # External
    sec_user_agent: str = Field(default="Lexaffin user@example.com")

    # Embedding + chunking
    embed_model_name: str = Field(default="BAAI/bge-small-en-v1.5")
    embed_dim: int = Field(default=384)
    chunk_size: int = Field(default=512)
    chunk_overlap: int = Field(default=50)

    backend_host: str = Field(default="0.0.0.0")
    backend_port: int = Field(default=8000)


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
