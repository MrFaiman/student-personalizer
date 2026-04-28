"""Email verification tokens stored on User (hash + expiry)."""

from __future__ import annotations

from datetime import UTC, timedelta

from fastapi import HTTPException
from sqlmodel import Session, select

from ..utils.clock import utc_now
from .models import User
from .token_hashing import hash_token, new_url_safe_token

VERIFICATION_TTL_HOURS = 48


def issue_verification_token(session: Session, user: User) -> str:
    """Set a new verification token on the user; returns plaintext token once."""
    raw = new_url_safe_token()
    user.email_verification_token_hash = hash_token(raw)
    user.email_verification_expires_at = utc_now() + timedelta(hours=VERIFICATION_TTL_HOURS)
    user.updated_at = utc_now()
    session.add(user)
    session.commit()
    session.refresh(user)
    return raw


def find_user_by_verification_token(session: Session, raw_token: str) -> User | None:
    if not raw_token.strip():
        return None
    th = hash_token(raw_token.strip())
    user = session.exec(select(User).where(User.email_verification_token_hash == th)).first()
    if not user or not user.email_verification_expires_at:
        return None
    exp = user.email_verification_expires_at
    exp_aware = exp.replace(tzinfo=UTC) if exp.tzinfo is None else exp
    if exp_aware < utc_now():
        return None
    return user


def confirm_verification(session: Session, raw_token: str) -> User:
    user = find_user_by_verification_token(session, raw_token)
    if not user:
        raise HTTPException(status_code=400, detail="Invalid or expired verification token")
    user.email_verified = True
    user.email_verification_token_hash = None
    user.email_verification_expires_at = None
    user.updated_at = utc_now()
    session.add(user)
    session.commit()
    session.refresh(user)
    return user
