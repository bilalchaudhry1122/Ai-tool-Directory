"""Application configuration loaded from environment variables."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "AI Tools Directory API"
    app_env: str = "development"
    debug: bool = True
    api_host: str = "0.0.0.0"
    api_port: int = 8000

    # Database (Week 1 foundation â€” Neon / Supabase Postgres)
    database_url: str = ""

    # Job queue (Week 1 foundation â€” Upstash / Railway Redis)
    redis_url: str = ""

    # Error tracking
    sentry_dsn: str = ""

    # AI tracing
    langsmith_api_key: str = ""
    langsmith_project: str = "ai-tools-directory"

    # AI providers (Week 3 pipeline; OpenRouter optional unified gateway)
    gemini_api_key: str = ""
    groq_api_key: str = ""
    openai_api_key: str = ""
    anthropic_api_key: str = ""
    openrouter_api_key: str = ""
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    openrouter_embedding_model: str = "openai/text-embedding-3-small"

    # Discovery sources
    github_token: str = ""

    # Safety (Week 2)
    google_safe_browsing_api_key: str = ""

    # Admin (single login). Generate with: python scripts/hash_password.py
    admin_email: str = ""
    admin_password_hash: str = ""
    jwt_secret: str = ""
    admin_token_ttl_minutes: int = 480

    # AI listing pipeline (Task C). Prices are ESTIMATES per 1M tokens — set real ones.
    ai_model_primary: str = "gemini-3.5-flash-lite"
    ai_model_fallback: str = "gemini-3.1-flash-lite"
    # Gemini 3.5 Flash-Lite paid prices (USD per 1M tokens, Nov 2026). The fallback model is
    # cheaper, so its calls are slightly over-counted: the cap errs on the safe side.
    ai_price_input_per_m: float = 0.30
    ai_price_output_per_m: float = 2.50
    # gemini-embedding-001 (duplicate check), per 1M input tokens; tokens estimated from text length.
    ai_price_embed_per_m: float = 0.15
    # Free mode: providers tried in order; when one's free allowance runs out it is paused
    # until its daily reset. OpenRouter ':free' models are never billed.
    ai_provider_order: str = "gemini,openrouter_free"
    ai_free_models: str = "nvidia/nemotron-3.5-super-vl:free,google/gemma-4-31b-it:free"
    ai_min_interval_seconds: float = 4.5  # space Gemini calls (~13/min) to respect free per-minute limits
    # "gemini" = free only (never billed). "openrouter" = paid OpenRouter embeddings first.
    embeddings_prefer: str = "gemini"

    # Crawler identity (docs/scraping-rules.md rule 6) â€” contact shown in User-Agent
    crawler_contact_email: str = ""
    crawler_domain_delay_seconds: float = 2.5
    page_cache_ttl_hours: int = 168


@lru_cache
def get_settings() -> Settings:
    return Settings()
