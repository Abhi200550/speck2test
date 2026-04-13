"""
Full-page screenshot via Playwright + AI audit (Gemini or OpenAI vision).
"""
from __future__ import annotations

import asyncio
import base64
import logging
import os
import re
import time
import traceback
from urllib.parse import urlparse

logger = logging.getLogger(__name__)

try:
    from playwright.sync_api import sync_playwright

    PLAYWRIGHT_INSTALLED = True
except ImportError:
    PLAYWRIGHT_INSTALLED = False

_AUDIT_PROMPT = """You are a Senior UI/UX QA Architect. Analyze this screenshot of a web page and write a concise Visual UI Test Audit in Markdown.

Cover:
1. Layout & alignment (spacing, overlap, responsive clues)
2. Visual hierarchy & typography
3. Color contrast & accessibility (WCAG-oriented heuristics)
4. Usability friction and obvious defects

Use clear headings, bullet points where helpful, and professional QA language. If something cannot be judged from the image alone, say so briefly."""


def normalize_audit_url(raw: str) -> str:
    """
    Trim input, split glued-together URLs (e.g. two https://... pasted together),
    ensure http(s) scheme, and validate host.
    """
    if not raw or not isinstance(raw, str):
        raise ValueError("URL is required")
    s = raw.strip()
    s = re.sub(r"[\r\n\t]+", "", s).strip()
    if not s:
        raise ValueError("URL is required")

    proto_matches = list(re.finditer(r"https?://", s, flags=re.IGNORECASE))
    if len(proto_matches) > 1:
        chunks = []
        for i, m in enumerate(proto_matches):
            start = m.start()
            end = proto_matches[i + 1].start() if i + 1 < len(proto_matches) else len(s)
            chunks.append(s[start:end].strip())
        s = max(chunks, key=len)

    if not re.match(r"^https?://", s, flags=re.IGNORECASE):
        s = "https://" + s.lstrip("/")

    parsed = urlparse(s)
    scheme = (parsed.scheme or "").lower()
    if scheme not in ("http", "https"):
        raise ValueError("Only http and https URLs are allowed")
    if not parsed.netloc:
        raise ValueError("Invalid URL: missing host")

    return s


def _format_exception_for_user(exc: BaseException) -> str:
    """
    Playwright and some asyncio errors can have str(exc) == ''.
    Always return a non-empty, human-readable line for the UI.
    """
    name = type(exc).__qualname__
    msg = (str(exc) or "").strip()
    if msg:
        return f"{name}: {msg}"
    rep = repr(exc).strip()
    if rep and rep not in (name, f"{name}()", f"{name}('')"):
        return f"{name}: {rep}"
    only = "".join(traceback.format_exception_only(type(exc), exc)).strip()
    if only and only != name:
        return only.replace("\n", " — ")
    if name == "NotImplementedError":
        return (
            f"{name}: Playwright async driver conflict with the server event loop (common on Windows + uvicorn). "
            "The API uses sync Playwright on a worker thread — restart the backend after updating. "
            "Also run: `py -m playwright install chromium` with the same Python that starts the API."
        )
    return (
        f"{name}: (no message). Typical causes: Chromium not installed for this Python "
        f"(`py -m playwright install chromium`), or the browser crashed during capture. "
        f"Restart the API after installing browsers."
    )


def _screenshot_png_sync(page, *, full_page: bool) -> bytes:
    """Playwright older builds may not support screenshot(timeout=...)."""
    t_ms = 120000 if full_page else 60000
    kw = {"type": "png", "full_page": full_page}
    try:
        return page.screenshot(timeout=t_ms, **kw)
    except TypeError:
        return page.screenshot(**kw)


def _manual_audit_checklist() -> str:
    return (
        "### Manual checklist (from the screenshot)\n"
        "- Layout: alignment, spacing, overflow or clipped content\n"
        "- Contrast: text vs background on buttons, links, and body copy\n"
        "- Focus: visible focus states for interactive controls (not visible in static shot)\n"
        "- Typography: hierarchy, line length, legible font sizes\n"
    )


def _no_ai_report(url: str) -> str:
    """No provider keys configured — screenshot still succeeded."""
    return (
        f"## Screenshot captured\n\n"
        f"Target: `{url}`\n\n"
        "No AI provider is configured. Add **`OPENAI_API_KEY`** or **`GEMINI_API_KEY`** to `backend/.env` "
        "to enable automated accessibility and UI/UX analysis.\n\n"
        + _manual_audit_checklist()
    )


