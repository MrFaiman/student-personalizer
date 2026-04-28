"""Resend-backed transactional email with idempotency keys and limited retries."""

from __future__ import annotations

import asyncio
import logging
from typing import Any

import resend
from resend.exceptions import ResendError

from ..config import settings

logger = logging.getLogger(__name__)

_MAX_RETRIES = 4
_BASE_DELAY_S = 0.5


def _public_base() -> str:
    return (settings.public_app_url or settings.origin_url).rstrip("/")


def _configure_client() -> None:
    resend.api_key = settings.resend_api_key


def _retryable(code: int | str) -> bool:
    try:
        c = int(code)
    except (TypeError, ValueError):
        return False
    return c == 429 or c >= 500


async def _send_with_retries(
    params: dict[str, Any],
    *,
    idempotency_key: str,
) -> None:
    _configure_client()
    options: dict[str, str] = {"idempotency_key": idempotency_key}
    last_err: ResendError | None = None
    for attempt in range(_MAX_RETRIES):
        try:
            await resend.Emails.send_async(params, options)
            return
        except ResendError as e:
            last_err = e
            if not _retryable(e.code) or attempt == _MAX_RETRIES - 1:
                raise
            delay = _BASE_DELAY_S * (2**attempt)
            logger.warning(
                "resend_retry",
                extra={"attempt": attempt + 1, "code": e.code, "delay_s": delay},
            )
            await asyncio.sleep(delay)
    assert last_err is not None
    raise last_err


async def send_invite_email(
    *,
    to_email: str,
    invite_url: str,
    idempotency_key: str,
) -> None:
    """Send invitation email (Hebrew-first HTML + text)."""
    subject = "הזמנה להצטרפות למערכת מבט על שכבתי"
    text = f"הוזמנת להצטרף. להשלמת ההרשמה פתח/י את הקישור:\n{invite_url}\n\nהקישור תקף למשך מספר ימים."
    html = f"""\
<!DOCTYPE html>
<html lang="he" dir="rtl">
<body style="font-family:sans-serif;line-height:1.5">
  <p>שלום,</p>
  <p>הוזמנת להצטרף למערכת. לחץ/י על הכפתור להשלמת ההרשמה.</p>
  <p><a href="{invite_url}" style="display:inline-block;padding:10px 16px;background:#4f46e5;\
color:#fff;text-decoration:none;border-radius:8px">השלמת הרשמה</a></p>
  <p style="font-size:12px;color:#666">אם לא ביקשת הזמנה, ניתן להתעלם מהודעה זו.</p>
</body>
</html>"""
    params = {
        "from": settings.email_from,
        "to": [to_email],
        "subject": subject,
        "html": html,
        "text": text,
    }
    if settings.email_send_disabled:
        logger.info(
            "email_send_skipped",
            extra={"kind": "invite", "to": to_email, "invite_url": invite_url},
        )
        return
    if not settings.resend_api_key or not settings.email_from:
        logger.error("email_misconfigured", extra={"kind": "invite"})
        raise RuntimeError("Email is not configured (RESEND_API_KEY / EMAIL_FROM)")
    await _send_with_retries(params, idempotency_key=idempotency_key)


async def send_verification_email(
    *,
    to_email: str,
    verify_url: str,
    idempotency_key: str,
) -> None:
    """Send address verification email."""
    subject = "אימות כתובת אימייל"
    text = f"לאמת את האימייל, פתח/י את הקישור:\n{verify_url}"
    html = f"""\
<!DOCTYPE html>
<html lang="he" dir="rtl">
<body style="font-family:sans-serif;line-height:1.5">
  <p>שלום,</p>
  <p>לאימות כתובת האימייל לחץ/י על הכפתור.</p>
  <p><a href="{verify_url}" style="display:inline-block;padding:10px 16px;background:#4f46e5;\
color:#fff;text-decoration:none;border-radius:8px">אימות אימייל</a></p>
  <p style="font-size:12px;color:#666">אם לא ביקשת אימות, ניתן להתעלם.</p>
</body>
</html>"""
    params = {
        "from": settings.email_from,
        "to": [to_email],
        "subject": subject,
        "html": html,
        "text": text,
    }
    if settings.email_send_disabled:
        logger.info(
            "email_send_skipped",
            extra={"kind": "verify", "to": to_email, "verify_url": verify_url},
        )
        return
    if not settings.resend_api_key or not settings.email_from:
        logger.error("email_misconfigured", extra={"kind": "verify"})
        raise RuntimeError("Email is not configured (RESEND_API_KEY / EMAIL_FROM)")
    await _send_with_retries(params, idempotency_key=idempotency_key)


async def send_password_reset_email(
    *,
    to_email: str,
    reset_url: str,
    idempotency_key: str,
) -> None:
    """Send password reset email."""
    subject = "איפוס סיסמה"
    text = f"לאיפוס הסיסמה פתח/י את הקישור:\n{reset_url}\n\nאם לא ביקשת איפוס סיסמה, ניתן להתעלם."
    html = f"""\
<!DOCTYPE html>
<html lang="he" dir="rtl">
<body style="font-family:sans-serif;line-height:1.5">
  <p>שלום,</p>
  <p>התקבלה בקשה לאיפוס סיסמה. לחץ/י על הכפתור כדי להגדיר סיסמה חדשה.</p>
  <p><a href="{reset_url}" style="display:inline-block;padding:10px 16px;background:#4f46e5;\
color:#fff;text-decoration:none;border-radius:8px">איפוס סיסמה</a></p>
  <p style="font-size:12px;color:#666">אם לא ביקשת איפוס, ניתן להתעלם מהודעה זו.</p>
</body>
</html>"""
    params = {
        "from": settings.email_from,
        "to": [to_email],
        "subject": subject,
        "html": html,
        "text": text,
    }
    if settings.email_send_disabled:
        logger.info(
            "email_send_skipped",
            extra={"kind": "password_reset", "to": to_email, "reset_url": reset_url},
        )
        return
    if not settings.resend_api_key or not settings.email_from:
        logger.error("email_misconfigured", extra={"kind": "password_reset"})
        raise RuntimeError("Email is not configured (RESEND_API_KEY / EMAIL_FROM)")
    await _send_with_retries(params, idempotency_key=idempotency_key)


def build_invite_url(token: str) -> str:
    return f"{_public_base()}/invite?token={token}"


def build_verify_url(token: str) -> str:
    return f"{_public_base()}/verify-email?token={token}"


def build_reset_password_url(token: str) -> str:
    return f"{_public_base()}/reset-password?token={token}"
