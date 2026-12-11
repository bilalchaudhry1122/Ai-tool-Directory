# Free-tier accounts checklist (Day 1)

Create each account, copy the key into **local** `api/.env` (and `website/.env.local` later if needed). Never commit real keys.

| Service | Why | URL (search) | Done | Env var |
|---------|-----|--------------|------|---------|
| Neon | Postgres + pgvector | neon.tech | ☑ | `DATABASE_URL` |
| Upstash | Redis job queue | upstash.com | ☑ | `REDIS_URL` (`rediss://...` only, not redis-cli) |
| Sentry | Error tracking | sentry.io | ☑ | `SENTRY_DSN` |
| LangSmith | AI tracing | smith.langchain.com | ☑ | `LANGSMITH_API_KEY` + `LANGSMITH_PROJECT` |
| Google AI Studio (Gemini) | Primary cheap AI | aistudio.google.com | ☑ | `GEMINI_API_KEY` |
| Groq | Fast/cheap backup AI | console.groq.com | ☐ | `GROQ_API_KEY` |
| OpenAI | Embeddings / backup | platform.openai.com | ☐ | `OPENAI_API_KEY` |
| Anthropic | Backup model | console.anthropic.com | ☐ | `ANTHROPIC_API_KEY` |
| Google Cloud (Safe Browsing) | Week 2 safety | console.cloud.google.com | ☐ | `GOOGLE_SAFE_BROWSING_API_KEY` |

## How to wire keys

1. Copy `api/.env.example` → `api/.env`
2. Paste values into `api/.env`
3. Confirm `api/.env` is gitignored
4. Tick the boxes above as you finish each signup

Day 1 is complete for accounts when every row you need for Week 1–2 is either done or explicitly deferred with a note.