def _ai_provider_failure_body(ai_error: str) -> str:
    """Human-readable explanation; avoids claiming 'no API key' when the key failed quota/auth."""
    raw = (ai_error or "").strip() or "(empty error message)"
    low = raw.lower()
    if "429" in raw or "insufficient_quota" in low or "rate_limit" in low:
        return (
            "The **screenshot was captured**, but **OpenAI refused the vision request** because of "
            "**billing / quota** (HTTP 429). Your key is being used; the account has no usable credits "
            "for this model right now.\n\n"
            "**What you can do:**\n"
            "1. Add credits or fix billing: https://platform.openai.com/account/billing\n"
            "2. Add **`GEMINI_API_KEY`** to `backend/.env` — visual audit will try Gemini when OpenAI fails.\n\n"
            f"**Provider response (truncated):**\n```\n{raw[:2500]}\n```"
        )
    if "401" in raw or "invalid_api_key" in low or "incorrect api key" in low:
        return (
            "The **screenshot was captured**, but the **API key was rejected** (invalid, revoked, or wrong project).\n\n"
            "Check **`OPENAI_API_KEY`** in `backend/.env` or use **`GEMINI_API_KEY`** as an alternative.\n\n"
            f"**Provider response (truncated):**\n```\n{raw[:2500]}\n```"
        )
    return (
        "The **screenshot was captured**, but **AI analysis failed**.\n\n"
        f"**Provider response (truncated):**\n```\n{raw[:3500]}\n```"
    )


def _ai_failed_report(url: str, ai_error: str) -> str:
    """Keys were present and we called a provider, but analysis failed (quota, network, etc.)."""
    return (
        f"## Screenshot captured\n\n"
        f"Target: `{url}`\n\n"
        "## AI analysis unavailable\n\n"
        f"{_ai_provider_failure_body(ai_error)}\n\n"
        "---\n\n"
        + _manual_audit_checklist()
    )


def _capture_png_sync(url: str) -> bytes:
    """
    Run Playwright synchronously. The async Playwright driver can raise NotImplementedError
    under uvicorn + asyncio on Windows (greenlet / event-loop integration).
    """
    if not PLAYWRIGHT_INSTALLED:
        raise RuntimeError(
            "Playwright is not installed. Run: pip install playwright && py -m playwright install chromium"
        )

    user_agent = (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    )
    viewport = {"width": 1280, "height": 720}
    launch_args = [
        "--disable-dev-shm-usage",
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-extensions",
        "--disable-background-networking",
    ]

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, args=launch_args)
        context = None
        try:
            context = browser.new_context(
                viewport=viewport,
                user_agent=user_agent,
                ignore_https_errors=True,
                java_script_enabled=True,
            )
            page = context.new_page()

            last_goto_err: BaseException | None = None
            for wait_until in ("domcontentloaded", "load", "commit"):
                try:
                    page.goto(url, wait_until=wait_until, timeout=90000)
                    last_goto_err = None
                    break
                except Exception as e:
                    last_goto_err = e
            if last_goto_err is not None:
                raise last_goto_err

            try:
                page.wait_for_load_state("networkidle", timeout=12000)
            except Exception:
                pass
            time.sleep(0.6)

            try:
                return _screenshot_png_sync(page, full_page=True)
            except Exception as full_err:
                logger.warning("Full-page screenshot failed, using viewport: %s", full_err)
                try:
                    return _screenshot_png_sync(page, full_page=False)
                except Exception:
                    raise full_err
        finally:
            if context is not None:
                context.close()
            browser.close()


async def _capture_png(url: str) -> bytes:
    """Offload sync Playwright to a thread pool so the FastAPI event loop stays async-only."""
    return await asyncio.to_thread(_capture_png_sync, url)


async def _audit_gemini(b64_png: str, url: str) -> str:
    import google.generativeai as genai

    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY not set")

    genai.configure(api_key=api_key)
    model = genai.GenerativeModel("gemini-1.5-flash")
    prompt = f"{_AUDIT_PROMPT}\n\nPage URL (context): {url}"

    png_bytes = base64.b64decode(b64_png)

    def _call():
        return model.generate_content(
            [
                {"mime_type": "image/png", "data": png_bytes},
                prompt,
            ]
        )

    response = await asyncio.to_thread(_call)
    text = (getattr(response, "text", None) or "").strip()
    if not text:
        raise RuntimeError("Empty response from Gemini")
    return text


