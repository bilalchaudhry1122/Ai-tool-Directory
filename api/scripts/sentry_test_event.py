"""Send a one-off Sentry test event. Does not print the DSN."""

from __future__ import annotations

from app.core.sentry import capture_test_event, init_sentry


def main() -> None:
    enabled = init_sentry(component="api")
    if not enabled:
        raise SystemExit("Sentry disabled: SENTRY_DSN is not set")

    event_id = capture_test_event()
    if not event_id:
        raise SystemExit("Failed to capture test event")

    print("sentry_test=ok")
    print(f"event_id={event_id}")


if __name__ == "__main__":
    main()
