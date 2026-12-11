# Dependencies

## API (`api/requirements.txt`)

| Package | Purpose |
|---------|---------|
| fastapi | HTTP API |
| uvicorn[standard] | ASGI server |
| pydantic / pydantic-settings | Models + env config |
| python-dotenv | Local .env loading support |
| httpx | Outbound HTTP (sources/checks later) |
| sqlalchemy | ORM / engine |
| psycopg[binary] | Postgres driver (v3) |
| alembic | Migrations (head `0002_embedding_768`) |
| pgvector | Postgres vector type for embeddings |
| redis | Upstash / Redis client (PING + arq; pinned ~5.x by arq) |
| arq | Async job queue + cron on Redis |
| sentry-sdk | Error monitoring (API + worker); tracing off |
| langsmith | AI tracing platform client (Week 3 pipeline) |
| google-genai | Gemini Developer API client |

OpenRouter via httpx (OpenAI-compatible); no dedicated SDK. Not yet: openai/anthropic/groq SDKs.

## Website (`website/package.json`)

| Package | Purpose |
|---------|---------|
| next 16.4.6 | App framework |
| react / react-dom 19.3.0 | UI |
| typescript | Types |
| tailwindcss 4.3.3 | Styling |
| eslint + eslint-config-next | Lint |

## External services (env)

Neon, Upstash, Sentry, LangSmith, Gemini, OpenRouter (optional), Groq, OpenAI, Anthropic, Google Safe Browsing — see `docs/accounts-checklist.md`.
