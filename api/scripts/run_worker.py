"""Keep the arq worker running: restart it if it exits (e.g. a Redis connection drop).

Usage (from the api folder):  python scripts/run_worker.py
Stop with Ctrl+C. On a host like Render/Railway the platform restarts the
worker itself, so there you can run `arq app.queue.arq_worker.WorkerSettings` directly.
"""

from __future__ import annotations

import subprocess
import sys
import time

CMD = [sys.executable, "-m", "arq", "app.queue.arq_worker.WorkerSettings"]


def main() -> None:
    delay = 5
    while True:
        started = time.monotonic()
        code = subprocess.call(CMD)
        ran_for = time.monotonic() - started
        # Back off if it keeps crashing straight away; reset after a healthy run.
        delay = 5 if ran_for > 300 else min(delay * 2, 300)
        print(f"[run_worker] worker exited with code {code} after {ran_for:.0f}s; restarting in {delay}s",
              flush=True)
        time.sleep(delay)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
