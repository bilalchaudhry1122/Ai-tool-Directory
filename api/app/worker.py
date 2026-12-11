"""Background worker entrypoint (arq).

Run the queue worker:
    cd api
    set PYTHONPATH=.
    .venv\\Scripts\\python -m arq app.queue.arq_worker.WorkerSettings

Enqueue a one-off dummy job (burst):
    .venv\\Scripts\\python scripts\\run_dummy_job.py
"""

from __future__ import annotations

import logging

logging.basicConfig(level=logging.INFO)


def main() -> None:
    raise SystemExit(
        "Start the worker with:\n"
        "  python -m arq app.queue.arq_worker.WorkerSettings\n"
        "Or run a one-off smoke test:\n"
        "  python scripts/run_dummy_job.py"
    )


if __name__ == "__main__":
    main()
