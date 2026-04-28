"""Background email sends (own DB session per task)."""

from __future__ import annotations

from uuid import UUID

from sqlmodel import Session

from ..database import engine
from .mail_resend import (
    build_invite_url,
    build_reset_password_url,
    build_verify_url,
    send_invite_email,
    send_password_reset_email,
    send_verification_email,
)
from .models import User, UserInvitation
from .token_hashing import hash_token


async def send_invite_email_task(invitation_id: str, plaintext_token: str) -> None:
    with Session(engine) as session:
        inv = session.get(UserInvitation, UUID(invitation_id))
        if not inv or inv.consumed_at is not None:
            return
        await send_invite_email(
            to_email=inv.email,
            invite_url=build_invite_url(plaintext_token),
            idempotency_key=f"invite-email/{invitation_id}",
        )


async def send_verification_email_task(user_id: str, plaintext_token: str) -> None:
    with Session(engine) as session:
        user = session.get(User, UUID(user_id))
        if not user or user.email_verified:
            return
        h = user.email_verification_token_hash or ""
        suffix = h[:20] if len(h) >= 20 else user_id.replace("-", "")[:12]
        await send_verification_email(
            to_email=user.email,
            verify_url=build_verify_url(plaintext_token),
            idempotency_key=f"verify-email/{user_id}/{suffix}",
        )


async def send_password_reset_email_task(user_id: str, plaintext_token: str) -> None:
    with Session(engine) as session:
        user = session.get(User, UUID(user_id))
        if not user or not user.is_active:
            return
        if user.identity_provider != "local":
            return
        # If a different reset token was issued since enqueue, skip (avoid sending stale links).
        h = user.password_reset_token_hash or ""
        if not h or h != hash_token(plaintext_token):
            return
        suffix = h[:20] if len(h) >= 20 else user_id.replace("-", "")[:12]
        await send_password_reset_email(
            to_email=user.email,
            reset_url=build_reset_password_url(plaintext_token),
            idempotency_key=f"password-reset/{user_id}/{suffix}",
        )
