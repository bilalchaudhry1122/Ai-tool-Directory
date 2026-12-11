"""Verify LangSmith API key and send a tiny test trace. Does not print the key."""

from __future__ import annotations

from app.core.langsmith_client import check_langsmith, init_langsmith, send_test_run
from app.core.config import get_settings


def main() -> None:
    if not init_langsmith():
        raise SystemExit("LangSmith disabled: LANGSMITH_API_KEY is not set")

    ok, detail = check_langsmith()
    if not ok:
        raise SystemExit(f"LangSmith check failed: {detail}")

    settings = get_settings()
    trace_ok = send_test_run()
    if not trace_ok:
        raise SystemExit("LangSmith test run failed")

    # Flush background uploads
    from langsmith import Client

    Client().flush()
    print("langsmith_test=ok")
    print(f"project={settings.langsmith_project}")


if __name__ == "__main__":
    main()
