"""Verify GEMINI_API_KEY with list + tiny generate. Does not print the key."""

from __future__ import annotations

from app.core.gemini_client import check_gemini, gemini_configured, send_test_generate


def main() -> None:
    if not gemini_configured():
        raise SystemExit("Gemini disabled: GEMINI_API_KEY is not set")

    ok, detail = check_gemini(force=True)
    if not ok:
        raise SystemExit(f"Gemini check failed: {detail}")

    result = send_test_generate()
    if not result:
        raise SystemExit("Gemini generate_content returned empty")

    model_id, text = result
    print("gemini_test=ok")
    print(f"model={model_id}")
    print(f"reply={text[:80]}")


if __name__ == "__main__":
    main()