async def _audit_openai(b64_png: str, url: str) -> str:
    from openai import AsyncOpenAI

    api_key = (os.getenv("OPENAI_API_KEY") or "").strip()
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY not set")

    client = AsyncOpenAI(api_key=api_key)
    prompt = f"{_AUDIT_PROMPT}\n\nPage URL (context): {url}"

    resp = await client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": prompt},
                    {
                        "type": "image_url",
                        "image_url": {"url": f"data:image/png;base64,{b64_png}"},
                    },
                ],
            }
        ],
        max_tokens=4096,
    )
    text = (resp.choices[0].message.content or "").strip()
    if not text:
        raise RuntimeError("Empty response from OpenAI")
    return text


async def run_visual_audit(url: str) -> dict:
    """
    Returns { error?, report, image_base64, engine? }.
    Screenshot is always attempted when Playwright + browsers are available.
    """
    try:
        normalized = normalize_audit_url(url)
    except ValueError as e:
        return {"error": str(e), "report": "", "image_base64": ""}

    if not PLAYWRIGHT_INSTALLED:
        return {
            "error": "",
            "report": (
                "Playwright is not installed on the server. From the `backend` folder run:\n\n"
                "```\npy -m pip install playwright\npy -m playwright install chromium\n```\n\n"
                "Then restart the API and try again."
            ),
            "image_base64": "",
        }

    try:
        screenshot_bytes = await asyncio.wait_for(_capture_png(normalized), timeout=150.0)
    except asyncio.TimeoutError:
        err = "Screenshot timed out (page too slow or never became ready). Try again or use a simpler URL."
        logger.error("Visual audit timed out for %s", normalized)
        return {
            "error": err,
            "report": (
                f"## Screenshot timed out\n\nTarget: `{normalized}`\n\n"
                "The page did not finish loading in time, or the full-page capture took too long.\n\n"
                "**Fix:** Restart the API, confirm `py -m playwright install chromium` was run with the **same** "
                "Python you use to start uvicorn, then retry."
            ),
            "image_base64": "",
        }
    except Exception as e:
        err = _format_exception_for_user(e)
        logger.exception("Visual audit screenshot failed for %s", normalized)
        hint = ""
        low = err.lower()
        if "executable doesn't exist" in low or "browsertype.launch" in low:
            hint = (
                "\n\n**Chromium missing for this Python:** open a terminal in `backend` and run:\n"
                "`py -m playwright install chromium`\n"
                "Use the **same** `py`/`python` that starts the API (see `start_backend.cmd`)."
            )
        elif "net::err_" in low or "navigation" in low:
            hint = (
                "\n\n**Network:** the headless browser could not load the URL (firewall, VPN, or the site blocks bots). "
                "Try from the same machine in a normal browser."
            )
        tb_tail = "".join(
            traceback.format_exception(type(e), e, e.__traceback__)
        ).strip()
        if len(tb_tail) > 2800:
            tb_tail = "…\n" + tb_tail[-2800:]
        report_body = (
            f"## Could not capture a screenshot\n\n"
            f"**URL:** `{normalized}`\n\n"
            f"**Error:** {err}\n\n"
            f"**Trace (tail):**\n"
            f"{tb_tail}\n"
            f"{hint}"
        )
        return {
            "error": err + hint,
            "report": report_body,
            "image_base64": "",
        }

    b64_image = base64.b64encode(screenshot_bytes).decode("utf-8")
    gemini_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    openai_key = (os.getenv("OPENAI_API_KEY") or "").strip()

    report = ""
    engine = None
    ai_error = ""

    if openai_key:
        try:
            report = await _audit_openai(b64_image, normalized)
            engine = "openai"
        except Exception as e:
            logger.warning("OpenAI visual audit failed: %s", e)
            ai_error = str(e)

    if not report and gemini_key:
        try:
            report = await _audit_gemini(b64_image, normalized)
            engine = "gemini"
        except Exception as e:
            logger.warning("Gemini visual audit failed: %s", e)
            if ai_error:
                ai_error = f"{ai_error}; {e}"
            else:
                ai_error = str(e)

    if not report:
        if ai_error:
            report = _ai_failed_report(normalized, ai_error)
        else:
            report = _no_ai_report(normalized)
        engine = engine or "none"

    out = {"error": "", "report": report, "image_base64": b64_image}
    if engine:
        out["engine"] = engine
    return out
