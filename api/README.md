# API (engine)

FastAPI service for discovery, checks, AI pipeline, and decisions.

## Run locally

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload --port 8000
```

## Migrations

```bash
cd api
.venv\Scripts\activate
set PYTHONPATH=.
alembic upgrade head
alembic current
```

## Layout

```
app/
  main.py           App entry
  core/             Config, Sentry, LangSmith, Gemini
  db/               Engine, models, sessions
  api/              HTTP routes
  sources/          One file per discovery source
  queue/            Redis client (workers next)
alembic/            Migrations
```

## Worker / queue

```bash
cd api
set PYTHONPATH=.
python scripts/run_dummy_job.py
python scripts/run_hn_poll.py
python -m arq app.queue.arq_worker.WorkerSettings
```

## Discovery (Week 1)

Admin login required (bearer token), since they list unchecked and rejected sites.

- `GET /sources`
- `GET /candidates?limit=50`
- `GET /source-runs?limit=20`

HN poll cron: every 4 hours at minute 5.
